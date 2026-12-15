import type { VercelRequest, VercelResponse } from '@vercel/node'
import { neon } from '@neondatabase/serverless'
import { createHash } from 'node:crypto'
import { providers } from '../src/data/models'

const DAILY_CAP_USD = 5
const MAX_DESCRIPTION_LENGTH = 4000
const MAX_INPUT_TOKENS = 6000
const MAX_OUTPUT_TOKENS = 1500

function getIp(req: VercelRequest) {
  return (req.headers['x-forwarded-for'] || 'unknown')
    .toString()
    .split(',')[0]
    .trim()
}

function hashIp(ip: string) {
  return createHash('sha256')
    .update(`${process.env.IP_HASH_SECRET || 'tokenwise'}:${ip}`)
    .digest('hex')
}

function validInteger(value: unknown) {
  return value === null ||
    (typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0)
}

function validPercent(value: unknown) {
  return value === null ||
    (typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 100)
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  try {
    const databaseUrl = process.env.DATABASE_URL
    const apiKey = process.env.GROQ_API_KEY
    const model = process.env.GROQ_INTAKE_MODEL || 'openai/gpt-oss-20b'
    const inputPrice = Number(process.env.GROQ_INPUT_USD_PER_MILLION)
    const outputPrice = Number(process.env.GROQ_OUTPUT_USD_PER_MILLION)

    if (!databaseUrl || !apiKey || !model ||
        !Number.isFinite(inputPrice) || inputPrice <= 0 ||
        !Number.isFinite(outputPrice) || outputPrice <= 0) {
      return res.status(503).json({
        error: 'AI intake is not configured. Please use the manual form.',
      })
    }

    const description = req.body?.description

    if (
      typeof description !== 'string' ||
      description.trim().length < 5 ||
      description.length > MAX_DESCRIPTION_LENGTH
    ) {
      return res.status(400).json({
        error: 'Description must contain between 5 and 4000 characters.',
      })
    }

    const sql = neon(databaseUrl)
    const ipHash = hashIp(getIp(req))

    // Maximum 10 AI intake requests per IP per hour.
    const rateRows = await sql`
      SELECT consume_rate_limit(
        ${`intake:${ipHash}`},
        10,
        3600
      ) AS allowed
    `

    if (!rateRows[0]?.allowed) {
      return res.status(429).json({
        error: 'Too many requests. Please try again later.',
      })
    }

    // Reserve the maximum estimated cost before calling Groq.
    const estimatedCost =
      (MAX_INPUT_TOKENS * inputPrice +
        MAX_OUTPUT_TOKENS * outputPrice) / 1_000_000

    const budgetRows = await sql`
      SELECT reserve_llm_budget(
        ${estimatedCost},
        ${DAILY_CAP_USD}
      ) AS allowed
    `

    if (!budgetRows[0]?.allowed) {
      return res.status(429).json({
        error: 'The daily AI processing budget has been reached. Please use the manual form.',
      })
    }

    const catalogue = providers.map(provider => ({
      id: provider.id,
      name: provider.name,
      models: provider.models
        .filter(item => item.active)
        .map(item => ({
          id: item.id,
          name: item.name,
        })),
    }))

    const systemPrompt = `
You convert plain-English descriptions of LLM workloads into structured JSON.

Return ONLY a JSON object with this structure:
{
  "workloads": [
    {
      "provider": "provider ID",
      "model": "model ID or empty string",
      "monthlyRequests": 10000,
      "avgInputTokens": 1000,
      "avgOutputTokens": 300,
      "taskType": "customer-support",
      "qualityRequirement": "balanced",
      "repeatedPrefixPercent": 50,
      "batchEligiblePercent": 20,
      "inferredFields": ["monthlyRequests"]
    }
  ]
}

Rules:
- Return between 1 and 10 workloads.
- Provider and model IDs MUST come from the supplied catalogue.
- If the provider or model is unknown, use an empty string.
- Never invent exact usage numbers.
- Use null for unknown numeric values.
- Mark every estimated or assumed field in inferredFields.
- taskType must be one of:
  customer-support, code-generation, data-extraction,
  content-generation, reasoning, other.
- qualityRequirement must be basic, balanced, or advanced.
- Percentages must be between 0 and 100.
- If the user describes multiple workloads, return separate entries.
- Do not add explanations outside the JSON object.
`

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)

    let groqResponse: Response

    try {
      groqResponse = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: `Catalogue:\n${JSON.stringify(catalogue)}\n\nWorkload description:\n${description}`,
              },
            ],
            response_format: { type: 'json_object' },
            max_tokens: MAX_OUTPUT_TOKENS,
          }),
          signal: controller.signal,
        },
      )
    } finally {
      clearTimeout(timeout)
    }

    if (!groqResponse.ok) {
      console.error('Groq request failed:', groqResponse.status)
      return res.status(502).json({
        error: 'AI intake could not process this description. Please use the manual form.',
      })
    }

    const completion = await groqResponse.json()
    const content = completion.choices?.[0]?.message?.content

    if (typeof content !== 'string') {
      return res.status(502).json({
        error: 'AI returned an empty response. Please use the manual form.',
      })
    }

    let parsed: { workloads?: unknown }

    try {
      parsed = JSON.parse(content)
    } catch {
      return res.status(502).json({
        error: 'AI returned invalid data. Please use the manual form.',
      })
    }

    if (
      !Array.isArray(parsed.workloads) ||
      parsed.workloads.length < 1 ||
      parsed.workloads.length > 10
    ) {
      return res.status(502).json({
        error: 'AI returned an invalid workload list. Please use the manual form.',
      })
    }

    const taskTypes = [
      'customer-support',
      'code-generation',
      'data-extraction',
      'content-generation',
      'reasoning',
      'other',
    ]

    const qualities = ['basic', 'balanced', 'advanced']

    const normalized = []
    const workloadLines = parsed.workloads as unknown[]

    for (const rawLine of workloadLines) {
      if (!rawLine || typeof rawLine !== 'object' || Array.isArray(rawLine)) {
        return res.status(502).json({ error: 'Invalid AI workload item.' })
      }

      const line = rawLine as Record<string, unknown>

      const provider = providers.find(p => p.id === line.provider)

      if (line.provider && !provider) {
        return res.status(502).json({ error: 'AI returned an unknown provider.' })
      }

      const modelValid = provider?.models.some(
        m => m.id === line.model && m.active,
      ) ?? false

      if (line.model && !modelValid) {
        return res.status(502).json({ error: 'AI returned an unknown model.' })
      }

      if (
        !validInteger(line.monthlyRequests) ||
        (typeof line.monthlyRequests === 'number' && line.monthlyRequests < 1) ||
        !validInteger(line.avgInputTokens) ||
        !validInteger(line.avgOutputTokens) ||
        !validPercent(line.repeatedPrefixPercent) ||
        !validPercent(line.batchEligiblePercent) ||
        typeof line.taskType !== 'string' ||
        !taskTypes.includes(line.taskType) ||
        typeof line.qualityRequirement !== 'string' ||
        !qualities.includes(line.qualityRequirement) ||
        (line.inferredFields !== undefined &&
          (!Array.isArray(line.inferredFields) ||
            !line.inferredFields.every((field: unknown) => typeof field === 'string')))
      ) {
        return res.status(502).json({
          error: 'AI returned invalid workload values. Please use the manual form.',
        })
      }

      normalized.push({
        provider: line.provider,
        model: modelValid ? line.model : '',
        monthlyRequests: line.monthlyRequests,
        avgInputTokens: line.avgInputTokens,
        avgOutputTokens: line.avgOutputTokens,
        taskType: line.taskType,
        qualityRequirement: line.qualityRequirement,
        repeatedPrefixPercent: line.repeatedPrefixPercent,
        batchEligiblePercent: line.batchEligiblePercent,
        inferredFields: Array.isArray(line.inferredFields)
          ? line.inferredFields.filter((field): field is string => typeof field === 'string')
          : [],
      })
    }

    return res.status(200).json({ workloads: normalized })
  } catch (error) {
    console.error('Parse workload error:', error)

    return res.status(500).json({
      error: 'AI intake is temporarily unavailable. Please use the manual form.',
    })
  }
}

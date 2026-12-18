import type { VercelRequest, VercelResponse } from '@vercel/node'
import { neon } from '@neondatabase/serverless'
import { createHash } from 'node:crypto'
import { providers } from '../src/data/models'
import {
  getGroqCompletionContent,
  validateAIWorkloads,
} from '../src/lib/aiIntakeValidation'

const DAILY_CAP_USD = 5
const MAX_DESCRIPTION_LENGTH = 4000
const MAX_REQUEST_BYTES = 32 * 1024
const MAX_INPUT_TOKENS = 6000
const MAX_OUTPUT_TOKENS = 1500
const UPSTREAM_TIMEOUT_MS = 12000

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '32kb',
    },
  },
}

function getIp(req: VercelRequest) {
  return (req.headers['x-forwarded-for'] || 'unknown')
    .toString()
    .split(',')[0]
    .trim()
}

function hashIp(ip: string, secret: string) {
  return createHash('sha256')
    .update(`${secret}:${ip}`)
    .digest('hex')
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const contentLength = req.headers['content-length']
  if (
    typeof contentLength === 'string' &&
    Number.isFinite(Number(contentLength)) &&
    Number(contentLength) > MAX_REQUEST_BYTES
  ) {
    return res.status(413).json({
      error: 'Request is too large. Keep the description under 4,000 characters.',
    })
  }

  try {
    const databaseUrl = process.env.DATABASE_URL
    const apiKey = process.env.GROQ_API_KEY
    const model = process.env.GROQ_INTAKE_MODEL || 'openai/gpt-oss-20b'
    const inputPrice = Number(process.env.GROQ_INPUT_USD_PER_MILLION)
    const outputPrice = Number(process.env.GROQ_OUTPUT_USD_PER_MILLION)

    if (
      !databaseUrl ||
      !apiKey ||
      !model ||
      !Number.isFinite(inputPrice) ||
      inputPrice <= 0 ||
      !Number.isFinite(outputPrice) ||
      outputPrice <= 0
    ) {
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
    const ipHash = hashIp(
      getIp(req),
      process.env.IP_HASH_SECRET || apiKey,
    )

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

    const catalogue = providers.map((provider) => ({
      id: provider.id,
      name: provider.name,
      models: provider.models
        .filter((item) => item.active)
        .map((item) => ({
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
- monthlyRequests must be a whole number from 1 to 1000000000, or null.
- avgInputTokens and avgOutputTokens must be whole numbers from 0 to 1000000, or null.
- Mark every estimated or assumed field in inferredFields.
- inferredFields may contain only workload field names from the structure above.
- taskType must be one of:
  customer-support, code-generation, data-extraction,
  content-generation, reasoning, other.
- qualityRequirement must be basic, balanced, or advanced.
- Percentages must be between 0 and 100.
- If the user describes multiple workloads, return separate entries.
- Do not add explanations outside the JSON object.
`

    const controller = new AbortController()
    const timeout = setTimeout(
      () => controller.abort(),
      UPSTREAM_TIMEOUT_MS,
    )

    let completion: unknown
    try {
      const groqResponse = await fetch(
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

      if (!groqResponse.ok) {
        console.error('Groq request failed with status:', groqResponse.status)
        return res.status(502).json({
          error: 'AI intake could not process this description. Please use the manual form.',
        })
      }

      completion = await groqResponse.json() as unknown
    } catch {
      if (controller.signal.aborted) {
        return res.status(504).json({
          error: 'AI intake timed out. Please try again or use the manual form.',
        })
      }

      console.error('Groq request failed.')
      return res.status(502).json({
        error: 'AI intake could not process this description. Please use the manual form.',
      })
    } finally {
      clearTimeout(timeout)
    }

    const content = getGroqCompletionContent(completion)
    if (content === null) {
      return res.status(502).json({
        error: 'AI returned an empty or malformed response. Please use the manual form.',
      })
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(content) as unknown
    } catch {
      return res.status(502).json({
        error: 'AI returned invalid data. Please use the manual form.',
      })
    }

    const validation = validateAIWorkloads(parsed)
    if (validation.error) {
      return res.status(502).json({ error: validation.error })
    }

    return res.status(200).json({ workloads: validation.workloads })
  } catch {
    console.error('Parse workload backend failure.')

    return res.status(500).json({
      error: 'AI intake is temporarily unavailable. Please use the manual form.',
    })
  }
}

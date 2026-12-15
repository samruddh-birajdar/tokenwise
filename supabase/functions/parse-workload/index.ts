const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const apiKey = Deno.env.get('OPENAI_API_KEY')
  const model = Deno.env.get('OPENAI_INTAKE_MODEL')
  const inputPrice = Number(Deno.env.get('OPENAI_INPUT_USD_PER_MILLION'))
  const outputPrice = Number(Deno.env.get('OPENAI_OUTPUT_USD_PER_MILLION'))
  if (!apiKey || !model || !Number.isFinite(inputPrice) || !Number.isFinite(outputPrice) || inputPrice < 0 || outputPrice < 0) return json({ error: 'AI intake is not configured with a model and token prices. Use the manual form.' }, 503)

  try {
    const body = await request.json()
    if (typeof body.description !== 'string' || body.description.trim().length < 5 || body.description.length > 4000) {
      return json({ error: 'Description must contain 5–4,000 characters.' }, 400)
    }
    if (!Array.isArray(body.catalog) || body.catalog.length > 20) return json({ error: 'Invalid model catalogue.' }, 400)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (supabaseUrl && serviceKey) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(forwardedFor))
      const keyHash = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
      const limitResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_rate_limit`, {
        method: 'POST',
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key_hash: `intake:${keyHash}`, p_limit: 10, p_window_seconds: 3600 }),
      })
      if (!limitResponse.ok) return json({ error: 'Unable to verify usage limits. Please use the manual form for now.' }, 503)
      if (await limitResponse.json() !== true) return json({ error: 'Usage limit reached. Please try again in an hour or use the manual form.' }, 429)
    }

    if (supabaseUrl && serviceKey) {
      const maximumReservation = (5000 * inputPrice + 1500 * outputPrice) / 1_000_000
      const budgetResponse = await fetch(`${supabaseUrl}/rest/v1/rpc/reserve_llm_budget`, {
        method: 'POST',
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_reserve_usd: maximumReservation, p_daily_cap_usd: 5.00 }),
      })
      if (!budgetResponse.ok || await budgetResponse.json() !== true) return json({ error: 'The daily AI processing budget has been reached. Please use the manual form and try again tomorrow.' }, 429)
    } else {
      return json({ error: 'AI intake backend is not configured. Use the manual form.' }, 503)
    }

    const allowed = new Map<string, Set<string>>()
    for (const provider of body.catalog) {
      if (typeof provider?.id === 'string' && Array.isArray(provider.models)) {
        allowed.set(provider.id, new Set(provider.models.filter((item: { id?: unknown }) => typeof item?.id === 'string').map((item: { id: string }) => item.id)))
      }
    }

    const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        max_completion_tokens: 1500,
        messages: [
          { role: 'system', content: `Extract one to ten LLM workloads from the user's description. Return JSON only: {"workloads":[{"provider":"provider_id or empty","model":"model_id or empty","monthlyRequests":number|null,"avgInputTokens":number|null,"avgOutputTokens":number|null,"taskType":"customer-support|code-generation|data-extraction|content-generation|reasoning|other","qualityRequirement":"basic|balanced|advanced","repeatedPrefixPercent":number|null,"batchEligiblePercent":number|null,"inferredFields":[string]}]}. Use only provider and model IDs from this catalogue: ${JSON.stringify(body.catalog)}. Never invent an ID. Unknown numeric values must be null. Mark every guessed/defaulted field in inferredFields. If quality is unclear use balanced and mark it inferred. Do not invent volumes.` },
          { role: 'user', content: body.description },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    })
    if (!upstream.ok) return json({ error: 'The AI provider could not process this request. Use the manual form.' }, 502)
    const result = await upstream.json()
    const content = result?.choices?.[0]?.message?.content
    if (typeof content !== 'string') return json({ error: 'The AI returned an empty response. Use the manual form.' }, 502)
    const parsed = JSON.parse(content)
    if (!Array.isArray(parsed.workloads) || parsed.workloads.length < 1 || parsed.workloads.length > 10) {
      return json({ error: 'The AI response did not match the expected structure. Use the manual form.' }, 422)
    }

    const workloads = parsed.workloads.map((line: Record<string, unknown>) => {
      const provider = typeof line.provider === 'string' ? line.provider : ''
      const modelId = typeof line.model === 'string' ? line.model : ''
      const validProvider = allowed.has(provider)
      const validModel = validProvider && allowed.get(provider)!.has(modelId)
      const numeric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
      const percent = (value: unknown) => {
        const n = numeric(value)
        return n !== null && n <= 100 ? n : null
      }
      const quality = ['basic', 'balanced', 'advanced'].includes(String(line.qualityRequirement)) ? line.qualityRequirement : 'balanced'
      const tasks = ['customer-support', 'code-generation', 'data-extraction', 'content-generation', 'reasoning', 'other']
      return {
        provider: validProvider ? provider : '',
        model: validModel ? modelId : '',
        monthlyRequests: numeric(line.monthlyRequests),
        avgInputTokens: numeric(line.avgInputTokens),
        avgOutputTokens: numeric(line.avgOutputTokens),
        taskType: tasks.includes(String(line.taskType)) ? line.taskType : 'other',
        qualityRequirement: quality,
        repeatedPrefixPercent: percent(line.repeatedPrefixPercent),
        batchEligiblePercent: percent(line.batchEligiblePercent),
        inferredFields: Array.isArray(line.inferredFields) ? line.inferredFields.filter((field: unknown) => typeof field === 'string').slice(0, 20) : [],
      }
    })
    return json({ workloads })
  } catch (error) {
    console.error('parse-workload failed:', error)
    return json({ error: 'AI intake timed out or returned invalid data. Continue with the manual form.' }, 502)
  }
})

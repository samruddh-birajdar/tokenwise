const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const resendKey = Deno.env.get('RESEND_API_KEY')
  const fromEmail = Deno.env.get('REPORT_FROM_EMAIL')
  const appUrl = Deno.env.get('PUBLIC_APP_URL')
  if (!supabaseUrl || !serviceKey || !appUrl) return json({ error: 'Report storage or public app URL is not configured.' }, 503)

  try {
    const body = await request.json()
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return json({ error: 'Enter a valid email address.' }, 400)
    if (!body.report || typeof body.report !== 'object' || !Array.isArray(body.report.workloads) || body.report.workloads.length < 1 || body.report.workloads.length > 10) return json({ error: 'Invalid report structure.' }, 400)
    const cleanMoney = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
    const publicPayload = {
      title: 'TokenWise LLM Cost Analysis',
      createdAt: new Date().toISOString(),
      workloads: body.report.workloads.map((item: Record<string, unknown>) => ({
        currentModel: item.currentModel && typeof item.currentModel === 'object' ? {
          provider: String((item.currentModel as Record<string, unknown>).provider ?? '').slice(0, 80),
          modelName: String((item.currentModel as Record<string, unknown>).modelName ?? '').slice(0, 120),
        } : null,
        baselineMonthlyCost: cleanMoney(item.baselineMonthlyCost),
        optimizedMonthlyCost: cleanMoney(item.optimizedMonthlyCost),
        monthlySavings: cleanMoney(item.monthlySavings),
        annualSavings: cleanMoney(item.annualSavings),
        savings: item.savings && typeof item.savings === 'object' ? Object.fromEntries(Object.entries(item.savings as Record<string, unknown>).slice(0, 8).map(([key, value]) => [key.slice(0, 50), cleanMoney(value)])) : {},
        recommendations: Array.isArray(item.recommendations) ? item.recommendations.slice(0, 3).map((model: Record<string, unknown>) => ({ provider: String(model.provider ?? '').slice(0, 80), modelName: String(model.modelName ?? '').slice(0, 120), monthlyTotal: cleanMoney(model.monthlyTotal) })) : [],
        assumptions: Array.isArray(item.assumptions) ? item.assumptions.filter((value: unknown) => typeof value === 'string').slice(0, 12).map((value: string) => value.slice(0, 500)) : [],
      })),
    }
    if (JSON.stringify(publicPayload).length > 50000) return json({ error: 'Report is too large.' }, 400)

    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(forwardedFor))
    const keyHash = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
    const rate = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_rate_limit`, {
      method: 'POST', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_key_hash: `save:${keyHash}`, p_limit: 5, p_window_seconds: 3600 }),
    })
    if (!rate.ok) return json({ error: 'Unable to verify request limits. Try again later.' }, 503)
    if (await rate.json() === false) return json({ error: 'Too many reports from this network. Try again later.' }, 429)

    const inserted = await fetch(`${supabaseUrl}/rest/v1/reports?select=public_id`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ public_payload: publicPayload, lead_email: email, company: typeof body.company === 'string' ? body.company.slice(0, 120) : null, role: typeof body.role === 'string' ? body.role.slice(0, 120) : null, spend_band: typeof body.spendBand === 'string' ? body.spendBand.slice(0, 80) : null }),
    })
    if (!inserted.ok) return json({ error: 'Could not save the report.' }, 502)
    const rows = await inserted.json()
    const publicId = rows?.[0]?.public_id
    if (typeof publicId !== 'string') return json({ error: 'Report was saved but its public link could not be created.' }, 502)

    const publicUrl = `${appUrl.replace(/\/$/, '')}/report/${publicId}`
    let emailSent = false
    if (resendKey && fromEmail && publicUrl) {
      const mail = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: fromEmail, to: [email], subject: 'Your TokenWise cost report', html: `<p>Your TokenWise report is ready.</p><p><a href="${publicUrl}">View your report</a></p><p>This link contains your workload and savings summary, but not your contact details.</p>` }),
      })
      emailSent = mail.ok
    }
    return json({ publicId, publicUrl, emailSent })
  } catch (error) {
    console.error('save-report failed:', error)
    return json({ error: 'Unable to save this report right now.' }, 500)
  }
})

import type { VercelRequest, VercelResponse } from '@vercel/node'
import { neon } from '@neondatabase/serverless'
import { createHash } from 'node:crypto'

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function getClientIp(req: VercelRequest) {
  const forwarded = req.headers['x-forwarded-for']
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : forwarded?.split(',')[0]?.trim()

  return ip || req.socket.remoteAddress || 'unknown'
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  return value.trim().slice(0, maxLength) || null
}

function cleanNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function cleanStringArray(value: unknown, maxItems = 20): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, maxItems)
    .map((item) => item.slice(0, 1000))
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    return res.status(500).json({ error: 'Report storage is not configured.' })
  }

  try {
    const body = req.body ?? {}
    const email = cleanText(body.email, 254)
    const company = cleanText(body.company, 120)
    const role = cleanText(body.role, 120)
    const spendBand = cleanText(body.spendBand, 80)
    const report = body.report

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }

    if (!report || !Array.isArray(report.workloads)) {
      return res.status(400).json({ error: 'Report data is missing or invalid.' })
    }

    if (report.workloads.length < 1 || report.workloads.length > 10) {
      return res.status(400).json({ error: 'A report must contain between 1 and 10 workloads.' })
    }

    const publicWorkloads = report.workloads.map((item: Record<string, unknown>) => ({
      currentModel: cleanText(item.currentModel, 200),
      baselineMonthlyCost: cleanNumber(item.baselineMonthlyCost),
      optimizedMonthlyCost: cleanNumber(item.optimizedMonthlyCost),
      monthlySavings: cleanNumber(item.monthlySavings),
      annualSavings: cleanNumber(item.annualSavings),
      savings: cleanNumber(item.savings),
      recommendations: cleanStringArray(item.recommendations),
      assumptions: cleanStringArray(item.assumptions),
    }))

    if (publicWorkloads.some((item) => !item.currentModel)) {
      return res.status(400).json({ error: 'One or more workloads contain invalid model information.' })
    }

    const publicPayload = {
      title: 'TokenWise LLM Cost Analysis',
      createdAt: new Date().toISOString(),
      workloads: publicWorkloads,
    }

    const sql = neon(databaseUrl)
    const ipHash = hash(
      `${process.env.IP_HASH_SECRET || 'tokenwise'}:${getClientIp(req)}`,
    )

    const rateLimit = await sql`
      SELECT consume_rate_limit(
        ${`save:${ipHash}`},
        5,
        3600
      ) AS allowed
    `

    if (!rateLimit[0]?.allowed) {
      return res.status(429).json({
        error: 'Too many reports saved. Please try again in an hour.',
      })
    }

    const rows = await sql`
      INSERT INTO reports (
        public_payload,
        lead_email,
        company,
        role,
        spend_band
      )
      VALUES (
        ${JSON.stringify(publicPayload)}::jsonb,
        ${email},
        ${company},
        ${role},
        ${spendBand}
      )
      RETURNING public_id
    `

    const publicId = String(rows[0].public_id)

    const host = req.headers['x-forwarded-host'] || req.headers.host
    const forwardedProto = req.headers['x-forwarded-proto']
    const protocol = Array.isArray(forwardedProto)
      ? forwardedProto[0]
      : forwardedProto || 'https'

    const configuredUrl = process.env.PUBLIC_APP_URL
      || (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : host
          ? `${protocol}://${host}`
          : '')

    if (!configuredUrl) {
      return res.status(500).json({
        error: 'The report was saved, but the public URL could not be generated.',
      })
    }

    const publicUrl = `${configuredUrl.replace(/\/$/, '')}/report/${publicId}`

    let emailSent = false

    if (process.env.RESEND_API_KEY && process.env.REPORT_FROM_EMAIL) {
      try {
        const emailResponse = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.REPORT_FROM_EMAIL,
            to: [email],
            subject: 'Your TokenWise cost analysis report',
            html: `
              <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto">
                <h2>Your TokenWise report is ready</h2>
                <p>Your LLM cost analysis has been saved.</p>
                <p><a href="${publicUrl}">View your report</a></p>
                <p>You can also copy this link:</p>
                <p>${publicUrl}</p>
              </div>
            `,
          }),
        })

        emailSent = emailResponse.ok
      } catch {
        emailSent = false
      }
    }

    return res.status(200).json({
      publicId,
      publicUrl,
      emailSent,
    })
  } catch (error) {
    console.error('Save report error:', error)
    return res.status(500).json({ error: 'Unable to save the report right now.' })
  }
}

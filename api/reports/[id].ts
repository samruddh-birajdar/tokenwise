import type { VercelRequest, VercelResponse } from '@vercel/node'
import { neon } from '@neondatabase/serverless'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed.' })
  }

  const id = req.query.id
  const reportId = Array.isArray(id) ? id[0] : id

  if (
    typeof reportId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reportId)
  ) {
    return res.status(400).json({ error: 'Invalid report link.' })
  }

  const databaseUrl = process.env.DATABASE_URL

  if (!databaseUrl) {
    return res.status(500).json({ error: 'Report storage is not configured.' })
  }

  try {
    const sql = neon(databaseUrl)

    const rows = await sql`
      SELECT public_payload, created_at
      FROM reports
      WHERE public_id = ${reportId}::uuid
      LIMIT 1
    `

    if (!rows.length) {
      return res.status(404).json({
        error: 'This report does not exist or is no longer available.',
      })
    }

    const payload = rows[0].public_payload

    const report =
      typeof payload === 'string'
        ? JSON.parse(payload)
        : payload

    return res.status(200).json({
      ...report,
      createdAt: report.createdAt || rows[0].created_at,
    })
  } catch (error) {
    console.error('Get public report error:', error)
    return res.status(500).json({ error: 'Unable to load this report right now.' })
  }
}

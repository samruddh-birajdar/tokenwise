# TokenWise

TokenWise helps teams estimate their current LLM API spend and explore potential savings from model routing, batch processing, prompt caching and committed capacity. It includes a manual workload form, optional AI-assisted workload extraction, a deterministic TypeScript cost engine and shareable report support.

![TokenWise Architecture](./architecture.svg)

## Stack

- React, TypeScript and Vite
- Tailwind CSS and custom CSS
- Recharts
- Vitest
- Supabase PostgreSQL and Edge Functions
- OpenAI API for optional plain-English extraction
- Resend for report email delivery
- Vercel for frontend hosting

## Local development

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` to enable AI intake and report saving. The manual workload form and local cost calculations work without Supabase.

## Verification

```bash
npm run build
npm test
npm run lint
```

## Backend setup

See [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) for the database migration, Edge Function secrets, AI spending cap, rate limiting, report storage and email configuration.

## Pricing and calculation methodology

- [PRICING_SOURCES.md](./PRICING_SOURCES.md)
- [MODEL_TIERS.md](./MODEL_TIERS.md)
- [COST_ENGINE.md](./COST_ENGINE.md)
- [PROMPTS.md](./PROMPTS.md)

## Known limitations

See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md). In particular, dynamic social preview metadata, final pricing audit, live deployment configuration, Lighthouse measurement and the remaining entrepreneurial deliverables are not complete yet.

# Supabase setup

## 1. Create the project and apply the database schema

1. Create a Supabase project.
2. Run `supabase/migrations/202612150001_initial_schema.sql` in the SQL editor or apply it with the Supabase CLI.
3. Keep the service-role key private. It must never be added to a `VITE_` variable or committed.

## 2. Frontend environment

Copy `.env.example` to `.env.local` and set:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

These are the public project URL and anon key. RLS and the Edge Functions protect privileged operations.

## 3. Edge Function secrets

Set these as Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `OPENAI_INTAKE_MODEL`
- `OPENAI_INPUT_USD_PER_MILLION`
- `OPENAI_OUTPUT_USD_PER_MILLION`
- `RESEND_API_KEY`
- `REPORT_FROM_EMAIL`
- `PUBLIC_APP_URL`
- `ALLOWED_ORIGIN`

Token prices must match the configured intake model. The intake function reserves a conservative worst-case request cost (5,000 input and 1,500 output tokens) before calling the LLM. The daily reservation cap is hard-coded to $5. Reservations are not refunded, intentionally favoring a strict cap over maximum availability.

## 4. Deploy functions

Deploy `parse-workload` and `save-report` using the Supabase CLI. Configure the frontend environment variables in Vercel as well.

## 5. Important limitations before production

- Configure `ALLOWED_ORIGIN` to the exact deployed origin; do not leave it as `*` in production.
- Verify the configured LLM token prices and model name against the provider's current pricing page.
- Configure Resend sender-domain verification before expecting email delivery.
- The report page is a client-rendered route. Dynamic server-rendered Open Graph metadata is not included in this build yet, so social preview crawlers may not show report-specific previews.
- Add monitoring and scheduled cleanup for expired rate-limit rows before production scale.

The Supabase function configuration keeps JWT verification enabled. The browser sends the project's anon key as the bearer token; privileged database writes and provider API calls use server-side secrets only.

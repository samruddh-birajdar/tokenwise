create extension if not exists pgcrypto;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  public_id uuid not null unique default gen_random_uuid(),
  public_payload jsonb not null,
  lead_email text not null,
  company text,
  role text,
  spend_band text,
  created_at timestamptz not null default now(),
  constraint reports_payload_size check (octet_length(public_payload::text) <= 50000),
  constraint reports_email_length check (char_length(lead_email) between 5 and 254)
);

create table if not exists public.api_rate_limits (
  key_hash text primary key,
  window_started_at timestamptz not null,
  request_count integer not null default 0
);

alter table public.reports enable row level security;
alter table public.api_rate_limits enable row level security;
revoke all on public.reports from anon, authenticated;
revoke all on public.api_rate_limits from anon, authenticated;
grant all on public.reports to service_role;
grant all on public.api_rate_limits to service_role;

-- Only the sanitized public payload is returned; lead fields are never exposed.
create or replace function public.get_public_report(report_key uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public_payload
  from public.reports
  where public_id = report_key
  limit 1;
$$;
revoke all on function public.get_public_report(uuid) from public;
grant execute on function public.get_public_report(uuid) to anon, authenticated;

-- Atomic fixed-window rate limiter, invoked only by Edge Functions using service_role.
create or replace function public.consume_rate_limit(p_key_hash text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_row public.api_rate_limits%rowtype;
begin
  insert into public.api_rate_limits(key_hash, window_started_at, request_count)
  values (p_key_hash, now(), 1)
  on conflict (key_hash) do nothing;

  select * into current_row from public.api_rate_limits where key_hash = p_key_hash for update;
  if current_row.window_started_at < now() - make_interval(secs => p_window_seconds) then
    update public.api_rate_limits set window_started_at = now(), request_count = 1 where key_hash = p_key_hash;
    return true;
  end if;
  if current_row.request_count >= p_limit then return false; end if;
  update public.api_rate_limits set request_count = request_count + 1 where key_hash = p_key_hash;
  return true;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

create table if not exists public.llm_daily_budget (
  usage_date date primary key default current_date,
  reserved_usd numeric(12, 6) not null default 0
);
alter table public.llm_daily_budget enable row level security;
revoke all on public.llm_daily_budget from anon, authenticated;
grant all on public.llm_daily_budget to service_role;

-- Reserve a conservative maximum cost before each LLM call. Reservations are
-- intentionally not refunded, so the cap cannot be exceeded due to races.
create or replace function public.reserve_llm_budget(p_reserve_usd numeric, p_daily_cap_usd numeric default 5.00)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_reserved numeric(12, 6);
begin
  if p_reserve_usd <= 0 or p_daily_cap_usd <= 0 or p_reserve_usd > p_daily_cap_usd then return false; end if;
  insert into public.llm_daily_budget(usage_date, reserved_usd)
  values (current_date, 0)
  on conflict (usage_date) do nothing;
  select reserved_usd into current_reserved from public.llm_daily_budget where usage_date = current_date for update;
  if current_reserved + p_reserve_usd > p_daily_cap_usd then return false; end if;
  update public.llm_daily_budget set reserved_usd = reserved_usd + p_reserve_usd where usage_date = current_date;
  return true;
end;
$$;
revoke all on function public.reserve_llm_budget(numeric, numeric) from public, anon, authenticated;
grant execute on function public.reserve_llm_budget(numeric, numeric) to service_role;

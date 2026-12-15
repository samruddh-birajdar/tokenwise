CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Stores reports and private lead information separately
CREATE TABLE IF NOT EXISTS reports (
    public_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    public_payload JSONB NOT NULL,
    lead_email VARCHAR(254) NOT NULL,
    company VARCHAR(120),
    role VARCHAR(120),
    spend_band VARCHAR(80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS reports_created_at_idx
ON reports (created_at DESC);

-- Tracks request limits by hashed IP address
CREATE TABLE IF NOT EXISTS rate_limits (
    key_hash TEXT PRIMARY KEY,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    request_count INTEGER NOT NULL DEFAULT 0
);

-- Tracks daily AI spending reservations
CREATE TABLE IF NOT EXISTS daily_ai_budget (
    budget_date DATE PRIMARY KEY,
    reserved_usd NUMERIC(12, 6) NOT NULL DEFAULT 0
);

-- Atomically checks and consumes a rate-limit request
CREATE OR REPLACE FUNCTION consume_rate_limit(
    p_key_hash TEXT,
    p_limit INTEGER,
    p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
    v_count INTEGER;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF p_limit < 1 OR p_window_seconds < 1 THEN
        RETURN FALSE;
    END IF;

    INSERT INTO rate_limits (
        key_hash, window_started_at, request_count
    )
    VALUES (p_key_hash, v_now, 1)
    ON CONFLICT (key_hash)
    DO UPDATE SET
        window_started_at = CASE
            WHEN rate_limits.window_started_at
                 + make_interval(secs => p_window_seconds) <= v_now
            THEN v_now
            ELSE rate_limits.window_started_at
        END,
        request_count = CASE
            WHEN rate_limits.window_started_at
                 + make_interval(secs => p_window_seconds) <= v_now
            THEN 1
            ELSE rate_limits.request_count + 1
        END
    RETURNING request_count INTO v_count;

    RETURN v_count <= p_limit;
END;
$$;

-- Reserves AI processing budget without exceeding the daily cap
CREATE OR REPLACE FUNCTION reserve_llm_budget(
    p_reserve_usd NUMERIC,
    p_daily_cap_usd NUMERIC
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
DECLARE
    v_reserved NUMERIC;
BEGIN
    IF p_reserve_usd < 0 OR p_daily_cap_usd <= 0 THEN
        RETURN FALSE;
    END IF;

    INSERT INTO daily_ai_budget (budget_date, reserved_usd)
    VALUES ((NOW() AT TIME ZONE 'UTC')::DATE, p_reserve_usd)
    ON CONFLICT (budget_date)
    DO UPDATE SET
        reserved_usd = daily_ai_budget.reserved_usd
                       + EXCLUDED.reserved_usd
    WHERE daily_ai_budget.reserved_usd
          + EXCLUDED.reserved_usd <= p_daily_cap_usd
    RETURNING reserved_usd INTO v_reserved;

    RETURN FOUND;
END;
$$;

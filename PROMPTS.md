# AI Intake Prompts

## Workload extraction

The `parse-workload` Supabase Edge Function sends the following instruction to the configured LLM. The active model catalogue is supplied at runtime from `src/data/models.ts`.

> Extract one to ten LLM workloads from the user's description. Return JSON only with a `workloads` array. Each item must contain `provider`, `model`, `monthlyRequests`, `avgInputTokens`, `avgOutputTokens`, `taskType`, `qualityRequirement`, `repeatedPrefixPercent`, `batchEligiblePercent`, and `inferredFields`. Use only provider and model IDs from the supplied catalogue. Never invent an ID. Unknown numeric values must be null. Mark every guessed/defaulted field in `inferredFields`. If quality is unclear, use balanced and mark it inferred. Do not invent volumes.

## Validation and fallback

- The Edge Function checks the response shape and validates provider/model IDs against the supplied catalogue.
- Numeric values must be finite and non-negative; percentage values must be between 0 and 100.
- The frontend shows extracted values and inferred fields for review before importing them.
- Empty/invalid values remain blank and must be completed in the manual form.
- On timeout, provider error, invalid JSON, missing configuration, rate limit, or budget exhaustion, the manual form remains available.
- The LLM never calculates prices, savings, or model recommendations.

# Cost engine methodology

TokenWise uses deterministic TypeScript calculations. The language model is not used to calculate prices or savings.

## Calculation order

1. Calculate the baseline using the selected model's standard input and output rates.
2. If a cheaper model is eligible for the selected quality tier, model an illustrative 80/20 routing split: 80% to the cheaper model and 20% retained on the selected model.
3. Apply batch pricing only to the workload share marked as able to wait 24 hours.
4. Apply prompt caching only to synchronous requests. Batch-eligible requests are excluded from this population, preventing the same request from receiving both batch and caching savings.
5. Apply the illustrative Meterline 20% committed-capacity discount once to the remaining spend.

Each saving is capped by the spend remaining at that stage. The final optimized cost is therefore never negative, and recorded savings reconcile to baseline minus optimized cost.

## Limitations

- The 80/20 routing split is an assumption, not an automatically deployed routing policy. Actual routing should be validated against task-specific quality and latency requirements.
- The model catalogue's quality tiers are coarse labels. A production recommendation should be backed by current benchmark results and workload-specific evaluation.
- Cache savings are estimates. The calculator uses the cheapest listed cache-write option and approximates one write per TTL window. Real savings depend on prompt-prefix reuse, cache hit rate, provider cache semantics, and request timing.
- Batch savings assume the declared eligible share can actually use the provider's batch product and its listed pricing.
- The Meterline discount is illustrative and is not a quote or guaranteed commercial offer.
- Pricing can change. Each catalogue entry should be checked against its official source before a real purchasing decision.

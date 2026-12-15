# Model Quality Tiers

## Purpose

TokenWise groups models into three broad quality tiers.
These tiers help the cost optimizer shortlist models for a workload.

They are estimates for recommendation purposes, not guarantees
that two models will produce identical results.

## Tier definitions

### Basic
Suitable for simpler tasks such as:
- Classification
- Information extraction
- Simple question answering
- Short summaries

### Balanced
Suitable for tasks requiring stronger reasoning and reliability:
- Customer support responses
- Longer summaries
- Multi-step instructions
- General business workflows

### Advanced
Suitable for demanding tasks:
- Complex reasoning
- Difficult coding tasks
- Detailed analysis
- High-stakes workflows requiring stronger evaluation

## Recommendation rules

- Basic workloads may consider small, mid-tier, and flagship models.
- Balanced workloads may consider mid-tier and flagship models.
- Advanced workloads may consider flagship models.

## Important limitations

A model's tier is a preliminary classification, not a verified
benchmark result.

Model suitability depends on the actual task, prompt, expected
accuracy, and evaluation criteria.

Before production use, recommendations should be validated
using representative workload tests and published benchmarks.

TokenWise must not claim that a cheaper model provides equivalent
quality without supporting evaluation evidence.

## Future improvement

Future versions should include:
- Published benchmark references for each model.
- Task-specific model evaluations.
- User feedback on recommendation quality.
- Regular reviews when providers release new models.
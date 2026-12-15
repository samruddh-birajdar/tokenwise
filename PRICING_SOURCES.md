# Pricing Sources

Last reviewed: 2026-12-15

All model prices are stored in USD per one million tokens.
The application will convert calculated costs into INR for display.

## Official pricing sources

| Provider | Official pricing URL |
|---|---|
| OpenAI | https://developers.openai.com/api/docs/pricing |
| Anthropic | https://platform.claude.com/docs/en/about-claude/pricing |
| Google Gemini | https://cloud.google.com/model-garden/pricing |
| Mistral | https://docs.mistral.ai/inference/pricing |
| DeepSeek | https://api-docs.deepseek.com/quick_start/pricing/ |
| Groq | https://console.groq.com/docs/models |

## Pricing rules

- Prices are stored in USD per million tokens.
- Input and output tokens are priced separately.
- Cached input uses a separate price where supported.
- Cache writes are recorded separately where supported.
- Batch pricing is applied only to eligible requests.
- Peak and off-peak pricing is applied only where documented.
- Missing prices must never be treated as zero.
- Hosted models use the hosting provider's prices, not automatically the developer's prices.

## Important limitations

Some providers do not publish prices for every hosted model.

DeepSeek currently documents two API model IDs.
We will not invent a third model to satisfy the assignment's
three-model-per-provider requirement.

All prices must be checked against official documentation
before being used in cost calculations.
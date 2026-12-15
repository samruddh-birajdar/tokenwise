export type ModelTier = 'flagship' | 'mid' | 'small'

export type CacheWritePrice = {
  ttlMinutes: number
  priceUsd: number
}

export type PricingSchedule = {
  inputPriceUsd: number | null
  outputPriceUsd: number | null
  cachedInputPriceUsd?: number | null
  cacheWriteOptions?: CacheWritePrice[]
}

export type Model = {
  id: string
  name: string
  apiModelId: string
  tier: ModelTier
  developer: string
  hostedBy: string
  pricing: {
    standard: PricingSchedule
    batch?: PricingSchedule
    peak?: PricingSchedule
    offPeak?: PricingSchedule
  }
  pricingSource: string
  pricingNotes?: string
  lastVerified: string
  active: boolean
}

export type Provider = {
  id: string
  name: string
  models: Model[]
}

const verifiedDate = '2026-12-15'

export const providers: Provider[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    models: [
      {
        id: 'gpt-6-3-astra',
        name: 'GPT-6.3 Astra',
        apiModelId: 'gpt-6.3-astra',
        tier: 'flagship',
        developer: 'OpenAI',
        hostedBy: 'OpenAI',
        pricing: {
          standard: {
            inputPriceUsd: 8,
            outputPriceUsd: 40,
            cachedInputPriceUsd: 0.4,
            cacheWriteOptions: [
              { ttlMinutes: 30, priceUsd: 10 },
              { ttlMinutes: 720, priceUsd: 20 },
            ],
          },
          batch: {
            inputPriceUsd: 4,
            outputPriceUsd: 20,
            cachedInputPriceUsd: 0.2,
          },
        },
        pricingSource: 'https://developers.openai.com/api/docs/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gpt-6-2-sol',
        name: 'GPT-6.2 Sol',
        apiModelId: 'gpt-6.2-sol',
        tier: 'mid',
        developer: 'OpenAI',
        hostedBy: 'OpenAI',
        pricing: {
          standard: {
            inputPriceUsd: 2,
            outputPriceUsd: 10,
            cachedInputPriceUsd: 0.1,
            cacheWriteOptions: [
              { ttlMinutes: 30, priceUsd: 2.5 },
              { ttlMinutes: 720, priceUsd: 5 },
            ],
          },
          batch: {
            inputPriceUsd: 1,
            outputPriceUsd: 5,
            cachedInputPriceUsd: 0.05,
          },
        },
        pricingSource: 'https://developers.openai.com/api/docs/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gpt-6-1-terra',
        name: 'GPT-6.1 Terra',
        apiModelId: 'gpt-6.1-terra',
        tier: 'mid',
        developer: 'OpenAI',
        hostedBy: 'OpenAI',
        pricing: {
          standard: {
            inputPriceUsd: 1,
            outputPriceUsd: 5,
            cachedInputPriceUsd: 0.05,
            cacheWriteOptions: [
              { ttlMinutes: 30, priceUsd: 1.25 },
              { ttlMinutes: 720, priceUsd: 2.5 },
            ],
          },
          batch: {
            inputPriceUsd: 0.5,
            outputPriceUsd: 2.5,
            cachedInputPriceUsd: 0.025,
          },
        },
        pricingSource: 'https://developers.openai.com/api/docs/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gpt-6-luna',
        name: 'GPT-6 Luna',
        apiModelId: 'gpt-6-luna',
        tier: 'small',
        developer: 'OpenAI',
        hostedBy: 'OpenAI',
        pricing: {
          standard: {
            inputPriceUsd: 0.1,
            outputPriceUsd: 0.5,
            cachedInputPriceUsd: 0.01,
            cacheWriteOptions: [
              { ttlMinutes: 30, priceUsd: 0.125 },
              { ttlMinutes: 720, priceUsd: 0.25 },
            ],
          },
          batch: {
            inputPriceUsd: 0.05,
            outputPriceUsd: 0.25,
            cachedInputPriceUsd: 0.005,
          },
        },
        pricingSource: 'https://developers.openai.com/api/docs/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },

  {
    id: 'anthropic',
    name: 'Anthropic',
    models: [
      {
        id: 'claude-fable-5-2',
        name: 'Claude Fable 5.2',
        apiModelId: 'claude-fable-5-2',
        tier: 'flagship',
        developer: 'Anthropic',
        hostedBy: 'Anthropic',
        pricing: {
          standard: {
            inputPriceUsd: 8,
            outputPriceUsd: 40,
            cachedInputPriceUsd: 0.2,
            cacheWriteOptions: [
              { ttlMinutes: 5, priceUsd: 10 },
              { ttlMinutes: 60, priceUsd: 16 },
            ],
          },
          batch: {
            inputPriceUsd: 4,
            outputPriceUsd: 20,
          },
        },
        pricingSource: 'https://platform.claude.com/docs/en/about-claude/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'claude-opus-5-5',
        name: 'Claude Opus 5.5',
        apiModelId: 'claude-opus-5-5',
        tier: 'flagship',
        developer: 'Anthropic',
        hostedBy: 'Anthropic',
        pricing: {
          standard: {
            inputPriceUsd: 4,
            outputPriceUsd: 20,
            cachedInputPriceUsd: 0.2,
            cacheWriteOptions: [
              { ttlMinutes: 5, priceUsd: 5 },
              { ttlMinutes: 60, priceUsd: 8 },
            ],
          },
          batch: {
            inputPriceUsd: 2,
            outputPriceUsd: 10,
          },
        },
        pricingSource: 'https://platform.claude.com/docs/en/about-claude/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'claude-sonnet-5-5',
        name: 'Claude Sonnet 5.5',
        apiModelId: 'claude-sonnet-5-5',
        tier: 'mid',
        developer: 'Anthropic',
        hostedBy: 'Anthropic',
        pricing: {
          standard: {
            inputPriceUsd: 2,
            outputPriceUsd: 10,
            cachedInputPriceUsd: 0.1,
            cacheWriteOptions: [
              { ttlMinutes: 5, priceUsd: 2.5 },
              { ttlMinutes: 60, priceUsd: 4 },
            ],
          },
          batch: {
            inputPriceUsd: 1,
            outputPriceUsd: 5,
          },
        },
        pricingSource: 'https://platform.claude.com/docs/en/about-claude/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'claude-haiku-5-5',
        name: 'Claude Haiku 5.5',
        apiModelId: 'claude-haiku-5-5',
        tier: 'small',
        developer: 'Anthropic',
        hostedBy: 'Anthropic',
        pricing: {
          standard: {
            inputPriceUsd: 0.1,
            outputPriceUsd: 0.5,
            cachedInputPriceUsd: 0.01,
            cacheWriteOptions: [
              { ttlMinutes: 5, priceUsd: 0.125 },
              { ttlMinutes: 60, priceUsd: 0.2 },
            ],
          },
          batch: {
            inputPriceUsd: 0.05,
            outputPriceUsd: 0.25,
          },
        },
        pricingSource: 'https://platform.claude.com/docs/en/about-claude/pricing',
        pricingNotes: 'Rates shown for prompts up to 100,000 tokens.',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },

  {
    id: 'google',
    name: 'Google Gemini',
    models: [
      {
        id: 'gemini-4-neon',
        name: 'Gemini 4 Neon',
        apiModelId: 'gemini-4-neon',
        tier: 'flagship',
        developer: 'Google',
        hostedBy: 'Google Cloud Vertex AI',
        pricing: {
          standard: {
            inputPriceUsd: 3,
            outputPriceUsd: 15,
            cachedInputPriceUsd: 0.15,
          },
        },
        pricingSource: 'https://cloud.google.com/model-garden/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gemini-4-hydrogen',
        name: 'Gemini 4 Hydrogen',
        apiModelId: 'gemini-4-hydrogen',
        tier: 'mid',
        developer: 'Google',
        hostedBy: 'Google Cloud Vertex AI',
        pricing: {
          standard: {
            inputPriceUsd: 1.5,
            outputPriceUsd: 7.5,
            cachedInputPriceUsd: 0.075,
          },
        },
        pricingSource: 'https://cloud.google.com/model-garden/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gemini-4-carbon',
        name: 'Gemini 4 Carbon',
        apiModelId: 'gemini-4-carbon',
        tier: 'small',
        developer: 'Google',
        hostedBy: 'Google Cloud Vertex AI',
        pricing: {
          standard: {
            inputPriceUsd: 4,
            outputPriceUsd: 20,
            cachedInputPriceUsd: 0.2,
          },
        },
        pricingSource: 'https://cloud.google.com/model-garden/pricing',
        pricingNotes: 'The tier label is provisional; it does not imply benchmark superiority.',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },

  {
    id: 'mistral',
    name: 'Mistral',
    models: [
      {
        id: 'mistral-large-4',
        name: 'Mistral Large 4',
        apiModelId: 'mistral-large-4',
        tier: 'flagship',
        developer: 'Mistral AI',
        hostedBy: 'Mistral AI',
        pricing: {
          standard: {
            inputPriceUsd: 0.7,
            outputPriceUsd: 2.1,
            cachedInputPriceUsd: 0.07,
          },
        },
        pricingSource: 'https://docs.mistral.ai/inference/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'mistral-small-4',
        name: 'Mistral Small 4',
        apiModelId: 'mistral-small-4',
        tier: 'mid',
        developer: 'Mistral AI',
        hostedBy: 'Mistral AI',
        pricing: {
          standard: {
            inputPriceUsd: 0.15,
            outputPriceUsd: 0.6,
          },
        },
        pricingSource: 'https://docs.mistral.ai/inference/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'ministral-3-3b',
        name: 'Ministral 3 3B',
        apiModelId: 'ministral-3-3b',
        tier: 'small',
        developer: 'Mistral AI',
        hostedBy: 'Mistral AI',
        pricing: {
          standard: {
            inputPriceUsd: 0.1,
            outputPriceUsd: 0.1,
          },
        },
        pricingSource: 'https://docs.mistral.ai/inference/pricing',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },

  {
    id: 'deepseek',
    name: 'DeepSeek',
    models: [
      {
        id: 'deepseek-v4-pro',
        name: 'DeepSeek V4 Pro',
        apiModelId: 'deepseek-v4-pro',
        tier: 'flagship',
        developer: 'DeepSeek',
        hostedBy: 'DeepSeek',
        pricing: {
          standard: {
            inputPriceUsd: 1.32,
            outputPriceUsd: 3.96,
            cachedInputPriceUsd: 0.044,
          },
          peak: {
            inputPriceUsd: 1.32,
            outputPriceUsd: 3.96,
            cachedInputPriceUsd: 0.044,
          },
          offPeak: {
            inputPriceUsd: 0.66,
            outputPriceUsd: 1.98,
            cachedInputPriceUsd: 0.022,
          },
        },
        pricingSource: 'https://api-docs.deepseek.com/quick_start/pricing/',
        pricingNotes: 'Only two official API model IDs are currently listed.',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'deepseek-flash',
        name: 'DeepSeek V4.1 Flash',
        apiModelId: 'deepseek-flash',
        tier: 'small',
        developer: 'DeepSeek',
        hostedBy: 'DeepSeek',
        pricing: {
          standard: {
            inputPriceUsd: 0.3,
            outputPriceUsd: 1.2,
            cachedInputPriceUsd: 0.006,
          },
          peak: {
            inputPriceUsd: 0.3,
            outputPriceUsd: 1.2,
            cachedInputPriceUsd: 0.006,
          },
          offPeak: {
            inputPriceUsd: 0.15,
            outputPriceUsd: 0.6,
            cachedInputPriceUsd: 0.003,
          },
        },
        pricingSource: 'https://api-docs.deepseek.com/quick_start/pricing/',
        pricingNotes: 'Off-peak rates are half of peak rates.',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },

  {
    id: 'groq',
    name: 'Groq',
    models: [
      {
        id: 'gpt-oss-120b-groq',
        name: 'GPT-OSS 120B',
        apiModelId: 'openai/gpt-oss-120b',
        tier: 'flagship',
        developer: 'OpenAI',
        hostedBy: 'Groq',
        pricing: {
          standard: {
            inputPriceUsd: 0.33,
            outputPriceUsd: 0.71,
          },
        },
        pricingSource: 'https://console.groq.com/docs/models',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'gpt-oss-20b-groq',
        name: 'GPT-OSS 20B',
        apiModelId: 'openai/gpt-oss-20b',
        tier: 'mid',
        developer: 'OpenAI',
        hostedBy: 'Groq',
        pricing: {
          standard: {
            inputPriceUsd: 0.17,
            outputPriceUsd: 0.36,
          },
        },
        pricingSource: 'https://console.groq.com/docs/models',
        lastVerified: verifiedDate,
        active: true,
      },
      {
        id: 'llama-3-1-8b-groq',
        name: 'Llama 3.1 8B Instant',
        apiModelId: 'llama-3.1-8b-instant',
        tier: 'small',
        developer: 'Meta',
        hostedBy: 'Groq',
        pricing: {
          standard: {
            inputPriceUsd: null,
            outputPriceUsd: null,
          },
        },
        pricingSource: 'https://console.groq.com/docs/models',
        pricingNotes: 'Production model; numeric price requires contacting sales.',
        lastVerified: verifiedDate,
        active: true,
      },
    ],
  },
]
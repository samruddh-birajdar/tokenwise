import { providers } from '../data/models'
import {
  MAX_MONTHLY_REQUESTS,
  MAX_TOKENS_PER_REQUEST,
} from './workloadValidation'

export type AIWorkloadLine = {
  provider: string
  model: string
  monthlyRequests: number | null
  avgInputTokens: number | null
  avgOutputTokens: number | null
  taskType: string
  qualityRequirement: 'basic' | 'balanced' | 'advanced'
  repeatedPrefixPercent: number | null
  batchEligiblePercent: number | null
  inferredFields: string[]
}

const taskTypes = [
  'customer-support',
  'code-generation',
  'data-extraction',
  'content-generation',
  'reasoning',
  'other',
]
const qualities = ['basic', 'balanced', 'advanced']
const inferredFieldNames = new Set([
  'provider',
  'model',
  'monthlyRequests',
  'avgInputTokens',
  'avgOutputTokens',
  'taskType',
  'qualityRequirement',
  'repeatedPrefixPercent',
  'batchEligiblePercent',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionalInteger(
  value: unknown,
  maximum: number,
  minimum: number,
): value is number | null | undefined {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= minimum &&
      value <= maximum)
  )
}

function optionalPercent(value: unknown): value is number | null | undefined {
  return (
    value === null ||
    value === undefined ||
    (typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 100)
  )
}

export function getGroqCompletionContent(value: unknown): string | null {
  if (!isRecord(value) || !Array.isArray(value.choices)) return null

  const choice = value.choices[0]
  if (!isRecord(choice) || !isRecord(choice.message)) return null
  const content = choice.message.content

  return typeof content === 'string' && content.trim() !== '' ? content : null
}

export function parseAIIntakeResponseBody(body: string): {
  payload: unknown
  validJson: boolean
} {
  try {
    return { payload: JSON.parse(body) as unknown, validJson: true }
  } catch {
    return { payload: null, validJson: false }
  }
}

export function validateAIWorkloads(value: unknown): {
  workloads: AIWorkloadLine[]
  error?: string
} {
  if (!isRecord(value) || !Array.isArray(value.workloads)) {
    return { workloads: [], error: 'The AI response is missing a workloads array.' }
  }
  if (value.workloads.length < 1 || value.workloads.length > 10) {
    return { workloads: [], error: 'The AI must return between one and ten workloads.' }
  }

  const normalized: AIWorkloadLine[] = []
  for (const raw of value.workloads) {
    if (!isRecord(raw)) {
      return { workloads: [], error: 'An AI workload item is not an object.' }
    }

    const providerId =
      raw.provider === undefined || raw.provider === null
        ? ''
        : typeof raw.provider === 'string'
          ? raw.provider
          : null
    const modelId =
      raw.model === undefined || raw.model === null
        ? ''
        : typeof raw.model === 'string'
          ? raw.model
          : null

    if (providerId === null || modelId === null) {
      return { workloads: [], error: 'The AI returned invalid provider or model IDs.' }
    }

    const provider = providers.find((item) => item.id === providerId)
    if (providerId && !provider) {
      return { workloads: [], error: 'The AI returned an unknown provider.' }
    }

    const model = provider?.models.find((item) => item.id === modelId)
    if (modelId && !model) {
      return { workloads: [], error: 'The AI returned a model that is not in the active catalogue.' }
    }
    if (model && !model.active) {
      return { workloads: [], error: 'The AI returned a model that is not in the active catalogue.' }
    }

    if (
      !optionalInteger(raw.monthlyRequests, MAX_MONTHLY_REQUESTS, 1) ||
      !optionalInteger(raw.avgInputTokens, MAX_TOKENS_PER_REQUEST, 0) ||
      !optionalInteger(raw.avgOutputTokens, MAX_TOKENS_PER_REQUEST, 0)
    ) {
      return { workloads: [], error: 'The AI returned numeric values outside safe limits.' }
    }
    if (
      !optionalPercent(raw.repeatedPrefixPercent) ||
      !optionalPercent(raw.batchEligiblePercent)
    ) {
      return { workloads: [], error: 'The AI returned a percentage outside 0–100.' }
    }
    if (typeof raw.taskType !== 'string' || !taskTypes.includes(raw.taskType)) {
      return { workloads: [], error: 'The AI returned an unsupported task type.' }
    }
    if (
      typeof raw.qualityRequirement !== 'string' ||
      !qualities.includes(raw.qualityRequirement)
    ) {
      return { workloads: [], error: 'The AI returned an unsupported quality tier.' }
    }
    if (
      !Array.isArray(raw.inferredFields) ||
      !raw.inferredFields.every(
        (field) => typeof field === 'string' && inferredFieldNames.has(field),
      ) ||
      new Set(raw.inferredFields).size !== raw.inferredFields.length
    ) {
      return { workloads: [], error: 'The AI returned invalid inferred-field metadata.' }
    }

    normalized.push({
      provider: providerId,
      model: model?.active ? modelId : '',
      monthlyRequests: raw.monthlyRequests ?? null,
      avgInputTokens: raw.avgInputTokens ?? null,
      avgOutputTokens: raw.avgOutputTokens ?? null,
      taskType: raw.taskType,
      qualityRequirement: raw.qualityRequirement as AIWorkloadLine['qualityRequirement'],
      repeatedPrefixPercent: raw.repeatedPrefixPercent ?? null,
      batchEligiblePercent: raw.batchEligiblePercent ?? null,
      inferredFields: raw.inferredFields as string[],
    })
  }

  return { workloads: normalized }
}

import { providers } from '../data/models'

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

const taskTypes = ['customer-support', 'code-generation', 'data-extraction', 'content-generation', 'reasoning', 'other']
const qualities = ['basic', 'balanced', 'advanced']
const optionalInteger = (value: unknown) => value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
const optionalPercent = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100)

export function validateAIWorkloads(value: unknown): { workloads: AIWorkloadLine[]; error?: string } {
  if (!value || typeof value !== 'object' || !('workloads' in value) || !Array.isArray(value.workloads)) {
    return { workloads: [], error: 'The AI response is missing a workloads array.' }
  }
  if (value.workloads.length < 1 || value.workloads.length > 10) {
    return { workloads: [], error: 'The AI must return between one and ten workloads.' }
  }

  const normalized: AIWorkloadLine[] = []
  for (const raw of value.workloads) {
    if (!raw || typeof raw !== 'object') return { workloads: [], error: 'An AI workload item is not an object.' }
    const line = raw as Record<string, unknown>
    const providerId = typeof line.provider === 'string' ? line.provider : ''
    const modelId = typeof line.model === 'string' ? line.model : ''
    const provider = providers.find((item) => item.id === providerId)
    const modelValid = provider?.models.some((item) => item.id === modelId && item.active) ?? false
    if (providerId && !provider) return { workloads: [], error: 'The AI returned an unknown provider.' }
    if (modelId && !modelValid) return { workloads: [], error: 'The AI returned a model that is not in the active catalogue.' }
    if (!optionalInteger(line.monthlyRequests) || (typeof line.monthlyRequests === 'number' && line.monthlyRequests < 1)) return { workloads: [], error: 'The AI returned an invalid monthly request count.' }
    if (!optionalInteger(line.avgInputTokens) || !optionalInteger(line.avgOutputTokens)) return { workloads: [], error: 'The AI returned invalid token counts.' }
    if (!optionalPercent(line.repeatedPrefixPercent) || !optionalPercent(line.batchEligiblePercent)) return { workloads: [], error: 'The AI returned a percentage outside 0–100.' }
    if (typeof line.taskType !== 'string' || !taskTypes.includes(line.taskType)) return { workloads: [], error: 'The AI returned an unsupported task type.' }
    if (typeof line.qualityRequirement !== 'string' || !qualities.includes(line.qualityRequirement)) return { workloads: [], error: 'The AI returned an unsupported quality tier.' }
    if (line.inferredFields !== undefined && (!Array.isArray(line.inferredFields) || !line.inferredFields.every((field) => typeof field === 'string'))) return { workloads: [], error: 'The AI returned invalid inferred-field metadata.' }

    normalized.push({
      provider: providerId,
      model: modelValid ? modelId : '',
      monthlyRequests: line.monthlyRequests as number | null,
      avgInputTokens: line.avgInputTokens as number | null,
      avgOutputTokens: line.avgOutputTokens as number | null,
      taskType: line.taskType,
      qualityRequirement: line.qualityRequirement as AIWorkloadLine['qualityRequirement'],
      repeatedPrefixPercent: line.repeatedPrefixPercent as number | null,
      batchEligiblePercent: line.batchEligiblePercent as number | null,
      inferredFields: (line.inferredFields as string[] | undefined) ?? [],
    })
  }
  return { workloads: normalized }
}

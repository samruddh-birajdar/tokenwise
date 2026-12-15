export type QualityRequirement = 'basic' | 'balanced' | 'advanced'

export type Workload = {
  id: string
  provider: string
  model: string
  monthlyRequests: string
  avgInputTokens: string
  avgOutputTokens: string
  taskType: string
  qualityRequirement: QualityRequirement
  repeatedPrefixPercent: string
  batchEligiblePercent: string
}

export type ValidatedWorkload = {
  id: string
  provider: string
  model: string
  monthlyRequests: number
  avgInputTokens: number
  avgOutputTokens: number
  taskType: string
  qualityRequirement: QualityRequirement
  repeatedPrefixPercent: number
  batchEligiblePercent: number
}

export function createWorkload(): Workload {
  return {
    id: crypto.randomUUID(),
    provider: '',
    model: '',
    monthlyRequests: '',
    avgInputTokens: '',
    avgOutputTokens: '',
    taskType: '',
    qualityRequirement: 'balanced',
    repeatedPrefixPercent: '',
    batchEligiblePercent: '',
  }
}
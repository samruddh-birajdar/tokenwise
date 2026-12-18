import type { Workload, ValidatedWorkload } from '../types/workload'
import { providers } from '../data/models'

export type WorkloadError = {
  workloadId: string
  messages: string[]
}

export const MAX_MONTHLY_REQUESTS = 1_000_000_000
export const MAX_TOKENS_PER_REQUEST = 1_000_000

export function validateWorkloads(workloads: Workload[]) {
  const errors: WorkloadError[] = []
  const validated: ValidatedWorkload[] = []

  for (const workload of workloads) {
    const messages: string[] = []

    const provider = providers.find(
      (item) => item.id === workload.provider
    )

    const model = provider?.models.find(
      (item) => item.id === workload.model
    )

    if (!provider) {
      messages.push('Select a valid AI provider.')
    }

    if (!model) {
      messages.push('Select a valid model.')
    }
    else if (!model.active) {
      messages.push('The selected model is currently unavailable.')
    }

    const requests = Number(workload.monthlyRequests)
    const inputTokens = Number(workload.avgInputTokens)
    const outputTokens = Number(workload.avgOutputTokens)
    const cache = Number(workload.repeatedPrefixPercent)
    const batch = Number(workload.batchEligiblePercent)

    if (
      workload.monthlyRequests.trim() === '' ||
      !Number.isSafeInteger(requests) ||
      requests <= 0 ||
      requests > MAX_MONTHLY_REQUESTS
    ) {
      messages.push(
        `Monthly requests must be a positive whole number no greater than ${MAX_MONTHLY_REQUESTS.toLocaleString()}.`,
      )
    }

    if (
      workload.avgInputTokens.trim() === '' ||
      !Number.isSafeInteger(inputTokens) ||
      inputTokens < 0 ||
      inputTokens > MAX_TOKENS_PER_REQUEST
    ) {
      messages.push(
        `Average input tokens must be between 0 and ${MAX_TOKENS_PER_REQUEST.toLocaleString()}.`,
      )
    }

    if (
      workload.avgOutputTokens.trim() === '' ||
      !Number.isSafeInteger(outputTokens) ||
      outputTokens < 0 ||
      outputTokens > MAX_TOKENS_PER_REQUEST
    ) {
      messages.push(
        `Average output tokens must be between 0 and ${MAX_TOKENS_PER_REQUEST.toLocaleString()}.`,
      )
    }

    if (!workload.taskType) {
      messages.push('Select a task type.')
    }

    if (!['basic', 'balanced', 'advanced'].includes(
      workload.qualityRequirement
    )) {
      messages.push('Select a valid quality requirement.')
    }

    if (
      workload.repeatedPrefixPercent.trim() === '' ||
      !Number.isFinite(cache) ||
      cache < 0 ||
      cache > 100
    ) {
      messages.push('Repeated prompt prefix must be between 0 and 100%.')
    }

    if (
      workload.batchEligiblePercent.trim() === '' ||
      !Number.isFinite(batch) ||
      batch < 0 ||
      batch > 100
    ) {
      messages.push('Batch-eligible requests must be between 0 and 100%.')
    }

    if (messages.length > 0) {
      errors.push({
        workloadId: workload.id,
        messages,
      })

      continue
    }

    validated.push({
      id: workload.id,
      provider: workload.provider,
      model: workload.model,
      monthlyRequests: requests,
      avgInputTokens: inputTokens,
      avgOutputTokens: outputTokens,
      taskType: workload.taskType,
      qualityRequirement: workload.qualityRequirement,
      repeatedPrefixPercent: cache,
      batchEligiblePercent: batch,
    })
  }

  return { errors, validated }
}
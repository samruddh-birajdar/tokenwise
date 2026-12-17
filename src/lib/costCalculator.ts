import { providers, type Model, type ModelTier, type PricingSchedule } from '../data/models'
import type { ValidatedWorkload } from '../types/workload'

const TOKENS_PER_MILLION = 1_000_000
const ROUTING_SHARE = 0.8
const METERLINE_DISCOUNT = 0.2
const MINUTES_PER_MONTH = 30 * 24 * 60

type ModelAllocation = { model: Model; requests: number }

export type ModelCost = {
  provider: string
  modelId: string
  modelName: string
  tier: ModelTier
  monthlyInputCost: number
  monthlyOutputCost: number
  monthlyTotal: number
}

export type SavingsBreakdown = {
  modelRouting: number
  batch: number
  caching: number
  meterline: number
}

export type WorkloadCostResult = {
  workloadId: string
  currentModel: ModelCost | null
  recommendations: ModelCost[]
  baselineMonthlyCost: number
  optimizedMonthlyCost: number
  monthlySavings: number
  annualSavings: number
  savings: SavingsBreakdown
  assumptions: string[]
  error?: string
}

function eligibleTiers(quality: ValidatedWorkload['qualityRequirement']): ModelTier[] {
  if (quality === 'advanced') return ['flagship']
  if (quality === 'balanced') return ['mid', 'flagship']
  return ['small', 'mid', 'flagship']
}

function modelCost(workload: ValidatedWorkload, model: Model, requests = workload.monthlyRequests): ModelCost | null {
  const pricing = model.pricing.standard
  if (pricing.inputPriceUsd === null || pricing.outputPriceUsd === null) return null

  const input = requests * workload.avgInputTokens / TOKENS_PER_MILLION * pricing.inputPriceUsd
  const output = requests * workload.avgOutputTokens / TOKENS_PER_MILLION * pricing.outputPriceUsd
  const provider = providers.find((item) => item.models.some((entry) => entry.id === model.id))

  return {
    provider: provider?.name ?? 'Unknown',
    modelId: model.id,
    modelName: model.name,
    tier: model.tier,
    monthlyInputCost: input,
    monthlyOutputCost: output,
    monthlyTotal: input + output,
  }
}

function totalAtSchedule(workload: ValidatedWorkload, schedule: PricingSchedule, requests: number): number | null {
  if (schedule.inputPriceUsd === null || schedule.outputPriceUsd === null) return null

  return requests * (
    workload.avgInputTokens * schedule.inputPriceUsd +
    workload.avgOutputTokens * schedule.outputPriceUsd
  ) / TOKENS_PER_MILLION
}

/** Batch and synchronous traffic are separate request populations. */
function batchSavings(workload: ValidatedWorkload, model: Model, requests: number): number {
  if (!model.pricing.batch || requests <= 0) return 0

  const standard = totalAtSchedule(workload, model.pricing.standard, requests)
  const batch = totalAtSchedule(workload, model.pricing.batch, requests)

  return standard === null || batch === null ? 0 : Math.max(0, standard - batch)
}

/** Estimates cache savings using the lowest estimated monthly cache-write cost. */
function cacheSavings(workload: ValidatedWorkload, model: Model, requests: number): number {
  const pricing = model.pricing.standard
  const cachedPrice = pricing.cachedInputPriceUsd
  const writes = pricing.cacheWriteOptions
  const inputPrice = pricing.inputPriceUsd

  if (cachedPrice == null || inputPrice == null || !writes?.length || requests <= 0) return 0

  const repeatedShare = workload.repeatedPrefixPercent / 100
  if (repeatedShare <= 0) return 0

  const repeatedTokens = requests * workload.avgInputTokens * repeatedShare
  const normalCost = repeatedTokens / TOKENS_PER_MILLION * inputPrice
  const readCost = repeatedTokens / TOKENS_PER_MILLION * cachedPrice

  const writeOptions = writes.map((option) => ({
    option,
    estimatedWrites: Math.min(
      requests,
      Math.ceil(MINUTES_PER_MONTH / option.ttlMinutes),
    ),
  }))

  const cheapestOption = writeOptions.reduce((best, current) => {
    const currentCost = current.estimatedWrites * current.option.priceUsd
    const bestCost = best.estimatedWrites * best.option.priceUsd

    return currentCost < bestCost ? current : best
  })

  const writeCost =
    cheapestOption.estimatedWrites *
    workload.avgInputTokens *
    repeatedShare /
    TOKENS_PER_MILLION *
    cheapestOption.option.priceUsd

  return Math.max(0, normalCost - readCost - writeCost)
}

function findModel(providerId: string, modelId: string): Model | undefined {
  return providers.find((provider) => provider.id === providerId)?.models.find((model) => model.id === modelId)
}

function optionsFor(workload: ValidatedWorkload): ModelCost[] {
  const tiers = eligibleTiers(workload.qualityRequirement)

  return providers.flatMap((provider) => provider.models)
    .filter((model) => model.active && tiers.includes(model.tier))
    .map((model) => modelCost(workload, model))
    .filter((cost): cost is ModelCost => cost !== null)
    .sort((a, b) => a.monthlyTotal - b.monthlyTotal)
}

function errorResult(workload: ValidatedWorkload, message: string): WorkloadCostResult {
  return {
    workloadId: workload.id,
    currentModel: null,
    recommendations: [],
    baselineMonthlyCost: 0,
    optimizedMonthlyCost: 0,
    monthlySavings: 0,
    annualSavings: 0,
    savings: { modelRouting: 0, batch: 0, caching: 0, meterline: 0 },
    assumptions: [],
    error: message,
  }
}

export function calculateWorkloadCost(workload: ValidatedWorkload): WorkloadCostResult {
  const currentModelDefinition = findModel(workload.provider, workload.model)

  if (!currentModelDefinition || !currentModelDefinition.active) {
    return errorResult(workload, 'The selected provider or active model could not be found.')
  }

  const currentCost = modelCost(workload, currentModelDefinition)
  if (!currentCost) return errorResult(workload, 'Pricing is unavailable for the selected model.')

  const options = optionsFor(workload)
  const alternativeCost = options.find((option) =>
    option.modelId !== currentModelDefinition.id && option.monthlyTotal < currentCost.monthlyTotal
  )

  const alternativeModel = alternativeCost ? findModel(
    providers.find((provider) => provider.models.some((model) => model.id === alternativeCost.modelId))?.id ?? '',
    alternativeCost.modelId,
  ) : undefined

  // Route 80% to one cheaper eligible model; keep 20% on the selected model.
  const allocations: ModelAllocation[] = alternativeModel
    ? [
        { model: currentModelDefinition, requests: workload.monthlyRequests * (1 - ROUTING_SHARE) },
        { model: alternativeModel, requests: workload.monthlyRequests * ROUTING_SHARE },
      ]
    : [{ model: currentModelDefinition, requests: workload.monthlyRequests }]

  const routedBaseCost = allocations.reduce((sum, allocation) => {
    const cost = modelCost(workload, allocation.model, allocation.requests)
    return sum + (cost?.monthlyTotal ?? 0)
  }, 0)

  const routing = Math.max(0, currentCost.monthlyTotal - routedBaseCost)

  // Batch traffic and synchronous traffic are disjoint, so caching is never
  // applied to requests already receiving batch pricing.
  const batchRequests = workload.monthlyRequests * workload.batchEligiblePercent / 100
  const synchronousRequests = workload.monthlyRequests - batchRequests

  const batch = allocations.reduce((sum, allocation) => {
    const share = allocation.requests / workload.monthlyRequests
    return sum + batchSavings(workload, allocation.model, batchRequests * share)
  }, 0)

  const caching = allocations.reduce((sum, allocation) => {
    const share = allocation.requests / workload.monthlyRequests
    return sum + cacheSavings(workload, allocation.model, synchronousRequests * share)
  }, 0)

  const afterRouting = Math.max(0, currentCost.monthlyTotal - routing)
  const afterBatch = Math.max(0, afterRouting - Math.min(batch, afterRouting))
  const afterCaching = Math.max(0, afterBatch - Math.min(caching, afterBatch))
  const meterline = afterCaching * METERLINE_DISCOUNT
  const optimized = Math.max(0, afterCaching - meterline)
  const monthlySavings = Math.max(0, currentCost.monthlyTotal - optimized)

  return {
    workloadId: workload.id,
    currentModel: currentCost,
    recommendations: options.slice(0, 3),
    baselineMonthlyCost: currentCost.monthlyTotal,
    optimizedMonthlyCost: optimized,
    monthlySavings,
    annualSavings: monthlySavings * 12,
    savings: {
      modelRouting: routing,
      batch: Math.min(batch, afterRouting),
      caching: Math.min(caching, afterBatch),
      meterline,
    },
    assumptions: [
      alternativeModel
        ? `Illustrative routing sends ${Math.round(ROUTING_SHARE * 100)}% of requests to ${alternativeModel.name}; the remainder stays on ${currentModelDefinition.name}.`
        : 'No cheaper eligible alternative was found for the selected quality tier.',
      'Batch pricing is applied only to the stated batch-eligible request share.',
      'Caching is estimated only on synchronous requests; batch-eligible requests are excluded to prevent overlap.',
      'Cache-write cost selects the lowest estimated monthly cost across published TTL options, assuming one write per TTL window. Actual cache hit rates and prompt lifetimes may differ.',
      'Meterline committed capacity is an illustrative 20% discount applied once to spend remaining after other levers.',
      'Savings levers are applied sequentially and capped by the remaining spend; estimates are not a provider quote.',
    ],
  }
}

export function calculateAllWorkloadCosts(workloads: ValidatedWorkload[]): WorkloadCostResult[] {
  return workloads.map(calculateWorkloadCost)
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(amount)
}

import { describe, it, expect } from 'vitest'
import { providers } from '../data/models'
import type { ValidatedWorkload } from '../types/workload'
import {
  calculateWorkloadCost,
  calculateAllWorkloadCosts,
  formatUsd,
} from './costCalculator'

const openAI = providers.find((item) => item.id === 'openai')!
const model = openAI.models.find(
  (item) => item.id === 'gpt-6-3-astra'
)!

const sampleWorkload: ValidatedWorkload = {
  id: 'test-workload',
  provider: openAI.id,
  model: model.id,
  monthlyRequests: 100_000,
  avgInputTokens: 2000,
  avgOutputTokens: 500,
  taskType: 'customer-support',
  qualityRequirement: 'basic',
  repeatedPrefixPercent: 40,
  batchEligiblePercent: 20,
}

describe('Cost calculator', () => {
  it('calculates the current model cost', () => {
    const result = calculateWorkloadCost(sampleWorkload)
    expect(result.currentModel).not.toBeNull()
    expect(result.baselineMonthlyCost).toBeGreaterThan(0)
  })

  it('calculates input cost correctly', () => {
    const result = calculateWorkloadCost(sampleWorkload)
    const expected =
      (sampleWorkload.monthlyRequests *
        sampleWorkload.avgInputTokens /
        1_000_000) *
      model.pricing.standard.inputPriceUsd!

    expect(result.currentModel!.monthlyInputCost).toBeCloseTo(expected)
  })

  it('calculates output cost correctly', () => {
    const result = calculateWorkloadCost(sampleWorkload)
    const expected =
      (sampleWorkload.monthlyRequests *
        sampleWorkload.avgOutputTokens /
        1_000_000) *
      model.pricing.standard.outputPriceUsd!

    expect(result.currentModel!.monthlyOutputCost).toBeCloseTo(expected)
  })

  it('returns recommendations in ascending cost order', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    for (let i = 1; i < result.recommendations.length; i++) {
      expect(result.recommendations[i].monthlyTotal)
        .toBeGreaterThanOrEqual(
          result.recommendations[i - 1].monthlyTotal
        )
    }
  })

  it('returns no more than three recommendations', () => {
    const result = calculateWorkloadCost(sampleWorkload)
    expect(result.recommendations.length).toBeLessThanOrEqual(3)
  })

  it('handles an invalid provider', () => {
    const result = calculateWorkloadCost({
      ...sampleWorkload,
      provider: 'invalid-provider',
    })

    expect(result.currentModel).toBeNull()
    expect(result.error).toBeDefined()
  })

  it('calculates multiple workloads', () => {
    const results = calculateAllWorkloadCosts([
      sampleWorkload,
      { ...sampleWorkload, id: 'second-workload' },
    ])

    expect(results).toHaveLength(2)
  })

  it('formats USD amounts correctly', () => {
    expect(formatUsd(12.5)).toBe('$12.50')
  })

  it('calculates model routing savings when a cheaper model exists', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    expect(result.savings.modelRouting).toBeGreaterThan(0)
  })

  it('calculates batch savings when batch pricing is available', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    expect(result.savings.batch).toBeGreaterThan(0)
  })

  it('calculates caching savings when cache pricing is available', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    expect(result.savings.caching).toBeGreaterThan(0)
  })

  it('applies the Meterline discount to remaining spend', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    const remainingBeforeMeterline =
      result.baselineMonthlyCost -
      result.savings.modelRouting -
      result.savings.batch -
      result.savings.caching

    expect(result.savings.meterline).toBeCloseTo(
      Math.max(0, remainingBeforeMeterline) * 0.2
    )
  })

  it('does not produce negative optimized costs', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    expect(result.optimizedMonthlyCost).toBeGreaterThanOrEqual(0)
  })

  it('keeps monthly and annual savings consistent', () => {
    const result = calculateWorkloadCost(sampleWorkload)

    expect(result.monthlySavings).toBeCloseTo(
      result.baselineMonthlyCost - result.optimizedMonthlyCost
    )

    expect(result.annualSavings).toBeCloseTo(
      result.monthlySavings * 12
    )
  })

  it('does not apply cache savings when repeated prefix is zero', () => {
    const result = calculateWorkloadCost({
      ...sampleWorkload,
      repeatedPrefixPercent: 0,
    })

    expect(result.savings.caching).toBe(0)
  })

  it('does not apply batch savings when no requests can wait', () => {
    const result = calculateWorkloadCost({
      ...sampleWorkload,
      batchEligiblePercent: 0,
    })

    expect(result.savings.batch).toBe(0)
  })

  it('returns an error when selected model pricing is unavailable', () => {
    const groq = providers.find((item) => item.id === 'groq')!
    const unpricedModel = groq.models.find(
      (item) =>
        item.pricing.standard.inputPriceUsd === null
    )!

    const result = calculateWorkloadCost({
      ...sampleWorkload,
      provider: groq.id,
      model: unpricedModel.id,
    })

    expect(result.currentModel).toBeNull()
    expect(result.error).toBeDefined()
  })
})
it('never applies caching to requests that are all batch-eligible', () => {
  const result = calculateWorkloadCost({
    ...sampleWorkload,
    batchEligiblePercent: 100,
  })
  expect(result.savings.caching).toBe(0)
})

it('caps combined savings at the original workload spend', () => {
  const result = calculateWorkloadCost(sampleWorkload)
  const totalLevers = Object.values(result.savings).reduce(
    (total, saving) => total + saving,
    0
  )
  expect(totalLevers).toBeLessThanOrEqual(result.baselineMonthlyCost + 1e-9)
  expect(result.optimizedMonthlyCost).toBeGreaterThanOrEqual(0)
})

it('keeps the optimized cost equal to baseline minus each sequential saving', () => {
  const result = calculateWorkloadCost(sampleWorkload)
  const recordedSavings = Object.values(result.savings).reduce(
    (total, saving) => total + saving,
    0
  )
  expect(result.optimizedMonthlyCost).toBeCloseTo(
    result.baselineMonthlyCost - recordedSavings
  )
})
it('chooses the cache TTL with the lowest estimated monthly write cost', () => {
  const result = calculateWorkloadCost(sampleWorkload)

  // Only 20% of requests remain on Astra after illustrative routing.
  // The 720-minute option costs less across the estimated write windows.
  expect(result.savings.caching).toBeCloseTo(96.32)
})

import { describe, expect, it } from 'vitest'
import { providers } from '../data/models'
import { validateAIWorkloads } from './aiIntakeValidation'

const provider = providers.find((item) => item.models.some((model) => model.active))!
const model = provider.models.find((item) => item.active)!
const validLine = {
  provider: provider.id,
  model: model.id,
  monthlyRequests: 1000,
  avgInputTokens: 500,
  avgOutputTokens: 200,
  taskType: 'customer-support',
  qualityRequirement: 'balanced',
  repeatedPrefixPercent: 30,
  batchEligiblePercent: 10,
  inferredFields: ['qualityRequirement'],
}

describe('AI intake response validation', () => {
  it('accepts a valid extracted workload', () => {
    const result = validateAIWorkloads({ workloads: [validLine] })
    expect(result.error).toBeUndefined()
    expect(result.workloads).toHaveLength(1)
  })

  it('rejects a response without a workloads array', () => {
    expect(validateAIWorkloads({ data: [] }).error).toBeDefined()
  })

  it('rejects an unknown provider', () => {
    expect(validateAIWorkloads({ workloads: [{ ...validLine, provider: 'made-up' }] }).error).toContain('unknown provider')
  })

  it('rejects an unknown model', () => {
    expect(validateAIWorkloads({ workloads: [{ ...validLine, model: 'made-up' }] }).error).toContain('active catalogue')
  })

  it('rejects percentages above 100', () => {
    expect(validateAIWorkloads({ workloads: [{ ...validLine, repeatedPrefixPercent: 101 }] }).error).toContain('0–100')
  })

  it('rejects negative or fractional request counts', () => {
    expect(validateAIWorkloads({ workloads: [{ ...validLine, monthlyRequests: -4 }] }).error).toContain('request count')
    expect(validateAIWorkloads({ workloads: [{ ...validLine, monthlyRequests: 1.5 }] }).error).toContain('request count')
  })
})

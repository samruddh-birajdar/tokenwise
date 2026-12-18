import { describe, expect, it } from 'vitest'
import { providers } from '../data/models'
import {
  getGroqCompletionContent,
  parseAIIntakeResponseBody,
  validateAIWorkloads,
} from './aiIntakeValidation'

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

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'not an object'],
    ['a number', 42],
    ['a boolean', false],
  ])('rejects a top-level response that is %s', (_description, value) => {
    expect(validateAIWorkloads(value).error).toBeDefined()
  })

  it('rejects a response without a workloads array', () => {
    expect(validateAIWorkloads({ data: [] }).error).toContain(
      'missing a workloads array',
    )
  })

  it('rejects an empty workloads array', () => {
    expect(validateAIWorkloads({ workloads: [] }).error).toContain(
      'between one and ten',
    )
  })

  it('rejects more than ten workloads', () => {
    const result = validateAIWorkloads({
      workloads: Array.from({ length: 11 }, () => validLine),
    })
    expect(result.error).toContain('between one and ten')
  })

  it('rejects non-object workload entries, including arrays', () => {
    expect(validateAIWorkloads({ workloads: [null] }).error).toContain(
      'not an object',
    )
    expect(validateAIWorkloads({ workloads: [[]] }).error).toContain(
      'not an object',
    )
  })

  it('rejects an unknown provider', () => {
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, provider: 'made-up' }],
      }).error,
    ).toContain('unknown provider')
  })

  it('rejects an unknown or inactive model', () => {
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, model: 'made-up' }],
      }).error,
    ).toContain('active catalogue')

    const originalActive = model.active
    try {
      model.active = false
      expect(
        validateAIWorkloads({ workloads: [validLine] }).error,
      ).toContain('active catalogue')
    } finally {
      model.active = originalActive
    }
  })

  it('rejects malformed provider and model identifiers', () => {
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, provider: 5 }],
      }).error,
    ).toContain('invalid provider or model IDs')
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, model: {} }],
      }).error,
    ).toContain('invalid provider or model IDs')
  })

  it('rejects negative, fractional, unsafe, and excessive numeric values', () => {
    for (const monthlyRequests of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, 1_000_000_001]) {
      expect(
        validateAIWorkloads({
          workloads: [{ ...validLine, monthlyRequests }],
        }).error,
      ).toContain('numeric values outside safe limits')
    }

    for (const avgInputTokens of [-1, 2.5, 1_000_001]) {
      expect(
        validateAIWorkloads({
          workloads: [{ ...validLine, avgInputTokens }],
        }).error,
      ).toContain('numeric values outside safe limits')
    }

    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, avgOutputTokens: 0.5 }],
      }).error,
    ).toContain('numeric values outside safe limits')
  })

  it('rejects percentages outside 0–100', () => {
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, repeatedPrefixPercent: 101 }],
      }).error,
    ).toContain('0–100')
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, batchEligiblePercent: -1 }],
      }).error,
    ).toContain('0–100')
  })

  it('preserves missing optional numeric values as null', () => {
    const optionalValues = new Set([
      'monthlyRequests',
      'avgInputTokens',
      'avgOutputTokens',
      'repeatedPrefixPercent',
      'batchEligiblePercent',
    ])
    const workloadWithoutOptionalValues = Object.fromEntries(
      Object.entries(validLine).filter(([key]) => !optionalValues.has(key)),
    )

    const result = validateAIWorkloads({
      workloads: [workloadWithoutOptionalValues],
    })

    expect(result.error).toBeUndefined()
    expect(result.workloads[0]).toMatchObject({
      monthlyRequests: null,
      avgInputTokens: null,
      avgOutputTokens: null,
      repeatedPrefixPercent: null,
      batchEligiblePercent: null,
    })
  })

  it('rejects unknown, non-string, and duplicate inferred fields', () => {
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, inferredFields: ['unknownField'] }],
      }).error,
    ).toContain('invalid inferred-field metadata')
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, inferredFields: ['monthlyRequests', 1] }],
      }).error,
    ).toContain('invalid inferred-field metadata')
    expect(
      validateAIWorkloads({
        workloads: [{ ...validLine, inferredFields: ['model', 'model'] }],
      }).error,
    ).toContain('invalid inferred-field metadata')
  })

  it('rejects missing inferred-field metadata', () => {
    const workload = Object.fromEntries(
      Object.entries(validLine).filter(([key]) => key !== 'inferredFields'),
    )
    expect(validateAIWorkloads({ workloads: [workload] }).error).toContain(
      'invalid inferred-field metadata',
    )
  })
})

describe('AI intake response parsing', () => {
  it('returns JSON API payloads and safely marks empty or malformed bodies', () => {
    expect(parseAIIntakeResponseBody('{"workloads":[]}')).toEqual({
      payload: { workloads: [] },
      validJson: true,
    })
    expect(parseAIIntakeResponseBody('')).toEqual({
      payload: null,
      validJson: false,
    })
    expect(parseAIIntakeResponseBody('<html>error</html>')).toEqual({
      payload: null,
      validJson: false,
    })
  })

  it('safely extracts only valid Groq completion message content', () => {
    expect(
      getGroqCompletionContent({
        choices: [{ message: { content: '{"workloads":[]}' } }],
      }),
    ).toBe('{"workloads":[]}')

    for (const response of [
      null,
      [],
      'completion',
      42,
      {},
      { choices: {} },
      { choices: [] },
      { choices: [null] },
      { choices: [{ message: null }] },
      { choices: [{ message: { content: [] } }] },
      { choices: [{ message: { content: '   ' } }] },
    ]) {
      expect(getGroqCompletionContent(response)).toBeNull()
    }
  })
})

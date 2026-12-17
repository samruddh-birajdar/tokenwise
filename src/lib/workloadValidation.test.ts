import { describe, expect, it } from 'vitest'
import { validateWorkloads } from './workloadValidation'
import { providers } from '../data/models'
import { createWorkload } from '../types/workload'

describe('workload validation', () => {
  it('rejects a workload with an invalid provider', () => {
    const workload = {
      ...createWorkload(),
      provider: 'invalid-provider',
      model: 'invalid-model',
    }

    const result = validateWorkloads([workload])

    expect(result.errors[0].messages).toContain(
      'Select a valid AI provider.',
    )
  })

  it('rejects a workload with an unavailable model', () => {
    const provider = providers[0]
    const model = provider.models[0]
    const originalActive = model.active

    try {
      model.active = false

      const workload = {
        ...createWorkload(),
        provider: provider.id,
        model: model.id,
      }

      const result = validateWorkloads([workload])

      expect(result.errors[0].messages).toContain(
        'The selected model is currently unavailable.',
      )
    } finally {
      model.active = originalActive
    }
  })
})
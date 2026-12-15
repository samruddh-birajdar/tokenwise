import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import PlainEnglishIntake from './PlainEnglishIntake'
import SaveReport from './SaveReport'
import { providers } from '../data/models'
import {
  createWorkload,
  type Workload,
} from '../types/workload'
import { validateWorkloads } from '../lib/workloadValidation'
import {
  calculateAllWorkloadCosts,
  formatUsd,
  type WorkloadCostResult,
} from '../lib/costCalculator'

const STORAGE_KEY = 'tokenwise-workloads'

function restoreWorkloads(): Workload[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)

    if (!saved) return [createWorkload()]

    const parsed: unknown = JSON.parse(saved)

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createWorkload()]
    }

    return parsed.map((item): Workload => ({
      id: String(item.id ?? crypto.randomUUID()),
      provider: String(item.provider ?? ''),
      model: String(item.model ?? ''),
      monthlyRequests: String(
        item.monthlyRequests ?? item.requests ?? ''
      ),
      avgInputTokens: String(
        item.avgInputTokens ?? item.inputTokens ?? ''
      ),
      avgOutputTokens: String(
        item.avgOutputTokens ?? item.outputTokens ?? ''
      ),
      taskType: String(item.taskType ?? item.task ?? ''),
      qualityRequirement: ['basic', 'balanced', 'advanced'].includes(
        item.qualityRequirement ?? item.quality
      )
        ? item.qualityRequirement ?? item.quality
        : 'balanced',
      repeatedPrefixPercent: String(
        item.repeatedPrefixPercent ?? item.cache ?? ''
      ),
      batchEligiblePercent: String(
        item.batchEligiblePercent ?? item.batch ?? ''
      ),
    }))
  } catch {
    return [createWorkload()]
  }
}

function WorkloadForm() {
  const [workloads, setWorkloads] = useState<Workload[]>(restoreWorkloads)
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string[]>
  >({})
  const [results, setResults] = useState<WorkloadCostResult[] | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workloads))
    } catch {
      console.error('Unable to save workloads in this browser.')
    }
  }, [workloads])

  function updateWorkload(
    id: string,
    field: keyof Workload,
    value: string
  ) {
    setWorkloads((current) =>
      current.map((workload) =>
        workload.id === id
          ? { ...workload, [field]: value }
          : workload
      )
    )

    setValidationErrors({})
    setResults(null)
  }

  function addWorkload() {
    setWorkloads((current) => [...current, createWorkload()])
    setValidationErrors({})
    setResults(null)
  }

  function removeWorkload(id: string) {
    setWorkloads((current) =>
      current.filter((workload) => workload.id !== id)
    )

    setValidationErrors({})
    setResults(null)
  }

  function handleValidation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const validation = validateWorkloads(workloads)
    const errorMap: Record<string, string[]> = {}

    validation.errors.forEach((error) => {
      errorMap[error.workloadId] = error.messages
    })

    setValidationErrors(errorMap)
    setResults(null)

    if (validation.errors.length === 0) {
      const calculated = calculateAllWorkloadCosts(
        validation.validated
      )

      setResults(calculated)
    }
  }

  const successfulResults =
    results?.filter((result) => result.currentModel !== null) ?? []

  const totalCurrentSpend = successfulResults.reduce(
    (total, result) => total + result.baselineMonthlyCost,
    0
  )

  const totalOptimizedSpend = successfulResults.reduce(
    (total, result) => total + result.optimizedMonthlyCost,
    0
  )

  const totalMonthlySavings = successfulResults.reduce(
    (total, result) => total + result.monthlySavings,
    0
  )

  const totalAnnualSavings = totalMonthlySavings * 12

  return (
    <section className="workload-section">
      <div className="section-heading">
        <div>
          <span className="step-label">STEP 01</span>
          <h2>Define your workload</h2>
          <p>
            Tell us how you're currently using large language models.
          </p>
        </div>

        <span className="required-label">Required information</span>
      </div>

      <PlainEnglishIntake onImport={(imported) => { setWorkloads(imported); setValidationErrors({}); setResults(null) }} />

      <form onSubmit={handleValidation} noValidate>
        {workloads.map((workload, index) => {
          const currentProvider = providers.find(
            (provider) => provider.id === workload.provider
          )

          const availableModels = currentProvider?.models ?? []
          const errors = validationErrors[workload.id] ?? []

          return (
            <div className="workload-card" key={workload.id}>
              <div className="card-heading">
                <div className="card-number">
                  {String(index + 1).padStart(2, '0')}
                </div>

                <div>
                  <h3>Workload configuration</h3>
                  <p>Describe one model workload.</p>
                </div>

                {workloads.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeWorkload(workload.id)}
                    style={{
                      marginLeft: 'auto',
                      background: 'transparent',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      borderRadius: '8px',
                      padding: '8px 12px',
                      color: '#e8edf5',
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor={`provider-${workload.id}`}>
                    AI provider
                  </label>

                  <select
                    id={`provider-${workload.id}`}
                    value={workload.provider}
                    onChange={(event) => {
                      updateWorkload(
                        workload.id,
                        'provider',
                        event.target.value
                      )
                      updateWorkload(workload.id, 'model', '')
                    }}
                  >
                    <option value="">Select provider</option>

                    {providers.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor={`model-${workload.id}`}>
                    Model
                  </label>

                  <select
                    id={`model-${workload.id}`}
                    value={workload.model}
                    disabled={!workload.provider}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'model',
                        event.target.value
                      )
                    }
                  >
                    <option value="">Select model</option>

                    {availableModels.map((model) => (
                      <option
                        key={model.id}
                        value={model.id}
                        disabled={!model.active}
                      >
                        {model.name}{!model.active ? ' (Unavailable)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor={`requests-${workload.id}`}>
                    Monthly requests
                  </label>

                  <input
                    id={`requests-${workload.id}`}
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 100000"
                    value={workload.monthlyRequests}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'monthlyRequests',
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor={`input-${workload.id}`}>
                    Average input tokens
                  </label>

                  <input
                    id={`input-${workload.id}`}
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 2000"
                    value={workload.avgInputTokens}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'avgInputTokens',
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor={`output-${workload.id}`}>
                    Average output tokens
                  </label>

                  <input
                    id={`output-${workload.id}`}
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 500"
                    value={workload.avgOutputTokens}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'avgOutputTokens',
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor={`task-${workload.id}`}>
                    Task type
                  </label>

                  <select
                    id={`task-${workload.id}`}
                    value={workload.taskType}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'taskType',
                        event.target.value
                      )
                    }
                  >
                    <option value="">Select task type</option>
                    <option value="customer-support">Customer support</option>
                    <option value="code-generation">Code generation</option>
                    <option value="data-extraction">Data extraction</option>
                    <option value="content-generation">Content generation</option>
                    <option value="reasoning">Reasoning and analysis</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor={`quality-${workload.id}`}>
                    Required quality
                  </label>

                  <select
                    id={`quality-${workload.id}`}
                    value={workload.qualityRequirement}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'qualityRequirement',
                        event.target.value
                      )
                    }
                  >
                    <option value="basic">Basic</option>
                    <option value="balanced">Balanced</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor={`cache-${workload.id}`}>
                    Repeated prompt prefix (%)
                  </label>

                  <input
                    id={`cache-${workload.id}`}
                    type="number"
                    min="0"
                    max="100"
                    placeholder="e.g. 40"
                    value={workload.repeatedPrefixPercent}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'repeatedPrefixPercent',
                        event.target.value
                      )
                    }
                  />
                </div>

                <div className="form-field">
                  <label htmlFor={`batch-${workload.id}`}>
                    Requests that can wait 24 hours (%)
                  </label>

                  <input
                    id={`batch-${workload.id}`}
                    type="number"
                    min="0"
                    max="100"
                    placeholder="e.g. 20"
                    value={workload.batchEligiblePercent}
                    onChange={(event) =>
                      updateWorkload(
                        workload.id,
                        'batchEligiblePercent',
                        event.target.value
                      )
                    }
                  />
                </div>
              </div>

              {errors.length > 0 && (
                <div
                  role="alert"
                  style={{
                    marginTop: '16px',
                    color: '#e47777',
                    fontSize: '13px',
                  }}
                >
                  {errors.map((error) => (
                    <p key={error}>• {error}</p>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        <div className="form-footer">
          <span>
            {workloads.length} workload
            {workloads.length !== 1 ? 's' : ''} added · Saved in this browser
          </span>

          <button
            type="button"
            className="add-workload"
            onClick={addWorkload}
          >
            + Add another workload
          </button>
        </div>

        <div style={{ marginTop: '20px' }}>
          <button type="submit" className="add-workload">
            Calculate my savings →
          </button>
        </div>
      </form>

      {results && (
        <section
          aria-live="polite"
          style={{ marginTop: '48px' }}
          className="results-section"
        >
          <div className="section-heading">
            <div>
              <span className="step-label">STEP 02</span>
              <h2>Your cost analysis</h2>
              <p>
                Estimated monthly costs and potential optimization savings.
              </p>
            </div>
          </div>

          {successfulResults.length === 0 ? (
            <p role="alert">
              We couldn't calculate these workloads because pricing is
              unavailable for the selected models.
            </p>
          ) : (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                  gap: '16px',
                  marginBottom: '28px',
                }}
              >
                <div className="workload-card">
                  <p style={{ color: '#8995a8' }}>Current monthly spend</p>
                  <h2>{formatUsd(totalCurrentSpend)}</h2>
                </div>

                <div className="workload-card">
                  <p style={{ color: '#8995a8' }}>Optimized monthly spend</p>
                  <h2>{formatUsd(totalOptimizedSpend)}</h2>
                </div>

                <div className="workload-card">
                  <p style={{ color: '#8995a8' }}>Potential monthly savings</p>
                  <h2 style={{ color: '#54d6a0' }}>
                    {formatUsd(totalMonthlySavings)}
                  </h2>
                </div>

                <div className="workload-card">
                  <p style={{ color: '#8995a8' }}>Potential annual savings</p>
                  <h2 style={{ color: '#54d6a0' }}>
                    {formatUsd(totalAnnualSavings)}
                  </h2>
                </div>
              </div>

              <div className="workload-card savings-chart-card">
                <div className="chart-heading"><div><h3>Where your savings come from</h3><p>Estimated monthly savings by optimization lever.</p></div><span>USD / month</span></div>
                <div className="savings-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[
                      { lever: 'Routing', amount: successfulResults.reduce((sum, item) => sum + item.savings.modelRouting, 0) },
                      { lever: 'Batch', amount: successfulResults.reduce((sum, item) => sum + item.savings.batch, 0) },
                      { lever: 'Caching', amount: successfulResults.reduce((sum, item) => sum + item.savings.caching, 0) },
                      { lever: 'Meterline', amount: successfulResults.reduce((sum, item) => sum + item.savings.meterline, 0) },
                    ]} margin={{ top: 12, right: 18, left: 8, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.12)" vertical={false} />
                      <XAxis dataKey="lever" stroke="#8995a8" tickLine={false} axisLine={false} />
                      <YAxis stroke="#8995a8" tickLine={false} axisLine={false} tickFormatter={(value: number) => `$${value}`} />
                      <Tooltip formatter={(value) => formatUsd(Number(value))} contentStyle={{ background: '#101827', border: '1px solid rgba(148,163,184,.2)', borderRadius: 8, color: '#e8edf5' }} />
                      <Bar dataKey="amount" fill="#54d6e8" radius={[6, 6, 0, 0]} maxBarSize={58} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {successfulResults.map((result, index) => (
                <div
                  className="workload-card"
                  key={result.workloadId}
                  style={{ marginBottom: '20px' }}
                >
                  <div className="card-heading">
                    <div className="card-number">
                      {String(index + 1).padStart(2, '0')}
                    </div>

                    <div>
                      <h3>Workload {index + 1} breakdown</h3>
                      <p>
                        {result.currentModel?.provider} ·{' '}
                        {result.currentModel?.modelName}
                      </p>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                      gap: '16px',
                      marginTop: '22px',
                    }}
                  >
                    <div>
                      <p style={{ color: '#8995a8', fontSize: '13px' }}>
                        Current cost
                      </p>
                      <strong>
                        {formatUsd(result.baselineMonthlyCost)}
                      </strong>
                    </div>

                    <div>
                      <p style={{ color: '#8995a8', fontSize: '13px' }}>
                        Optimized cost
                      </p>
                      <strong>
                        {formatUsd(result.optimizedMonthlyCost)}
                      </strong>
                    </div>

                    <div>
                      <p style={{ color: '#8995a8', fontSize: '13px' }}>
                        Monthly savings
                      </p>
                      <strong style={{ color: '#54d6a0' }}>
                        {formatUsd(result.monthlySavings)}
                      </strong>
                    </div>
                  </div>

                  <hr
                    style={{
                      border: 0,
                      borderTop: '1px solid rgba(148, 163, 184, 0.13)',
                      margin: '24px 0',
                    }}
                  />

                  <h3>Savings opportunities</h3>

                  {(
                    [
                      ['Model routing', result.savings.modelRouting],
                      ['Batch processing', result.savings.batch],
                      ['Prompt caching', result.savings.caching],
                      ['Meterline capacity', result.savings.meterline],
                    ] as [string, number][]
                  ).map(([label, amount]) => (
                    <div
                      key={label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '16px',
                        padding: '10px 0',
                        borderBottom: '1px solid rgba(148, 163, 184, 0.08)',
                      }}
                    >
                      <span style={{ color: '#aab5c5' }}>{label}</span>
                      <strong style={{ color: '#54d6a0' }}>
                        {formatUsd(amount)}
                      </strong>
                    </div>
                  ))}

                  <div style={{ marginTop: '24px' }}>
                    <h3>Recommended models</h3>

                    {result.recommendations.length === 0 ? (
                      <p>No priced alternatives are currently available.</p>
                    ) : (
                      result.recommendations.map((model, modelIndex) => (
                        <div
                          key={model.modelId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '12px',
                            padding: '14px',
                            marginTop: '10px',
                            border: '1px solid rgba(148, 163, 184, 0.13)',
                            borderRadius: '10px',
                            background:
                              modelIndex === 0
                                ? 'rgba(84, 214, 232, 0.06)'
                                : 'transparent',
                          }}
                        >
                          <div>
                            <strong>{model.modelName}</strong>
                            <p
                              style={{
                                color: '#8995a8',
                                fontSize: '12px',
                                margin: '4px 0 0',
                              }}
                            >
                              {model.provider} · {model.tier}
                            </p>
                          </div>

                          <strong>{formatUsd(model.monthlyTotal)}/mo</strong>
                        </div>
                      ))
                    )}
                  </div>

                  <div style={{ marginTop: '24px' }}>
                    <h3>Calculation assumptions</h3>

                    {result.assumptions.map((assumption) => (
                      <p
                        key={assumption}
                        style={{
                          color: '#8995a8',
                          fontSize: '13px',
                          lineHeight: 1.6,
                        }}
                      >
                        • {assumption}
                      </p>
                    ))}
                  </div>
                </div>
              ))}

              <SaveReport results={successfulResults} />

              {results.some((result) => result.error) && (
                <p role="alert" style={{ color: '#e7b85c' }}>
                  Some workloads could not be calculated because pricing
                  information was unavailable.
                </p>
              )}
            </>
          )}
        </section>
      )}
    </section>
  )
}

export default WorkloadForm
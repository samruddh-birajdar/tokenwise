import { useEffect, useState } from 'react'
import { formatUsd } from '../lib/costCalculator'

type Report = {
  title?: string
  createdAt?: string
  workloads?: Array<{
    currentModel?: {
      provider: string
      modelName: string
    }
    baselineMonthlyCost: number
    optimizedMonthlyCost: number
    monthlySavings: number
    annualSavings: number
    savings: Record<string, number>
    recommendations: Array<{
      provider: string
      modelName: string
      monthlyTotal: number
    }>
    assumptions: string[]
  }>
}

export default function PublicReport({ reportId }: { reportId: string }) {
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function loadReport() {
      try {
        const response = await fetch(
          `/api/reports/${encodeURIComponent(reportId)}`,
          { signal: controller.signal },
        )

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.error ?? 'Could not load this report.')
        }

        if (!data || !Array.isArray(data.workloads)) {
          throw new Error('This report does not exist or is no longer available.')
        }

        setReport(data)
      } catch (reason: unknown) {
        if (reason instanceof Error && reason.name === 'AbortError') return

        setError(
          reason instanceof Error ? reason.message : 'Could not load report.',
        )
      }
    }

    void loadReport()
    return () => controller.abort()
  }, [reportId])

  if (error) {
    return (
      <main className="public-report">
        <a href="/">← TokenWise</a>
        <div className="public-error" role="alert">
          <span className="step-label">SHARED COST ANALYSIS</span>
          <h1>Report unavailable</h1>
          <p>{error}</p>
        </div>
      </main>
    )
  }

  if (!report) {
    return (
      <main className="public-report" aria-busy="true">
        <a href="/">← TokenWise</a>
        <p className="report-loading" role="status">Loading your cost analysis…</p>
      </main>
    )
  }

  const workloads = report.workloads ?? []

  const total = (
    key:
      | 'baselineMonthlyCost'
      | 'optimizedMonthlyCost'
      | 'monthlySavings'
      | 'annualSavings',
  ) =>
    workloads.reduce(
      (sum, item) => sum + (Number(item[key]) || 0),
      0,
    )

  return (
    <main className="public-report">
      <a href="/" className="public-brand">
        ◈ tokenwise
      </a>

      <span className="step-label">SHARED COST ANALYSIS</span>

      <h1>{report.title ?? 'Your LLM cost report'}</h1>

      <p>
        Generated{' '}
        {report.createdAt
          ? new Date(report.createdAt).toLocaleDateString()
          : 'recently'}
        . This report excludes contact details.
      </p>

      <div className="public-metrics">
        <div>
          <span>Current monthly spend</span>
          <strong>{formatUsd(total('baselineMonthlyCost'))}</strong>
        </div>

        <div>
          <span>Optimized monthly spend</span>
          <strong>{formatUsd(total('optimizedMonthlyCost'))}</strong>
        </div>

        <div>
          <span>Potential monthly savings</span>
          <strong>{formatUsd(total('monthlySavings'))}</strong>
        </div>

        <div>
          <span>Potential annual savings</span>
          <strong>{formatUsd(total('annualSavings'))}</strong>
        </div>
      </div>

      {workloads.map((item, index) => (
        <section className="workload-card" key={index}>
          <h2>Workload {index + 1}</h2>

          <p>
            {item.currentModel?.provider} · {item.currentModel?.modelName}
          </p>

          <h3>Optimization opportunities</h3>

          {Object.entries(item.savings ?? {}).map(([lever, value]) => (
            <div className="share-link" key={lever}>
              <span>{lever}</span>
              <strong>{formatUsd(Number(value))}</strong>
            </div>
          ))}

          <h3>Recommended models</h3>

          {item.recommendations?.map((model) => (
            <div className="share-link" key={model.modelName}>
              <span>
                {model.provider} · {model.modelName}
              </span>
              <strong>{formatUsd(model.monthlyTotal)}/mo</strong>
            </div>
          ))}

          {item.assumptions?.map((assumption) => (
            <p className="report-assumption" key={assumption}>
              • {assumption}
            </p>
          ))}
        </section>
      ))}
    </main>
  )
}

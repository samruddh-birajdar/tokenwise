import { useState } from 'react'
import type { FormEvent } from 'react'
import type { WorkloadCostResult } from '../lib/costCalculator'

type Props = { results: WorkloadCostResult[] }

export default function SaveReport({ results }: Props) {
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')
  const [spendBand, setSpendBand] = useState('')
  const [busy, setBusy] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [message, setMessage] = useState('')
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('success')
  const [copyMessage, setCopyMessage] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setShareUrl('')
    setCopyMessage('')

    try {
      const response = await fetch('/api/save-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          company,
          role,
          spendBand,
          report: {
            title: 'TokenWise LLM Cost Analysis',
            createdAt: new Date().toISOString(),
            workloads: results
              .filter((item) => item.currentModel)
              .map((item) => ({
                currentModel: item.currentModel,
                baselineMonthlyCost: item.baselineMonthlyCost,
                optimizedMonthlyCost: item.optimizedMonthlyCost,
                monthlySavings: item.monthlySavings,
                annualSavings: item.annualSavings,
                savings: item.savings,
                recommendations: item.recommendations,
                assumptions: item.assumptions,
              })),
          },
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Unable to save report.')
      }

      setShareUrl(data.publicUrl)
      setMessage(
        data.emailSent
          ? 'Report saved. A link has been sent to your email.'
          : 'Report saved. Email delivery is not configured yet; use the share link below.',
      )
      setMessageTone('success')
    } catch (error) {
      setMessageTone('error')
      setMessage(
        error instanceof Error ? error.message : 'Unable to save report.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopyMessage('Link copied to clipboard.')
    } catch {
      setCopyMessage('Could not copy automatically. Select and copy the link.')
    }
  }

  return (
    <section className="workload-card save-report-card" aria-busy={busy}>
      <div>
        <span className="step-label">KEEP YOUR RESULTS</span>
        <h3>Save and share this report</h3>
        <p>
          Your contact details stay private. The public report contains
          workload and savings information only.
        </p>
      </div>

      <form onSubmit={save} className="save-report-form">
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="lead-email">Work email</label>
            <input
              id="lead-email"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
            />
          </div>

          <div className="form-field">
            <label htmlFor="lead-company">Company (optional)</label>
            <input
              id="lead-company"
              maxLength={120}
              value={company}
              onChange={(event) => setCompany(event.target.value)}
              placeholder="Company name"
            />
          </div>

          <div className="form-field">
            <label htmlFor="lead-role">Your role (optional)</label>
            <input
              id="lead-role"
              maxLength={120}
              value={role}
              onChange={(event) => setRole(event.target.value)}
              placeholder="Engineering lead"
            />
          </div>

          <div className="form-field">
            <label htmlFor="lead-spend">Monthly LLM spend (optional)</label>
            <select
              id="lead-spend"
              value={spendBand}
              onChange={(event) => setSpendBand(event.target.value)}
            >
              <option value="">Select spend band</option>
              <option value="under-50">Under $50</option>
              <option value="50-500">$50–$500</option>
              <option value="500-1000">$500–$1,000</option>
              <option value="1000-5000">$1,000–$5,000</option>
              <option value="5000-plus">$5,000+</option>
            </select>
          </div>
        </div>

        <button className="primary-button" type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save report and email me the link →'}
        </button>
      </form>

      {message && (
        <p
          className="intake-message"
          data-state={messageTone}
          role={messageTone === 'error' ? 'alert' : 'status'}
        >
          {message}
        </p>
      )}

      {shareUrl && (
        <>
          <div className="share-link">
            <a href={shareUrl} target="_blank" rel="noreferrer">
              {shareUrl}
            </a>
            <button
              type="button"
              className="add-workload"
              onClick={() => void copyShareLink()}
            >
              Copy link
            </button>
          </div>
          {copyMessage && (
            <p className="intake-message" role="status">
              {copyMessage}
            </p>
          )}
        </>
      )}
    </section>
  )
}

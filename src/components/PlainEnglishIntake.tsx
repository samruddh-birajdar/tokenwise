import { useRef, useState } from 'react'
import type { Workload } from '../types/workload'
import { providers } from '../data/models'
import {
  parseAIIntakeResponseBody,
  validateAIWorkloads,
  type AIWorkloadLine,
} from '../lib/aiIntakeValidation'

type Props = { onImport: (workloads: Workload[]) => void }

type ParsedLine = AIWorkloadLine

const taskTypes = [
  'customer-support',
  'code-generation',
  'data-extraction',
  'content-generation',
  'reasoning',
  'other',
]

export default function PlainEnglishIntake({ onImport }: Props) {
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [messageTone, setMessageTone] = useState<'info' | 'error' | 'success'>(
    'info',
  )
  const [preview, setPreview] = useState<ParsedLine[] | null>(null)
  const requestInProgress = useRef(false)

  async function extract() {
    if (requestInProgress.current) return

    setPreview(null)
    setMessage('')
    setMessageTone('info')

    if (description.trim().length < 5) {
      setMessage('Please describe your workload in at least 5 characters.')
      setMessageTone('error')
      return
    }

    if (description.length > 4000) {
      setMessage('Keep the description under 4,000 characters.')
      setMessageTone('error')
      return
    }

    requestInProgress.current = true
    setBusy(true)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)

    try {
      const response = await fetch('/api/parse-workload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description }),
        signal: controller.signal,
      })

      const { payload, validJson } = parseAIIntakeResponseBody(
        await response.text(),
      )

      if (!response.ok) {
        const errorMessage =
          validJson &&
          payload !== null &&
          typeof payload === 'object' &&
          !Array.isArray(payload) &&
          'error' in payload &&
          typeof payload.error === 'string'
            ? payload.error
            : response.status === 504
              ? 'AI intake timed out. Please try again or use the manual form.'
              : 'AI intake returned an unreadable error response. Please use the manual form.'

        throw new Error(errorMessage)
      }

      if (!validJson) {
        throw new Error(
          'The server returned an unreadable response. Please use the manual form.',
        )
      }

      const validation = validateAIWorkloads(payload)

      if (validation.error) {
        throw new Error(validation.error)
      }

      setPreview(validation.workloads)
      setMessage(
        'Review the extracted values below. Fields marked as inferred were estimated by AI.',
      )
      setMessageTone('info')
    } catch (error) {
      setMessageTone('error')
      if (error instanceof Error && error.name === 'AbortError') {
        setMessage('AI intake timed out. Please try again or use the manual form.')
      } else if (error instanceof TypeError) {
        setMessage(
          'Could not connect to AI intake. Check your connection or use the manual form.',
        )
      } else {
        setMessage(
          error instanceof Error
            ? error.message
            : 'AI intake failed. Please use the manual form.',
        )
      }
    } finally {
      clearTimeout(timeout)
      requestInProgress.current = false
      setBusy(false)
    }
  }

  function useExtracted() {
    if (!preview) return

    const mapped = preview.map((line) => ({
      id: crypto.randomUUID(),
      provider: providers.some((provider) => provider.id === line.provider)
        ? line.provider
        : '',
      model: providers.some(
        (provider) =>
          provider.id === line.provider &&
          provider.models.some(
            (model) => model.id === line.model && model.active,
          ),
      )
        ? line.model
        : '',
      monthlyRequests:
        line.monthlyRequests == null ? '' : String(line.monthlyRequests),
      avgInputTokens:
        line.avgInputTokens == null ? '' : String(line.avgInputTokens),
      avgOutputTokens:
        line.avgOutputTokens == null ? '' : String(line.avgOutputTokens),
      taskType: taskTypes.includes(line.taskType) ? line.taskType : 'other',
      qualityRequirement: [
        'basic',
        'balanced',
        'advanced',
      ].includes(line.qualityRequirement)
        ? line.qualityRequirement
        : 'balanced',
      repeatedPrefixPercent:
        line.repeatedPrefixPercent == null
          ? ''
          : String(line.repeatedPrefixPercent),
      batchEligiblePercent:
        line.batchEligiblePercent == null
          ? ''
          : String(line.batchEligiblePercent),
    })) satisfies Workload[]

    onImport(mapped)
    setMessage(
      'Imported into the manual form. Complete any blank fields and validate before calculating.',
    )
    setMessageTone('success')
    setPreview(null)
  }

  return (
    <section
      className="intake-card"
      aria-labelledby="plain-intake-title"
      aria-busy={busy}
    >
      <div className="intake-heading">
        <div>
          <span className="step-label">OPTIONAL · AI-ASSISTED SETUP</span>
          <h3 id="plain-intake-title">
            Start with a description
          </h3>
          <p>
            Describe your providers, volume, and typical token use. We’ll
            translate it into fields you can review before calculating.
          </p>
        </div>
        <span className="ai-pill">Optional AI assist</span>
      </div>

      <label className="sr-only" htmlFor="workload-description">
        Describe your AI workload
      </label>

      <textarea
        id="workload-description"
        maxLength={4000}
        rows={3}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="For example: 80,000 customer-support requests each month, around 1,500 input tokens and 300 output tokens per request..."
      />

      <div className="intake-actions">
        <span>
          {description.length.toLocaleString()}/4,000 characters
        </span>
        <button
          type="button"
          className="primary-button"
          onClick={extract}
          disabled={busy}
        >
          {busy ? 'Reading workload…' : 'Review extracted details'}
        </button>
      </div>

      {message && (
        <p
          className="intake-message"
          data-state={messageTone}
          role={messageTone === 'error' ? 'alert' : 'status'}
        >
          {message}
        </p>
      )}

      {preview && (
        <div className="extraction-preview">
          <h4>Review extracted workloads</h4>

          {preview.map((line, index) => (
            <div
              className="extraction-row"
              key={`${line.provider}-${line.model}-${index}`}
            >
              <strong>
                Workload {index + 1}:{' '}
                {providers.find((provider) => provider.id === line.provider)
                  ?.name ?? 'Provider not identified'}{' '}
                /{' '}
                {providers
                  .flatMap((provider) => provider.models)
                  .find((model) => model.id === line.model)?.name ??
                  'Model not identified'}
              </strong>

              <p>
                Requests: {line.monthlyRequests ?? 'Not provided'} · Input:{' '}
                {line.avgInputTokens ?? 'Not provided'} tokens · Output:{' '}
                {line.avgOutputTokens ?? 'Not provided'} tokens
              </p>

              <p>
                Task: {line.taskType} · Quality: {line.qualityRequirement}
              </p>

              {line.inferredFields?.length > 0 && (
                <small>
                  AI-inferred: {line.inferredFields.join(', ')}
                </small>
              )}
            </div>
          ))}

          <button
            type="button"
            className="primary-button"
            onClick={useExtracted}
          >
            Add details to the form
          </button>
        </div>
      )}
    </section>
  )
}

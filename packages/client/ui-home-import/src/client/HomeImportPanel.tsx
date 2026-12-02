/**
 * The migration panel: what `enoa home import` would copy, and the action that
 * copies it. Reads the Host's migration routes so the panel and the command
 * report the same plan.
 */

import { useCallback, useEffect, useState } from 'react'
import type { HomeImportKey } from './locales.ts'

/** One category the Host would copy or skip. */
interface Step {
  category: string
  action: 'copy' | 'skip'
  reason: 'absent' | 'exists' | null
}

/** The Host's answer to `GET /home-import/api/status`. */
interface Status {
  source: string
  target: string
  sourceExists: boolean
  alreadyImported: boolean
  importedAt: string | null
  inUse: boolean
  reasons: string[]
  copyCount: number
  steps: Step[]
}

/** The one share this panel reads: translated copy for its own namespace. */
export interface HomeImportPanelProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: HomeImportKey) => string
}

/**
 * Render the plan, the in-use warning, and the import action.
 * @param props - locale seat supplying the translated copy.
 * @returns the panel element.
 */
export function HomeImportPanel(props: HomeImportPanelProps): React.ReactNode {
  const { t } = props
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetch('/home-import/api/status')
      if (!response.ok) throw new Error(String(response.status))
      setStatus(await response.json() as Status)
    } catch {
      setMessage(t('unavailable'))
    }
  }, [t])

  useEffect(() => { void load() }, [load])

  const applyImport = useCallback(async (force: boolean) => {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/home-import/api/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ force }),
      })
      const result = await response.json() as { ok: boolean; code?: string; copied?: string[]; message?: string }
      if (result.ok) setMessage(t('applied').replace('{categories}', (result.copied ?? []).join(', ')))
      else if (result.code === 'in-use') setMessage(t('inUse'))
      else setMessage(t('failed').replace('{message}', result.message ?? result.code ?? ''))
      await load()
    } catch (error) {
      setMessage(t('failed').replace('{message}', String(error)))
    } finally {
      setBusy(false)
    }
  }, [load, t])

  if (status === null) return <div>{message === '' ? t('panel') : message}</div>

  const steps = status.steps.map((step, index) => (
    <li key={`${step.category}-${index}`}>
      {step.action === 'copy' ? t('stepCopy') : t('stepSkip')} <strong>{step.category}</strong>
      {step.action === 'skip' && step.reason !== null
        ? ` — ${step.reason === 'absent' ? t('absent') : t('exists')}`
        : null}
    </li>
  ))

  const reason = status.alreadyImported && status.importedAt !== null
    ? t('alreadyImported').replace('{when}', status.importedAt)
    : status.copyCount === 0
      ? t('nothing')
      : null

  return (
    <section>
      <h2>{t('title')}</h2>
      <p>{t('intro')}</p>
      <dl>
        <dt>{t('source')}</dt>
        <dd>{status.source}</dd>
        <dt>{t('target')}</dt>
        <dd>{status.target}</dd>
      </dl>
      {reason === null ? <ul>{steps}</ul> : <p>{reason}</p>}
      {status.inUse && status.copyCount > 0 ? <p role="alert">{t('inUse')}</p> : null}
      {message === '' ? null : <p role="status">{message}</p>}
      {status.copyCount > 0
        ? (
          <p>
            <button type="button" disabled={busy || status.inUse} onClick={() => { void applyImport(false) }}>
              {busy ? t('applying') : t('apply')}
            </button>
            {status.inUse
              ? (
                <button type="button" disabled={busy} onClick={() => { void applyImport(true) }}>
                  {t('force')}
                </button>
              )
              : null}
          </p>
        )
        : (
          <p>
            <button type="button" disabled={busy} onClick={() => { void load() }}>{t('retry')}</button>
          </p>
        )}
    </section>
  )
}

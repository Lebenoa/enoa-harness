/**
 * The migration page: what would move, where from and to, and the action that
 * copies it. Every decision comes from the Host's plan, so this page never
 * scans a home itself.
 */

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HomeImportKey } from './locales.ts'
import css from './HomeImportPanel.module.css'

/** One category and the decision the Host reported. */
interface Step {
  category: string
  action: 'copy' | 'skip'
  reason: 'absent' | 'exists' | null
}

/** The Host's plan for one migration. */
interface Status {
  source: string
  target: string
  sourceExists: boolean
  alreadyImported: boolean
  importedAt: string | null
  inUse: boolean
  copyCount: number
  steps: Step[]
}

/** The shares this page reads. */
export interface HomeImportPanelProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: HomeImportKey) => string
}

/** Apply result fields the page reports. */
interface ApplyResult {
  ok: boolean
  code?: string
  copied?: string[]
  message?: string
}

/**
 * Render the migration page.
 * @param props - translated copy.
 * @returns the page element.
 */
export function HomeImportPanel(props: HomeImportPanelProps): React.ReactNode {
  const { t } = props
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const response = await fetch('/home-import/api/status')
      if (!response.ok) throw /* plain-error: the HTTP status is the message shown */ new Error(String(response.status))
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
      const result = await response.json() as ApplyResult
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

  const onRetry = useCallback((): void => { void load() }, [load])
  const onApply = useCallback((): void => { void applyImport(false) }, [applyImport])
  const onForce = useCallback((): void => { void applyImport(true) }, [applyImport])

  if (status === null) {
    return (
      <div className={css.panel}>
        <header className={css.header}>
          <h2 className={css.title}>{t('panel')}</h2>
        </header>
        {message === '' ? null : <p className={css.muted} role="status">{message}</p>}
      </div>
    )
  }

  const steps = status.steps.map((step, index) => {
    const reasonLabel = step.reason === 'absent' ? t('absent') : t('exists')
    return (
      <li className={css.step} key={`${step.category}-${index}`}>
        <span className={css.category}>{step.category}</span>
        <span className={[css.pill, step.action === 'copy' ? css.copy : css.skip].join(' ')}>
          {step.action === 'copy' ? t('stepCopy') : t('stepSkip')}
        </span>
        {step.action === 'skip' && step.reason !== null
          ? <span className={css.reason}>{reasonLabel}</span>
          : null}
      </li>
    )
  })

  const nothingToDo = status.copyCount === 0
  const actions = (() => {
    if (nothingToDo) {
      return <Button variant="outline" onClick={onRetry}>{t('retry')}</Button>
    }
    return (
      <>
        <Button
          variant="primary"
          disabled={busy || status.inUse}
          onClick={onApply}
        >
          {busy ? t('applying') : t('apply')}
        </Button>
        {status.inUse
          ? (
            <Button variant="outline" disabled={busy} onClick={onForce}>
              {t('force')}
            </Button>
          )
          : null}
      </>
    )
  })()

  return (
    <div className={css.panel}>
      <header className={css.header}>
        <h2 className={css.title}>{t('title')}</h2>
        <p className={css.intro}>{t('intro')}</p>
      </header>

      <div className={css.transfer}>
        <span className={css.endpoint}>
          <span className={css.endpointLabel}>{t('source')}</span>
          <span className={css.endpointPath}>{status.source}</span>
        </span>
        <span className={css.arrow} aria-hidden>→</span>
        <span className={css.endpoint}>
          <span className={css.endpointLabel}>{t('target')}</span>
          <span className={css.endpointPath}>{status.target}</span>
        </span>
      </div>

      {status.inUse ? <p className={css.notice}>{t('inUse')}</p> : null}
      {status.alreadyImported && status.importedAt !== null
        ? <p className={css.muted}>{t('alreadyImported').replace('{when}', status.importedAt)}</p>
        : null}

      {status.steps.length === 0 ? null : <ul className={css.steps}>{steps}</ul>}
      {nothingToDo ? <p className={css.muted}>{t('nothing')}</p> : null}

      <div className={css.actions}>
        {actions}
      </div>

      {message === '' ? null : <p className={css.result} role="status">{message}</p>}
    </div>
  )
}

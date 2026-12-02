/**
 * The bots panel: the registry as a list, one inline create form, and the
 * selected bot's two files.
 */

import { useCallback, useEffect, useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { BotsCreateDialog } from './BotsCreateDialog.tsx'
import { BotAvatar } from './BotAvatar.tsx'
import type { BotsKey } from './locales.ts'
import css from './BotsPanel.module.css'

/** One bot as the panel lists it. */
interface BotView {
  name: string
  role: string
}

/** A bot opened for inspection. */
interface BotDetail {
  name: string
  identity: string
  memory: string
}

/** The shares this panel reads. */
export interface BotsPanelProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: BotsKey) => string
}

/**
 * List bots, create one, and read or extend its memory.
 * @param props - translated copy.
 * @returns the panel element.
 */
export function BotsPanel(props: BotsPanelProps): React.ReactNode {
  const { t } = props
  const [bots, setBots] = useState<BotView[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<BotDetail | null>(null)
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/bots/api/bots')
      if (!response.ok) throw new Error(String(response.status))
      const body = await response.json() as { bots?: BotView[] }
      // The wire is a boundary: a body without the list is a refusal, not an empty registry.
      if (!Array.isArray(body.bots)) throw new Error('registry response carried no bot list')
      setBots(body.bots)
      setError('')
    } catch (failure) {
      setBots([])
      setError(t('registryError').replace('{message}', failure instanceof Error ? failure.message : String(failure)))
    }
  }, [t])

  useEffect(() => { void load() }, [load])

  const create = useCallback(async (request: { name: string; role: string; computer: string; agent: string }) => {
    try {
      const response = await fetch('/bots/api/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      })
      const body = await response.json() as { error?: string }
      if (!response.ok || body.error !== undefined) throw new Error(body.error ?? String(response.status))
      await load()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [load])

  const inspect = useCallback(async (botName: string) => {
    try {
      const response = await fetch(`/bots/api/bot?name=${encodeURIComponent(botName)}`)
      if (!response.ok) throw new Error(String(response.status))
      setOpen(await response.json() as BotDetail)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [])

  const remember = useCallback(async (botName: string) => {
    // The caller holds the open bot, and the button stays disabled until a note exists.
    setBusy(true)
    try {
      const response = await fetch('/bots/api/remember', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bot: botName, note }),
      })
      const body = await response.json() as { error?: string }
      if (!response.ok || body.error !== undefined) throw new Error(body.error ?? String(response.status))
      setNote('')
      await inspect(botName)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }, [inspect, note])

  const registry = bots === null
    ? <p className={css.empty}>{t('loading')}</p>
    : bots.length === 0
      ? <p className={css.empty}>{t('empty')}</p>
      : (
        <ul className={css.list}>
          {bots.map(bot => (
            <li key={bot.name}>
              <button type="button" className={css.row} onClick={() => { void inspect(bot.name) }}>
                <BotAvatar name={bot.name} />
                <span className={css.rowText}>
                  <span className={css.rowName}>{bot.name}</span>
                  {bot.role === '' ? null : <span className={css.rowRole}>{bot.role}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )

  return (
    <div className={css.panel}>
      <header className={css.header}>
        <div className={css.heading}>
          <h2 className={css.title}>{t('title')}</h2>
          <p className={css.intro}>{t('intro')}</p>
        </div>
        <Button variant="primary" onClick={() => { setCreating(true) }}>{t('create')}</Button>
      </header>
      {error === '' ? null : <p className={css.error} role="alert">{error}</p>}
      <div className={css.workspace}>
        <div>{registry}</div>
        {open === null ? <p className={css.placeholder}>{t('selectBot')}</p> : null}
        {open === null
          ? null
          : (
            <section className={css.detail}>
              <div className={css.detailHead}>
                <BotAvatar name={open.name} />
                <h3 className={css.detailName}>{open.name}</h3>
              </div>
              <div>
                <p className={css.fileLabel}>{t('identity')}</p>
                <pre className={css.file}>{open.identity}</pre>
              </div>
              <div>
                <p className={css.fileLabel}>{t('memory')}</p>
                <pre className={css.file}>{open.memory}</pre>
              </div>
              <div className={css.noteRow}>
                <span className={css.field}>
                  <Input
                    value={note}
                    aria-label={t('notePlaceholder')}
                    placeholder={t('notePlaceholder')}
                    onChange={(event) =>{  setNote(event.target.value) }}
                  />
                </span>
                <Button variant="outline" disabled={busy || note.trim() === ''} onClick={() => { void remember(open.name) }}>
                  {t('remember')}
                </Button>
              </div>
            </section>
          )}
      </div>

      <BotsCreateDialog
        t={t}
        open={creating}
        onClose={() =>{  setCreating(false) }}
        onCreate={create}
      />
    </div>
  )
}

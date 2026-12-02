/**
 * The bots panel: the registry, one create form, and a selected bot's files.
 */

import { useCallback, useEffect, useState } from 'react'
import type { BotsKey } from './locales.ts'

/** One bot as the panel lists it. */
interface BotView {
  name: string
  role: string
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
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [open, setOpen] = useState<{ name: string; identity: string; memory: string } | null>(null)
  const [note, setNote] = useState('')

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

  const create = useCallback(async () => {
    if (name.trim() === '') return
    setBusy(true)
    try {
      const response = await fetch('/bots/api/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, role }),
      })
      const body = await response.json() as { error?: string }
      if (!response.ok || body.error !== undefined) throw new Error(body.error ?? String(response.status))
      setName('')
      setRole('')
      await load()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }, [load, name, role])

  const inspect = useCallback(async (botName: string) => {
    try {
      const response = await fetch(`/bots/api/bot?name=${encodeURIComponent(botName)}`)
      if (!response.ok) throw new Error(String(response.status))
      setOpen(await response.json() as { name: string; identity: string; memory: string })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [])

  const remember = useCallback(async () => {
    if (open === null || note.trim() === '') return
    setBusy(true)
    try {
      const response = await fetch('/bots/api/remember', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bot: open.name, note }),
      })
      const body = await response.json() as { error?: string }
      if (!response.ok || body.error !== undefined) throw new Error(body.error ?? String(response.status))
      setNote('')
      await inspect(open.name)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }, [inspect, note, open])

  const list = bots === null
    ? <p>{t('loading')}</p>
    : bots.length === 0
      ? <p>{t('empty')}</p>
      : (
        <ul>
          {bots.map(bot => (
            <li key={bot.name}>
              <button type="button" onClick={() => { void inspect(bot.name) }}>
                {bot.name}{bot.role === '' ? '' : ` — ${bot.role}`}
              </button>
            </li>
          ))}
        </ul>
      )

  return (
    <section aria-label={t('panel')}>
      <h2>{t('title')}</h2>
      <p>{t('intro')}</p>
      <label>
        {t('nameLabel')}
        <input value={name} placeholder={t('namePlaceholder')} onChange={event => setName(event.target.value)} />
      </label>
      <input value={role} placeholder={t('rolePlaceholder')} onChange={event => setRole(event.target.value)} />
      <button type="button" disabled={busy || name.trim() === ''} onClick={() => { void create() }}>
        {busy ? t('creating') : t('create')}
      </button>
      {error === '' ? null : <p role="alert">{error}</p>}
      {list}
      {open === null
        ? null
        : (
          <section>
            <h3>{open.name}</h3>
            <h4>{t('identity')}</h4>
            <pre>{open.identity}</pre>
            <h4>{t('memory')}</h4>
            <pre>{open.memory}</pre>
            <input value={note} placeholder={t('notePlaceholder')} onChange={event => setNote(event.target.value)} />
            <button type="button" disabled={busy || note.trim() === ''} onClick={() => { void remember() }}>
              {t('remember')}
            </button>
          </section>
        )}
    </section>
  )
}

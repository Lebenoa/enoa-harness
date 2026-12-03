/**
 * The sidebar rows: one per bot, with an avatar and its name, shown above the
 * workspace region.
 */

import { useEffect, useState } from 'react'
import { BotAvatar } from './BotAvatar.tsx'
import type { BotsKey } from './locales.ts'
import css from './BotsSection.module.css'

/** One bot as the sidebar lists it. */
interface Row {
  name: string
  role: string
}

/** The shares these rows read. */
export interface BotsSectionProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: BotsKey) => string
  /** False in the collapsed rail, where only the avatar fits. */
  wide?: boolean
}

/** Called when a row is chosen; the panel entry carries the same id. */
export interface BotsSectionOwnerProps {
  /** Opens the bots panel. */
  open: () => void
}

/**
 * List the bots above the workspaces.
 * @param props - translated copy plus the owner's open callback.
 * @returns the section, or null when no bot exists.
 */
export function BotsSection(props: BotsSectionProps & Partial<BotsSectionOwnerProps>): React.ReactNode {
  const { t, open, wide = true } = props
  const [bots, setBots] = useState<Row[] | null>(null)

  useEffect(() => {
    // An object holds the flag so narrowing inside the callback cannot hide the check.
    const state = { live: true }
    void (async () => {
      try {
        const response = await fetch('/bots/api/bots')
        if (!response.ok) return
        const body = await response.json() as { bots?: Row[] }
        if (state.live && Array.isArray(body.bots)) setBots(body.bots)
      } catch {
        // A row that cannot read the Host stays absent; the panel reports the error.
        return
      }
    })()
    return () => { state.live = false }
  }, [])

  if (bots === null || bots.length === 0) return null

  return (
    <section className={css.section} aria-label={t('sectionLabel')}>
      <ul className={css.rows}>
        {bots.map(bot => (
          <li key={bot.name}>
            <button
              type="button"
              className={css.row}
              title={wide ? undefined : bot.name}
              aria-label={wide ? undefined : bot.name}
              onClick={() => { open?.() }}
            >
              <BotAvatar name={bot.name} />
              {wide ? <span className={css.name}>{bot.name}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

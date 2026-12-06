/**
 * The sidebar bot group: a collapsible header over one row per bot, above the
 * workspace region. The header keeps the rows out of the way when a profile has
 * many bots; the choice survives a reload per browser.
 */

import { useCallback, useEffect, useState } from 'react'
import { IconChevronDownOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { BotAvatar } from './BotAvatar.tsx'
import type { BotsKey } from './locales.ts'
import css from './BotsSection.module.css'

/** One bot as the sidebar lists it. */
interface Row {
  name: string
  role: string
  /** The session a click opens, once the bot has one. */
  sessionId: string | null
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
  /** Opens a bot's session in the standard Chat view. */
  openChat: (sessionId: string) => void
}

/** Storage key holding whether the group is open, per browser. */
const EXPANDED_KEY = 'bots.sidebar.expanded'
/** Region the header controls. */
const ROWS_ID = 'dsh-bots-sidebar-rows'

/**
 * Read the remembered state; storage can refuse and a first visit has none.
 * @returns whether the group starts open.
 */
function readExpanded(): boolean {
  try {
    return window.localStorage.getItem(EXPANDED_KEY) !== '0'
  } catch {
    // Storage refused: a first visit shows the rows.
    return true
  }
}

/**
 * List the bots above the workspaces, under a collapsible group header.
 * @param props - translated copy plus the owner's open callback.
 * @returns the section, or null when no bot exists.
 */
export function BotsSection(props: BotsSectionProps & Partial<BotsSectionOwnerProps>): React.ReactNode {
  const { t, open, openChat, wide = true } = props
  const [bots, setBots] = useState<Row[] | null>(null)
  const [expanded, setExpanded] = useState(readExpanded)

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

  const toggle = useCallback(() => {
    setExpanded((current) => {
      const next = !current
      try {
        window.localStorage.setItem(EXPANDED_KEY, next ? '1' : '0')
      } catch (_error) {
        // The group still toggles for this page when storage refuses the write.
      }
      return next
    })
  }, [])

  if (bots === null || bots.length === 0) return null

  const rows = (
    <ul className={css.rows} id={ROWS_ID}>
      {bots.map(bot => (
        <li key={bot.name}>
          <button
            type="button"
            className={css.row}
            title={wide ? undefined : bot.name}
            aria-label={wide ? undefined : bot.name}
            onClick={() => {
              // A bot with a session chats in the standard view; without one,
              // the panel creates it first.
              if (bot.sessionId == null) open?.()
              else openChat?.(bot.sessionId)
            }}
          >
            <BotAvatar name={bot.name} />
            {wide ? <span className={css.name}>{bot.name}</span> : null}
          </button>
        </li>
      ))}
    </ul>
  )

  // The rail has one icon column; a group header would not fit there.
  if (!wide) {
    return (
      <section className={css.section} aria-label={t('sectionLabel')}>
        {rows}
      </section>
    )
  }

  return (
    <section className={css.section} aria-label={t('sectionLabel')}>
      <button
        type="button"
        className={css.group}
        aria-expanded={expanded}
        aria-controls={ROWS_ID}
        onClick={toggle}
      >
        <span className={expanded ? css.chevronOpen : css.chevron}>{<IconChevronDownOutlineRegular />}</span>
        <span className={css.groupLabel}>{t('sectionLabel')}</span>
        <span className={css.count}>{bots.length}</span>
      </button>
      {expanded ? rows : null}
    </section>
  )
}

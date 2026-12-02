/**
 * The sidebar rows: one per bot, with an avatar and its name, shown above the
 * workspace region.
 */

import { useEffect, useState } from 'react'
import type { BotsKey } from './locales.ts'

/** One bot as the sidebar lists it. */
interface Row {
  name: string
  role: string
}

/** The shares these rows read. */
export interface BotsSectionProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: BotsKey) => string
}

/** Deterministic hues, so one bot looks the same after a reload. */
const HUES = [210, 268, 150, 24, 340, 185, 96, 15]

/**
 * Render one avatar: the bot's first character on a hue derived from its name.
 * @param props - the bot name to draw.
 * @returns the avatar element.
 */
function Avatar(props: { name: string }): React.ReactNode {
  let hash = 0
  for (const character of props.name) hash = (hash * 31 + character.charCodeAt(0)) % 997
  return (
    <span aria-hidden style={{ background: `hsl(${HUES[hash % HUES.length]} 55% 42%)`, color: '#fff' }}>
      {props.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

/**
 * List the bots above the workspaces.
 * @param props - translated copy.
 * @returns the section, or null when no bot exists.
 */
export function BotsSection(props: BotsSectionProps): React.ReactNode {
  const { t } = props
  const [bots, setBots] = useState<Row[] | null>(null)

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const response = await fetch('/bots/api/bots')
        if (!response.ok) return
        const body = await response.json() as { bots?: Row[] }
        if (live && Array.isArray(body.bots)) setBots(body.bots)
      } catch {
        // A row that cannot read the Host stays absent; the panel reports the error.
        return
      }
    })()
    return () => { live = false }
  }, [])

  if (bots === null || bots.length === 0) return null

  return (
    <section aria-label={t('sectionLabel')}>
      <h3>{t('sectionLabel')}</h3>
      <ul>
        {bots.map(bot => (
          <li key={bot.name}>
            <Avatar name={bot.name} />
            <span>{bot.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

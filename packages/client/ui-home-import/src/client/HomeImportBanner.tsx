/**
 * The first-run offer: when the Host reports a pre-rename home that has not been
 * imported, offer it once above the workspace region. Dismissing hides it for
 * this browser; the panel stays reachable from the navigation list.
 */

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HomeImportKey } from './locales.ts'
import css from './HomeImportBanner.module.css'

/** Whether status says there is something worth offering. */
interface Status {
  sourceExists: boolean
  alreadyImported: boolean
  copyCount: number
  source: string
}

/** The shares this offer reads. */
export interface HomeImportBannerProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: HomeImportKey) => string
  /** False in the collapsed rail, which cannot carry the offer sentence. */
  wide?: boolean
}

/** Storage key remembering one dismissed offer per source home. */
const DISMISSED_KEY = 'home-import.banner.dismissed'

/**
 * Render the offer, once.
 * @param props - translated copy plus the callback that opens the page.
 * @returns the offer, or null when there is nothing to offer.
 */
export function HomeImportBanner(props: HomeImportBannerProps & { openPanel: () => void }): React.ReactNode {
  const { t, openPanel, wide = true } = props
  const [status, setStatus] = useState<Status | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const response = await fetch('/home-import/api/status')
        if (!response.ok) return
        const body = await response.json() as Status
        if (live) setStatus(body)
      } catch {
        // An offer that cannot read the Host stays invisible; the page reports the error.
        return
      }
    })()
    return () => { live = false }
  }, [])

  const dismiss = useCallback((source: string) => {
    // Dismissing hides it for this page first; remembering it is best effort,
    // because private browsing can refuse storage entirely.
    setDismissed(true)
    try {
      window.localStorage.setItem(DISMISSED_KEY, source)
    } catch (_error) {
      // The page already hid the offer, so a refused write changes nothing here.
    }
  }, [])

  // The rail shows navigation only; the panel entry still reaches the page.
  if (!wide || status === null || dismissed) return null
  if (!status.sourceExists || status.alreadyImported || status.copyCount === 0) return null
  let remembered: string | null = null
  try {
    remembered = window.localStorage.getItem(DISMISSED_KEY)
  } catch (_error) {
    // Storage refused: nothing was remembered, so the offer simply shows.
  }
  if (remembered === status.source) return null

  return (
    <section className={css.offer} aria-label={t('panel')}>
      <svg className={css.icon} viewBox="0 0 24 24" width={16} height={16} aria-hidden fill="none"
        stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 11 8 7l5 4v7H3z" />
        <path d="M12 10h5m0 0-2-2m2 2-2 2" />
        <path d="M13 16h8v4h-8" />
      </svg>
      <span className={css.text}>{t('bannerOffer').replace('{source}', status.source)}</span>
      <span className={css.actions}>
        <Button size="sm" variant="primary" onClick={openPanel}>{t('apply')}</Button>
        <Button size="sm" variant="ghost" onClick={() => { dismiss(status.source) }}>{t('bannerDismiss')}</Button>
      </span>
    </section>
  )
}

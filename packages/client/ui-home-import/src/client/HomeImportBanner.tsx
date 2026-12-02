/**
 * The first-run offer: when the Host reports a pre-rename home that has not been
 * imported, list a one-line entry above the Workspaces region. Dismissing is
 * remembered per browser profile, so the offer does not nag; the panel stays
 * reachable from the sidebar for anyone who wants it later.
 */

import { useCallback, useEffect, useState } from 'react'
import type { HomeImportKey } from './locales.ts'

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
}

/** Storage key remembering one dismissed offer per source home. */
const DISMISSED_KEY = 'home-import.banner.dismissed'

/**
 * Render the offer, once.
 * @param props - locale seat and the callback that opens the panel.
 * @returns the banner, or null when there is nothing to offer.
 */
export function HomeImportBanner(props: HomeImportBannerProps & { openPanel: () => void }): React.ReactNode {
  const { t, openPanel } = props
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
        // A banner that cannot read the Host stays invisible; the panel reports the error.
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
    } catch {
      // The page already hid the offer, so a refused write changes nothing here.
    }
  }, [])

  if (status === null || dismissed) return null
  if (!status.sourceExists || status.alreadyImported || status.copyCount === 0) return null
  let remembered: string | null = null
  try {
    remembered = window.localStorage.getItem(DISMISSED_KEY)
  } catch {
    // Storage refused: nothing was remembered, so the offer simply shows.
  }
  if (remembered === status.source) return null

  return (
    <section aria-label={t('panel')}>
      <button type="button" onClick={openPanel}>{t('bannerOffer').replace('{source}', status.source)}</button>
      <button type="button" onClick={() => { dismiss(status.source) }}>{t('bannerDismiss')}</button>
    </section>
  )
}

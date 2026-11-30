/** Optional Settings-header action for restarting the complete Web Host process. */

import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './RestartHostAction.module.css'

/** Host capability for restarting this application process. */
export interface RestartHostInjected {
  /** Request graceful Host teardown and replacement startup. */
  restartHost: () => Promise<void>
}

/** Header-action props and the launcher-owned restart request. */
export type RestartHostProps = PropsRuntime<'settings.action'>
  & PropsLocale<'settings'> & InjectFace<RestartHostInjected>

/**
 * Render the Host restart action and require explicit confirmation.
 * @param props - localized action copy and the Host restart request.
 * @returns the action and its confirmation dialog.
 */
export function RestartHostAction({ restartHost, t }: RestartHostProps) {
  const [confirming, setConfirming] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [failed, setFailed] = useState(false)

  const restart = async (): Promise<void> => {
    setRestarting(true)
    setFailed(false)
    try {
      await restartHost()
      setConfirming(false)
    } catch {
      setFailed(true)
      setRestarting(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" disabled={restarting} onClick={() => { setConfirming(true) }}>
        {t('restartHost')}
      </Button>
      <Modal open={confirming} title={t('restartHost')} closeLabel={t('close')} shortcutModal="settings"
        onClose={() => { if (!restarting) { setConfirming(false); setFailed(false) } }}
        className={css.dialog as string}>
        <p className={css.description}>{t('restartHost.confirm')}</p>
        {failed && <p className={css.error} role="alert">{t('restartHost.failed')}</p>}
        <div className={css.actions}>
          <Button variant="outline" disabled={restarting} onClick={() => { setConfirming(false); setFailed(false) }}>
            {t('desktop.channel.unlock.cancel')}
          </Button>
          <Button variant="primary" disabled={restarting} onClick={() => { void restart() }}>
            {restarting ? t('restartHost.starting') : t('restartHost.confirmAction')}
          </Button>
        </div>
      </Modal>
    </>
  )
}

/** Preference writes and one-shot browser actions behind the Settings row. */

import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { NotificationSettings } from '../settings.ts'
import type { NotificationRowInjected } from './NotificationRow.tsx'
import type { NotificationCopy } from './notifier.ts'
import type { NotificationPermissionState } from './desktop.ts'

/** What the row's actions read from the plugin body. */
export interface RowActionsDeps {
  /** Host form owning the persisted fields. */
  readonly form: Pick<ConfigForm<NotificationSettings>, 'set'>
  /** Publish the current row state to the slot store. */
  readonly sync: () => void
  /** Play the chime. */
  readonly chime: () => void
  /**
   * Show a system notification when the browser allows it.
   * @param copy - localized content.
   */
  readonly notify: (copy: NotificationCopy) => void
  /** Localized preview copy. */
  readonly previewCopy: () => NotificationCopy
  /** Ask the browser for permission. */
  readonly requestPermission: () => Promise<NotificationPermissionState>
}

/** Row actions plus the write state the plugin mirrors into the store. */
export interface RowActions extends NotificationRowInjected {
  /** Field with a write in flight, when any. */
  readonly saving: () => keyof NotificationSettings | undefined
  /** Whether the last write was refused or failed. */
  readonly failed: () => boolean
}

/**
 * Build the row's actions. One write is in flight at a time; a refused or
 * failed write stays visible until the next attempt.
 * @param deps - form, row-state publication, and browser effects.
 * @returns setters, preview, permission request, and the current write state.
 */
export function createRowActions(deps: RowActionsDeps): RowActions {
  let saving: keyof NotificationSettings | undefined
  let failed = false
  return {
    saving: () => saving,
    failed: () => failed,
    setField: (field, value) => {
      saving = field
      failed = false
      deps.sync()
      deps.form.set(field, value).then((accepted) => {
        failed = !accepted
      }, () => {
        failed = true
      }).finally(() => {
        saving = undefined
        deps.sync()
      })
    },
    preview: () => {
      deps.chime()
      deps.notify(deps.previewCopy())
    },
    requestPermission: () => {
      void deps.requestPermission().then(() => { deps.sync() })
    },
  }
}

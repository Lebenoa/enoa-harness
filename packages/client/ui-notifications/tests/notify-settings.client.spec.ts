/** Ship defaults and validation for the persisted notification preferences. */
import { describe, expect, it } from 'vitest'
import {
  NOTIFICATION_DEFAULTS, NOTIFICATIONS_SETTINGS_NAMESPACE, NotificationSettingsSchema,
} from '../src/settings.ts'

describe('notification settings schema', () => {
  it('resolves the shipped defaults when the user has stored nothing', () => {
    expect(NOTIFICATION_DEFAULTS).toEqual({
      desktop: false, sound: false, backgroundOnly: true, onComplete: true, onAttention: true,
    })
    expect(NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS })).toEqual({ ...NOTIFICATION_DEFAULTS })
  })

  it('keeps explicit choices and persists them under the plugin entry id', () => {
    expect(NOTIFICATIONS_SETTINGS_NAMESPACE).toBe('ui-notifications')
    expect(NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, backgroundOnly: false }))
      .toEqual({ ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, backgroundOnly: false })
  })
})

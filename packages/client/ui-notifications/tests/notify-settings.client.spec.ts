/** Ship defaults and validation for the persisted notification preferences. */
import { describe, expect, it } from 'vitest'
import {
  NOTIFICATION_DEFAULTS, NOTIFICATIONS_SETTINGS_NAMESPACE, NotificationSettingsSchema,
} from '../src/settings.ts'

describe('notification settings schema', () => {
  it('resolves the shipped defaults when the user has stored nothing', () => {
    expect(NOTIFICATION_DEFAULTS).toEqual({
      desktop: false, sound: false, soundId: 'chime', volume: 100,
      backgroundOnly: true, onComplete: true, onAttention: true,
    })
    expect(NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS })).toEqual({ ...NOTIFICATION_DEFAULTS })
  })

  it('refuses a volume outside the percent range or off the integer step', () => {
    expect(() => NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, volume: -1 })).toThrow()
    expect(() => NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, volume: 201 })).toThrow()
    expect(() => NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, volume: 30.4 })).toThrow()
    expect(NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, volume: 30 }).volume).toBe(30)
    expect(NotificationSettingsSchema({ ...NOTIFICATION_DEFAULTS, volume: 150 }).volume).toBe(150)
  })

  it('keeps explicit choices and persists them under the plugin entry id', () => {
    expect(NOTIFICATIONS_SETTINGS_NAMESPACE).toBe('ui-notifications')
    expect(NotificationSettingsSchema({
      ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, soundId: 'pulse', backgroundOnly: false,
    })).toEqual({
      ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, soundId: 'pulse', backgroundOnly: false,
    })
  })
})

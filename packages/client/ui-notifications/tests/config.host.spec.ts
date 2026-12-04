/** Host half: volatile fields persisted through the Settings document. */
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import * as HostPlugin from '../src/index.ts'
import { liveConfig, omitsGeneratedPage } from '../../../settings/settings/tests/live-config.ts'
import { plainConfig } from '../../../settings/settings/src/schema.ts'
import { apply, Config } from '@deepseek-ai/dsh-client-ui-notifications'
import { NOTIFICATION_DEFAULTS } from '../src/settings.ts'

describe('ui-notifications host', () => {
  it('registers the seven volatile fields, persists edits, and rejects other values', async () => {
    const ctx = new Context()
    const configuration = await liveConfig(ctx, { Config, apply })
    const { fiber } = configuration
    expect(plainConfig(configuration.fiber.effectiveConfig)).toEqual({ ...NOTIFICATION_DEFAULTS })
    await configuration.update({ desktop: true, sound: true, soundId: 'bell', volume: 150, backgroundOnly: false })
    expect(plainConfig(configuration.fiber.effectiveConfig))
      .toEqual({
        ...NOTIFICATION_DEFAULTS, desktop: true, sound: true, soundId: 'bell', volume: 150, backgroundOnly: false,
      })
    await expect(configuration.update({ desktop: 'yes' })).rejects.toThrow()
    await expect(configuration.update({ volume: 201 })).rejects.toThrow()
    await expect(configuration.update({ soundId: 'klaxon' })).rejects.toThrow()
    await fiber.dispose()
  })
})

it('keeps its own instance off the generated Settings pages', () => omitsGeneratedPage(ctx => ctx.plugin(HostPlugin)))

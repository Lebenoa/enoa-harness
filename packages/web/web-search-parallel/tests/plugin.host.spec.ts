/**
 * The plugin registers the `parallel` search provider whose credential reads
 * the configured reference through the credentials helpers.
 */
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { liveConfig } from '../../../settings/settings/tests/live-config.ts'
import { plainConfig } from '../../../settings/settings/src/schema.ts'
import { apply, Config } from '../src/index.ts'
import { PARALLEL_SEARCH_PROVIDER_ID } from '../src/provider.ts'

describe('web-search-parallel host', () => {
  it('defaults its settings and registers the parallel provider ready only with a key', async () => {
    const ctx = new Context()
    const registered: { id: string; ready: () => Promise<boolean> }[] = []
    ctx.provide('web', {
      registerSearchProvider: (provider: { id: string; ready: () => Promise<boolean> }) => {
        registered.push(provider)
        return () => {}
      },
      registerFetchProvider: () => () => {},
    })
    const configuration = await liveConfig(ctx, { Config, apply })
    expect(plainConfig(configuration.fiber.effectiveConfig)).toEqual({ apiKeyEnv: 'PARALLEL_API_KEY', mode: 'advanced' })
    expect(registered.map(provider => provider.id)).toEqual([PARALLEL_SEARCH_PROVIDER_ID])
    // Without a key anywhere, the provider is registered but never ready; the
    // credentials helpers fall back to the launch environment.
    await expect(registered[0].ready()).resolves.toBe(false)
    process.env.PARALLEL_API_KEY = 'p-key'
    try {
      await expect(registered[0].ready()).resolves.toBe(true)
    } finally {
      delete process.env.PARALLEL_API_KEY
    }
    await configuration.fiber.dispose()
    expect(registered).toHaveLength(1)
  })
})

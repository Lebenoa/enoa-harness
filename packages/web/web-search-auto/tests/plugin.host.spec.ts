/**
 * The plugin registers the `auto` chain provider reading its order from the
 * live config and resolving members through the registry.
 */
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { liveConfig } from '../../../settings/settings/tests/live-config.ts'
import { plainConfig } from '../../../settings/settings/src/schema.ts'
import { apply, Config } from '../src/index.ts'
import { AUTO_SEARCH_PROVIDER_ID } from '../src/chain.ts'
import type { WebSearchProvider } from '@deepseek-ai/dsh-web'

describe('web-search-auto host', () => {
  it('defaults its chain and resolves members through the registry per search', async () => {
    const ctx = new Context()
    const registry = new Map<string, WebSearchProvider>()
    const registered: { id: string }[] = []
    ctx.provide('web', {
      registerSearchProvider: (provider: WebSearchProvider) => {
        registry.set(provider.id, provider)
        registered.push({ id: provider.id })
        return () => { registry.delete(provider.id) }
      },
      registerFetchProvider: () => () => {},
      getSearchProvider: (id: string) => registry.get(id),
    })
    const configuration = await liveConfig(ctx, { Config, apply })
    expect(plainConfig(configuration.fiber.effectiveConfig)).toEqual({ chain: 'parallel, exa' })
    expect(registered.map(provider => provider.id)).toEqual([AUTO_SEARCH_PROVIDER_ID])

    // A member registered after the chain provider is still found per search.
    const second = { id: 'exa', available: () => true, search: vi.fn(async () => ({ sources: [], truncated: false })) }
    registry.set('exa', second)
    const autoProvider = registry.get(AUTO_SEARCH_PROVIDER_ID)!
    await expect(autoProvider.search({ query: 'q' })).resolves.toEqual({ sources: [], truncated: false })
    expect(second.search).toHaveBeenCalledOnce()
    await configuration.fiber.dispose()
  })
})

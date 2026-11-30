/**
 * Register the fallback-chain search provider in `ctx.web` as `auto`. The
 * chain is a comma-separated list of registered search-provider ids, tried in
 * order; any registered provider can join by name, and members resolve per
 * search so plugins installed later join without a restart of this provider.
 * `web.searchProvider: auto` selects it.
 * @module @deepseek-ai/dsh-web-search-auto
 */
import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-web'
import { AutoSearchProvider, parseChain } from './chain.ts'

export { AUTO_SEARCH_PROVIDER_ID, AutoSearchProvider, parseChain } from './chain.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-auto'

/** The web seam this provider registers into. */
export const inject = ['web']

/** Settings read by the next search without re-registering the provider. */
export interface Config {
  /**
   * Comma-separated ids of the registered search providers to try in order.
   * Defaults to the bundled keyless pair; a provider installed later joins by
   * adding its id here.
   */
  chain: Volatile<string>
}

export const Config = z.object({
  chain: z.string().default('parallel, exa').volatile(),
})

/** Register the chain provider over one live settings section. */
export function apply(ctx: Context, config: Config): void {
  const provider = new AutoSearchProvider({
    getSearchProvider: id => ctx.web.getSearchProvider(id),
    resolveChain: () => parseChain(config.chain.get()),
    warn: (message) => { ctx.logger.warn(`web-search-auto: ${message}`) },
  })
  ctx.web.registerSearchProvider({
    id: provider.id,
    description: provider.description,
    available: () => provider.available(),
    // Members answer readiness themselves; the chain never gates on them.
    ready: () => provider.ready(),
    search: (request, signal) => provider.search(request, signal),
  })
}

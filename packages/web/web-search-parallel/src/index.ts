/**
 * Register Parallel Web Search in `ctx.web` as the `parallel` search provider.
 * Each search is one request: with the API key of the configured credential
 * reference it bills the key's Parallel account; without a key it uses the
 * public keyless Search MCP endpoint under its shared rate limits, so search
 * works with no login and no configuration. `web.searchProvider` selects the
 * provider.
 * @module @deepseek-ai/dsh-web-search-parallel
 */
import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { credentialRef, normalizeApiKey, resolveCredentialRef } from '@deepseek-ai/dsh-credentials'
import type {} from '@deepseek-ai/dsh-web'
import { ParallelSearchProvider } from './provider.ts'

export {
  PARALLEL_SEARCH_PROVIDER_ID, PARALLEL_SEARCH_URL, ParallelSearchProvider, mapSearchResponse,
} from './provider.ts'
export type { ParallelSearchMode, ParallelSearchOptions } from './provider.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-parallel'

/** The web seam this provider registers into. */
export const inject = ['web']

/** Settings read by the next search without re-registering the provider. */
export interface Config {
  /** Credential reference of the Parallel API key. Defaults to `PARALLEL_API_KEY`. */
  apiKeyEnv: Volatile<string>
  /** Search preset the API runs; `advanced` gives the highest quality and is the service's own default. */
  mode: Volatile<'turbo' | 'fast' | 'basic' | 'advanced'>
}

export const Config = z.object({
  apiKeyEnv: z.string().role('credential-ref').default('PARALLEL_API_KEY').volatile(),
  mode: z.union(['turbo', 'fast', 'basic', 'advanced'] as const).default('advanced').volatile(),
})

/** Register the Parallel search provider over one live settings section. */
export function apply(ctx: Context, config: Config): void {
  const reference = () => credentialRef(config.apiKeyEnv.get())
  const provider = new ParallelSearchProvider(() => ({
    resolveApiKey: async () => {
      const raw = await resolveCredentialRef(ctx, reference())
      if (raw === undefined) return undefined
      const normalized = normalizeApiKey(raw)
      return normalized.ok ? normalized.value : undefined
    },
  }))
  ctx.web.registerSearchProvider({
    id: provider.id,
    description: provider.description,
    available: () => provider.available(),
    // The keyless path needs no credential, so readiness never gates search.
    ready: () => provider.ready(),
    search: (request, signal) => provider.search(request, signal),
  })
}

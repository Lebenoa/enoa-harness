/**
 * Register Exa web search in `ctx.web` as the `exa` search provider. Each
 * search is one request to Exa's public Search MCP endpoint, keyless by
 * default under its shared rate limits; a configured `EXA_API_KEY` is sent
 * with the request to raise the limits, with no login anywhere.
 * `web.searchProvider` selects the provider.
 * @module @deepseek-ai/dsh-web-search-exa
 */
import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { credentialRef, normalizeApiKey, resolveCredentialRef } from '@deepseek-ai/dsh-credentials'
import type {} from '@deepseek-ai/dsh-web'
import { ExaSearchProvider } from './provider.ts'

export {
  EXA_SEARCH_MCP_URL, EXA_SEARCH_PROVIDER_ID, ExaSearchProvider, mapExaText, mapSearchResponse,
} from './provider.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-exa'

/** The web seam this provider registers into. */
export const inject = ['web']

/** Settings read by the next search without re-registering the provider. */
export interface Config {
  /** Credential reference of the optional Exa API key. Defaults to `EXA_API_KEY`. */
  apiKeyEnv: Volatile<string>
}

export const Config = z.object({
  apiKeyEnv: z.string().role('credential-ref').default('EXA_API_KEY').volatile(),
})

/** Register the Exa search provider over one live settings section. */
export function apply(ctx: Context, config: Config): void {
  const reference = () => credentialRef(config.apiKeyEnv.get())
  const provider = new ExaSearchProvider(() => ({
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

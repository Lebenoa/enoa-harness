/**
 * Parallel Web Search provider: one request per web search, with an API key
 * against the Search API or keyless through the public Search MCP endpoint.
 * @module @deepseek-ai/dsh-web-search-parallel/provider
 */
import { WebError } from '@deepseek-ai/dsh-web'
import type { WebSearchProvider, WebSearchRequest, WebSearchResult } from '@deepseek-ai/dsh-web'

/** Stable id the Parallel provider registers under in the search registry. */
export const PARALLEL_SEARCH_PROVIDER_ID = 'parallel'

/** Paid Search API endpoint; `x-api-key` authenticates each request. */
export const PARALLEL_SEARCH_URL = 'https://api.parallel.ai/v1/search'

/** Keyless Search MCP endpoint: JSON-RPC `tools/call`, no credential, shared rate limits. */
export const PARALLEL_SEARCH_MCP_URL = 'https://search.parallel.ai/mcp'

/** Search presets the paid API accepts; `advanced` is the service's own default. */
export type ParallelSearchMode = 'turbo' | 'fast' | 'basic' | 'advanced'

/** Endpoint and credential settings snapshotted for one search. */
export interface ParallelSearchOptions {
  /**
   * Read the API key for the NEXT search; undefined or blank selects the
   * keyless MCP path instead of failing.
   */
  resolveApiKey: () => Promise<string | undefined>
}

/**
 * Validate a Search response (paid API or MCP) and project its results into
 * the web service. Both surfaces return the same result shape.
 * @param response - untrusted JSON from the Search endpoint.
 * @returns sources in provider order; the first excerpt is the display
 *   `snippet`, the joined excerpts are the model-facing `summary`, and a
 *   nullable publication date is preserved.
 * @throws {@link WebError} when the response does not contain valid search results.
 */
export function mapSearchResponse(response: unknown): WebSearchResult {
  if (!isRecord(response) || !Array.isArray(response.results)) throw invalidResponse()
  const sources = response.results.map((item: unknown) => {
    if (!isRecord(item) || typeof item.url !== 'string' || item.url.length === 0 || !Array.isArray(item.excerpts)
      || !item.excerpts.every(excerpt => typeof excerpt === 'string')
      || (item.title !== null && typeof item.title !== 'string')
      || (item.publish_date !== null && typeof item.publish_date !== 'string')) {
      throw invalidResponse()
    }
    const excerpts = item.excerpts.filter(excerpt => excerpt.length > 0)
    return {
      url: item.url,
      ...typeof item.title === 'string' && item.title.length > 0 ? { title: item.title } : {},
      ...excerpts.length > 0 ? { snippet: excerpts[0], summary: excerpts.join('\n\n') } : {},
      ...typeof item.publish_date === 'string' && item.publish_date.length > 0
        ? { publishedAt: item.publish_date }
        : {},
    }
  })
  return { sources, truncated: false }
}

/**
 * Search through Parallel: an API key takes the paid Search API and no key
 * takes the keyless Search MCP endpoint, whose shared rate limits answer 429.
 */
export class ParallelSearchProvider implements WebSearchProvider {
  readonly id = PARALLEL_SEARCH_PROVIDER_ID
  /** Picker description: what this provider suits and what it costs or cannot do. */
  readonly description: NonNullable<WebSearchProvider['description']> = {
    en: 'Keyless by default with shared rate limits; an API key raises the limits and bills its Parallel account per search.',
    zh: '默认免密钥，共享速率限制；配置 API Key 可提高限额，并按次向其 Parallel 账号计费。',
    ja: '既定ではキー不要で共有レート制限。API キーを設定すると制限が緩和され、検索ごとにその Parallel アカウントに課金されます。',
    es: 'Sin clave de forma predeterminada, con límites compartidos; una clave de API los amplía y cobra cada búsqueda a su cuenta de Parallel.',
    fr: 'Sans clé par défaut, avec des limites partagées ; une clé de API les relève et facture chaque recherche au compte Parallel.',
    de: 'Standardmäßig ohne Schlüssel mit gemeinsamen Limits; ein API-Schlüssel erhöht sie und stellt jede Suche dem Parallel-Konto in Rechnung.',
    ru: 'По умолчанию без ключа и с общими лимитами; ключ API поднимает лимиты и тарифицирует каждый поиск на аккаунт Parallel.',
    pt: 'Sem chave por padrão, com limites compartilhados; uma chave de API os eleva e cobra cada pesquisa à conta Parallel.',
  }

  /**
   * @param resolveOptions - the options for the NEXT search, read once at each
   *   search's entry so one search never mixes two settings sections.
   */
  constructor(private readonly resolveOptions: () => ParallelSearchOptions) {}

  /** Keyless search needs no credential, so the provider is always usable. */
  available(): boolean {
    return true
  }

  /** Keyless search is always ready; a key only raises the rate limits. */
  ready(): Promise<boolean> {
    return Promise.resolve(true)
  }

  async search(request: WebSearchRequest, signal?: AbortSignal): Promise<WebSearchResult> {
    const { resolveApiKey } = this.resolveOptions()
    const key = await resolveApiKey()
    if (key === undefined) return await dispatchKeyless(request, signal)
    return await dispatchPaid(request, key, signal)
  }
}

/** Send one paid search and validate its response. */
async function dispatchPaid(request: WebSearchRequest, apiKey: string, signal?: AbortSignal): Promise<WebSearchResult> {
  let response: Response
  try {
    response = await fetch(PARALLEL_SEARCH_URL, {
      method: 'POST',
      // A credential-bearing request must not follow a redirect: the target
      // would receive the key. The configured endpoint receives the request.
      redirect: 'error',
      headers: {
        'x-api-key': apiKey,
        'content-type': 'application/json',
        'accept': 'application/json',
        'user-agent': USER_AGENT,
      },
      body: JSON.stringify({ search_queries: [request.query], mode: 'advanced' }),
      ...signal === undefined ? {} : { signal },
    })
  } catch (error: unknown) {
    throw requestFailed(error, signal)
  }
  if (!response.ok) {
    throw new WebError(await failureMessage(response), response.status === 401 || response.status === 403
      ? 'WEB_PROVIDER_CREDENTIAL_MISSING'
      : 'WEB_PROVIDER_ERROR')
  }
  return mapSearchResponse(await decode(response, signal))
}

/** Send one keyless search through the public Search MCP endpoint. */
async function dispatchKeyless(request: WebSearchRequest, signal?: AbortSignal): Promise<WebSearchResult> {
  let response: Response
  try {
    response = await fetch(PARALLEL_SEARCH_MCP_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/event-stream',
        'user-agent': USER_AGENT,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `dsh-${Date.now().toString(36)}`,
        method: 'tools/call',
        params: { name: 'web_search', arguments: { objective: request.query, search_queries: [request.query] } },
      }),
      ...signal === undefined ? {} : { signal },
    })
  } catch (error: unknown) {
    throw requestFailed(error, signal)
  }
  if (!response.ok) {
    // The keyless endpoint's own 429 is its shared rate limit; a configured
    // key is the recovery the message names.
    const message = response.status === 429
      ? 'Parallel keyless search hit its shared rate limit (HTTP 429). A configured Parallel API key raises the limits.'
      : `Parallel Search MCP error (HTTP ${response.status})`
    throw new WebError(await withFailureDetail(response, message), 'WEB_PROVIDER_ERROR')
  }
  return decodeMcp(await decode(response, signal), signal)
}

/** Decode a JSON response body under cancellation. */
async function decode(response: Response, signal?: AbortSignal): Promise<unknown> {
  try {
    return await response.json()
  } catch (error: unknown) {
    if (signal?.aborted === true || isAbortError(error)) throw aborted(signal, error)
    throw new WebError(`Parallel returned an unprocessable response body: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
  }
}

/** Unwrap the MCP tool result and validate the search payload it carries. */
function decodeMcp(payload: unknown, signal?: AbortSignal): WebSearchResult {
  const result = isRecord(payload) ? payload.result : undefined
  const unwrapped = unwrapMcpResult(result)
  if (unwrapped === undefined) throw invalidResponse()
  try {
    return mapSearchResponse(unwrapped)
  } catch (error: unknown) {
    if (signal?.aborted === true || isAbortError(error)) throw aborted(signal, error)
    throw error
  }
}

/**
 * Extract the search payload from an MCP `tools/call` result: the structured
 * content when present, otherwise the first text item whose JSON parses.
 * @returns the payload, or undefined when the result holds none.
 */
function unwrapMcpResult(result: unknown): unknown {
  if (!isRecord(result) || result.isError === true) return undefined
  if (result.structuredContent !== undefined) return result.structuredContent
  if (!Array.isArray(result.content)) return undefined
  for (const item of result.content) {
    if (!isRecord(item) || item.type !== 'text' || typeof item.text !== 'string') continue
    try {
      return JSON.parse(item.text) as unknown
    } catch (_notJson) {
      continue
    }
  }
  return undefined
}

/** The failure of a request that never completed, cancellation first. */
function requestFailed(error: unknown, signal?: AbortSignal): WebError {
  if (signal?.aborted === true || isAbortError(error)) return aborted(signal, error)
  return new WebError(`Parallel web request failed: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
}

/** Include the upstream failure detail when the error body names one. */
async function failureMessage(response: Response): Promise<string> {
  return await withFailureDetail(response, `Parallel Search API error (HTTP ${response.status})`)
}

/** Append the parsed upstream failure detail to `message` when the body names one. */
async function withFailureDetail(response: Response, message: string): Promise<string> {
  try {
    const parsed: unknown = await response.json()
    if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.message === 'string' && parsed.error.message.length > 0) {
      return `${message}: ${parsed.error.message}`
    }
  } catch (_unreadableBody) {
    // The HTTP status is already in the message; a non-JSON error body can
    // only have cost a richer provider message.
  }
  return message
}

/** True for a fetch/`AbortSignal` abort, surfaced as `WEB_ABORTED`. */
function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** The provider's stable cancellation error, retaining the caller's reason. */
function aborted(signal: AbortSignal | undefined, fallback?: unknown): WebError {
  return new WebError('Parallel web request aborted', 'WEB_ABORTED', {
    cause: signal?.aborted === true ? signal.reason : fallback,
  })
}

/** Narrow a remote JSON object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Report malformed upstream JSON without embedding response content. */
function invalidResponse(): WebError {
  return new WebError('Parallel returned an invalid response body', 'WEB_PROVIDER_ERROR')
}

/** Explicit product agent, never a browser disguise. */
const USER_AGENT = 'deepseek-harness/0.0.1'

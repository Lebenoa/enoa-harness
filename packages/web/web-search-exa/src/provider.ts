/**
 * Exa web search provider: one request per web search through Exa's public
 * MCP endpoint, keyless by default and with higher limits under an API key.
 * @module @deepseek-ai/dsh-web-search-exa/provider
 */
import { WebError } from '@deepseek-ai/dsh-web'
import type { WebSearchProvider, WebSearchRequest, WebSearchResult } from '@deepseek-ai/dsh-web'

/** Stable id the Exa provider registers under in the search registry. */
export const EXA_SEARCH_PROVIDER_ID = 'exa'

/** Public Search MCP endpoint; JSON-RPC `tools/call`, SSE responses. */
export const EXA_SEARCH_MCP_URL = 'https://mcp.exa.ai/mcp'

/** Endpoint and credential settings snapshotted for one search. */
export interface ExaSearchOptions {
  /**
   * Read the API key for the NEXT search; a present key raises the shared
   * rate limits, and undefined or blank stays keyless.
   */
  resolveApiKey: () => Promise<string | undefined>
}

/**
 * Validate a Search result payload (`results`) and project it into the web
 * service.
 * @param response - untrusted JSON with a `results` array.
 * @returns sources in provider order; the first excerpt is the display
 *   `snippet`, the joined excerpts are the model-facing `summary`, and a
 *   nullable publication date is preserved.
 * @throws {@link WebError} when the response does not contain valid search results.
 */
export function mapSearchResponse(response: unknown): WebSearchResult {
  if (!isRecord(response) || !Array.isArray(response.results)) throw invalidResponse()
  const sources = response.results.map((item: unknown) => {
    if (!isRecord(item) || typeof item.url !== 'string' || item.url.length === 0
      || (item.title !== null && typeof item.title !== 'string')
      || (item.publishedDate !== null && typeof item.publishedDate !== 'string')) {
      throw invalidResponse()
    }
    let highlights: string[]
    if (Array.isArray(item.highlights)) {
      highlights = item.highlights.filter((excerpt): excerpt is string => typeof excerpt === 'string' && excerpt.length > 0)
    } else if (typeof item.text === 'string' && item.text.length > 0) {
      highlights = [item.text]
    } else {
      highlights = []
    }
    return {
      url: item.url,
      ...typeof item.title === 'string' && item.title.length > 0 ? { title: item.title } : {},
      ...highlights.length > 0
        ? { snippet: highlights[0], summary: highlights.join('\n\n') }
        : {},
      ...typeof item.publishedDate === 'string' && item.publishedDate.length > 0
        ? { publishedAt: item.publishedDate }
        : {},
    }
  })
  return { sources, truncated: false }
}

/**
 * Parse the MCP text report into sources. One block per result opens with
 * `Title:`, and a `---` separator can also occur inside highlights, so blocks
 * are split on `Title:` line starts and a block without a URL is skipped.
 * @param content - the untrusted text of one MCP content item.
 * @returns the parsed sources, empty when the text holds none.
 */
export function mapExaText(content: string): WebSearchResult {
  const blocks = content.split(/\n(?=Title: )/u)
    .map(block => block.replace(/\n-{3,}\s*$/u, '').trim())
    .filter(block => block.startsWith('Title: '))
  const sources = blocks.map((block) => {
    const url = /^URL: (\S+)$/mu.exec(block)?.[1]
    if (url === undefined) return undefined
    const title = /^Title: (.+)$/mu.exec(block)?.[1]
    const published = /^Published: (.+)$/mu.exec(block)?.[1]
    const at = block.indexOf('Highlights:\n')
    const highlights = at >= 0 ? block.slice(at + 'Highlights:\n'.length).trim() : ''
    const firstLine = highlights.split('\n', 1)[0]?.trim() ?? ''
    return {
      url,
      ...title !== undefined && title !== 'N/A' && title.length > 0 ? { title } : {},
      ...highlights.length > 0 ? { snippet: firstLine, summary: highlights } : {},
      ...published !== undefined && published !== 'N/A' && published.length > 0 ? { publishedAt: published } : {},
    }
  }).filter(source => source !== undefined)
  return { sources, truncated: false }
}

/**
 * Search through Exa: keyless against the public Search MCP endpoint, whose
 * shared rate limits answer 429; an API key raises the limits and is sent
 * with the same request.
 */
export class ExaSearchProvider implements WebSearchProvider {
  readonly id = EXA_SEARCH_PROVIDER_ID
  /** Picker description: what this provider suits and what it costs or cannot do. */
  readonly description: NonNullable<WebSearchProvider['description']> = {
    en: 'Keyless by default with shared rate limits; an API key raises the limits.',
    zh: '默认免密钥，共享速率限制；配置 API Key 可提高限额。',
    ja: '既定ではキー不要で共有レート制限。API キーを設定すると制限が緩和されます。',
    es: 'Sin clave de forma predeterminada, con límites compartidos; una clave de API los amplía.',
    fr: 'Sans clé par défaut, avec des limites partagées ; une clé de API les relève.',
    de: 'Standardmäßig ohne Schlüssel mit gemeinsamen Limits; ein API-Schlüssel erhöht sie.',
    ru: 'По умолчанию без ключа и с общими лимитами; ключ API поднимает лимиты.',
    pt: 'Sem chave por padrão, com limites compartilhados; uma chave de API os eleva.',
  }

  /**
   * @param resolveOptions - the options for the NEXT search, read once at each
   *   search's entry so one search never mixes two settings sections.
   */
  constructor(private readonly resolveOptions: () => ExaSearchOptions) {}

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
    return await dispatch(request, key, signal)
  }
}

/** Send one MCP search and project its result. */
async function dispatch(request: WebSearchRequest, apiKey: string | undefined, signal?: AbortSignal): Promise<WebSearchResult> {
  let response: Response
  try {
    response = await fetch(EXA_SEARCH_MCP_URL, {
      method: 'POST',
      // No credential leaves with a redirect on the authenticated path, and
      // the keyless request loses nothing by the same strictness.
      redirect: 'error',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json, text/event-stream',
        'user-agent': USER_AGENT,
        ...apiKey === undefined ? {} : { 'x-api-key': apiKey },
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: `dsh-${Date.now().toString(36)}`,
        method: 'tools/call',
        params: { name: 'web_search_exa', arguments: { query: request.query } },
      }),
      ...signal === undefined ? {} : { signal },
    })
  } catch (error: unknown) {
    throw requestFailed(error, signal)
  }
  if (!response.ok) {
    const message = response.status === 429
      ? 'Exa keyless search hit its shared rate limit (HTTP 429). A configured Exa API key raises the limits.'
      : `Exa Search MCP error (HTTP ${response.status})`
    throw new WebError(await withFailureDetail(response, message), 'WEB_PROVIDER_ERROR')
  }
  const payload = await decode(response, signal)
  const result = unwrapMcpResult(isRecord(payload) ? payload.result : undefined)
  if (result === undefined) throw invalidResponse()
  try {
    // The tool answers either structured JSON with a `results` array or its
    // formatted text report; both project into the same source shape.
    if (Array.isArray(isRecord(result) ? result.results : undefined)) return mapSearchResponse(result)
    return mapExaText(typeof result === 'string' ? result : '')
  } catch (error: unknown) {
    if (signal?.aborted === true || isAbortError(error)) throw aborted(signal, error)
    throw error
  }
}

/**
 * Unwrap one MCP `tools/call` result: the structured content when present,
 * otherwise the text of the first content item, else the whole value.
 * @returns the unwrapped content, or undefined when the result holds none.
 */
function unwrapMcpResult(result: unknown): unknown {
  if (!isRecord(result)) return undefined
  if (result.isError === true) {
    const detail = firstMcpText(result)
    throw new WebError(detail === undefined ? 'Exa Search MCP returned an error' : `Exa Search MCP error: ${detail}`, 'WEB_PROVIDER_ERROR')
  }
  if (result.structuredContent !== undefined) return result.structuredContent
  const text = firstMcpText(result)
  return text ?? (Array.isArray(result.content) ? undefined : result)
}

/** The text of the first MCP content item, when one exists. */
function firstMcpText(result: unknown): string | undefined {
  if (!isRecord(result) || !Array.isArray(result.content)) return undefined
  for (const item of result.content) {
    if (isRecord(item) && item.type === 'text' && typeof item.text === 'string' && item.text.trim().length > 0) {
      return item.text
    }
  }
  return undefined
}

/** Read the body: JSON when the content type says so, else SSE data frames. */
async function decode(response: Response, signal?: AbortSignal): Promise<unknown> {
  try {
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('text/event-stream')) {
      for (const frame of parseSse(await response.text())) {
        if (isRecord(frame) && isRecord(frame.error) && typeof frame.error.message === 'string' && frame.error.message.length > 0) {
          throw new WebError(`Exa Search MCP error: ${frame.error.message}`, 'WEB_PROVIDER_ERROR')
        }
        if (isRecord(frame) && frame.result !== undefined) return frame
      }
      throw invalidResponse()
    }
    return await response.json()
  } catch (error: unknown) {
    if (error instanceof WebError) throw error
    if (signal?.aborted === true || isAbortError(error)) throw aborted(signal, error)
    throw new WebError(`Exa returned an unprocessable response body: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
  }
}

/** Parse every JSON `data:` frame of an SSE body, skipping non-JSON lines. */
function parseSse(body: string): unknown[] {
  const frames: unknown[] = []
  for (const line of body.split('\n')) {
    if (!line.startsWith('data:')) continue
    const raw = line.slice('data:'.length).trim()
    if (raw.length === 0 || raw === '[DONE]') continue
    try {
      frames.push(JSON.parse(raw))
    } catch (_notJson) {
      continue
    }
  }
  return frames
}

/** The failure of a request that never completed, cancellation first. */
function requestFailed(error: unknown, signal?: AbortSignal): WebError {
  if (signal?.aborted === true || isAbortError(error)) return aborted(signal, error)
  return new WebError(`Exa web request failed: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
}

/** Append the parsed upstream failure detail to `message` when the body names one. */
async function withFailureDetail(response: Response, message: string): Promise<string> {
  // The HTTP status is already in the message; a non-JSON error body can only
  // have cost a richer provider message.
  const parsed: unknown = await response.json().catch(() => undefined)
  if (isRecord(parsed) && isRecord(parsed.error) && typeof parsed.error.message === 'string' && parsed.error.message.length > 0) {
    return `${message}: ${parsed.error.message}`
  }
  return message
}

/** True for a fetch/`AbortSignal` abort, surfaced as `WEB_ABORTED`. */
function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** The provider's stable cancellation error, retaining the caller's reason. */
function aborted(signal: AbortSignal | undefined, fallback?: unknown): WebError {
  return new WebError('Exa web request aborted', 'WEB_ABORTED', {
    cause: signal?.aborted === true ? signal.reason : fallback,
  })
}

/** Narrow a remote JSON object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Report malformed upstream JSON without embedding response content. */
function invalidResponse(): WebError {
  return new WebError('Exa returned an invalid response body', 'WEB_PROVIDER_ERROR')
}

/** Explicit product agent, never a browser disguise. */
const USER_AGENT = 'deepseek-harness/0.0.1'

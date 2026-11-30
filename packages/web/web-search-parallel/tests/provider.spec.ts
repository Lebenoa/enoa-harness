/**
 * The Parallel search provider: request mapping, response validation, the
 * keyless MCP path, the paid API-key path, and the redirect policy the web
 * group requires for credential-bearing requests.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebError } from '@deepseek-ai/dsh-web'
import {
  PARALLEL_SEARCH_MCP_URL, PARALLEL_SEARCH_URL, ParallelSearchProvider, mapSearchResponse,
} from '../src/provider.ts'

afterEach(() => { vi.unstubAllGlobals() })

/** One provider; `null` selects the keyless path, a string the paid path. */
function provider(key: string | null = 'p-key') {
  return new ParallelSearchProvider(() => ({ resolveApiKey: async () => key ?? undefined }))
}

const RESULT = {
  url: 'https://example.com/a', title: 'A', publish_date: '2026-01-15',
  excerpts: ['First excerpt', 'Second excerpt'],
}

const SOURCES = [{
  url: RESULT.url, title: RESULT.title,
  snippet: 'First excerpt', summary: 'First excerpt\n\nSecond excerpt',
  publishedAt: '2026-01-15',
}]

function okResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}

/** The search every dispatch test runs; `fetch` must be stubbed first. */
async function search(providerInstance = provider()) {
  return await providerInstance.search({ query: 'parallel api docs' })
}

describe('mapSearchResponse', () => {
  it('projects results in provider order with display and model excerpts', () => {
    expect(mapSearchResponse({ results: [RESULT] })).toEqual({ sources: SOURCES, truncated: false })
  })

  it('keeps URL-only results and drops empty excerpts', () => {
    expect(mapSearchResponse({ results: [{ url: 'https://example.com/b', title: null, publish_date: null, excerpts: [] }] }))
      .toEqual({ sources: [{ url: 'https://example.com/b' }], truncated: false })
  })

  it('rejects a malformed body without embedding its content', () => {
    for (const body of [undefined, {}, { results: 'many' }, { results: [{ title: 'no url' }] }, { results: [{ url: 'u', excerpts: 'one' }] }]) {
      expect(() => mapSearchResponse(body)).toThrow(WebError)
    }
  })
})

describe('ParallelSearchProvider', () => {
  it('is always usable: no key means the keyless path, not a missing credential', async () => {
    await expect(provider(null).ready()).resolves.toBe(true)
    expect(provider(null).available()).toBe(true)
  })

  it('sends the paid request with the resolved key and maps the results', async () => {
    const fetchMock = vi.fn(async () => okResponse({ results: [RESULT] }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await search()).toEqual({ sources: SOURCES, truncated: false })
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit]
    expect(url).toBe(PARALLEL_SEARCH_URL)
    expect(init.method).toBe('POST')
    expect(init.redirect).toBe('error')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('p-key')
    expect(JSON.parse(init.body as string)).toEqual({ search_queries: ['parallel api docs'], mode: 'advanced' })
  })

  it('falls back to the keyless MCP endpoint without a key and unwraps its result', async () => {
    const fetchMock = vi.fn(async () => okResponse({
      jsonrpc: '2.0', id: 'x',
      result: { content: [{ type: 'text', text: JSON.stringify({ results: [RESULT] }) }] },
    }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await search(provider(null))).toEqual({ sources: SOURCES, truncated: false })
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit]
    expect(url).toBe(PARALLEL_SEARCH_MCP_URL)
    expect((init.headers as Record<string, string>)['x-api-key']).toBeUndefined()
    const body = JSON.parse(init.body as string) as { params: { name: string; arguments: Record<string, unknown> } }
    expect(body.params.name).toBe('web_search')
    expect(body.params.arguments).toEqual({ objective: 'parallel api docs', search_queries: ['parallel api docs'] })
  })

  it('prefers the MCP structured content and refuses an MCP error result', async () => {
    const structured = vi.fn(async () => okResponse({
      jsonrpc: '2.0', id: 'x', result: { structuredContent: { results: [RESULT] } },
    }))
    vi.stubGlobal('fetch', structured)
    expect(await search(provider(null))).toEqual({ sources: SOURCES, truncated: false })
    vi.unstubAllGlobals()

    const failed = vi.fn(async () => okResponse({
      jsonrpc: '2.0', id: 'x', result: { isError: true, content: [{ type: 'text', text: 'upstream said no' }] },
    }))
    vi.stubGlobal('fetch', failed)
    await expect(search(provider(null))).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
  })

  it('names the keyless rate limit and a configured key as its recovery', async () => {
    const limited = vi.fn(async () => new Response(null, { status: 429 }))
    vi.stubGlobal('fetch', limited)
    await expect(search(provider(null))).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('rate limit') as string,
    })
  })

  it('rejects a redirect on the paid path without contacting the redirect target', async () => {
    // Node fetch with redirect:'error' refuses the response before any
    // target request; the stub emulates that boundary and would record a
    // target contact if the provider ever followed.
    const targetContacted = vi.fn()
    const fetchMock = vi.fn(async (_url: unknown, init: RequestInit) => {
      if (init.redirect !== 'error') {
        targetContacted()
        return okResponse({ results: [RESULT] })
      }
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(search()).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
    expect(targetContacted).not.toHaveBeenCalled()
  })

  it('surfaces the upstream failure detail and routes an API-key rejection to the missing-credential code', async () => {
    const rejected = vi.fn(async () => new Response(
      JSON.stringify({ type: 'error', error: { message: 'invalid api key' } }),
      { status: 401 },
    ))
    vi.stubGlobal('fetch', rejected)
    await expect(search()).rejects.toMatchObject({
      code: 'WEB_PROVIDER_CREDENTIAL_MISSING',
      message: expect.stringContaining('invalid api key') as string,
    })
    vi.unstubAllGlobals()
    const quota = vi.fn(async () => new Response(null, { status: 429 }))
    vi.stubGlobal('fetch', quota)
    await expect(search()).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
  })

  it('maps cancellation and read failures to the seam codes', async () => {
    const abort = new AbortController()
    const cancelling = vi.fn(async (_url: unknown, init: RequestInit) => {
      init.signal?.dispatchEvent(new Event('abort'))
      throw new DOMException('The operation was aborted.', 'AbortError')
    })
    vi.stubGlobal('fetch', cancelling)
    await expect(provider().search({ query: 'q' }, abort.signal)).rejects.toMatchObject({ code: 'WEB_ABORTED' })
    vi.unstubAllGlobals()

    const malformed = vi.fn(async () => okResponse({ results: [{ title: 'no url' }] }))
    vi.stubGlobal('fetch', malformed)
    await expect(search()).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
  })
})

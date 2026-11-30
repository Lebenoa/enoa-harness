/**
 * The Exa search provider: MCP result unwrapping (SSE and JSON), the text
 * report parser, credential handling, and the redirect policy the web group
 * requires for credential-bearing requests.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebError } from '@deepseek-ai/dsh-web'
import { EXA_SEARCH_MCP_URL, ExaSearchProvider, mapExaText, mapSearchResponse } from '../src/provider.ts'

afterEach(() => { vi.unstubAllGlobals() })

/** One provider; `null` stays keyless, a string sends the key. */
function provider(key: string | null = null) {
  return new ExaSearchProvider(() => ({ resolveApiKey: async () => key ?? undefined }))
}

const TEXT_RESPONSE = [
  'Title: First result',
  'URL: https://example.com/a',
  'Published: 2026-01-15',
  'Author: someone',
  'Highlights:',
  'First highlight line',
  '',
  'Second highlight line',
  '',
  '---',
  '',
  'Title: Second result',
  'URL: https://example.com/b',
  'Published: N/A',
  'Author: N/A',
  'Highlights:',
  'only highlight',
].join('\n')

/** Wrap an MCP content payload in the SSE frame shape the endpoint returns. */
function sseResponse(payload: unknown): Response {
  return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: 'x', result: payload })}\n\n`, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  })
}

/** The search every dispatch test runs; `fetch` must be stubbed first. */
async function search(providerInstance = provider()) {
  return await providerInstance.search({ query: 'exa mcp docs' })
}

describe('mapSearchResponse', () => {
  it('projects structured results with display and model excerpts', () => {
    expect(mapSearchResponse({
      results: [{ url: 'https://example.com/a', title: 'A', publishedDate: '2026-01-15', highlights: ['h1', 'h2'] }],
    })).toEqual({
      sources: [{ url: 'https://example.com/a', title: 'A', snippet: 'h1', summary: 'h1\n\nh2', publishedAt: '2026-01-15' }],
      truncated: false,
    })
  })

  it('uses a full text field when highlights are absent', () => {
    expect(mapSearchResponse({ results: [{ url: 'https://example.com/b', title: null, publishedDate: null, text: 'body text' }] }))
      .toEqual({ sources: [{ url: 'https://example.com/b', snippet: 'body text', summary: 'body text' }], truncated: false })
  })

  it('rejects a malformed body without embedding its content', () => {
    for (const body of [undefined, {}, { results: 'many' }, { results: [{ title: 'no url' }] }]) {
      expect(() => mapSearchResponse(body)).toThrow(WebError)
    }
  })
})

describe('mapExaText', () => {
  it('parses each Title block into a source, dropping N/A metadata', () => {
    expect(mapExaText(TEXT_RESPONSE)).toEqual({
      sources: [
        {
          url: 'https://example.com/a', title: 'First result', publishedAt: '2026-01-15',
          snippet: 'First highlight line', summary: 'First highlight line\n\nSecond highlight line',
        },
        { url: 'https://example.com/b', title: 'Second result', snippet: 'only highlight', summary: 'only highlight' },
      ],
      truncated: false,
    })
  })

  it('skips blocks without a URL and answers no sources for empty text', () => {
    expect(mapExaText('Title: broken\nPublished: N/A').sources).toEqual([])
    expect(mapExaText('').sources).toEqual([])
  })
})

describe('ExaSearchProvider', () => {
  it('is always usable and ready without a credential', async () => {
    expect(provider().available()).toBe(true)
    await expect(provider().ready()).resolves.toBe(true)
  })

  it('sends the query to the MCP endpoint keylessly and parses the SSE text report', async () => {
    const fetchMock = vi.fn(async () => sseResponse({ content: [{ type: 'text', text: TEXT_RESPONSE }] }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await search()).toEqual({
      sources: [
        expect.objectContaining({ url: 'https://example.com/a', title: 'First result', publishedAt: '2026-01-15' }),
        expect.objectContaining({ url: 'https://example.com/b', title: 'Second result' }),
      ],
      truncated: false,
    })
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit]
    expect(url).toBe(EXA_SEARCH_MCP_URL)
    expect(init.method).toBe('POST')
    expect(init.redirect).toBe('error')
    expect((init.headers as Record<string, string>)['x-api-key']).toBeUndefined()
    const body = JSON.parse(init.body as string) as { params: { name: string; arguments: Record<string, unknown> } }
    expect(body.params.name).toBe('web_search_exa')
    expect(body.params.arguments).toEqual({ query: 'exa mcp docs' })
  })

  it('sends a resolved key as x-api-key on the same endpoint', async () => {
    const fetchMock = vi.fn(async () => sseResponse({ content: [{ type: 'text', text: TEXT_RESPONSE }] }))
    vi.stubGlobal('fetch', fetchMock)
    await search(provider('e-key'))
    const [, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('e-key')
  })

  it('prefers structured content and accepts a plain JSON body', async () => {
    const structured = vi.fn(async () => sseResponse({
      structuredContent: { results: [{ url: 'https://example.com/c', title: null, publishedDate: null, highlights: [] }] },
    }))
    vi.stubGlobal('fetch', structured)
    expect(await search()).toEqual({ sources: [{ url: 'https://example.com/c' }], truncated: false })
    vi.unstubAllGlobals()

    const plain = vi.fn(async () => new Response(
      JSON.stringify({ jsonrpc: '2.0', id: 'x', result: { content: [{ type: 'text', text: TEXT_RESPONSE }] } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ))
    vi.stubGlobal('fetch', plain)
    expect((await search()).sources).toHaveLength(2)
  })

  it('refuses an MCP error result and names the keyless rate limit on a 429', async () => {
    const failed = vi.fn(async () => sseResponse({ isError: true, content: [{ type: 'text', text: 'upstream said no' }] }))
    vi.stubGlobal('fetch', failed)
    await expect(search()).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('upstream said no') as string,
    })
    vi.unstubAllGlobals()

    const limited = vi.fn(async () => new Response(null, { status: 429 }))
    vi.stubGlobal('fetch', limited)
    await expect(search()).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('rate limit') as string,
    })
  })

  it('survives an MCP-level JSON-RPC error frame in the SSE stream', async () => {
    const rpcError = vi.fn(async () => new Response(
      'event: message\ndata: {"jsonrpc":"2.0","id":"x","error":{"code":-32000,"message":"tool exploded"}}\n\n', {
        status: 200, headers: { 'content-type': 'text/event-stream' },
      }))
    vi.stubGlobal('fetch', rpcError)
    await expect(search()).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('tool exploded') as string,
    })
  })

  it('rejects a redirect without contacting the redirect target', async () => {
    const targetContacted = vi.fn()
    const fetchMock = vi.fn(async (_url: unknown, init: RequestInit) => {
      if (init.redirect !== 'error') {
        targetContacted()
        return sseResponse({ content: [{ type: 'text', text: TEXT_RESPONSE }] })
      }
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(search(provider('e-key'))).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
    expect(targetContacted).not.toHaveBeenCalled()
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

    const malformed = vi.fn(async () => sseResponse({ content: [{ type: 'text', text: 'Title: broken' }] }))
    vi.stubGlobal('fetch', malformed)
    // A report without any parsable result projects to zero sources rather
    // than inventing a failure: the format is untrusted upstream text.
    await expect(search()).resolves.toEqual({ sources: [], truncated: false })
  })
})

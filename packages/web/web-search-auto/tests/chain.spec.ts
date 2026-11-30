/**
 * The fallback-chain provider: ordered attempts, which failures advance the
 * chain and which surface at once, member resolution, and the chain parser.
 */
import { describe, expect, it, vi } from 'vitest'
import { WebError } from '@deepseek-ai/dsh-web'
import type { WebSearchProvider, WebSearchRequest, WebSearchResult } from '@deepseek-ai/dsh-web'
import { AUTO_SEARCH_PROVIDER_ID, AutoSearchProvider, parseChain } from '../src/chain.ts'

const OK: WebSearchResult = { sources: [{ url: 'https://example.com/a' }], truncated: false }

/** One chain member stub with scripted behavior. */
function member(id: string, run: (request: WebSearchRequest) => Promise<WebSearchResult>, isAvailable = true) {
  return { id, available: () => isAvailable, search: vi.fn(run) } satisfies WebSearchProvider
}

/** A provider over a fixed member table and chain. */
function auto(members: readonly WebSearchProvider[], chain: readonly string[], warn: (message: string) => void = () => {}) {
  const registry = new Map(members.map(member => [member.id, member]))
  return new AutoSearchProvider({
    getSearchProvider: id => registry.get(id),
    resolveChain: () => chain,
    warn,
  })
}

describe('parseChain', () => {
  it('splits on commas, trims blanks, and collapses duplicates keeping the first', () => {
    expect(parseChain(' parallel , exa ,  , parallel ')).toEqual(['parallel', 'exa'])
    expect(parseChain('')).toEqual([])
  })
})

describe('AutoSearchProvider', () => {
  it('is always selectable and never gates readiness', async () => {
    const p = auto([], ['parallel'])
    expect(p.id).toBe(AUTO_SEARCH_PROVIDER_ID)
    expect(p.available()).toBe(true)
    await expect(p.ready()).resolves.toBe(true)
  })

  it('runs members in order and returns the first success', async () => {
    const first = member('parallel', async () => { throw new WebError('rate limited', 'WEB_PROVIDER_ERROR') })
    const second = member('exa', async () => OK)
    const p = auto([first, second], ['parallel', 'exa'])
    await expect(p.search({ query: 'q' })).resolves.toEqual(OK)
    expect(first.search).toHaveBeenCalledOnce()
    expect(second.search).toHaveBeenCalledOnce()
  })

  it('advances on a missing credential and on unavailability, and surfaces cancellation at once', async () => {
    const noKey = member('locked', async () => { throw new WebError('no credential', 'WEB_PROVIDER_CREDENTIAL_MISSING') })
    const unavailable = member('off', async () => OK, false)
    const last = member('exa', async () => OK)
    const p = auto([noKey, unavailable, last], ['locked', 'off', 'exa'])
    await expect(p.search({ query: 'q' })).resolves.toEqual(OK)
    expect(noKey.search).toHaveBeenCalledOnce()
    expect(unavailable.search).not.toHaveBeenCalled()
    expect(last.search).toHaveBeenCalledOnce()

    // The caller's own cancellation ends the whole chain: a later member
    // must not run for a search the caller already gave up on.
    const cancelled = member('slow', async () => { throw new WebError('aborted', 'WEB_ABORTED') })
    const untouched = member('exa', async () => OK)
    const aborting = auto([cancelled, untouched], ['slow', 'exa'])
    await expect(aborting.search({ query: 'q' })).rejects.toMatchObject({ code: 'WEB_ABORTED' })
    expect(untouched.search).not.toHaveBeenCalled()
  })

  it('reports every attempt when the whole chain fails', async () => {
    const first = member('parallel', async () => { throw new WebError('HTTP 429', 'WEB_PROVIDER_ERROR') })
    const second = member('exa', async () => { throw new WebError('broken json', 'WEB_PROVIDER_ERROR') })
    const p = auto([first, second], ['parallel', 'exa'])
    await expect(p.search({ query: 'q' })).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('parallel: HTTP 429; exa: broken json') as string,
    })
  })

  it('skips unregistered names and its own id with a warning, without failing', async () => {
    const warns: string[] = []
    const only = member('exa', async () => OK)
    const p = auto([only], ['ghost', 'auto', 'exa', 'auto'], (message) => { warns.push(message) })
    await expect(p.search({ query: 'q' })).resolves.toEqual(OK)
    expect(warns).toEqual([
      'chain member "ghost" is not registered; skipped',
      'the chain names "auto", which is this provider; skipped',
    ])
    // The self-skip warns once per search, not per occurrence.
    expect(warns).toHaveLength(2)
  })

  it('fails descriptively when no member can run at all', async () => {
    const warns: string[] = []
    const p = auto([], ['ghost'], (message) => { warns.push(message) })
    await expect(p.search({ query: 'q' })).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: expect.stringContaining('no chain member could run') as string,
    })
    expect(warns).toHaveLength(1)
  })

  it('surfaces a member abort the member did not wrap, without advancing', async () => {
    const raw = member('raw', async () => { throw new DOMException('fetch aborted', 'AbortError') })
    const next = member('exa', async () => OK)
    const p = auto([raw, next], ['raw', 'exa'])
    await expect(p.search({ query: 'q' })).rejects.toMatchObject({
      code: 'WEB_ABORTED',
      message: expect.stringContaining('the search was aborted while the chain ran') as string,
    })
    expect(next.search).not.toHaveBeenCalled()
  })

  it('never advances after the caller aborted, even when the member failed for its own reasons', async () => {
    const controller = new AbortController()
    const first = member('parallel', async () => {
      controller.abort()
      throw new WebError('HTTP 429', 'WEB_PROVIDER_ERROR')
    })
    const next = member('exa', async () => OK)
    const p = auto([first, next], ['parallel', 'exa'])
    await expect(p.search({ query: 'q' }, controller.signal)).rejects.toMatchObject({ code: 'WEB_ABORTED' })
    expect(next.search).not.toHaveBeenCalled()
  })

  it('warns once per search when the configured chain names no member', async () => {
    const warns: string[] = []
    const p = auto([], [], (message) => { warns.push(message) })
    await expect(p.search({ query: 'q' })).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
    expect(warns).toEqual(['the configured chain names no member; every search fails until the configuration names one'])
  })
})

// @vitest-environment jsdom
/**
 * The migration panel: what it registers, what it renders for each plan, and
 * that an in-use source needs the explicit override before it copies.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, PANEL_ID } from '../src/client/index.ts'
import { apply as applyHostHalf } from '../src/index.ts'
import { HomeImportPanel } from '../src/client/HomeImportPanel.tsx'
import { PanellistIcon } from '../src/client/PanellistIcon.tsx'
import { en } from '../src/client/locales.ts'

/** Stand-in translator: the key is the assertion surface, not the sentence. */
const t = (key: keyof typeof en): string => en[key]

/** Minimal client context capturing what the plugin registers. */
function mountPlugin(): {
  dictionaries: Map<string, Record<string, unknown>>
  slots: { name: string; options: Record<string, unknown> }[]
} {
  const dictionaries = new Map<string, Record<string, unknown>>()
  const slots: { name: string; options: Record<string, unknown> }[] = []
  const ctx = {
    effect: (factory: () => unknown) => factory(),
    locale: {
      register: (name: string, value: Record<string, unknown>) => {
        dictionaries.set(name, value)
        return () => { dictionaries.delete(name) }
      },
      bind: () => (key: string) => key,
    },
    layout: { selectPanel: () => {} },
    slots: {
      inject: (_name: string, factory: () => unknown) => factory(),
      register: (options: { name: string } & Record<string, unknown>) => {
        slots.push({ name: options.name, options })
        return () => {}
      },
    },
  }
  apply(ctx as never)
  return { dictionaries, slots }
}

/** Answer the panel's requests with one status document. */
function stubFetch(status: unknown, applyResponse?: unknown): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
    ok: true,
    json: async () => (url.endsWith('/apply') ? (applyResponse ?? { ok: true, copied: ['sessions'] }) : status),
  })))
}

const baseStatus = {
  source: '~/.dsh',
  target: '~/.enoa',
  sourceExists: true,
  alreadyImported: false,
  importedAt: null,
  inUse: false,
  reasons: [],
  copyCount: 2,
  steps: [
    { category: 'sessions', action: 'copy', reason: null },
    { category: 'credentials', action: 'copy', reason: null },
    { category: 'attachments', action: 'skip', reason: 'absent' },
    { category: 'plugins', action: 'skip', reason: 'exists' },
  ],
}

/** Render the panel and let its first request settle. */
async function renderPanel(): Promise<{ container: HTMLElement }> {
  const view = render(<HomeImportPanel {...{ t }} />)
  await act(async () => {})
  return { container: view.container }
}

afterEach(() => {
  window.localStorage.clear()
  vi.unstubAllGlobals()
  cleanup()
})

describe('plugin registration', () => {
  it('ships a host half that does nothing, so the Loader can mount it', () => {
    expect(applyHostHalf()).toBeUndefined()
  })

  it('draws a decorative sidebar glyph', () => {
    const element = PanellistIcon() as { props: { 'aria-hidden': boolean; viewBox: string } }
    expect(element.props['aria-hidden']).toBe(true)
    expect(element.props.viewBox).toBe('0 0 24 24')
  })

  it('registers one dictionary and the two slots that make the page reachable', () => {
    const { dictionaries, slots } = mountPlugin()
    expect([...dictionaries.keys()]).toEqual(['home-import'])
    expect(slots.map(slot => slot.name)).toEqual(['sidebar.panellist', 'main', 'sidebar.sections'])
    expect(slots[0]?.options.id).toBe(PANEL_ID)
    expect(slots[1]?.options.key).toBe(PANEL_ID)
    expect(slots[2]?.options.id).toBe(PANEL_ID)
    // The offer's only injected member opens the panel it belongs to.
    const inject = slots[2]?.options.inject as () => { openPanel: () => void }
    expect(() => inject().openPanel()).not.toThrow()
    // The navigation label is resolved lazily, so it must survive the dictionary bind.
    expect(typeof (slots[0]?.options.label as () => string)()).toBe('string')
  })

  it('ships a complete dictionary for every language it registers', () => {
    const { dictionaries } = mountPlugin()
    const entry = dictionaries.get('home-import') ?? {}
    for (const language of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
      const words = entry[language] as Record<string, string> | undefined
      expect(words, language).toBeDefined()
      expect(Object.keys(words!).sort()).toEqual(Object.keys(en).sort())
    }
  })
})

describe('migration panel', () => {
  it('shows its own title before the Host answers', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const view = render(<HomeImportPanel {...{ t }} />)
    expect(view.container.textContent).toBe(en.panel)
    // The loading state carries one title, never a second copy of it.
  })

  it('reports a refused apply with the reason the Host gave', async () => {
    stubFetch(baseStatus, { ok: false, code: 'failed', message: 'disk full' })
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain('disk full')
  })

  it('falls back to the Host code when a refusal carries no message', async () => {
    stubFetch(baseStatus, { ok: false, code: 'unreadable' })
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain('unreadable')
  })

  it('still reports a refusal that carries neither a message nor a code', async () => {
    stubFetch(baseStatus, { ok: false })
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain(en.failed.replace('{message}', ''))
  })

  it('shows the in-use sentence when the apply itself is refused for a live source', async () => {
    stubFetch(baseStatus, { ok: false, code: 'in-use', reasons: ['lock file'] })
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain(en.inUse)
  })

  it('lists each category with the decision the Host reported', async () => {
    stubFetch(baseStatus)
    const view = await renderPanel()
    const text = view.container.textContent ?? ''
    expect(text).toContain('sessions')
    expect(text).toContain('attachments')
    expect(text).toContain(en.absent)
    expect(text).toContain(en.exists)
    expect(text).toContain('~/.dsh')
  })

  it('imports without forcing when the source is idle', async () => {
    stubFetch(baseStatus)
    const view = await renderPanel()
    const button = view.container.querySelector('button')
    expect(button?.disabled).toBe(false)
    await act(async () => { fireEvent.click(button!) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    // The panel refreshes status after applying, so the apply call is not the last one.
    const applyCall = calls.find(([url]) => url.includes('/apply'))
    expect(applyCall).toBeDefined()
    expect(JSON.parse(String(applyCall?.[1].body))).toEqual({ force: false })
  })

  it('disables importing and offers the override when the source looks live', async () => {
    stubFetch({ ...baseStatus, inUse: true })
    const view = await renderPanel()
    const buttons = [...view.container.querySelectorAll('button')]
    expect(buttons[0]?.disabled).toBe(true)
    const force = buttons.find(button => button.textContent === en.force)
    expect(force).toBeDefined()
    await act(async () => { fireEvent.click(force!) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    const applyCall = calls.find(([url]) => url.includes('/apply'))
    expect(JSON.parse(String(applyCall?.[1].body))).toEqual({ force: true })
  })

  it('reports an earlier import instead of offering the same copy again', async () => {
    stubFetch({ ...baseStatus, alreadyImported: true, importedAt: '2026-12-01T00:00:00.000Z', copyCount: 0, steps: [] })
    const view = await renderPanel()
    // The stub translator returns keys, so the placeholder sentence arrives as its key.
    expect(view.container.textContent).toContain('2026-12-01T00:00:00.000Z')
    expect(view.container.querySelector('button')?.textContent).toBe(en.retry)
    // Retrying re-reads status instead of leaving the page stale.
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls
    expect(calls.filter(([url]) => url.includes('/status')).length).toBeGreaterThan(1)
  })

  it('says so when the Host cannot read the previous home', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const view = await renderPanel()
    expect(view.container.textContent).toContain(en.unavailable)
  })

  it('treats a non-OK status response as unreadable rather than rendering it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })))
    const view = await renderPanel()
    expect(view.container.textContent).toContain(en.unavailable)
  })

  it('reports a transport failure while applying instead of hanging on busy', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/apply')) throw new Error('connection reset')
      return { ok: true, json: async () => baseStatus }
    }))
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain('connection reset')
  })

  it('names no categories when the Host reports success without a list', async () => {
    stubFetch(baseStatus, { ok: true })
    const view = await renderPanel()
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(view.container.textContent).toContain(en.applied.replace('{categories}', ''))
  })

  it('offers only a retry when a live source has nothing to copy', async () => {
    stubFetch({
      ...baseStatus,
      inUse: true,
      copyCount: 0,
      steps: [{ category: 'anything', action: 'skip', reason: null }],
    })
    const view = await renderPanel()
    const text = view.container.textContent ?? ''
    expect(text).toContain(en.nothing)
    expect(text).toContain(en.retry)
    // Nothing can be copied, so no import affordance is offered.
    expect(view.container.querySelectorAll('button')).toHaveLength(1)
  })

  it('renders a skip without appending an explanation', async () => {
    stubFetch({
      ...baseStatus,
      steps: [
        { category: 'sessions', action: 'copy', reason: null },
        { category: 'anything', action: 'skip', reason: null },
      ],
    })
    const view = await renderPanel()
    const text = view.container.textContent ?? ''
    expect(text).toContain('anything')
    expect(text).not.toContain(en.absent)
    expect(text).not.toContain(en.exists)
  })
})

describe('first-run offer', () => {
  /** Status that makes the offer worth showing. */
  const offer = { sourceExists: true, alreadyImported: false, copyCount: 2, source: '~/.dsh' }

  it('offers the import and opens the panel when clicked', async () => {
    stubFetch(offer)
    const openPanel = vi.fn()
    const view = render(<HomeImportBanner {...{ t, openPanel }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain(en.bannerOffer.replace('{source}', '~/.dsh'))
    const [open] = [...view.container.querySelectorAll('button')]
    await act(async () => { fireEvent.click(open!) })
    expect(openPanel).toHaveBeenCalledOnce()
  })

  it('stays away when there is nothing to import or it already happened', async () => {
    for (const status of [
      { ...offer, sourceExists: false },
      { ...offer, alreadyImported: true },
      { ...offer, copyCount: 0 },
    ]) {
      stubFetch(status)
      const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
      await act(async () => {})
      expect(view.container.textContent).toBe('')
      view.unmount()
    }
  })

  it('stays invisible when the Host cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })

  it('stays invisible when the Host answers with an error status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) })))
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })

  it('disappears for good once dismissed', async () => {
    stubFetch(offer)
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    const dismiss = [...view.container.querySelectorAll('button')][1]
    await act(async () => { fireEvent.click(dismiss!) })
    expect(view.container.textContent).toBe('')
    expect(window.localStorage.getItem('home-import.banner.dismissed')).toBe('~/.dsh')
    view.unmount()
  })

  it('does not offer a home the person already dismissed on this browser', async () => {
    window.localStorage.setItem('home-import.banner.dismissed', '~/.dsh')
    stubFetch(offer)
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })

  it('still shows when reading storage is refused', async () => {
    const getItem = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => { throw new Error('denied') })
    stubFetch(offer)
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    // The status lands asynchronously, so the read must still be throwing then.
    await act(async () => {})
    expect(view.container.textContent).not.toBe('')
    getItem.mockRestore()
  })

  it('re-reads storage on every render, so a refusal never hides the offer', async () => {
    // Both reads throw: the component must render rather than crash on storage.
    const getItem = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => { throw new Error('denied') })
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('denied') })
    stubFetch(offer)
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    const buttons = [...view.container.querySelectorAll('button')]
    expect(buttons).toHaveLength(2)
    await act(async () => { fireEvent.click(buttons[1]!) })
    expect(view.container.textContent).toBe('')
    getItem.mockRestore()
    setItem.mockRestore()
  })
  it('still hides for this page when writing storage is refused', async () => {
    const setItem = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new Error('denied') })
    stubFetch(offer)
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    await act(async () => {})
    const dismiss = [...view.container.querySelectorAll('button')][1]
    await act(async () => { fireEvent.click(dismiss!) })
    expect(view.container.textContent).toBe('')
    setItem.mockRestore()
  })

  it('ignores a status that arrives after the banner unmounted', async () => {
    let release: (value: unknown) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { release = resolve })))
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn() }} />)
    view.unmount()
    await act(async () => {
      release({ ok: true, json: async () => offer })
    })
    expect(document.body.textContent).toBe('')
  })
})
import { HomeImportBanner } from '../src/client/HomeImportBanner.tsx'

describe('collapsed rail', () => {
  it('does not offer the import where only the sentence would fit', async () => {
    stubFetch({ sourceExists: true, alreadyImported: false, copyCount: 2, source: '~/.dsh' })
    const view = render(<HomeImportBanner {...{ t, openPanel: vi.fn(), wide: false }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('')
  })
})

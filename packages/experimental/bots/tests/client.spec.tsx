// @vitest-environment jsdom
/**
 * The browser half: what it registers, what the rows and the panel render, and
 * that a refused create is reported instead of silently doing nothing.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, PANEL_ID } from '../src/client/index.ts'
import { BotsPanel } from '../src/client/BotsPanel.tsx'
import { BotsSection } from '../src/client/BotsSection.tsx'
import { BotsIcon } from '../src/client/BotsIcon.tsx'
import { en } from '../src/client/locales.ts'

/** Translate through the real dictionary so placeholders behave. */
const t = (key: keyof typeof en): string => en[key]

/** Minimal client context capturing registrations. */
function mount(): { dictionaries: Map<string, Record<string, unknown>>; slots: { name: string; options: Record<string, unknown> }[] } {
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

/** Answer every fetch with one payload. */
function stubFetch(payload: unknown, options: { ok?: boolean; status?: number } = {}): void {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: async () => payload,
  })))
}

/** Route each call by path, so a create refusal does not overwrite the list. */
function routeFetch(routes: { list?: unknown; create?: unknown; detail?: unknown; remember?: unknown; listStatus?: number }): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/create')) return { ok: true, status: 200, json: async () => routes.create }
    if (url.includes('/remember')) return { ok: true, status: 200, json: async () => routes.remember }
    if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => routes.detail }
    return { ok: (routes.listStatus ?? 200) === 200, status: routes.listStatus ?? 200, json: async () => routes.list }
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
})

describe('registration', () => {
  it('registers the dictionary, the rows, the entry, and the page', () => {
    const { dictionaries, slots } = mount()
    expect([...dictionaries.keys()]).toEqual(['bots'])
    expect(slots.map(slot => slot.name)).toEqual(['sidebar.sections', 'sidebar.panellist', 'main'])
    expect(slots[1]?.options.id).toBe(PANEL_ID)
    expect(slots[2]?.options.key).toBe(PANEL_ID)
    expect(typeof (slots[1]?.options.label as () => string)()).toBe('string')
  })

  it('ships every key in each registered language', () => {
    const { dictionaries } = mount()
    const entry = dictionaries.get('bots') ?? {}
    for (const language of ['en', 'zh', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
      const words = entry[language] as Record<string, string> | undefined
      expect(words, language).toBeDefined()
      expect(Object.keys(words!).sort()).toEqual(Object.keys(en).sort())
    }
  })

  it('draws a decorative navigation glyph', () => {
    const element = BotsIcon() as { props: { 'aria-hidden': boolean; viewBox: string } }
    expect(element.props['aria-hidden']).toBe(true)
    expect(element.props.viewBox).toBe('0 0 24 24')
  })
})

describe('sidebar rows', () => {
  it('lists one row per bot with its initial as the avatar', async () => {
    stubFetch({ bots: [{ name: 'scout', role: 'watches CI' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('scout')
    expect(view.container.textContent).toContain('S')
  })

  it('renders nothing without bots, and nothing when the Host refuses', async () => {
    stubFetch({ bots: [] })
    const empty = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(empty.container.textContent).toBe('')
    empty.unmount()
    stubFetch({}, { ok: false, status: 403 })
    const refused = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(refused.container.textContent).toBe('')
  })
})

describe('bots panel', () => {
  const bots = { bots: [{ name: 'scout', role: 'watches CI' }] }

  it('lists bots and opens one to show its files', async () => {
    routeFetch({
      list: bots,
      detail: { name: 'scout', identity: '# scout\n\nwatches CI', memory: '# Memory\n- flaky: auth' },
    })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    // The create form renders first, so open the row by its label rather than position.
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const text = view.container.textContent ?? ''
    expect(text).toContain('watches CI')
    expect(text).toContain('flaky: auth')
  })

  it('creates a bot and clears the form', async () => {
    stubFetch(bots)
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const input = view.container.querySelector('input')!
    await act(async () => { fireEvent.change(input, { target: { value: 'scout' } }) })
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    expect(create.disabled).toBe(false)
    await act(async () => { fireEvent.click(create) })
    expect((view.container.querySelector('input') as HTMLInputElement).value).toBe('')
  })

  it('reports a refused create', async () => {
    routeFetch({ list: { bots: [] }, create: { error: 'bot "scout" already exists' } })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const input = view.container.querySelector('input')!
    await act(async () => { fireEvent.change(input, { target: { value: 'scout' } }) })
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    await act(async () => { fireEvent.click(create) })
    expect(view.container.textContent).toContain('already exists')
  })

  it('treats an unreadable registry as an error, not an empty list', async () => {
    stubFetch({}, { ok: false, status: 500 })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('bot registry')
  })

  it('refuses to create without a name', async () => {
    stubFetch(bots)
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    expect(create.disabled).toBe(true)
  })
})

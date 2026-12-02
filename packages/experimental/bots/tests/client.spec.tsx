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
import { BotAvatar } from '../src/client/BotAvatar.tsx'
import { BotsIcon } from '../src/client/BotsIcon.tsx'
import { en } from '../src/client/locales.ts'

/** Translate through the real dictionary so placeholders behave. */
const t = (key: keyof typeof en): string => en[key]

/** Minimal client context capturing registrations. */
function mount(): { dictionaries: Map<string, Record<string, unknown>>; slots: { name: string; options: Record<string, unknown> }[] } {
  const dictionaries = new Map<string, Record<string, unknown>>()
  const slots: { name: string; options: Record<string, unknown> }[] = []
  const ctx = {
    layout: { selectPanel: () => {} },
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

const open = vi.fn()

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

  it('derives the avatar tone from the name and accepts a size override', () => {
    const first = BotAvatar({ name: 'scout' }) as { props: { className: string } }
    const second = BotAvatar({ name: 'atlas', className: 'big' }) as { props: { className: string } }
    expect(first.props.className).toMatch(/avatar/u)
    expect(second.props.className.startsWith('big ')).toBe(true)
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
    const [nameInput, roleInput] = [...view.container.querySelectorAll('input')]
    await act(async () => { fireEvent.change(nameInput!, { target: { value: 'scout' } }) })
    await act(async () => { fireEvent.change(roleInput!, { target: { value: 'watches CI' } }) })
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

  it('shows each row and opens the panel when it is chosen', async () => {
    stubFetch({ bots: [{ name: 'scout', role: 'watches CI' }] })
    const view = render(<BotsSection {...{ t, open }} />)
    await act(async () => {})
    // The row stays one line: avatar initial, then the name.
    expect(view.container.textContent).toBe('Sscout')
    await act(async () => { fireEvent.click(view.container.querySelector('button')!) })
    expect(open).toHaveBeenCalledOnce()
  })

  it('keeps the rows silent when the Host refuses or the body carries no list', async () => {
    stubFetch({}, { ok: false, status: 403 })
    const refused = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(refused.container.textContent).toBe('')
    refused.unmount()
    stubFetch({ bots: 'nope' })
    const malformed = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(malformed.container.textContent).toBe('')
    malformed.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const offline = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(offline.container.textContent).toBe('')
  })

  it('draws the initial of every bot', async () => {
    stubFetch({ bots: [{ name: 'scout', role: '' }, { name: 'atlas', role: 'docs' }] })
    const view = render(<BotsSection {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toBe('SscoutAatlas')
  })

  it('remembers a note and re-reads the bot', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url)
      if (url.includes('/remember')) return { ok: true, status: 200, json: async () => ({ name: 'scout', memoryChars: 30 }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'flaky: auth' } }) })
    const remember = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!
    expect(remember.disabled).toBe(false)
    await act(async () => { fireEvent.click(remember) })
    expect(calls.some(url => url.includes('/remember'))).toBe(true)
  })

  it('reports a refused note', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) return { ok: true, status: 200, json: async () => ({ error: 'memory is full' }) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    const remember = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!
    await act(async () => { fireEvent.click(remember) })
    expect(view.container.textContent).toContain('memory is full')
  })

  it('reports a failed inspection', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/bot?')) return { ok: false, status: 500, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    expect(view.container.textContent).toContain('500')
  })

  it('opens the panel from the navigation entry and the rows', () => {
    const { slots } = mount()
    const sections = slots.find(slot => slot.name === 'sidebar.sections')!
    const inject = sections.options.inject as () => { open: () => void }
    expect(() => inject().open()).not.toThrow()
    const entry = slots.find(slot => slot.name === 'sidebar.panellist')!
    expect((entry.options.label as () => string)()).toBe('panel')
  })

  it('refuses a registry response that carries no list', async () => {
    stubFetch({})
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain(en.registryError.replace('{message}', ''))
  })

  it('does nothing when the form is submitted without a name', async () => {
    stubFetch({ bots: [] })
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const form = view.container.querySelector('form')!
    await act(async () => { fireEvent.submit(form) })
    const calls = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls
    expect(calls.some(([url]) => url.includes('/create'))).toBe(false)
  })

  it('reports a refused create that carries no message', async () => {
    routeFetch({ list: { bots: [] }, create: {} })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/create')) return { ok: false, status: 409, json: async () => ({}) }
      return { ok: true, status: 200, json: async () => ({ bots: [] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const input = view.container.querySelector('input')!
    await act(async () => { fireEvent.change(input, { target: { value: 'scout' } }) })
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    await act(async () => { fireEvent.click(create) })
    expect(view.container.textContent).toContain('409')
  })

  it('reports a transport failure that is not an Error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw 'offline' }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    expect(view.container.textContent).toContain('offline')
  })

  it('reports a refused note that carries no message', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) return { ok: false, status: 413, json: async () => ({}) }
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    const remember = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!
    await act(async () => { fireEvent.click(remember) })
    expect(view.container.textContent).toContain('413')
  })

  it('reports a non-Error failure while creating', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/create')) throw 'create offline'
      return { ok: true, status: 200, json: async () => ({ bots: [] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const input = view.container.querySelector('input')!
    await act(async () => { fireEvent.change(input, { target: { value: 'scout' } }) })
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    await act(async () => { fireEvent.click(create) })
    expect(view.container.textContent).toContain('create offline')
  })

  it('reports a non-Error failure while inspecting', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/bot?')) throw 'inspect offline'
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    expect(view.container.textContent).toContain('inspect offline')
  })

  it('reports a non-Error failure while remembering', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('/remember')) throw 'remember offline'
      if (url.includes('/bot?')) return { ok: true, status: 200, json: async () => ({ name: 'scout', identity: 'BOT', memory: 'MEMORY' }) }
      return { ok: true, status: 200, json: async () => ({ bots: [{ name: 'scout', role: '' }] }) }
    }))
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const row = [...view.container.querySelectorAll('button')].find(button => button.textContent?.includes('scout'))!
    await act(async () => { fireEvent.click(row) })
    const note = [...view.container.querySelectorAll('input')].at(-1)!
    await act(async () => { fireEvent.change(note, { target: { value: 'x' } }) })
    const remember = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.remember)!
    await act(async () => { fireEvent.click(remember) })
    expect(view.container.textContent).toContain('remember offline')
  })

  it('refuses to create without a name', async () => {
    stubFetch(bots)
    const view = render(<BotsPanel {...{ t }} />)
    await act(async () => {})
    const create = [...view.container.querySelectorAll('button')].find(button => button.textContent === en.create)!
    expect(create.disabled).toBe(true)
  })
})

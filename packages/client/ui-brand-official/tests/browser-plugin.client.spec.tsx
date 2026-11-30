// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { apply, inject } from '../src/client/index.ts'
import { OfficialBrandMark, OfficialBrandName } from '../src/client/Brand.tsx'
import { apply as hostApply } from '../src/index.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

const HOLES = ['sidebar.brand.mark', 'sidebar.brand.name'] as const

async function bench() {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  ctx.provide('locale', { register: () => () => {} } as never)
  const slots = ctx.get('slots') as SlotRegistry
  slots.register({
    name: 'root',
    children: Object.fromEntries(HOLES.map(name => [name, { kind: 'single', scope: 'root' }])),
  } as never, () => null)
  return { ctx, slots }
}

describe('official browser-brand plugin', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the slot registry and locale service', () => {
    expect(inject).toEqual(['slots', 'locale'])
  })

  it('leaves non-official builds unbranded', async () => {
    vi.stubEnv('DSH_CLIENT_BUILD_PROFILE', 'local')
    const subject = await bench()
    await subject.ctx.plugin({ inject: [...inject], apply }).await()
    expect(subject.slots.entries('sidebar.brand.mark')).toHaveLength(0)
    expect(subject.slots.entries('sidebar.brand.name')).toHaveLength(0)
  })

  it('fills both brand holes in official builds and removes them with the fiber', async () => {
    vi.stubEnv('DSH_CLIENT_BUILD_PROFILE', 'official')
    const subject = await bench()
    const fiber = subject.ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    await vi.waitFor(() => {
      expect(subject.slots.entries('sidebar.brand.mark')).toHaveLength(1)
      expect(subject.slots.entries('sidebar.brand.name')).toHaveLength(1)
    })

    await fiber.dispose()
    expect(subject.slots.entries('sidebar.brand.mark')).toHaveLength(0)
    expect(subject.slots.entries('sidebar.brand.name')).toHaveLength(0)
  })

  it('renders the Enoa name and a sized mark', () => {
    const name = render(<OfficialBrandName t={key => key === 'name' ? 'Enoa Harness' : 'E'} />)
    expect(name.container.textContent).toBe('Enoa Harness')
    name.unmount()

    const mark = render(<OfficialBrandMark size={24} t={key => key === 'mark' ? 'E' : 'Enoa Harness'} />)
    const element = mark.container.firstElementChild as HTMLElement
    expect(element.textContent).toBe('E')
    expect(element.style.width).toBe('24px')
    expect(element.getAttribute('aria-hidden')).toBe('true')
  })
})

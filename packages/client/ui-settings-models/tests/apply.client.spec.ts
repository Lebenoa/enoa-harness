/** Models section registration: the slot entry, its locale-following label, and HMR recovery. */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { TestRemote } from '@deepseek-ai/dsh-client-test-runtime'
import { remoteDefaultResponses } from '@deepseek-ai/dsh-client-test-runtime/src/assembly/remote-default-responses.ts'
import { RemoteMock } from '@deepseek-ai/dsh-remote-mock'
import { apply as settingsApply, inject as settingsInject } from '@deepseek-ai/dsh-client-ui-settings/client'
import { apply, inject } from '@deepseek-ai/dsh-client-ui-settings-models/client'
import { apply as hostApply } from '../src/index.ts'

afterEach(() => { vi.unstubAllGlobals() })

async function bench(mock = RemoteMock.create().load(remoteDefaultResponses)) {
  onTestFinished(() => { mock.assertNoUnmatched() })
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('zh')
  ctx.provide('locale', locale)
  new TestRemote(ctx, {
    credentials: {
      describe: vi.fn(() => Promise.resolve({ ok: true, value: {} })),
      set: vi.fn(),
      unset: vi.fn(),
    },
    llm: {
      listProviders: vi.fn(() => Promise.resolve({ ok: true, value: [] })),
      listConfigurableProviders: vi.fn(() => Promise.resolve({ ok: true, value: [] })),
      discoverModels: vi.fn(() => Promise.resolve({ ok: true, value: [] })),
    },
    settings: mock.remote.settings,
    models: {
      catalog: vi.fn(async () => ({ ok: true, value: { groups: [] } })),
      initializeDefaultModel: vi.fn(async () => ({ ok: true, value: undefined })),
    },
  })
  await ctx.plugin({ inject: [...settingsInject], apply: settingsApply }).await()
  return { ctx, slots: ctx.get('slots') as SlotRegistry, locale }
}

function declare(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: {
      'settings.section': { kind: 'list', scope: 'root' },
      'settings.onboarding': { kind: 'list', scope: 'root' },
    },
  } as never, () => null)
}

describe('ui-settings-models apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the services it uses', () => {
    expect(inject).toEqual([
      'slots', 'locale', 'remote', 'remote.credentials', 'remote.llm', 'remote.settings', 'remote.models',
      'configForms', 'settingsSchema',
    ])
  })

  it('registers the models section with no product onboarding entry', async () => {
    const { ctx, slots } = await bench()
    declare(slots)

    await ctx.plugin({ inject: [...inject], apply }).await()

    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    expect(entry.options).toMatchObject({ id: 'models', order: 10 })
    expect(entry.options.label === undefined ? '' : resolveSlotLabel(entry.options.label)).toBe('模型')
    expect(slots.entries('settings.onboarding')).toHaveLength(0)
  })

  it('follows the active locale without re-registration', async () => {
    const { ctx, slots, locale } = await bench()
    declare(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
    const entry = slots.entries('settings.section')[0]!
    expect(resolveSlotLabel(entry.options.label)).toBe('模型')

    locale.setLocale('en')
    await vi.waitFor(() => { expect(resolveSlotLabel(entry.options.label)).toBe('Models') })
    expect(slots.entries('settings.section')).toHaveLength(1)
  })

  it('re-registers after an HMR collapse re-declares the slot', async () => {
    const { ctx, slots } = await bench()
    const disposeHoles = declare(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })

    disposeHoles()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(0) })
    declare(slots)
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })
  })

  it('removes the section with its fiber', async () => {
    const { ctx, slots } = await bench()
    declare(slots)
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    await vi.waitFor(() => { expect(slots.entries('settings.section')).toHaveLength(1) })

    await fiber.dispose()
    expect(slots.entries('settings.section')).toHaveLength(0)
  })
})

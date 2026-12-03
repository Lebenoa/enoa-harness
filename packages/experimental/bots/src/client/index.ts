/**
 * Bots, browser half: a navigation entry, one panel, and the rows above the
 * workspace region.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
// Type-only: loads the `uiWorkspace` navigation service declaration.
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
// Type-only: loads the locale service merge.
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: loads the `sidebar.panellist` and `sidebar.sections` slot maps.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
// Type-only: loads the renderer-owned slots service declaration.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import { BotsIcon } from './BotsIcon.tsx'
import { BotsPanel } from './BotsPanel.tsx'
import { BotsSection } from './BotsSection.tsx'
import { de, en, es, fr, ja, pt, ru, zh } from './locales.ts'

/** Panel identity shared by the navigation entry and the page. */
export const PANEL_ID = 'bots' as MainPanelId
/** Locale namespace owned by this plugin. */
const NS = 'bots'

/** Services this browser half registers through. */
export const inject = ['slots', 'locale', 'uiWorkspace']

/**
 * Register the dictionary, the rows, the navigation entry, and the page.
 * @param ctx - client plugin context.
 * @returns nothing.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { en, zh, ja, es, fr, de, ru, pt }))
  const t = ctx.locale.bind(NS)
  ctx.slots.inject('sidebar.sections', () => ctx.slots.register({
    name: 'sidebar.sections',
    id: 'bots',
    order: 10,
    locale: NS,
    inject: () => ({
      open: () => { ctx.layout.selectPanel(PANEL_ID) },
      openChat: (sessionId: string) => { ctx.uiWorkspace.openSession(brandString<SessionId>(sessionId)) },
    }),
  }, BotsSection))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 30,
    label: () => t('panel'),
    locale: NS,
  }, BotsIcon))
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, BotsPanel))
}

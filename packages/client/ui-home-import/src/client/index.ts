/**
 * Migration panel, browser half: one main panel reachable from the sidebar
 * navigation list, reading the Host's `/home-import/api` routes.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
// Type-only: pulls the locale service merge and the slots service declaration.
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// Type-only: pulls the sidebar slot map (`sidebar.panellist`) this panel occupies.
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { HomeImportPanel } from './HomeImportPanel.tsx'
import { HomeImportBanner } from './HomeImportBanner.tsx'
import { PanellistIcon } from './PanellistIcon.tsx'
import { de, en, es, fr, ja, pt, ru, zh } from './locales.ts'

/** Panel identity shared by the navigation row and the page. */
export const PANEL_ID = 'home-import' as MainPanelId
/** Locale namespace owned by this plugin. */
const NS = 'home-import'

/** Services this browser half registers through. */
export const inject = ['slots', 'locale']

/**
 * Register the dictionary, the sidebar entry and the page.
 * @param ctx - client plugin context.
 * @returns nothing.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('home-import', { en, zh, ja, es, fr, de, ru, pt }))
  const t = ctx.locale.bind('home-import')
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 25,
    label: () => t('panel'),
    locale: NS,
  }, PanellistIcon))
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, HomeImportPanel))
  // The offer rides the section list above Workspaces, so it appears once and
  // disappears with a dismissal instead of sitting over the conversation.
  ctx.slots.inject('sidebar.sections', () => ctx.slots.register({
    name: 'sidebar.sections',
    id: 'home-import',
    order: 20,
    locale: NS,
    inject: () => ({ openPanel: () => { ctx.layout.selectPanel(PANEL_ID) } }),
  }, HomeImportBanner))
}

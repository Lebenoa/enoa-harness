/**
 * MCP settings section, browser half: live status of every managed MCP server,
 * restart and probe actions, and the profile's `servers` entries. Status comes
 * from the manager's `watch` stream; edits write the manager entry's volatile
 * dictionary through the shared Settings form.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the ctx.configForms Context merge.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only: the ctx.remote Context merge.
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { McpSettingsController, MCP_MANAGER_NAMESPACE, type McpSettingsFace } from './mcp-settings-controller.ts'
import { McpSettingsSection } from './McpSettingsSection.tsx'
import { de, en, es, fr, ja, pt, ru, zh, type McpSettingsLocaleKey } from './locales.ts'

export type {
  McpNotice, McpServerDraft, McpServerRow, McpSettingsFace, McpSettingsState,
} from './mcp-settings-controller.ts'
export type { McpSettingsLocaleKey } from './locales.ts'
export type { McpSettingsSectionProps } from './McpSettingsSection.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** MCP settings page copy. */
    'settings.mcp': McpSettingsLocaleKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.mcp'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale', 'configForms', 'remote', 'remote.mcpManager']

/**
 * Mount the MCP settings page while the Host serves the manager namespace.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { en, zh, ja, es, fr, de, ru, pt }), 'ui-settings-mcp: dictionaries')
  // The page exists only while the Host serves the manager entry: without it
  // there is no server fleet to list and no form to edit.
  ctx.effect(() => ctx.configForms.whileServed([MCP_MANAGER_NAMESPACE], () => {
    const controller = new McpSettingsController(ctx, ctx.configForms, ctx.remote.mcpManager)
    const disposeSlots = ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section',
      id: 'mcp',
      order: 27,
      label: () => t('title'),
      locale: NS,
      inject: (): McpSettingsFace => controller.inject(),
    }, McpSettingsSection))
    return () => {
      disposeSlots()
      void controller.dispose()
    }
  }), 'ui-settings-mcp: section')
}

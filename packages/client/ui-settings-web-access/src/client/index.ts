/**
 * Web access settings section, browser half: the advertised HTTP(S) root and
 * the trusted request authorities of the running Web deployment. Both rows are
 * volatile, so the two staged forms write the active profile's Cordis patch and
 * the Host applies the new values in place.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the ctx.configForms Context merge. Cross-plugin collaboration
// goes through the service, never a value import.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { RemoteAccessController, ADVERTISED_URL_NAMESPACE, TRUSTED_HOSTS_NAMESPACE, type WebAccessFace } from './access-settings.ts'
import { WebAccessSection } from './WebAccessSection.tsx'
import { de, en, es, fr, ja, pt, ru, zh, type WebAccessSettingsLocaleKey } from './locales.ts'

export type { AccessSettingsCardState, WebAccessFace } from './access-settings.ts'
export type { WebAccessSettingsLocaleKey } from './locales.ts'
export type { WebAccessSectionProps } from './WebAccessSection.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Web access settings page copy. */
    'settings.webAccess': WebAccessSettingsLocaleKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.webAccess'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale', 'configForms']

/**
 * Mount the Web access settings page.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { en, zh, ja, es, fr, de, ru, pt }), 'ui-settings-web-access: dictionaries')
  // The page exists only while the Web bundle serves its two rows, so a
  // deployment without them shows no dead settings tab.
  ctx.effect(() => ctx.configForms.whileServed([ADVERTISED_URL_NAMESPACE, TRUSTED_HOSTS_NAMESPACE], () => {
    const access = new RemoteAccessController(ctx.configForms)
    const disposeSlots = ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section',
      id: 'web-access',
      order: 26,
      label: () => t('title'),
      locale: NS,
      inject: (): WebAccessFace => access.inject(),
    }, WebAccessSection))
    return () => {
      disposeSlots()
      access.dispose()
    }
  }), 'ui-settings-web-access: section')
}

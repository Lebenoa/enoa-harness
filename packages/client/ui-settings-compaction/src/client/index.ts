/**
 * Settings surfaces for the context compaction backend: global pressure,
 * retention and retry fields on Plugins, plus exact provider/model policies
 * inside Models provider cards while that section is available.
 */

// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the ctx.configForms Context merge. Cross-plugin collaboration
// goes through the service, never a value import (client bundle purity gate).
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only: the Plugins page's SlotMap merge (the 'plugins.item' entry).
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
// Type-only: the Models provider-card policy extension.
import type {} from '@deepseek-ai/dsh-client-ui-settings-models/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { CompactionCard } from './CompactionCard.tsx'
import { ModelPoliciesCard } from './ModelPoliciesCard.tsx'
import { COMPACTION_NS, CompactionCardController } from './compaction-card-controller.ts'
import { CompactionModelPoliciesController } from './model-policy-controller.ts'
import { en, ja, es, fr, de, ru, pt, zh, type CompactionSettingsLocaleKey } from './locales.ts'

export type { CompactionCardProps } from './CompactionCard.tsx'
export type { CompactionCardFace, CompactionCardState, CompactionSettings } from './compaction-card-controller.ts'
export type { CompactionModelPolicy, CompactionModelPolicyDraft, CompactionModelPoliciesFace, CompactionModelPoliciesState } from './model-policy-controller.ts'
export type { CompactionSettingsLocaleKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Context compaction settings page copy. */
    'settings.compaction': CompactionSettingsLocaleKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.compaction'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale', 'configForms']

/**
 * Mount the context compaction settings page while the Host serves its namespace.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-settings-compaction: dictionaries')
  const t = ctx.locale.bind(NS)
  const card = new CompactionCardController(ctx.configForms.get(COMPACTION_NS))
  const policies = new CompactionModelPoliciesController(ctx.configForms.get(COMPACTION_NS))
  ctx.effect(() => () => { card.dispose() }, 'ui-settings-compaction: form subscription')
  ctx.effect(() => () => { policies.dispose() }, 'ui-settings-compaction: model-policy form')
  ctx.effect(() => ctx.configForms.whileServed([COMPACTION_NS], () => ctx.slots.inject('plugins.item', () => ctx.slots.register({
    name: 'plugins.item', id: 'compaction', order: 45, label: () => t('title'), locale: NS, inject: () => card.inject(),
  }, CompactionCard))), 'ui-settings-compaction: page')
  ctx.effect(() => ctx.slots.inject('settings.models.provider-policies', () => ctx.slots.register({
    name: 'settings.models.provider-policies', id: 'compaction-model-policies', order: 10, locale: NS,
    inject: () => policies.face(),
  }, ModelPoliciesCard)), 'ui-settings-compaction: model policies in provider cards')
}

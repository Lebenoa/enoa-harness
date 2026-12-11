/**
 * Models-page extension slots — the seats through which a plugin
 * distributed outside this repository adds UI to the Models settings section
 * without editing it.
 *
 * `settings.models.provider-card` is keyed by the namespace of the adapter
 * that serves the row (`ProviderRow.adapterNs`): an adapter family's
 * companion plugin registers one entry under the family's namespace and
 * receives every card of that family — shipped, added, and hand-declared rows
 * alike — while the section never learns what the namespace means. That is
 * the row's settings namespace (`ProviderDirectoryEntry.settingsNs`), except
 * for a pi-ai provider row: a plugin row of its own, whose card is keyed by
 * its adapter's row id. Keying on a namespace follows `settings.plugin.item`,
 * and the key domain stays the open string space because hand-declared route
 * ids are user-chosen at runtime.
 *
 * TYPE HOME RATIONALE: the Models section declares these slots at runtime,
 * and a plugin registering an extension already depends on this package for
 * the declaration. The types therefore live with their declarer.
 */

import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ProviderDirectoryEntry, ProviderModelChoice, ProviderModelGroup } from './store.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /**
     * One provider card's adapter extension area, dispatched with the serving
     * adapter's namespace as `entryKey` on every card that renders a directory row: a
     * saved row's card (its first-run setup posture included) and the
     * add-provider draft card. The hand-declared draft card has no directory
     * row yet, so it dispatches nothing until saved. Without a registrant the
     * area renders nothing.
     */
    'settings.models.provider-card': { kind: 'keyed'; scope: 'root'; owner: ProviderCardExtrasOwnerProps }
    /** Provider-specific extension inside its saved or first-run setup card. */
    'settings.models.provider-policies': { kind: 'list'; scope: 'root'; owner: ProviderPoliciesOwnerProps }
    /** Optional account login choice before the credential editor. */
    'settings.models.sign-in': { kind: 'single'; scope: 'root'; owner: { complete: () => void; useApiKey: () => void } }
    /**
     * Ordered extension area after the provider rows and add controls. The
     * section supplies its current provider/model catalog for editors that
     * configure route-specific settings. Without a registrant it renders nothing.
     */
    'settings.models.footer': { kind: 'list'; scope: 'root'; owner: ModelsFooterOwnerProps }
  }
}

/** Owner share of one provider-card extension occurrence. */
export interface ProviderCardExtrasOwnerProps {
  /** The card's directory row (route id, display name, settings address, live state). */
  provider: ProviderDirectoryEntry
  /** Whether any layer configures this provider (its profile resolves); `false` while the add-provider draft edits a dormant row. */
  configured: boolean
  /** Whether the row's referenced api-key credential is confirmed configured (the page's credential join). */
  keyConfigured: boolean
}

/** Current provider and model choices passed to its inline settings extension. */
export interface ProviderPoliciesOwnerProps {
  /** Stable provider route id. */
  provider: string
  /** Localized provider name used to identify each expanded field group. */
  providerName: string
  /** Installed catalog and configured profile model suggestions. */
  models: readonly ProviderModelChoice[]
  /** The model id whose expanded row hosts this occurrence; absent on the provider-level card. */
  model?: string | undefined
}

/** Owner share of the footer area (the section supplies nothing). */
export interface ModelsFooterOwnerProps {
  /** Current installed and configured model choices, grouped by route. */
  modelGroups: readonly ProviderModelGroup[]
}

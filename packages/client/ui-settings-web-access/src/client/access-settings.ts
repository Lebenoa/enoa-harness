/**
 * The advertised URL and trusted hosts of this deployment, edited through the
 * Host's Settings forms. Both fields are volatile, so a save persists into the
 * active profile's Cordis patch and the running Host reads the new values
 * without a restart: the `webApp` service reads `publicUrl` on every use, and
 * Connection's request fence reads `trustedHosts` on every request.
 */
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ConfigForms } from '@deepseek-ai/dsh-client-ui-settings/client'
import {
  SettingsFormModel, type SettingsFieldSpec, type SettingsFieldState, type SettingsFormShell,
} from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Profile entry that owns the advertised root. */
export const ADVERTISED_URL_NAMESPACE = 'web-runtime'

/** Profile entry that owns the accepted request authorities. */
export const TRUSTED_HOSTS_NAMESPACE = 'connection'

/** The section fields this page reads. */
interface AdvertisedUrlSection {
  publicUrl?: string
}

interface TrustedHostsSection {
  trustedHosts?: readonly string[]
}

/** What one card renders: the form chrome and its one field. */
export interface AccessSettingsCardState {
  shell: SettingsFormShell
  field: SettingsFieldState
}

/** Registration-side data and actions for the page. */
export interface WebAccessFace {
  hooks: {
    advertisedUrl: SnapshotStore<AccessSettingsCardState>
    trustedHosts: SnapshotStore<AccessSettingsCardState>
  }
  editAdvertisedUrl: (text: string) => void
  resetAdvertisedUrl: () => void
  saveAdvertisedUrl: () => void
  discardAdvertisedUrl: () => void
  editTrustedHosts: (text: string) => void
  resetTrustedHosts: () => void
  saveTrustedHosts: () => void
  discardTrustedHosts: () => void
}

/** A draft that is an absolute HTTP(S) URL, or `undefined` for an unacceptable one. */
const advertisedUrlField: SettingsFieldSpec = {
  field: 'publicUrl',
  format: value => typeof value === 'string' ? value : '',
  parse: (text) => {
    const trimmed = text.trim()
    if (trimmed === '') return { kind: 'clear' }
    if (!URL.canParse(trimmed)) return undefined
    const url = new URL(trimmed)
    return url.protocol === 'http:' || url.protocol === 'https:' ? { kind: 'set', value: trimmed } : undefined
  },
}

/** A draft of comma-separated bare authorities, or `undefined` for an unacceptable one. */
const trustedHostsField: SettingsFieldSpec = {
  field: 'trustedHosts',
  format: value => Array.isArray(value) ? value.join(', ') : '',
  parse: (text) => {
    const entries = text.split(',').map(entry => entry.trim()).filter(entry => entry !== '')
    // The Host validates the complete authority grammar; this refuses what is
    // plainly not a bare authority, so an obvious typo never reaches the wire.
    if (entries.some(entry => /\s|\/|@/u.test(entry))) return undefined
    return { kind: 'set', value: entries }
  },
}

/** Owns both access forms for the page's lifetime. */
export class RemoteAccessController {
  private readonly advertised: SettingsFormModel<AdvertisedUrlSection>
  private readonly trusted: SettingsFormModel<TrustedHostsSection>

  /** @param configForms - shared configuration forms resolved from the Host. */
  constructor(configForms: ConfigForms) {
    this.advertised = new SettingsFormModel(configForms.get<AdvertisedUrlSection>(ADVERTISED_URL_NAMESPACE), [advertisedUrlField])
    this.trusted = new SettingsFormModel(configForms.get<TrustedHostsSection>(TRUSTED_HOSTS_NAMESPACE), [trustedHostsField])
  }

  /** Stop observing both Host forms. */
  dispose(): void {
    this.advertised.dispose()
    this.trusted.dispose()
  }

  /**
   * Bind stable actions and the private snapshot sources to the slot renderer.
   * @returns The page's injection values.
   */
  inject(): WebAccessFace {
    const advertised = this.advertised.actions()
    const trusted = this.trusted.actions()
    return {
      hooks: {
        advertisedUrl: this.advertised.bind(() => this.card(this.advertised, 'publicUrl')),
        trustedHosts: this.trusted.bind(() => this.card(this.trusted, 'trustedHosts')),
      },
      editAdvertisedUrl: (text) => { advertised.edit('publicUrl', text) },
      resetAdvertisedUrl: () => { advertised.resetField('publicUrl') },
      saveAdvertisedUrl: advertised.save, discardAdvertisedUrl: advertised.discard,
      editTrustedHosts: (text) => { trusted.edit('trustedHosts', text) },
      resetTrustedHosts: () => { trusted.resetField('trustedHosts') },
      saveTrustedHosts: trusted.save, discardTrustedHosts: trusted.discard,
    }
  }

  private card<T>(form: SettingsFormModel<T>, field: string): AccessSettingsCardState {
    return { shell: form.shell(), field: form.field(field) }
  }
}

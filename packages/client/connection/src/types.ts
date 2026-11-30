/** Connection plugin configuration shared by the Host and Client faces; types only. */
import type { Volatile } from '@deepseek-ai/cordis'
import type { ConnectionRecoveryConfig } from './recovery-config.ts'

/** Browser authentication, request limits, and connection recovery configuration. */
export interface ConnectionConfig {
  /** Browser recovery timing; the browser receives it through its synced Config and reads it once when the plugin activates. */
  recovery?: Volatile<ConnectionRecoveryConfig>
  /**
   * Authorities this deployment serves beyond loopback: exact `host:port`, or
   * port-less `host` matching any port. The fence accepts loopback and the
   * listener's own bind IP independently; other remote authorities require
   * an entry here. A non-canonical or non-bare authority is refused by the
   * schema, before a Settings write persists.
   *
   * Volatile so Settings can change the accepted authorities at runtime; the
   * fence reads the current list on every request.
   */
  trustedHosts?: Volatile<readonly string[] | undefined>
  /** Maximum buffered JSON body for every `/api` request. Default: 300 MiB. */
  maxRequestBodyBytes?: number
}

/** Composition and hand-built input before the schema resolves defaults and volatile references. */
export interface ConnectionConfigInput {
  /** Browser recovery timing. */
  recovery?: ConnectionRecoveryConfig
  /** Accepted request authorities; a live reference is accepted from a resolved composition. */
  trustedHosts?: readonly string[] | Volatile<readonly string[] | undefined> | null
  /** Maximum buffered JSON body for every `/api` request. */
  maxRequestBodyBytes?: number
}

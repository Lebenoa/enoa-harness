/**
 * Fallback-chain search provider: one registered `WebSearchProvider` that
 * runs the search through the chain members in order, advancing on every
 * failure except the caller's own cancellation.
 * @module @deepseek-ai/dsh-web-search-auto/chain
 */
import { WebError } from '@deepseek-ai/dsh-web'
import type { WebSearchProvider, WebSearchRequest, WebSearchResult } from '@deepseek-ai/dsh-web'

/** Stable id the chain provider registers under in the search registry. */
export const AUTO_SEARCH_PROVIDER_ID = 'auto'

/** Everything the chain needs to resolve its members and report skips. */
export interface ChainDeps {
  /**
   * The registry member whose id is given, resolved per search so members
   * registered or disposed after this provider stay live.
   * @param id - registry key of the member.
   * @returns the member, or undefined when none is registered under the id.
   */
  readonly getSearchProvider: (id: string) => WebSearchProvider | undefined
  /**
   * Read the chain order for the NEXT search.
   * @returns member ids, first tried first.
   */
  readonly resolveChain: () => readonly string[]
  /** Log one skipped member; a skip never fails the search. */
  readonly warn: (message: string) => void
}

/**
 * Run the search through the chain members in order. A member advances the
 * chain on any failure — endpoint errors, rate limits, missing credentials,
 * unavailability — because in a chain "this backend cannot serve now" is
 * exactly what the next member answers; the caller's own cancellation is
 * never retried, and the aggregated failure names every attempt.
 */
export class AutoSearchProvider implements WebSearchProvider {
  readonly id = AUTO_SEARCH_PROVIDER_ID
  /** Picker description: what this provider suits and what it costs or cannot do. */
  readonly description: NonNullable<WebSearchProvider['description']> = {
    en: 'Runs the configured chain of registered providers in order, advancing on failure; costs follow the members.',
    zh: '按顺序运行已注册提供方的配置链，失败时顺延；费用取决于链上的成员。',
    ja: '登録済みプロバイダの連鎖を順に実行し、失敗時に次へ進みます。コストはメンバーに依存します。',
    es: 'Ejecuta la cadena configurada de proveedores registrados en orden y avanza ante fallos; los costos dependen de los miembros.',
    fr: 'Exécute la chaîne configurée de fournisseurs enregistrés dans l’ordre et avance en cas d’échec ; les coûts dépendent des membres.',
    de: 'Führt die konfigurierte Kette registrierter Anbieter der Reihe nach aus und geht bei Fehlern weiter; die Kosten richten sich nach den Mitgliedern.',
    ru: 'Запускает настроенную цепочку зарегистрированных поставщиков по порядку и переходит дальше при сбое; расходы зависят от участников.',
    pt: 'Executa a cadeia configurada de provedores registrados em ordem e avança em caso de falha; os custos dependem dos membros.',
  }

  /**
   * @param deps - registry access, the chain order, and the skip logger.
   */
  constructor(private readonly deps: ChainDeps) {}

  /** The chain answers for itself per search; the provider is always selectable. */
  available(): boolean {
    return true
  }

  /** Members answer readiness themselves; the chain never gates on them. */
  ready(): Promise<boolean> {
    return Promise.resolve(true)
  }

  async search(request: WebSearchRequest, signal?: AbortSignal): Promise<WebSearchResult> {
    const chain = this.deps.resolveChain()
    if (chain.length === 0) {
      this.deps.warn('the configured chain names no member; every search fails until the configuration names one')
    }
    const attempts: { readonly id: string; readonly message: string }[] = []
    let warnedSelf = false
    for (const id of chain) {
      if (aborted(signal)) throw cancellation()
      if (id === this.id) {
        if (!warnedSelf) {
          warnedSelf = true
          this.deps.warn(`the chain names "${this.id}", which is this provider; skipped`)
        }
        continue
      }
      const member = this.deps.getSearchProvider(id)
      if (member === undefined) {
        this.deps.warn(`chain member "${id}" is not registered; skipped`)
        continue
      }
      if (!member.available()) {
        attempts.push({ id, message: 'registered but unavailable' })
        continue
      }
      try {
        return await member.search(request, signal)
      } catch (error: unknown) {
        if (error instanceof WebError && error.code === 'WEB_ABORTED') throw error
        // A member that does not wrap the caller's cancellation, and a member
        // that failed for its own reasons after the caller gave up, must both
        // end the chain: no later member runs for an aborted search.
        if (aborted(signal) || isAbortError(error)) throw cancellation(error)
        attempts.push({ id, message: messageOf(error) })
      }
    }
    const detail = attempts.length === 0
      ? 'no chain member could run'
      : attempts.map(attempt => `${attempt.id}: ${attempt.message}`).join('; ')
    throw new WebError(`every search provider in the chain failed (${detail})`, 'WEB_PROVIDER_ERROR')
  }
}

/** Whether the caller's cancellation has reached the chain through its signal. A function call, not an inline
 * comparison: the signal can abort during an awaited member, which type narrowing across the loop-top check hides. */
function aborted(signal?: AbortSignal): boolean {
  return signal?.aborted === true
}

/** Whether the caller's cancellation reached this point, through the signal or an unwrapped member abort. */
function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** The chain's own cancellation error for an abort a member did not wrap. */
function cancellation(error?: unknown): WebError {
  return new WebError('the search was aborted while the chain ran', 'WEB_ABORTED',
    ...error === undefined ? [] : [{ cause: error }] as const)
}

/** The message of a thrown failure, for the aggregated report. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Parse the chain order from the configured list: comma-separated ids in
 * first-tried order, blanks dropped, duplicates collapsed keeping the first.
 * @param chain - the configured chain value.
 * @returns member ids.
 */
export function parseChain(chain: string): readonly string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const raw of chain.split(',')) {
    const id = raw.trim()
    if (id.length === 0 || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

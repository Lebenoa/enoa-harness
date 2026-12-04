/** Custom notification sound: one audio file this browser keeps and plays. */

/** One audio file this browser keeps for the custom notification sound. */
export interface CustomSoundAsset {
  /** Original file name, shown in the Settings row. */
  readonly name: string
  /** `data:audio/...` payload the audio element plays. */
  readonly dataUrl: string
}

/** Why a chosen file cannot become the custom sound. */
export type CustomSoundRejection = 'unsupported-type' | 'too-large' | 'unreadable' | 'unsaved'

/** Outcome of validating and keeping a chosen file. */
export type CustomSoundPick =
  | { readonly ok: true; readonly asset: CustomSoundAsset }
  | { readonly ok: false; readonly reason: CustomSoundRejection }

/** Files larger than this are refused before reading, keeping the browser store small. */
export const CUSTOM_SOUND_MAX_BYTES = 512 * 1024

const STORAGE_KEY = 'dsh.notifications.custom-sound.v1'
/** Longest accepted data URL; base64 expands the file bound by one third. */
const MAX_DATA_URL_LENGTH = Math.ceil(CUSTOM_SOUND_MAX_BYTES * 4 / 3) + 64

/** Persistent storage slice, structurally satisfied by `Storage`. */
export interface CustomSoundStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/**
 * Parse one stored value, refusing anything a corrupted or foreign writer left.
 * @param raw - stored text, or null when nothing is kept.
 * @returns the kept asset, or undefined when the text is not one.
 */
function parseAsset(raw: string | null): CustomSoundAsset | undefined {
  if (raw === null) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (_malformedJson) {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null) return undefined
  const { name, dataUrl } = parsed as { name?: unknown; dataUrl?: unknown }
  if (typeof name !== 'string' || typeof dataUrl !== 'string') return undefined
  if (!dataUrl.startsWith('data:audio/') || dataUrl.length > MAX_DATA_URL_LENGTH) return undefined
  return { name, dataUrl }
}

/**
 * Read one file as a data URL.
 * @param file - picked file.
 * @returns the data URL, or undefined when the browser cannot read the file.
 */
function readDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    // A data-URL read always yields the string form; other modes never reach this handler.
    reader.onload = () => { resolve(reader.result as string) }
    reader.onerror = () => { resolve(undefined) }
    reader.readAsDataURL(file)
  })
}

/** Browser storage, or undefined where this page has none. */
function browserStorage(): CustomSoundStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage
}

/** The custom sound this browser keeps, read once and cached until it changes. */
export interface CustomSoundStore {
  /** @returns the kept asset, or undefined when this browser has none. */
  read(): CustomSoundAsset | undefined
  /**
   * Validate one picked file and keep it for later plays.
   * @param file - file the user picked.
   * @returns the kept asset, or the reason the file cannot be used.
   */
  choose(file: File): Promise<CustomSoundPick>
  /** Drop the kept asset. */
  clear(): void
}

/**
 * Build the store over one persistent storage. Without storage the kept sound
 * lasts for this page only, so the choice still plays until the reload.
 * @param storage - persistent storage; defaults to the browser's.
 * @returns the read, replace, and clear surface behind the Settings row.
 */
export function createCustomSoundStore(storage: CustomSoundStorage | undefined = browserStorage()): CustomSoundStore {
  let loaded = false
  let kept: CustomSoundAsset | undefined
  return {
    read() {
      if (loaded) return kept
      loaded = true
      const raw = storage?.getItem(STORAGE_KEY) ?? null
      kept = parseAsset(raw)
      if (kept === undefined && raw !== null) storage?.removeItem(STORAGE_KEY)
      return kept
    },
    choose(file) {
      if (!file.type.startsWith('audio/')) return Promise.resolve({ ok: false, reason: 'unsupported-type' })
      if (file.size > CUSTOM_SOUND_MAX_BYTES) return Promise.resolve({ ok: false, reason: 'too-large' })
      return readDataUrl(file).then((dataUrl) => {
        if (dataUrl === undefined) return { ok: false, reason: 'unreadable' }
        const asset = { name: file.name, dataUrl }
        if (storage !== undefined) {
          try {
            storage.setItem(STORAGE_KEY, JSON.stringify(asset))
          } catch (_refusedWrite) {
            return { ok: false, reason: 'unsaved' }
          }
        }
        loaded = true
        kept = asset
        return { ok: true, asset }
      })
    },
    clear() {
      loaded = true
      kept = undefined
      storage?.removeItem(STORAGE_KEY)
    },
  }
}

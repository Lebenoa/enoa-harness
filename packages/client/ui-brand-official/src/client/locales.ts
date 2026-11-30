/** Brand artwork copy; English is the key-set source of truth. */
export const en = {
  mark: 'E',
  name: 'Enoa Harness',
}

/** Simplified Chinese dictionary. */
export const zh: typeof en = {
  mark: 'E',
  name: 'Enoa Harness',
}

/** Japanese dictionary. */
export const ja: typeof en = { ...en }
/** Spanish dictionary. */
export const es: typeof en = { ...en }
/** French dictionary. */
export const fr: typeof en = { ...en }
/** German dictionary. */
export const de: typeof en = { ...en }
/** Russian dictionary. */
export const ru: typeof en = { ...en }
/** Portuguese dictionary. */
export const pt: typeof en = { ...en }

/** Brand dictionary key set. */
export type BrandKey = keyof typeof en

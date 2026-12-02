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

/** Japanese dictionary; the mark and product name are brand text, not translated. */
export const ja: typeof en = { mark: 'E', name: 'Enoa Harness' }
/** Spanish dictionary; the mark and product name are brand text, not translated. */
export const es: typeof en = { mark: 'E', name: 'Enoa Harness' }
/** French dictionary; the mark and product name are brand text, not translated. */
export const fr: typeof en = { mark: 'E', name: 'Enoa Harness' }
/** German dictionary; the mark and product name are brand text, not translated. */
export const de: typeof en = { mark: 'E', name: 'Enoa Harness' }
/** Russian dictionary; the mark and product name are brand text, not translated. */
export const ru: typeof en = { mark: 'E', name: 'Enoa Harness' }
/** Portuguese dictionary; the mark and product name are brand text, not translated. */
export const pt: typeof en = { mark: 'E', name: 'Enoa Harness' }

/** Brand dictionary key set. */
export type BrandKey = keyof typeof en

/** Enoa Harness sidebar artwork: a neutral mark and the product name. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'
import css from './Brand.module.css'

/**
 * Render the Enoa mark at the requested host size.
 * @param props - host-supplied mark size and localized glyph.
 * @returns the mark element.
 */
export function OfficialBrandMark({ size, t }: SidebarBrandMarkOwnerProps & PropsLocale<'brand'>) {
  return <span className={css.mark} style={{ width: size, height: size }} aria-hidden="true">{t('mark')}</span>
}

/**
 * Render the Enoa name without its independently slotted mark.
 * @param props - localized product name.
 * @returns the name element.
 */
export function OfficialBrandName({ t }: PropsLocale<'brand'>) {
  return <span className={css.name}>{t('name')}</span>
}

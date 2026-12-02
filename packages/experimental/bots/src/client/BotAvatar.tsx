/**
 * Bot avatar: the first character of the name on a neutral chip. One chip style
 * for every bot keeps identity out of semantic colours such as the error red.
 */

import css from './BotsSection.module.css'

/**
 * Render the avatar.
 * @param props.name - bot slug; the initial derives from it.
 * @param props.className - optional size override from the owner's stylesheet.
 * @returns the avatar element.
 */
export function BotAvatar(props: { name: string; className?: string | undefined }): React.ReactNode {
  return (
    <span aria-hidden className={props.className ?? css.avatar}>
      {props.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

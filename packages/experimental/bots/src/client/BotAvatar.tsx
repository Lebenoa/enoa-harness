/**
 * Bot avatar: the first character of the name on a tone derived from it, so one
 * bot keeps the same colour across reloads and surfaces.
 */

import css from './BotsSection.module.css'

/** Tone classes, chosen by a hash of the name. */
const TONES = [css.tone0, css.tone1, css.tone2, css.tone3, css.tone4]

/**
 * Render the avatar.
 * @param props.name - bot slug; the initial and tone derive from it.
 * @param props.className - optional size override from the owner's stylesheet.
 * @returns the avatar element.
 */
export function BotAvatar(props: { name: string; className?: string | undefined }): React.ReactNode {
  let hash = 0
  for (const character of props.name) hash = (hash * 31 + character.charCodeAt(0)) % 997
  /* v8 ignore next -- the modulo keeps the index inside the tuple; the fallback cannot be reached. */
  const tone = TONES[hash % TONES.length] ?? css.tone0
  return (
    <span aria-hidden className={[props.className ?? css.avatar, tone].join(' ')}>
      {props.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

import type { IconProps } from './icons/props.ts'
import enoaMarkUrl from './assets/enoa-mark.png'

/**
 * Render the Enoa brand mark: the character artwork on its transparent
 * background. The raster keeps its own colors, so unlike a glyph path it does
 * not follow `currentColor`; hosts that recolor per theme place it on a
 * surface the artwork already reads against.
 * @param props.size - width in px (default 24; height keeps the 1:1 ratio).
 * @param props.className - extra class for layout placement.
 * @returns the mark img (aria-hidden; pair with the wordmark for accessibility).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  return (
    <img
      src={enoaMarkUrl}
      width={size}
      height={size}
      className={className}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  )
}

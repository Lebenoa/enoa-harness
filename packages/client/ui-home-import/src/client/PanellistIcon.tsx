/**
 * The sidebar glyph: two home outlines with a transfer arrow between them.
 * @returns the icon element.
 */
export function PanellistIcon(): React.ReactNode {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden fill="none"
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 11 8 7l5 4v7H3z" />
      <path d="M12 10h5m0 0-2-2m2 2-2 2" />
      <path d="M13 16h8v4h-8" />
    </svg>
  )
}

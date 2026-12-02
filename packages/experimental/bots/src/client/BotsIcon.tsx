/**
 * Navigation glyph for the bots panel: a robot head.
 * @returns the icon element.
 */
export function BotsIcon(): React.ReactNode {
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} aria-hidden fill="none"
      stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <rect x={4} y={8} width={16} height={11} rx={3.5} />
      <path d="M12 8V5" />
      <circle cx={12} cy={3.6} r={1.3} />
    </svg>
  )
}

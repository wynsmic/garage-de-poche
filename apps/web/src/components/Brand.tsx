/** Logo : une poche de bleu de travail d'où dépasse une clé. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="logo">
      <rect x="1" y="1" width="46" height="46" rx="14" className="logo-bg" />
      {/* clé plate */}
      <g transform="rotate(-28 24 20)">
        <rect x="21.5" y="6" width="5" height="20" rx="2.5" className="logo-tool" />
        <path d="M18.5 7.5a6 6 0 0 1 11 0l-2.2 2.6h-6.6z" className="logo-tool" />
      </g>
      {/* poche */}
      <path d="M11 19h26v11c0 6-5.8 10-13 10S11 36 11 30z" className="logo-pocket" />
      <path d="M11 19h26" className="logo-seam" />
      <path d="M14 23h20" className="logo-stitch" />
    </svg>
  )
}

export function Wordmark() {
  return (
    <span className="wordmark">
      Garage <em>de</em> Poche
    </span>
  )
}

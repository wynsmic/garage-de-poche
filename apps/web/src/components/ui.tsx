import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

/* ---------- Icônes (traits 1.75, 20 px) ---------- */

const paths = {
  plus: 'M12 5v14M5 12h14',
  chevron: 'M6 9l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  sidebar: 'M4 5h16v14H4zM9 5v14',
  send: 'M5 12h13M13 6l6 6-6 6',
  check: 'M5 12l5 5L20 7',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  upload: 'M12 16V4M6 10l6-6 6 6M4 20h16',
  chat: 'M4 5h16v11H9l-5 4z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
  cart: 'M3 4h3l2.4 11h10.2L21 8H7M10 20h.01M17 20h.01',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  close: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  auto: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}

/* ---------- Boutons ---------- */

type Variant = 'primary' | 'ghost' | 'subtle' | 'danger'

export function Button({
  variant = 'subtle',
  icon,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName }) {
  return (
    <button type="button" className={`btn btn-${variant} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  )
}

/* ---------- Petits composants d'état ---------- */

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad'

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={`badge tone-${tone}`}>{children}</span>
)

export function Gauge({ value, max, tone }: { value: number; max: number; tone: Tone }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="gauge" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <i className={`tone-${tone}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Attente rassurante : qui travaille, depuis combien de temps, combien ça prend d'habitude, où on en est. */
export function AgentProgress({ log, label, avatar, expected }: { log: string[]; label: string; avatar?: ReactNode; expected?: string }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const elapsed = seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')}`
  return (
    <div className="agent-progress" aria-live="polite">
      <div className="agent-progress-head">
        {avatar ?? <span className="pulse" />}
        <div>
          <b>{label}</b>
          <span className="small muted">
            {elapsed}
            {expected && ` · d’habitude ${expected}`} · tu peux changer d’onglet, le travail continue
          </span>
        </div>
      </div>
      <div className="progress-bar" aria-hidden="true">
        <i />
      </div>
      {log.length > 0 && (
        <ol className="progress-log">
          {log.map((l, i) => (
            <li key={i} className={i === log.length - 1 ? 'current' : 'done'}>
              <span className="progress-mark">{i === log.length - 1 ? <span className="spinner" /> : <Icon name="check" size={12} />}</span>
              {l}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export const Skeleton = ({ h = 16, w = '100%', r = 8 }: { h?: number; w?: number | string; r?: number }) => (
  <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} />
)

/** Anneau de budget, façon anneau d'activité : lisible d'un coup d'œil. */
export function BudgetRing({ value, max, tone, size = 104 }: { value: number; max: number; tone: Tone; size?: number }) {
  const stroke = 10
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(1, value / max) : 0
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring" role="img" aria-label={`${Math.round(pct * 100)} % du budget`}>
      <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" strokeWidth={stroke} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        className={`ring-value ring-${tone}`}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="ring-label">
        {Math.round(pct * 100)} %
      </text>
    </svg>
  )
}

export const ErrorNote = ({ message, onClose }: { message: string; onClose?: () => void }) => (
  <div className="note note-bad" role="alert">
    <Icon name="alert" />
    <span>{message}</span>
    {onClose && (
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
        <Icon name="close" size={16} />
      </button>
    )}
  </div>
)

export const StaleNote = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="note note-warn">
    <Icon name="refresh" />
    <span>{children}</span>
    {action}
  </div>
)

export function EmptyState({ icon, avatar, title, children, action }: { icon: IconName; avatar?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {avatar ?? (
        <div className="empty-icon">
          <Icon name={icon} size={26} />
        </div>
      )}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

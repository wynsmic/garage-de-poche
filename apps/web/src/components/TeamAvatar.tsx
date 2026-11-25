import type { Member, MemberState } from '../lib/team'
import { Icon } from './ui'

export function TeamAvatar({ m, state, size = 'md', busy }: { m: Member; state?: MemberState; size?: 'sm' | 'md' | 'lg'; busy?: boolean }) {
  return (
    <span className={`tavatar tavatar-${m.tab} tavatar-${size} ${busy ? 'busy' : ''}`} title={`${m.name} · ${m.job}`}>
      <Icon name={m.icon} size={size === 'lg' ? 22 : size === 'sm' ? 13 : 16} />
      {state && state !== 'todo' && <i className={`tstate tstate-${state}`} />}
    </span>
  )
}

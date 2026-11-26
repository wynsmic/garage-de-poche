import Markdown from 'react-markdown'
import type { TabId } from '../lib/team'
import { member } from '../lib/team'
import { TeamAvatar } from './TeamAvatar'

/** Bulle de conversation ; les liens des agents s'ouvrent dans un nouvel onglet. */
export function Bubble({ role, text, typing, agent }: { role: 'user' | 'assistant'; text: string; typing?: boolean; agent: TabId }) {
  return (
    <div className={`bubble bubble-${role}`}>
      {role === 'assistant' && <TeamAvatar m={member(agent)} size="sm" />}
      <div className="bubble-body">
        {typing ? (
          <span className="typing">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Markdown components={{ a: ({ node: _n, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" /> }}>{text}</Markdown>
        )}
      </div>
    </div>
  )
}

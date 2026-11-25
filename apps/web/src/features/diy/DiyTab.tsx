import { useState } from 'react'
import type { Car, ChatDetail, DiyGuide, Operation } from '@garage/shared'
import { AgentProgress, Button, EmptyState, ErrorNote, Icon, StaleNote } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { duration } from '../../lib/format'
import { useAgentRun } from '../../lib/useAgentRun'
import { member } from '../../lib/team'
import { TeamAvatar } from '../../components/TeamAvatar'

/** Onglet 4 : notices pas à pas, une par opération cochée. */
export function DiyTab({ car, chat }: { car: Car; chat: ChatDetail }) {
  const ops = chat.techPlan?.operations.filter((o) => o.selected) ?? []
  const [opId, setOpId] = useState(ops[0]?.id ?? null)

  if (!ops.length)
    return (
      <EmptyState icon="book" title="Aucune opération cochée">
        Les notices se rédigent pour les opérations retenues dans le plan technique.
      </EmptyState>
    )

  const op = ops.find((o) => o.id === opId) ?? ops[0]!
  const guide = chat.guides[op.id]
  return <GuidePanel key={op.id} car={car} chat={chat} ops={ops} op={op} guide={guide} onSelect={setOpId} />
}

function GuidePanel({ car, chat, ops, op, guide, onSelect }: { car: Car; chat: ChatDetail; ops: Operation[]; op: Operation; guide: DiyGuide | undefined; onSelect: (id: string) => void }) {
  const agent = useAgentRun(agentRoutes.guide(chat.id, op.id))
  const generate = () => agent.run()

  return (
    <div className="diy">
      <nav className="diy-list" aria-label="Opérations">
        {ops.map((o) => (
          <button key={o.id} type="button" className={`diy-op ${o.id === op.id ? 'on' : ''}`} onClick={() => onSelect(o.id)}>
            <span className={`diy-state ${chat.guides[o.id] ? 'ready' : ''}`}>{chat.guides[o.id] ? <Icon name="check" size={12} /> : null}</span>
            <span>
              <b>{o.title}</b>
              <small>
                Phase {o.phase} · {o.difficulty === 3 ? 'garage conseillé' : duration(o.durationMin)}
              </small>
            </span>
          </button>
        ))}
      </nav>

      <article className="guide">
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        {agent.running ? (
          <AgentProgress label="Le Prof rédige ta notice" log={agent.log} avatar={<TeamAvatar m={member('diy')} size="lg" busy />} expected="environ 1 minute" />
        ) : !guide ? (
          <EmptyState
            icon="book"
            avatar={<TeamAvatar m={member('diy')} size="lg" />}
            title={op.title}
            action={
              <Button variant="primary" icon="spark" onClick={generate}>
                Rédiger la notice
              </Button>
            }
          >
            Notice adaptée à ta {car.model} {car.engine} et à ton niveau, avec les pièces de ta liste de courses.
          </EmptyState>
        ) : (
          <>
            {chat.stale.guides.includes(op.id) && (
              <StaleNote action={<Button icon="refresh" onClick={generate}>Réécrire</Button>}>Le plan technique a été régénéré depuis cette notice.</StaleNote>
            )}
            <header className="guide-head">
              <div>
                <span className="eyebrow">Notice · {duration(guide.durationMin)}</span>
                <h2>{op.title}</h2>
                <p className="muted">{op.goal}</p>
              </div>
              <Button variant="ghost" icon="refresh" onClick={generate}>
                Réécrire
              </Button>
            </header>

            <div className="guide-grid">
              <div className="guide-box guide-safety">
                <span className="eyebrow">Sécurité</span>
                <ul>
                  {guide.safety.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="guide-box">
                <span className="eyebrow">Outillage</span>
                <ul>
                  {guide.tools.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>

            <ol className="guide-steps">
              {guide.steps.map((s, i) => (
                <li key={i}>
                  <h4>{s.title}</h4>
                  <p>{s.detail}</p>
                  {s.tip && <p className="tip">Astuce : {s.tip}</p>}
                </li>
              ))}
            </ol>

            <div className="guide-grid">
              <div className="guide-box">
                <span className="eyebrow">Contrôles après intervention</span>
                <ul>
                  {guide.checks.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="guide-box guide-stop">
                <span className="eyebrow">Arrête et confie au garage si</span>
                <ul>
                  {guide.stopIf.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </article>
    </div>
  )
}

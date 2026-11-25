import { useState } from 'react'
import Markdown from 'react-markdown'
import type { ChatDetail, Operation } from '@garage/shared'
import { TeamAvatar } from '../../components/TeamAvatar'
import { Badge, ErrorNote, Icon, type Tone } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { duration, euro } from '../../lib/format'
import { member } from '../../lib/team'
import { useToast } from '../../lib/toast'
import { useAgentRun } from '../../lib/useAgentRun'

const DIFFICULTY: Record<Operation['difficulty'], { label: string; tone: Tone }> = {
  1: { label: 'Facile', tone: 'ok' },
  2: { label: 'Moyen', tone: 'warn' },
  3: { label: 'Expert / garage', tone: 'bad' },
}

const SUGGESTIONS = ['Ce prix me paraît trop bas', 'Ce prix me paraît trop élevé', 'Je n’ai pas cet outillage', 'Est-ce vraiment nécessaire ?']

/** Une opération du plan : cochable, avec le détail du chiffrage et la possibilité de challenger l'expert. */
export function OperationRow({ chat, op, onToggle }: { chat: ChatDetail; op: Operation; onToggle: (selected: boolean) => void }) {
  const agent = useAgentRun(agentRoutes.challenge(chat.id, op.id))
  const toast = useToast()
  const [open, setOpen] = useState(op.challenges.length > 0)
  const [question, setQuestion] = useState('')

  const send = async (text = question) => {
    const q = text.trim()
    if (q.length < 3) return
    const before = op.costEur
    let after = before
    const ok = await agent.run({
      body: { question: q },
      onEvent: (e) => {
        if (e.type === 'done') after = e.chat.techPlan?.operations.find((o) => o.id === op.id)?.costEur ?? before
      },
    })
    if (ok) {
      setQuestion('')
      toast(after !== before ? `Chiffrage révisé : ${euro(before)} → ${euro(after)}` : 'Le Chef d’atelier maintient son chiffrage', after !== before ? 'info' : 'ok')
    }
  }

  return (
    <li className={`op ${op.selected ? '' : 'off'}`}>
      <input type="checkbox" id={`op-${op.id}`} checked={op.selected} onChange={(e) => onToggle(e.target.checked)} />
      <div className="op-body">
        <label htmlFor={`op-${op.id}`} className="op-title">
          {op.title}
        </label>
        <span className="op-goal">{op.goal}</span>
        {op.condition && (
          <span className="op-condition">
            <Icon name="alert" size={14} /> {op.condition}
          </span>
        )}
        {(op.parts.length > 0 || op.tools.length > 0) && (
          <span className="chips">
            {op.parts.map((p) => (
              <span key={p} className="chip chip-part">
                {p}
              </span>
            ))}
            {op.tools.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </span>
        )}
        {op.costDetail && (
          <span className="op-cost-detail">
            <b>Chiffrage :</b> <Inline text={op.costDetail} />
          </span>
        )}
        <span className="op-risk">Attention : {op.risk}</span>

        <div className="challenge">
          {!open ? (
            <button type="button" className="challenge-toggle" onClick={() => setOpen(true)}>
              <Icon name="chat" size={14} /> Challenger l’expert
            </button>
          ) : (
            <div className="challenge-box">
              {op.challenges.map((c) => (
                <div key={c.id} className="challenge-turn">
                  <p className="challenge-q">{c.question}</p>
                  <div className="challenge-a">
                    <TeamAvatar m={member('plan')} size="sm" />
                    <div>
                      <p>
                        <Inline text={c.answer} />
                      </p>
                      {c.revised && c.previousCostEur !== undefined && (
                        <span className="small tone-text-warn">
                          Opération révisée{c.previousCostEur !== op.costEur ? ` · ${euro(c.previousCostEur)} → ${euro(op.costEur)}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {agent.running ? (
                <div className="challenge-running">
                  <span className="spinner" /> {agent.log.at(-1) ?? 'Le Chef d’atelier examine ta remarque…'}
                </div>
              ) : (
                <>
                  {op.challenges.length === 0 && (
                    <div className="starters left">
                      {SUGGESTIONS.map((s) => (
                        <button key={s} type="button" className="starter" onClick={() => setQuestion(s + ' : ')}>
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                  <form
                    className="challenge-form"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void send()
                    }}
                  >
                    <input
                      id={`challenge-${op.id}`}
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Ta remarque, ex. : mes haut-parleurs ont des tweeters séparés"
                      aria-label="Remarque au Chef d’atelier"
                    />
                    <button type="submit" className="btn btn-primary" disabled={question.trim().length < 3}>
                      Envoyer
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                      Fermer
                    </button>
                  </form>
                </>
              )}
              {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
            </div>
          )}
        </div>
      </div>
      <div className="op-side">
        <b className="mono">{euro(op.costEur, op.costEur % 1 ? 2 : 0)}</b>
        <span className="mono muted">{duration(op.durationMin)}</span>
        <Badge tone={DIFFICULTY[op.difficulty].tone}>{DIFFICULTY[op.difficulty].label}</Badge>
        {op.challenges.length > 0 && <span className="small muted">{op.challenges.length} échange{op.challenges.length > 1 ? 's' : ''}</span>}
      </div>
    </li>
  )
}

/** Texte d'agent en ligne : gras et liens sources (ouverts dans un nouvel onglet). */
function Inline({ text }: { text: string }) {
  return (
    <Markdown
      components={{
        p: ({ children }) => <>{children}</>,
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="source-link">
            {children}
          </a>
        ),
      }}
    >
      {text}
    </Markdown>
  )
}

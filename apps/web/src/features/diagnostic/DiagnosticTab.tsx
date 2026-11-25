import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import type { ChatDetail, FunctionalPlan, StepOwner, StepStatus } from '@garage/shared'
import { Badge, ErrorNote, Icon, type Tone } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { useAgentRun } from '../../lib/useAgentRun'
import { member } from '../../lib/team'
import { TeamAvatar } from '../../components/TeamAvatar'

const STARTERS = [
  'Un voyant moteur s’est allumé',
  'Ça grince quand je freine',
  'Ma voiture a du mal à démarrer le matin',
  'J’ai une révision à faire, je veux la faire moi-même',
]

/** Onglet 1 : conversation avec le conseiller à gauche, plan d'action fonctionnel à droite. */
export function DiagnosticTab({ chat, onNext }: { chat: ChatDetail; onNext: () => void }) {
  const agent = useAgentRun(agentRoutes.message(chat.id))
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [streaming, setStreaming] = useState('')
  const [livePlan, setLivePlan] = useState<FunctionalPlan | null>(null)
  const [planPulse, setPlanPulse] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [chat.messages.length, streaming, pending])

  const send = async (text?: string) => {
    const content = (text ?? draft).trim()
    if (!content || agent.running) return
    setDraft('')
    if (composer.current) composer.current.style.height = ''
    setPending(content)
    setStreaming('')
    const ok = await agent.run({
      body: { content },
      onEvent: (e) => {
        if (e.type === 'delta') setStreaming((s) => s + e.text)
        if (e.type === 'plan') {
          setLivePlan(e.plan)
          setPlanPulse(true)
          setTimeout(() => setPlanPulse(false), 1200)
        }
      },
    })
    if (!ok) setDraft(content)
    setPending(null)
    setStreaming('')
    setLivePlan(null)
  }

  const plan = livePlan ?? chat.functionalPlan

  return (
    <div className="split">
      <section className="chat-panel" aria-label="Conversation avec le conseiller">
        <div className="messages" ref={scroller}>
          {chat.messages.length === 0 && !pending && (
            <div className="chat-intro">
              <TeamAvatar m={member('diagnostic')} size="lg" />
              <h3>Raconte-moi ce qui cloche</h3>
              <p>Symptômes, depuis quand, ce que tu as déjà essayé. Je te pose des questions, je te propose des tests gratuits, et on décide ensemble ce que tu fais toi-même.</p>
              <div className="starters">
                {STARTERS.map((s) => (
                  <button key={s} type="button" className="starter" onClick={() => void send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {chat.messages.map((m) => (
            <Bubble key={m.id} role={m.role} text={m.content} />
          ))}
          {pending && <Bubble role="user" text={pending} />}
          {pending && <Bubble role="assistant" text={streaming} typing={!streaming} />}
        </div>
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <textarea
            id="composer"
            rows={1}
            ref={composer}
            onInput={(e) => autoGrow(e.currentTarget)}
            value={draft}
            placeholder="Écris au Conseiller…"
            title="Entrée pour envoyer, Maj+Entrée pour aller à la ligne"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <button type="submit" className="send" disabled={!draft.trim() || agent.running} aria-label="Envoyer">
            <Icon name="send" />
          </button>
        </form>
      </section>

      <aside className={`plan-panel ${planPulse ? 'pulse-once' : ''}`} aria-label="Plan d’action">
        <div className="plan-panel-head">
          <span className="eyebrow">Le plan du Conseiller · v{plan?.version ?? 0}</span>
          {plan && <h3>{plan.headline}</h3>}
        </div>
        {!plan ? (
          <p className="muted">Le plan se construit au fil de la conversation : décisions, priorités et coûts apparaîtront ici.</p>
        ) : (
          <>
            <ol className="fsteps">
              {plan.steps.map((s) => (
                <li key={s.id} className={`fstep status-${s.status}`}>
                  <div className="fstep-top">
                    <b>{s.title}</b>
                    <span className="mono">{s.costRange}</span>
                  </div>
                  <p>{s.why}</p>
                  <div className="row">
                    <Badge tone={OWNER[s.owner].tone}>{OWNER[s.owner].label}</Badge>
                    <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
                  </div>
                </li>
              ))}
            </ol>
            {plan.openQuestions.length > 0 && (
              <div className="questions">
                <span className="eyebrow">À vérifier de ton côté</span>
                <ul>
                  {plan.openQuestions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            )}
            <button type="button" className="btn btn-primary block" onClick={onNext}>
              Passer au plan technique <Icon name="send" size={16} />
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

const OWNER: Record<StepOwner, { label: string; tone: Tone }> = {
  diy: { label: 'Toi', tone: 'accent' },
  garage: { label: 'Garage', tone: 'warn' },
  undecided: { label: 'À décider', tone: 'neutral' },
}
const STATUS: Record<StepStatus, { label: string; tone: Tone }> = {
  to_check: { label: 'À vérifier', tone: 'neutral' },
  decided: { label: 'Décidé', tone: 'ok' },
  dropped: { label: 'Abandonné', tone: 'bad' },
}

function Bubble({ role, text, typing }: { role: 'user' | 'assistant'; text: string; typing?: boolean }) {
  return (
    <div className={`bubble bubble-${role}`}>
      {role === 'assistant' && <TeamAvatar m={member('diagnostic')} size="sm" />}
      <div className="bubble-body">{typing ? <span className="typing"><i /><i /><i /></span> : <Markdown>{text}</Markdown>}</div>
    </div>
  )
}

function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 200)}px`
}

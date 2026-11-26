import { useEffect, useRef, useState } from 'react'
import type { ChatDetail } from '@garage/shared'
import { Bubble } from '../../components/Bubble'
import { TeamAvatar } from '../../components/TeamAvatar'
import { ErrorNote, Icon } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { member } from '../../lib/team'
import { useAgentRun } from '../../lib/useAgentRun'
import { useStored } from '../../lib/useStored'
import { useToast } from '../../lib/toast'

const STARTERS = [
  'Qu’est-ce que je peux acheter moins cher sans perdre en qualité ?',
  'Tout est dispo chez un seul marchand pour limiter les frais de port ?',
  'Il y a un article que je peux éviter d’acheter ?',
  'J’oublie quelque chose pour ne pas faire deux voyages ?',
  'Ajoute-moi ce qu’il faut pour protéger l’intérieur pendant les travaux',
]

/** Questions à l'Acheteur, comme à un vendeur au comptoir : il connaît la voiture, le plan et la liste. */
export function SellerChat({ chat, addRequest }: { chat: ChatDetail; addRequest: number }) {
  const agent = useAgentRun(agentRoutes.seller(chat.id))
  const toast = useToast()
  const [open, setOpen] = useStored(`gdp.sellerOpen.${chat.id}`, chat.sellerMessages.length > 0)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [streaming, setStreaming] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)

  // « Ajouter un article » : on ouvre l'échange avec une demande à compléter.
  useEffect(() => {
    if (!addRequest) return
    setOpen(true)
    setDraft((d) => d || 'Ajoute à ma liste : ')
    input.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    input.current?.focus()
  }, [addRequest])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [chat.sellerMessages.length, streaming, pending, open])

  const send = async (text?: string) => {
    const content = (text ?? draft).trim()
    if (!content || agent.running) return
    setOpen(true)
    setDraft('')
    setPending(content)
    setStreaming('')
    const ok = await agent.run({
      body: { content },
      onEvent: (e) => {
        if (e.type === 'delta') setStreaming((s) => s + e.text)
        if (e.type === 'added') toast(`Ajouté à la liste : ${e.names.join(', ')}`, 'info')
      },
    })
    if (!ok) setDraft(content)
    setPending(null)
    setStreaming('')
  }

  const status = agent.running && !streaming ? agent.log.at(-1) : null
  const hasThread = chat.sellerMessages.length > 0 || pending

  return (
    <section className="seller" aria-label="Questions à l’Acheteur">
      <button type="button" className="seller-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <TeamAvatar m={member('shopping')} size="sm" />
        <span>
          <b>Une question pour l’Acheteur ?</b>
          <span className="small muted"> Comme à un vendeur au comptoir : il connaît ta voiture, ton plan et ta liste, et y ajoute ce que tu lui demandes.</span>
        </span>
        {chat.sellerMessages.length > 0 && <span className="small muted">{Math.ceil(chat.sellerMessages.length / 2)} échange{chat.sellerMessages.length > 2 ? 's' : ''}</span>}
        <span className={`phase-chevron ${open ? '' : 'closed'}`}>
          <Icon name="chevron" size={16} />
        </span>
      </button>

      {open && (
        <>
          {hasThread ? (
            <div className="seller-thread" ref={scroller}>
              {chat.sellerMessages.map((m) => (
                <Bubble key={m.id} role={m.role} text={m.content} agent="shopping" />
              ))}
              {pending && <Bubble role="user" text={pending} agent="shopping" />}
              {pending && <Bubble role="assistant" text={streaming} typing={!streaming} agent="shopping" />}
              {status && <span className="small muted seller-status">{status}</span>}
            </div>
          ) : (
            <div className="starters seller-starters">
              {STARTERS.map((s) => (
                <button key={s} type="button" className="starter" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        </>
      )}

      <form
        className="composer seller-composer"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <input
          ref={input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Une question, ou « ajoute-moi un nettoyant contacts » : il le range dans la liste"
          aria-label="Question pour l’Acheteur"
        />
        <button type="submit" className="send" disabled={!draft.trim() || agent.running} aria-label="Envoyer">
          <Icon name="send" />
        </button>
      </form>
    </section>
  )
}

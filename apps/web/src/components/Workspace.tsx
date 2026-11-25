import { useEffect, useState } from 'react'
import type { Car, ChatDetail } from '@garage/shared'
import { DiagnosticTab } from '../features/diagnostic/DiagnosticTab'
import { DiyTab } from '../features/diy/DiyTab'
import { ShoppingTab } from '../features/shopping/ShoppingTab'
import { TechPlanTab } from '../features/plan/TechPlanTab'
import { euro } from '../lib/format'
import { useChat, useDeleteChat, usePatchChat } from '../lib/queries'
import { TEAM, member, teamState, type TabId } from '../lib/team'
import { useRunningPaths } from '../lib/useAgentRun'
import { useStored } from '../lib/useStored'
import { TeamAvatar } from './TeamAvatar'
import { ErrorNote, Icon, Skeleton } from './ui'

const ROUTE_STAGE: [RegExp, TabId][] = [
  [/\/messages$/, 'diagnostic'],
  [/\/tech-plan$/, 'plan'],
  [/\/challenge$/, 'plan'],
  [/\/shopping$/, 'shopping'],
  [/\/guides\//, 'diy'],
]

/** Espace de travail d'un dossier : en-tête, parcours en quatre étapes, prochaine action. */
export function Workspace({ car, chatId }: { car: Car; chatId: string }) {
  const chat = useChat(chatId)
  const [tab, setTab] = useStored<TabId>(`gdp.tab.${chatId}`, 'diagnostic')
  const running = useRunningPaths()
    .filter((p) => p.startsWith(`/chats/${chatId}/`))
    .map((p) => ROUTE_STAGE.find(([re]) => re.test(p))?.[1])

  // Lien direct vers un onglet : ?tab=plan
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tab')
    if (TEAM.some((t) => t.tab === fromUrl)) setTab(fromUrl as TabId)
  }, [setTab])

  if (chat.error) return <ErrorNote message={(chat.error as Error).message} />
  if (!chat.data) return <WorkspaceSkeleton />
  const data = chat.data
  const states = teamState(data)
  const doneCount = TEAM.filter((m) => states[m.tab] === 'done').length

  return (
    <div className="workspace">
      <ChatHeader chat={data} />

      <div className="journey">
        <nav className="stepper" role="tablist" aria-label="Étapes du dossier">
          <span className="stepper-track" aria-hidden="true">
            <i style={{ width: `${(Math.max(0, doneCount - 1) / (TEAM.length - 1)) * 100}%` }} />
          </span>
          {TEAM.map((m, i) => {
            const busy = running.includes(m.tab)
            return (
              <button key={m.tab} type="button" role="tab" aria-selected={tab === m.tab} className={`step step-${states[m.tab]}`} onClick={() => setTab(m.tab)}>
                <span className="step-dot">
                  {busy ? <span className="spinner" /> : states[m.tab] === 'done' ? <Icon name="check" size={14} /> : i + 1}
                </span>
                <span className="step-text">
                  <b>{m.step}</b>
                  <small>{busy ? 'En cours…' : states[m.tab] === 'stale' ? 'À mettre à jour' : m.name}</small>
                </span>
              </button>
            )
          })}
        </nav>

        <NextActionBar chat={data} current={tab} onGo={setTab} />
      </div>

      <section className="tab-body" key={tab}>
        {tab === 'diagnostic' && <DiagnosticTab chat={data} onNext={() => setTab('plan')} />}
        {tab === 'plan' && <TechPlanTab chat={data} onNext={() => setTab('shopping')} />}
        {tab === 'shopping' && <ShoppingTab chat={data} onNext={() => setTab('diy')} />}
        {tab === 'diy' && <DiyTab car={car} chat={data} />}
      </section>
    </div>
  )
}

/** Une seule chose à faire maintenant, calculée par le serveur. */
function NextActionBar({ chat, current, onGo }: { chat: ChatDetail; current: TabId; onGo: (t: TabId) => void }) {
  const next = chat.nextAction
  const m = member(next.stage)
  const here = next.stage === current
  return (
    <div className={`next-action ${here ? 'here' : ''}`}>
      <TeamAvatar m={m} size="sm" />
      <div className="next-action-text">
        <span className="eyebrow">Prochaine étape</span>
        <b>{next.label}</b>
        <span className="small muted">{next.hint}</span>
      </div>
      {!here && (
        <button type="button" className="btn btn-subtle" onClick={() => onGo(next.stage)}>
          Y aller <Icon name="send" size={14} />
        </button>
      )}
    </div>
  )
}

function WorkspaceSkeleton() {
  return (
    <div className="workspace skeleton-page" aria-busy="true">
      <div className="ws-head">
        <Skeleton h={30} w={360} />
      </div>
      <div className="journey">
        <Skeleton h={52} r={14} />
      </div>
      <div className="tab-body">
        <Skeleton h={220} r={20} />
      </div>
    </div>
  )
}

function ChatHeader({ chat }: { chat: ChatDetail }) {
  const patch = usePatchChat()
  const del = useDeleteChat(chat.carId)
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(chat.title)
  const [budget, setBudget] = useState(chat.budgetEur)
  const [confirm, setConfirm] = useState(false)

  const save = () => {
    patch.mutate({ id: chat.id, input: { title: title.trim() || chat.title, budgetEur: budget } })
    setEditing(false)
  }

  return (
    <header className="ws-head">
      {editing ? (
        <form
          className="ws-edit"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <input id="chat-title" aria-label="Titre du dossier" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          <div className="input-suffix">
            <input id="chat-budget" aria-label="Budget" type="number" min={0} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
            <span>€</span>
          </div>
          <button type="submit" className="btn btn-primary">
            Enregistrer
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>
            Annuler
          </button>
        </form>
      ) : (
        <>
          <div className="ws-title">
            <h1>{chat.title}</h1>
            <button type="button" className="budget-pill" onClick={() => setEditing(true)} title="Modifier le budget">
              Budget {euro(chat.budgetEur)}
            </button>
          </div>
          <div className="row">
            {confirm ? (
              <>
                <span className="small">Supprimer ce dossier ?</span>
                <button type="button" className="btn btn-danger" onClick={() => del.mutate(chat.id)}>
                  Supprimer
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
                  Annuler
                </button>
              </>
            ) : (
              <>
                <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label="Modifier le dossier" title="Renommer, changer le budget">
                  <Icon name="edit" size={16} />
                </button>
                <button type="button" className="icon-btn" onClick={() => setConfirm(true)} aria-label="Supprimer le dossier" title="Supprimer le dossier">
                  <Icon name="trash" size={16} />
                </button>
              </>
            )}
          </div>
        </>
      )}
    </header>
  )
}

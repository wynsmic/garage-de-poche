import { useEffect, useState } from 'react'
import type { Car, ChatDetail } from '@garage/shared'
import { DiagnosticTab } from '../features/diagnostic/DiagnosticTab'
import { DiyTab } from '../features/diy/DiyTab'
import { ShoppingTab } from '../features/shopping/ShoppingTab'
import { TechPlanTab } from '../features/plan/TechPlanTab'
import { euro } from '../lib/format'
import { useChat, useDeleteChat, usePatchChat } from '../lib/queries'
import { useStored } from '../lib/useStored'
import { TEAM, teamState, type TabId } from '../lib/team'
import { TeamAvatar } from './TeamAvatar'
import { ErrorNote, Icon } from './ui'

/** Espace de travail d'un dossier : en-tête et quatre onglets, chacun alimenté par le précédent. */
export function Workspace({ car, chatId }: { car: Car; chatId: string }) {
  const chat = useChat(chatId)
  const [tab, setTab] = useStored<TabId>(`gdp.tab.${chatId}`, 'diagnostic')

  // Lien direct vers un onglet : ?tab=plan
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tab')
    if (TEAM.some((t) => t.tab === fromUrl)) setTab(fromUrl as TabId)
  }, [setTab])

  if (chat.error) return <ErrorNote message={(chat.error as Error).message} />
  if (!chat.data) return <div className="loading">Chargement…</div>
  const data = chat.data

  const states = teamState(data)

  return (
    <div className="workspace">
      <ChatHeader chat={data} />
      <nav className="tabs" role="tablist" aria-label="Étapes du dossier">
        {TEAM.map((m, i) => (
          <button key={m.tab} type="button" role="tab" aria-selected={tab === m.tab} className={`tab tab-${states[m.tab]}`} onClick={() => setTab(m.tab)}>
            <TeamAvatar m={m} state={states[m.tab]} />
            <span className="tab-label">
              <span className="tab-step">
                {i + 1} · {m.step}
              </span>
              <small>{states[m.tab] === 'stale' ? 'À mettre à jour' : m.name}</small>
            </span>
            {i < TEAM.length - 1 && <span className="tab-arrow" aria-hidden="true">›</span>}
          </button>
        ))}
      </nav>
      <section className="tab-body">
        {tab === 'diagnostic' && <DiagnosticTab chat={data} onNext={() => setTab('plan')} />}
        {tab === 'plan' && <TechPlanTab chat={data} onNext={() => setTab('shopping')} />}
        {tab === 'shopping' && <ShoppingTab chat={data} onNext={() => setTab('diy')} />}
        {tab === 'diy' && <DiyTab car={car} chat={data} />}
      </section>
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
            <span className="budget-pill">Budget {euro(chat.budgetEur)}</span>
          </div>
          <div className="row">
            {confirm ? (
              <>
                <span className="small">Supprimer ce dossier ?</span>
                <button type="button" className="btn btn-danger" onClick={() => del.mutate(chat.id)}>
                  Supprimer
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
                  Non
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

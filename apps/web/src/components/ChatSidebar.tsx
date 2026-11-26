import { useState } from 'react'
import { carDisplayName, type Car, type ChatSummary, type Stage } from '@garage/shared'
import { shortDate } from '../lib/format'
import { useCreateChat } from '../lib/queries'
import { Wordmark } from './Brand'
import { Icon } from './ui'
import { RegistrationViewer } from './RegistrationViewer'
import { useToast } from '../lib/toast'

const STAGES: Stage[] = ['diagnostic', 'plan', 'shopping', 'diy']
const STAGE_LABEL: Record<Stage, string> = { diagnostic: 'Diagnostic', plan: 'Plan technique', shopping: 'Courses', diy: 'Notices DIY' }

/** Colonne des dossiers du véhicule sélectionné, à la manière d'une liste de conversations. */
export function ChatSidebar({
  car,
  chats,
  selectedId,
  onSelect,
  onEditCar,
  onClose,
}: {
  car: Car
  chats: ChatSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
  onEditCar: () => void
  onClose: () => void
}) {
  const create = useCreateChat(car.id)
  const [budget, setBudget] = useState(300)
  const [creating, setCreating] = useState(false)
  const [viewingDoc, setViewingDoc] = useState(false)
  const toast = useToast()

  const submit = async () => {
    const chat = await create.mutateAsync({ budgetEur: budget })
    setCreating(false)
    onSelect(chat.id)
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <Wordmark />
        <span>Toute l’équipe du garage dans ton ordi</span>
      </div>
      {viewingDoc && <RegistrationViewer car={car} onClose={() => setViewingDoc(false)} />}
      <header className="sidebar-car">
        <div>
          <span className="eyebrow">{car.source === 'registration' ? 'Carte grise' : 'Saisie manuelle'}</span>
          <h2>{carDisplayName(car)}</h2>
          <p>
            {car.make} {car.model} · {car.engine || car.version}
          </p>
          {car.mileageKm && <p className="mono">{car.mileageKm.toLocaleString('fr-FR')} km</p>}
          {car.vin && (
            <button
              type="button"
              className="vin"
              title="Copier le numéro de série"
              onClick={() => navigator.clipboard?.writeText(car.vin!).then(() => toast('VIN copié'), () => undefined)}
            >
              <span>VIN</span> {car.vin}
            </button>
          )}
          {car.registrationDoc && (
            <button type="button" className="link-btn doc-link" onClick={() => setViewingDoc(true)}>
              <Icon name="book" size={14} /> Voir la carte grise
            </button>
          )}
        </div>
        <div className="sidebar-actions">
          <button type="button" className="icon-btn" onClick={onEditCar} aria-label="Modifier le véhicule" title="Modifier le véhicule">
            <Icon name="edit" size={16} />
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Masquer les dossiers" title="Masquer les dossiers">
            <Icon name="sidebar" size={16} />
          </button>
        </div>
      </header>

      {creating ? (
        <form
          className="new-chat-form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <label htmlFor="new-budget">Budget plafond du dossier</label>
          <div className="input-suffix">
            <input id="new-budget" type="number" min={0} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
            <span>€</span>
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={create.isPending}>
              Créer
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="new-chat" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> Nouveau dossier
        </button>
      )}

      <span className="eyebrow sidebar-section">Dossiers</span>
      <ul className="chat-list">
        {chats.map((chat) => (
          <li key={chat.id}>
            <button type="button" className={`chat-item ${chat.id === selectedId ? 'on' : ''}`} onClick={() => onSelect(chat.id)}>
              <span className="chat-title">{chat.title}</span>
              <span className="chat-meta">
                <span className="stage-dots" title={STAGE_LABEL[chat.stage]}>
                  {STAGES.map((s, i) => (
                    <i key={s} className={i <= STAGES.indexOf(chat.stage) ? 'done' : ''} />
                  ))}
                </span>
                <span>{STAGE_LABEL[chat.stage]}</span>
                <span className="mono">{shortDate(chat.updatedAt)}</span>
              </span>
            </button>
          </li>
        ))}
        {!chats.length && <li className="muted small">Aucun dossier pour l’instant.</li>}
      </ul>
    </aside>
  )
}

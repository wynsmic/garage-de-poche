import { useEffect, useState } from 'react'
import type { Car } from '@garage/shared'
import { CarDialog } from './components/CarDialog'
import { CarRail } from './components/CarRail'
import { ChatSidebar } from './components/ChatSidebar'
import { EmptyState, Icon } from './components/ui'
import { Workspace } from './components/Workspace'
import { useCars, useChats, useHealth } from './lib/queries'
import { useStored } from './lib/useStored'

type DialogState = { mode: 'create' } | { mode: 'edit'; car: Car } | null

export default function App() {
  const cars = useCars()
  const health = useHealth()
  const [carId, setCarId] = useStored<string | null>('gdp.car', null)
  const [chatByCar, setChatByCar] = useStored<Record<string, string>>('gdp.chatByCar', {})
  const [sidebarOpen, setSidebarOpen] = useStored('gdp.sidebar', true)
  const [dialog, setDialog] = useState<DialogState>(null)

  const car = cars.data?.find((c) => c.id === carId) ?? null
  const chats = useChats(car?.id ?? null)
  const chatId = car ? (chatByCar[car.id] ?? null) : null

  // Sélections par défaut : premier véhicule, dossier le plus récent.
  useEffect(() => {
    if (cars.data?.length && !car) setCarId(cars.data[0]!.id)
  }, [cars.data, car, setCarId])
  useEffect(() => {
    if (!car || !chats.data) return
    if (!chatId || !chats.data.some((c) => c.id === chatId)) {
      const first = chats.data[0]
      setChatByCar((m) => ({ ...m, [car.id]: first?.id ?? '' }))
    }
  }, [car, chats.data, chatId, setChatByCar])

  const selectChat = (id: string) => car && setChatByCar((m) => ({ ...m, [car.id]: id }))

  return (
    <div className={`app ${sidebarOpen && car ? '' : 'sidebar-closed'}`}>
      <CarRail cars={cars.data ?? []} selectedId={car?.id ?? null} onSelect={setCarId} onAdd={() => setDialog({ mode: 'create' })} />

      {car && sidebarOpen && (
        <ChatSidebar
          car={car}
          chats={chats.data ?? []}
          selectedId={chatId}
          onSelect={selectChat}
          onEditCar={() => setDialog({ mode: 'edit', car })}
          onClose={() => setSidebarOpen(false)}
        />
      )}

      <main className="main">
        {health.data && !health.data.ai && (
          <div className="banner">
            <Icon name="alert" />
            Agents hors ligne : renseigne <code>OPENAI_API_KEY</code> ou <code>ANTHROPIC_API_KEY</code> dans <code>apps/server/.env</code>, puis relance le serveur.
          </div>
        )}
        {!sidebarOpen && car && (
          <button type="button" className="sidebar-toggle" onClick={() => setSidebarOpen(true)} aria-label="Afficher les dossiers">
            <Icon name="sidebar" />
          </button>
        )}
        {cars.isLoading ? null : !car ? (
          <EmptyState icon="plus" title="Ajoute ta première voiture" action={<button className="btn btn-primary" onClick={() => setDialog({ mode: 'create' })}>Ajouter un véhicule</button>}>
            Depuis une photo de carte grise ou en saisie manuelle.
          </EmptyState>
        ) : chatId ? (
          <Workspace key={chatId} car={car} chatId={chatId} />
        ) : (
          <EmptyState icon="chat" title="Aucun dossier pour ce véhicule">
            Crée un dossier depuis la colonne de gauche et décris ton problème au conseiller.
          </EmptyState>
        )}
      </main>

      {dialog && (
        <CarDialog
          car={dialog.mode === 'edit' ? dialog.car : null}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setCarId(saved.id)
            setDialog(null)
          }}
          onDeleted={() => {
            setCarId(null)
            setDialog(null)
          }}
        />
      )}
    </div>
  )
}

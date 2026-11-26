import { useEffect, useRef } from 'react'
import { carDisplayName, type Car } from '@garage/shared'
import { api } from '../lib/api'
import { Icon } from './ui'

/** Affiche la carte grise rangée pour ce véhicule (photo ou PDF). */
export function RegistrationViewer({ car, onClose }: { car: Car; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const doc = car.registrationDoc
  if (!doc) return null
  const url = api.cars.registrationUrl(car)

  return (
    <dialog ref={dialog} className="dialog doc-viewer" onClose={onClose} onCancel={onClose}>
      <header className="dialog-head">
        <h2>Carte grise · {carDisplayName(car)}</h2>
        <span className="row">
          <a className="icon-btn" href={url} target="_blank" rel="noopener noreferrer" title="Ouvrir dans un onglet" aria-label="Ouvrir dans un onglet">
            <Icon name="external" size={16} />
          </a>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" />
          </button>
        </span>
      </header>
      <div className="doc-frame">
        {doc.mediaType === 'application/pdf' ? <iframe src={url} title="Carte grise" /> : <img src={url} alt="Carte grise" />}
      </div>
    </dialog>
  )
}

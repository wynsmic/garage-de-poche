import { carDisplayName, type Car } from '@garage/shared'
import { initials } from '../lib/format'
import { Logo } from './Brand'
import { Icon } from './ui'

/** Bandeau des véhicules, tout à gauche. */
export function CarRail({ cars, selectedId, onSelect, onAdd }: { cars: Car[]; selectedId: string | null; onSelect: (id: string) => void; onAdd: () => void }) {
  return (
    <nav className="rail" aria-label="Mes véhicules">
      <div className="rail-logo" title="Garage de Poche">
        <Logo size={42} />
      </div>
      <ul>
        {cars.map((car) => (
          <li key={car.id}>
            <button
              type="button"
              className={`rail-car ${car.id === selectedId ? 'on' : ''}`}
              onClick={() => onSelect(car.id)}
              aria-current={car.id === selectedId}
              title={`${carDisplayName(car)} · ${car.make} ${car.model}`}
            >
              <span className="rail-monogram">{initials(`${car.make} ${car.model}`)}</span>
              <span className="rail-label">{carDisplayName(car)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="rail-add" onClick={onAdd} title="Ajouter un véhicule" aria-label="Ajouter un véhicule">
        <Icon name="plus" />
      </button>
    </nav>
  )
}

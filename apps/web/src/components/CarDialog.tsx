import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SKILL_LABELS, type Car, type CarInput, type SkillLevel } from '@garage/shared'
import { api } from '../lib/api'
import { useDeleteCar, useSaveCar } from '../lib/queries'
import { Button, ErrorNote, Icon } from './ui'
import { RegistrationViewer } from './RegistrationViewer'

const EMPTY: CarInput = {
  nickname: '',
  make: '',
  model: '',
  version: '',
  body: '',
  engine: '',
  fuel: '',
  powerKw: null,
  displacementCc: null,
  firstRegistration: null,
  mileageKm: null,
  typeCode: null,
  vin: null,
  plate: null,
  source: 'manual',
  means: { skill: 'intermediaire', workspace: '', tools: '', notes: '' },
}

const toInput = (car: Car): CarInput => {
  const { id: _id, createdAt: _c, updatedAt: _u, registrationDoc: _r, ...input } = car
  return input
}

/** Ajout ou modification d'un véhicule : lecture de carte grise ou saisie manuelle. */
export function CarDialog({ car, onClose, onSaved, onDeleted }: { car: Car | null; onClose: () => void; onSaved: (car: Car) => void; onDeleted: () => void }) {
  const [form, setForm] = useState<CarInput>(car ? toInput(car) : EMPTY)
  const [mode, setMode] = useState<'registration' | 'manual'>(car ? 'manual' : 'registration')
  const [reading, setReading] = useState(false)
  const [warnings, setWarnings] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  /** Carte grise à ranger avec la fiche (celle qui vient d'être lue, ou une nouvelle jointe). */
  const [docFile, setDocFile] = useState<File | null>(null)
  const [viewing, setViewing] = useState(false)
  const save = useSaveCar()
  const remove = useDeleteCar()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const set = <K extends keyof CarInput>(key: K, value: CarInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const setMeans = <K extends keyof CarInput['means']>(key: K, value: CarInput['means'][K]) => setForm((f) => ({ ...f, means: { ...f.means, [key]: value } }))

  const readFile = async (file: File) => {
    setReading(true)
    setError(null)
    try {
      const out = await api.cars.readRegistration(file)
      setForm((f) => ({ ...f, ...out.fields, source: 'registration' }))
      setDocFile(file)
      setWarnings(out.warnings)
      setMode('manual')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setReading(false)
    }
  }

  const submit = async () => {
    setError(null)
    try {
      onSaved(await save.mutateAsync({ id: car?.id, input: form, registrationFile: docFile }))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} onCancel={onClose}>
      <form
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <header className="dialog-head">
          <h2>{car ? 'Modifier le véhicule' : 'Ajouter un véhicule'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" />
          </button>
        </header>

        {!car && (
          <div className="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'registration'} onClick={() => setMode('registration')}>
              Depuis la carte grise
            </button>
            <button type="button" role="tab" aria-selected={mode === 'manual'} onClick={() => setMode('manual')}>
              Saisie manuelle
            </button>
          </div>
        )}

        <div className="dialog-body">
          {error && <ErrorNote message={error} onClose={() => setError(null)} />}

          {mode === 'registration' ? (
            <label className={`dropzone ${reading ? 'busy' : ''}`}>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={reading} onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
              <Icon name="upload" size={28} />
              <b>{reading ? 'Lecture en cours…' : 'Dépose une photo ou un PDF de la carte grise'}</b>
              <span>Seules les caractéristiques du véhicule sont extraites. Le nom et l’adresse du titulaire sont ignorés. Tu pourras tout relire avant d’enregistrer.</span>
            </label>
          ) : (
            <>
              {form.source === 'registration' && (
                <div className="note note-accent">
                  <Icon name="check" />
                  <span>
                    Champs pré-remplis depuis la carte grise : relis-les avant d’enregistrer.
                    {warnings.length > 0 && <> {warnings.join(' ')}</>}
                  </span>
                </div>
              )}

              <Fieldset title="Identité">
                <Field label="Surnom" wide>
                  <input value={form.nickname} placeholder="La Mégane" onChange={(e) => set('nickname', e.target.value)} />
                </Field>
                <Field label="Marque *">
                  <input required value={form.make} onChange={(e) => set('make', e.target.value)} />
                </Field>
                <Field label="Modèle *">
                  <input required value={form.model} onChange={(e) => set('model', e.target.value)} />
                </Field>
                <Field label="Version">
                  <input value={form.version} onChange={(e) => set('version', e.target.value)} />
                </Field>
                <Field label="Carrosserie">
                  <input value={form.body} placeholder="Break" onChange={(e) => set('body', e.target.value)} />
                </Field>
              </Fieldset>

              <Fieldset title="Technique">
                <Field label="Motorisation">
                  <input value={form.engine} placeholder="1.9 dCi 130" onChange={(e) => set('engine', e.target.value)} />
                </Field>
                <Field label="Énergie">
                  <input value={form.fuel} placeholder="Gazole" onChange={(e) => set('fuel', e.target.value)} />
                </Field>
                <Field label="Puissance (kW)">
                  <NumberInput value={form.powerKw} onChange={(v) => set('powerKw', v)} />
                </Field>
                <Field label="Cylindrée (cm³)">
                  <NumberInput value={form.displacementCc} onChange={(v) => set('displacementCc', v)} />
                </Field>
                <Field label="1re immatriculation">
                  <input type="date" value={form.firstRegistration ?? ''} onChange={(e) => set('firstRegistration', e.target.value || null)} />
                </Field>
                <Field label="Kilométrage">
                  <NumberInput value={form.mileageKm} onChange={(v) => set('mileageKm', v)} />
                </Field>
                <Field label="Type (D.2)">
                  <input value={form.typeCode ?? ''} onChange={(e) => set('typeCode', e.target.value || null)} />
                </Field>
              </Fieldset>

              <Fieldset title="Identifiants" hint="Gardés sur ton ordinateur, jamais envoyés aux agents.">
                <Field label="Immatriculation">
                  <input value={form.plate ?? ''} onChange={(e) => set('plate', e.target.value || null)} />
                </Field>
                <Field label="N° de série (VIN, case E)">
                  <input className="mono" value={form.vin ?? ''} onChange={(e) => set('vin', e.target.value.toUpperCase() || null)} />
                </Field>
                <div className="field wide doc-field">
                  <span>Carte grise</span>
                  <div className="doc-row">
                    <Icon name="book" size={18} />
                    <span className="doc-name">
                      {docFile ? `${docFile.name} · sera rangée à l’enregistrement` : car?.registrationDoc ? car.registrationDoc.fileName : 'Aucun document'}
                    </span>
                    {car?.registrationDoc && !docFile && (
                      <button type="button" className="link-btn" onClick={() => setViewing(true)}>
                        Voir
                      </button>
                    )}
                    <label className="link-btn">
                      {car?.registrationDoc || docFile ? 'Remplacer' : 'Joindre'}
                      <input hidden type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && setDocFile(e.target.files[0])} />
                    </label>
                  </div>
                </div>
              </Fieldset>

              <Fieldset title="Tes moyens" hint="Les agents techniques adaptent les opérations à ces informations.">
                <Field label="Niveau">
                  <select value={form.means.skill} onChange={(e) => setMeans('skill', e.target.value as SkillLevel)}>
                    {Object.entries(SKILL_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Lieu de travail">
                  <input value={form.means.workspace} placeholder="Garage fermé, rue…" onChange={(e) => setMeans('workspace', e.target.value)} />
                </Field>
                <Field label="Outillage" wide>
                  <input value={form.means.tools} placeholder="Caisse à outils, cric, chandelles…" onChange={(e) => setMeans('tools', e.target.value)} />
                </Field>
                <Field label="Notes" wide>
                  <textarea rows={2} value={form.means.notes} onChange={(e) => setMeans('notes', e.target.value)} />
                </Field>
              </Fieldset>
            </>
          )}
        </div>

        <footer className="dialog-foot">
          {car &&
            (confirmDelete ? (
              <span className="row">
                <span className="small">Supprimer le véhicule et ses dossiers ?</span>
                <Button variant="danger" onClick={() => remove.mutateAsync(car.id).then(onDeleted)}>
                  Supprimer
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Non
                </Button>
              </span>
            ) : (
              <Button variant="ghost" icon="trash" onClick={() => setConfirmDelete(true)}>
                Supprimer
              </Button>
            ))}
          <span className="spacer" />
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          {mode === 'manual' && (
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              {car ? 'Enregistrer' : 'Ajouter'}
            </button>
          )}
        </footer>
      </form>
      {viewing && car && <RegistrationViewer car={car} onClose={() => setViewing(false)} />}
    </dialog>
  )
}

const Fieldset = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <fieldset className="fieldset">
    <legend>{title}</legend>
    {hint && <p className="small muted">{hint}</p>}
    <div className="fields">{children}</div>
  </fieldset>
)

const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) => (
  <label className={`field ${wide ? 'wide' : ''}`}>
    <span>{label}</span>
    {children}
  </label>
)

const NumberInput = ({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) => (
  <input type="number" inputMode="numeric" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
)

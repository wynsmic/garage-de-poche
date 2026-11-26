import { useState } from 'react'
import type { ChatDetail, OfferOrigin, PartQuality, ShoppingItem } from '@garage/shared'
import { Badge, ErrorNote, Icon, type Tone } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { euro } from '../../lib/format'
import { useOwnLink, useRevertOffer } from '../../lib/queries'
import { useAgentRun } from '../../lib/useAgentRun'
import { useToast } from '../../lib/toast'

const QUALITY: Record<PartQuality, { label: string; tone: Tone }> = {
  oe: { label: 'Origine', tone: 'ok' },
  premium: { label: 'Équipementier', tone: 'accent' },
  standard: { label: 'Standard', tone: 'neutral' },
}

const ORIGIN: Record<OfferOrigin, { label: string; tone: Tone } | null> = {
  agent: null,
  alternative: { label: 'Alternative', tone: 'neutral' },
  owner: { label: 'Ton lien', tone: 'warn' },
}

type Panel = null | 'link' | 'alternative'

/** Un article de la liste : achat, et remplacement de l'offre si le produit n'est pas disponible. */
export function ItemRow({
  chat,
  item,
  opTitle,
  showOps,
  onBought,
}: {
  chat: ChatDetail
  item: ShoppingItem
  opTitle: (id: string) => string
  showOps: boolean
  onBought: (b: boolean) => void
}) {
  const [panel, setPanel] = useState<Panel>(null)
  const agent = useAgentRun(agentRoutes.alternative(chat.id, item.id))
  const revert = useRevertOffer(chat.id)
  const toast = useToast()
  const busy = agent.running || revert.isPending

  const findAlternative = async (note: string) => {
    let message = ''
    const ok = await agent.run({
      body: note ? { note } : {},
      onEvent: (e) => {
        if (e.type === 'status') message = e.text
      },
    })
    if (ok) {
      setPanel(null)
      toast(message || 'Alternative trouvée', 'info')
    }
  }

  return (
    <li className={`item ${item.bought ? 'bought' : ''}`}>
      <input type="checkbox" id={`it-${item.id}`} checked={item.bought} onChange={(e) => onBought(e.target.checked)} aria-label="Acheté" />
      <div className="item-body">
        <label htmlFor={`it-${item.id}`} className="item-name">
          {item.name} <Badge tone={QUALITY[item.quality].tone}>{QUALITY[item.quality].label}</Badge>
          {ORIGIN[item.origin] && <Badge tone={ORIGIN[item.origin]!.tone}>{ORIGIN[item.origin]!.label}</Badge>}
        </label>
        <span className="mono small">
          {item.brand} · {item.reference}
          {item.oeReference && item.oeReference !== item.reference && ` · OE ${item.oeReference}`}
        </span>
        <span className="small muted">{item.compatibility}</span>
        {showOps && item.operationIds.length > 0 && <span className="small muted">Pour : {item.operationIds.map(opTitle).join(', ')}</span>}

        {!item.bought && (
          <div className="item-actions">
            {agent.running ? (
              <span className="challenge-running">
                <span className="spinner" /> {agent.log.at(-1) ?? 'L’Acheteur cherche un équivalent…'}
              </span>
            ) : (
              <>
                <button type="button" className="link-btn" disabled={busy} onClick={() => setPanel(panel === 'alternative' ? null : 'alternative')}>
                  <Icon name="refresh" size={13} /> Indisponible ? Trouver une alternative
                </button>
                <button type="button" className="link-btn" disabled={busy} onClick={() => setPanel(panel === 'link' ? null : 'link')}>
                  <Icon name="external" size={13} /> Mettre mon lien
                </button>
                {item.previousOffer && (
                  <button
                    type="button"
                    className="link-btn muted-link"
                    disabled={busy}
                    title={`${item.previousOffer.brand} ${item.previousOffer.reference} chez ${item.previousOffer.merchant}`}
                    onClick={() => revert.mutate(item.id, { onSuccess: () => toast('Offre précédente rétablie') })}
                  >
                    Revenir à l’offre précédente
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        {panel === 'alternative' && !agent.running && <AlternativeForm onSubmit={findAlternative} onCancel={() => setPanel(null)} />}
        {panel === 'link' && <OwnLinkForm chatId={chat.id} item={item} onDone={() => setPanel(null)} />}
      </div>
      <div className="item-side">
        <b className="mono">{item.priceEur === null ? '—' : euro(item.priceEur, 2)}</b>
        <span className={`provenance ${item.url ? 'verified' : 'estimate'}`} title={item.priceNote}>
          {item.url ? <Icon name="check" size={12} /> : '≈'} {item.origin === 'owner' ? 'Ton prix' : item.url ? 'Prix relevé' : 'Estimation'}
        </span>
        {item.url ? (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="shop-link">
            {item.merchant} <Icon name="external" size={14} />
          </a>
        ) : (
          <span className="small">{item.merchant}</span>
        )}
      </div>
    </li>
  )
}

function AlternativeForm({ onSubmit, onCancel }: { onSubmit: (note: string) => void; onCancel: () => void }) {
  const [note, setNote] = useState('')
  return (
    <form
      className="item-panel"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(note.trim())
      }}
    >
      <label className="small muted">
        L’Acheteur cherche un équivalent de même qualité, disponible chez un marchand sérieux. Une précision ? (facultatif)
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex. : rupture sur Oscaro, je préfère Norauto pour retirer en magasin" />
      </label>
      <div className="row">
        <button type="submit" className="btn btn-primary">
          Chercher
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  )
}

function OwnLinkForm({ chatId, item, onDone }: { chatId: string; item: ShoppingItem; onDone: () => void }) {
  const save = useOwnLink(chatId)
  const toast = useToast()
  const [url, setUrl] = useState('')
  const [price, setPrice] = useState('')
  const [name, setName] = useState('')
  return (
    <form
      className="item-panel"
      onSubmit={(e) => {
        e.preventDefault()
        const priceEur = price.trim() === '' ? null : Number(price.replace(',', '.'))
        save.mutate(
          { itemId: item.id, url: url.trim(), priceEur: Number.isFinite(priceEur) ? priceEur : null, name: name.trim() || undefined },
          {
            onSuccess: () => {
              toast('Ton lien remplace l’offre de l’Acheteur')
              onDone()
            },
          },
        )
      }}
    >
      {save.error && <ErrorNote message={(save.error as Error).message} onClose={() => save.reset()} />}
      <div className="item-panel-fields">
        <label className="small muted wide">
          Lien du produit
          <input type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </label>
        <label className="small muted">
          Prix (€)
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="facultatif" />
        </label>
        <label className="small muted">
          Nom du produit
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={item.name} />
        </label>
      </div>
      <p className="small muted">Vérifie la compatibilité sur la page : référence d’origine {item.oeReference ?? item.reference}.</p>
      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={save.isPending}>
          Utiliser ce lien
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Annuler
        </button>
      </div>
    </form>
  )
}

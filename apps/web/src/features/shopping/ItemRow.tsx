import { useState } from 'react'
import type { ChatDetail, CompatVerdict, PartQuality, ShoppingItem } from '@garage/shared'
import { Badge, ErrorNote, Icon, type Tone } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { euro } from '../../lib/format'
import { useRemoveItem, useRevertOffer, useSkipItem } from '../../lib/queries'
import { useAgentRun } from '../../lib/useAgentRun'
import { useToast } from '../../lib/toast'

const QUALITY: Record<PartQuality, { label: string; tone: Tone }> = {
  oe: { label: 'Origine', tone: 'ok' },
  premium: { label: 'Équipementier', tone: 'accent' },
  standard: { label: 'Standard', tone: 'neutral' },
}

const VERDICT: Record<CompatVerdict, { label: string; tone: Tone }> = {
  compatible: { label: 'Ton lien · compatible', tone: 'ok' },
  uncertain: { label: 'Ton lien · à vérifier', tone: 'warn' },
  incompatible: { label: 'Ton lien · incompatible', tone: 'bad' },
}

function originBadge(item: ShoppingItem) {
  if (item.origin === 'alternative') return { label: 'Alternative', tone: 'neutral' as Tone }
  if (item.origin === 'owner') return item.verdict ? VERDICT[item.verdict] : { label: 'Ton lien', tone: 'warn' as Tone }
  return null
}

type Panel = null | 'link' | 'alternative'

/** Un article de la liste : achat, et remplacement de l'offre si le produit n'est pas disponible. */
export function ItemRow({
  chat,
  item,
  opTitle,
  showOps,
  compact,
  onBought,
}: {
  chat: ChatDetail
  item: ShoppingItem
  opTitle: (id: string) => string
  showOps: boolean
  /** Vue compacte : nom, référence et prix seulement (les actions restent dans la vue détaillée). */
  compact: boolean
  onBought: (b: boolean) => void
}) {
  const [panel, setPanel] = useState<Panel>(null)
  const agent = useAgentRun(agentRoutes.alternative(chat.id, item.id))
  const linkAgent = useAgentRun(agentRoutes.ownLink(chat.id, item.id))
  const revert = useRevertOffer(chat.id)
  const remove = useRemoveItem(chat.id)
  const skip = useSkipItem(chat.id)
  const toast = useToast()
  const busy = agent.running || linkAgent.running || revert.isPending || remove.isPending
  const working = agent.running || linkAgent.running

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

  const checkLink = async (url: string, note: string) => {
    let message = ''
    const ok = await linkAgent.run({
      body: note ? { url, note } : { url },
      onEvent: (e) => {
        if (e.type === 'status') message = e.text
      },
    })
    if (ok) {
      setPanel(null)
      toast(message || 'Lien vérifié', 'info')
    }
  }

  const skipDot = (
    <button
      type="button"
      className="skip-dot"
      aria-pressed={item.skipped}
      title={item.skipped ? 'Remettre dans la liste' : 'Je ne l’achèterai pas'}
      aria-label={item.skipped ? `Remettre ${item.name} dans la liste` : `Ne pas acheter ${item.name}`}
      disabled={busy}
      onClick={() => skip.mutate({ itemId: item.id, skipped: !item.skipped }, { onSuccess: () => toast(item.skipped ? `${item.name} : remis dans la liste` : `${item.name} : ne sera pas acheté`) })}
    />
  )

  // Écarté : réduit au minimum et grisé, hors total.
  if (item.skipped)
    return (
      <li className="item skipped">
        <span className="skipped-name">{item.name}</span>
        <span className="mono small skipped-price">{item.priceEur === null ? '—' : euro(item.priceEur, 2)}</span>
        {skipDot}
      </li>
    )

  return (
    <li className={`item ${item.bought ? 'bought' : ''} ${compact ? 'compact' : ''}`}>
      {skipDot}
      <input type="checkbox" id={`it-${item.id}`} checked={item.bought} onChange={(e) => onBought(e.target.checked)} aria-label="Acheté" />
      <div className="item-body">
        <label htmlFor={`it-${item.id}`} className="item-name">
          {item.name} <Badge tone={QUALITY[item.quality].tone}>{QUALITY[item.quality].label}</Badge>
          {originBadge(item) && <Badge tone={originBadge(item)!.tone}>{originBadge(item)!.label}</Badge>}
          {item.addedBy === 'seller' && <Badge tone="neutral">En plus</Badge>}
        </label>
        <span className="mono small">
          {item.brand} · {item.reference}
          {item.oeReference && item.oeReference !== item.reference && ` · OE ${item.oeReference}`}
        </span>
        {!compact && <span className="small muted">{item.compatibility}</span>}
        {!compact && showOps && item.operationIds.length > 0 && <span className="small muted">Pour : {item.operationIds.map(opTitle).join(', ')}</span>}
        {!compact && showOps && !item.operationIds.length && item.section && <span className="small muted">En plus : {item.section}</span>}

        {working && compact && (
          <span className="challenge-running">
            <span className="spinner" /> {agent.running ? (agent.log.at(-1) ?? 'L’Acheteur cherche un équivalent…') : (linkAgent.log.at(-1) ?? 'L’Acheteur lit ta page…')}
          </span>
        )}
        {!compact && !item.bought && (
          <div className="item-actions">
            {agent.running || linkAgent.running ? (
              <span className="challenge-running">
                <span className="spinner" />{' '}
                {agent.running ? (agent.log.at(-1) ?? 'L’Acheteur cherche un équivalent…') : (linkAgent.log.at(-1) ?? 'L’Acheteur lit ta page…')}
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
                {item.addedBy === 'seller' && (
                  <button
                    type="button"
                    className="link-btn muted-link"
                    disabled={busy}
                    onClick={() => remove.mutate(item.id, { onSuccess: () => toast(`${item.name} : retiré de la liste`) })}
                  >
                    <Icon name="trash" size={13} /> Retirer
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        {linkAgent.error && <ErrorNote message={linkAgent.error} onClose={linkAgent.clearError} />}
        {remove.error && <ErrorNote message={(remove.error as Error).message} onClose={() => remove.reset()} />}
        {!compact && panel === 'alternative' && !agent.running && <AlternativeForm onSubmit={findAlternative} onCancel={() => setPanel(null)} />}
        {!compact && panel === 'link' && !linkAgent.running && <OwnLinkForm item={item} onSubmit={checkLink} onCancel={() => setPanel(null)} />}
      </div>
      <div className="item-side">
        <b className="mono">{item.priceEur === null ? '—' : euro(item.priceEur, 2)}</b>
        {!compact && <span className={`provenance ${item.url ? 'verified' : 'estimate'}`} title={item.priceNote}>
          {item.url ? <Icon name="check" size={12} /> : '≈'} {item.url && item.priceEur !== null ? 'Prix relevé' : 'Estimation'}
        </span>}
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

function OwnLinkForm({ item, onSubmit, onCancel }: { item: ShoppingItem; onSubmit: (url: string, note: string) => void; onCancel: () => void }) {
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  return (
    <form
      className="item-panel"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(url.trim(), note.trim())
      }}
    >
      <label className="small muted">
        Colle le lien du produit : l’Acheteur lit la page, relève le prix et te dit s’il est compatible avec ta voiture (référence d’origine {item.oeReference ?? item.reference}).
        <input type="url" required autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
      </label>
      <label className="small muted">
        Une précision ? (facultatif)
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex. : c’est la version 16,5 cm, ça rentre ?" />
      </label>
      <div className="row">
        <button type="submit" className="btn btn-primary">
          Vérifier et utiliser ce lien
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Annuler
        </button>
      </div>
    </form>
  )
}

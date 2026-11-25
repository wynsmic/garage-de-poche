import { useState } from 'react'
import type { ChatDetail, PartQuality, ShoppingItem } from '@garage/shared'
import { AgentProgress, Badge, Button, EmptyState, ErrorNote, Icon, StaleNote, type Tone } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { euro } from '../../lib/format'
import { useMarkBought } from '../../lib/queries'
import { useAgentRun } from '../../lib/useAgentRun'
import { useToast } from '../../lib/toast'
import { member } from '../../lib/team'
import { TeamAvatar } from '../../components/TeamAvatar'

type Grouping = 'merchant' | 'operation'

/** Onglet 3 : liste de courses préparée par l'acheteur, chez des marchands vérifiés. */
export function ShoppingTab({ chat, onNext }: { chat: ChatDetail; onNext: () => void }) {
  const agent = useAgentRun(agentRoutes.shopping(chat.id))
  const mark = useMarkBought(chat.id)
  const toast = useToast()
  const [grouping, setGrouping] = useState<Grouping>('operation')
  const list = chat.shopping
  const generate = () => agent.run()

  if (agent.running) return <AgentProgress label="L’Acheteur compare les pièces chez des marchands vérifiés" log={agent.log} avatar={<TeamAvatar m={member('shopping')} size="lg" busy />} expected="2 à 3 minutes" />

  if (!list)
    return (
      <>
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        <EmptyState
          icon="cart"
          avatar={<TeamAvatar m={member('shopping')} size="lg" />}
          title="Pas encore de liste de courses"
          action={
            <Button variant="primary" icon="spark" onClick={generate} disabled={!chat.techPlan}>
              Préparer la liste
            </Button>
          }
        >
          {chat.techPlan
            ? 'L’Acheteur cherche chaque pièce des opérations cochées, en qualité d’origine ou équipementier, uniquement chez des marchands sérieux.'
            : 'Génère d’abord le plan technique : la liste part des opérations cochées.'}
        </EmptyState>
      </>
    )

  const opTitle = (id: string) => chat.techPlan?.operations.find((o) => o.id === id)?.title ?? id
  const groups = group(list.items, grouping, opTitle)
  const totals = chat.shoppingTotals!

  return (
    <div className="stack">
      {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
      {chat.stale.shopping && (
        <StaleNote action={<Button icon="refresh" onClick={generate}>Mettre à jour</Button>}>
          Tu as coché une opération (ou modifié ses pièces) que l’Acheteur n’a pas encore traitée.
        </StaleNote>
      )}

      <div className="totals">
        <div className="totals-main">
          <span className="eyebrow">Total de la liste</span>
          <div className="totals-figure">
            <b>{euro(totals.totalEur)}</b>
            <span>dont {euro(totals.boughtEur)} déjà acheté</span>
          </div>
          <p className="small muted">{list.summary}</p>
        </div>
        <div className="segmented small-seg" role="tablist" aria-label="Regrouper par">
          <button type="button" role="tab" aria-selected={grouping === 'merchant'} onClick={() => setGrouping('merchant')}>
            Par marchand
          </button>
          <button type="button" role="tab" aria-selected={grouping === 'operation'} onClick={() => setGrouping('operation')}>
            Par opération
          </button>
        </div>
        <Button variant="ghost" icon="refresh" onClick={generate}>
          Relancer
        </Button>
      </div>

      {list.warnings.length > 0 && (
        <div className="note note-accent">
          <Icon name="alert" />
          <ul className="plain">
            {list.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {Object.entries(groups).map(([name, items]) => (
        <section key={name} className="shop-group">
          <header className="phase-head">
            <h3>{name}</h3>
            <span className="mono muted">{euro(items.reduce((t, i) => t + (i.priceEur ?? 0), 0), 2)}</span>
          </header>
          <ul className="items">
            {items.map((item) => (
              <ItemRow key={item.id} item={item} opTitle={opTitle} showOps={grouping === 'merchant'} onBought={(bought) => mark.mutate({ itemId: item.id, bought }, { onSuccess: () => toast(bought ? `${item.name} : acheté` : `${item.name} : remis dans la liste`) })} />
            ))}
          </ul>
        </section>
      ))}

      {chat.shoppingSetAside.length > 0 && (
        <details className="set-aside">
          <summary>
            Mis de côté ({chat.shoppingSetAside.length}) · opérations décochées dans le plan
          </summary>
          <p className="small">Ces articles ne comptent plus dans le total. Recoche l’opération dans le Plan d’action pour les remettre dans la liste.</p>
          <ul>
            {chat.shoppingSetAside.map((item) => (
              <li key={item.id}>
                <span>
                  {item.name} <span className="small">· {item.operationIds.map(opTitle).join(', ')}</span>
                </span>
                <span className="mono">{item.priceEur === null ? '—' : euro(item.priceEur, 2)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="next-row">
        <Button variant="primary" onClick={onNext}>
          Voir les notices DIY <Icon name="send" size={16} />
        </Button>
      </div>
    </div>
  )
}

const QUALITY: Record<PartQuality, { label: string; tone: Tone }> = {
  oe: { label: 'Origine', tone: 'ok' },
  premium: { label: 'Équipementier', tone: 'accent' },
  standard: { label: 'Standard', tone: 'neutral' },
}

function ItemRow({ item, opTitle, showOps, onBought }: { item: ShoppingItem; opTitle: (id: string) => string; showOps: boolean; onBought: (b: boolean) => void }) {
  return (
    <li className={`item ${item.bought ? 'bought' : ''}`}>
      <input type="checkbox" id={`it-${item.id}`} checked={item.bought} onChange={(e) => onBought(e.target.checked)} aria-label="Acheté" />
      <label htmlFor={`it-${item.id}`} className="item-body">
        <span className="item-name">
          {item.name} <Badge tone={QUALITY[item.quality].tone}>{QUALITY[item.quality].label}</Badge>
        </span>
        <span className="mono small">
          {item.brand} · {item.reference}
          {item.oeReference && item.oeReference !== item.reference && ` · OE ${item.oeReference}`}
        </span>
        <span className="small muted">{item.compatibility}</span>
        {showOps && item.operationIds.length > 0 && <span className="small muted">Pour : {item.operationIds.map(opTitle).join(', ')}</span>}
      </label>
      <div className="item-side">
        <b className="mono">{item.priceEur === null ? '—' : euro(item.priceEur, 2)}</b>
        <span className={`provenance ${item.url ? 'verified' : 'estimate'}`} title={item.priceNote}>
          {item.url ? <Icon name="check" size={12} /> : '≈'} {item.url ? 'Prix relevé' : 'Estimation'}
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

function group(items: ShoppingItem[], by: Grouping, opTitle: (id: string) => string) {
  const out: Record<string, ShoppingItem[]> = {}
  for (const item of items) {
    const keys = by === 'merchant' ? [item.merchant] : item.operationIds.length ? item.operationIds.map(opTitle) : ['Divers']
    for (const k of keys) (out[k] ??= []).push(item)
  }
  return out
}

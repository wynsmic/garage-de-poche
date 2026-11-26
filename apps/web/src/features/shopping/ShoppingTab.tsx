import { useState, type ReactNode } from 'react'
import type { ChatDetail, ShoppingItem } from '@garage/shared'
import { ItemRow } from './ItemRow'
import { SellerChat } from './SellerChat'
import { AgentProgress, Button, EmptyState, ErrorNote, Icon, StaleNote } from '../../components/ui'
import { agentRoutes } from '../../lib/api'
import { euro } from '../../lib/format'
import { useMarkBought } from '../../lib/queries'
import { useStored } from '../../lib/useStored'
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
  const [collapsed, setCollapsed] = useStored<string[]>(`gdp.collapsedShop.${chat.id}`, [])
  const [compact, setCompact] = useStored('gdp.shopCompact', false)
  const [addRequest, setAddRequest] = useState(0)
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
  const keyOf = (name: string) => `${grouping}:${name}`
  const allCollapsed = groups.every((g) => collapsed.includes(keyOf(g.name)))
  const toggle = (name: string) => setCollapsed((c) => (c.includes(keyOf(name)) ? c.filter((k) => k !== keyOf(name)) : [...c, keyOf(name)]))
  const row = (item: ShoppingItem) => (
    <ItemRow
      key={item.id}
      chat={chat}
      item={item}
      opTitle={opTitle}
      showOps={grouping === 'merchant'}
      compact={compact}
      onBought={(bought) => mark.mutate({ itemId: item.id, bought }, { onSuccess: () => toast(bought ? `${item.name} : acheté` : `${item.name} : remis dans la liste`) })}
    />
  )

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

      <SellerChat chat={chat} addRequest={addRequest} />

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

      <div className="shop-tools">
        <Button icon="plus" onClick={() => setAddRequest((n) => n + 1)}>
          Ajouter un article
        </Button>
        <span className="spacer" />
        <label className="small muted switch">
          <input type="checkbox" checked={compact} onChange={(e) => setCompact(e.target.checked)} /> Vue compacte
        </label>
        <button type="button" className="link-btn" onClick={() => setCollapsed(allCollapsed ? [] : groups.map((g) => keyOf(g.name)))}>
          {allCollapsed ? 'Tout déplier' : 'Tout replier'}
        </button>
      </div>

      {groups.map((g) => (
        <ShopGroup key={g.name} name={g.name} items={g.items} extra={g.extra} open={!collapsed.includes(keyOf(g.name))} onToggle={() => toggle(g.name)}>
          {grouping === 'merchant'
            ? <ul className="items">{g.items.map(row)}</ul>
            : subsections(g.items).map(([sub, items]) => (
                <div key={sub ?? ''} className="shop-sub">
                  {sub && <h4 className="eyebrow">{sub}</h4>}
                  <ul className="items">{items.map(row)}</ul>
                </div>
              ))}
        </ShopGroup>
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

/** Groupes affichés : opérations du plan d'abord, puis sections des articles en plus. */
function group(items: ShoppingItem[], by: Grouping, opTitle: (id: string) => string) {
  const out = new Map<string, { name: string; items: ShoppingItem[]; extra: boolean }>()
  for (const item of items) {
    const keys = by === 'merchant' ? [item.merchant] : item.operationIds.length ? item.operationIds.map(opTitle) : [item.section ?? 'Divers']
    for (const k of keys) {
      if (!out.has(k)) out.set(k, { name: k, items: [], extra: by === 'operation' && !item.operationIds.length && !!item.section })
      out.get(k)!.items.push(item)
    }
  }
  return [...out.values()].sort((a, b) => Number(a.extra) - Number(b.extra))
}

/** Articles sans sous-section d'abord, puis chaque sous-section dans l'ordre d'apparition. */
function subsections(items: ShoppingItem[]): [string | null, ShoppingItem[]][] {
  const out = new Map<string | null, ShoppingItem[]>([[null, []]])
  for (const item of items) {
    if (!out.has(item.subsection)) out.set(item.subsection, [])
    out.get(item.subsection)!.push(item)
  }
  return [...out.entries()].filter(([, list]) => list.length)
}

function ShopGroup({ name, items, extra, open, onToggle, children }: { name: string; items: ShoppingItem[]; extra: boolean; open: boolean; onToggle: () => void; children: ReactNode }) {
  const bought = items.filter((i) => i.bought).length
  const skipped = items.filter((i) => i.skipped).length
  return (
    <section className={`shop-group phase ${open ? '' : 'is-collapsed'}`}>
      <button type="button" className="phase-head phase-toggle" aria-expanded={open} onClick={onToggle}>
        <h3>
          {name} {extra && <span className="small muted">· en plus</span>}
        </h3>
        <span className="small muted phase-count">
          {items.length} article{items.length > 1 ? 's' : ''}
          {bought > 0 && ` · ${bought} acheté${bought > 1 ? 's' : ''}`}
          {skipped > 0 && ` · ${skipped} écarté${skipped > 1 ? 's' : ''}`}
        </span>
        <span className="mono muted">{euro(items.filter((i) => !i.skipped).reduce((t, i) => t + (i.priceEur ?? 0), 0), 2)}</span>
        <span className="phase-chevron">
          <Icon name="chevron" size={16} />
        </span>
      </button>
      {open && children}
    </section>
  )
}

import { useState, type ReactNode } from 'react'
import type { ChatDetail, Operation, TechTotals } from '@garage/shared'
import { OperationRow } from './OperationRow'
import { AgentProgress, BudgetRing, Button, EmptyState, ErrorNote, Icon, StaleNote, type Tone } from '../../components/ui'
import { useToast } from '../../lib/toast'
import { agentRoutes } from '../../lib/api'
import { duration, euro } from '../../lib/format'
import { useSelectOperation } from '../../lib/queries'
import { useAgentRun } from '../../lib/useAgentRun'
import { useStored } from '../../lib/useStored'
import { member } from '../../lib/team'
import { TeamAvatar } from '../../components/TeamAvatar'

/** Onglet 2 : plan d'opérations rédigé par le chef mécanicien et relu par le chef d'atelier. */
export function TechPlanTab({ chat, onNext }: { chat: ChatDetail; onNext: () => void }) {
  const agent = useAgentRun(agentRoutes.techPlan(chat.id))
  const select = useSelectOperation(chat.id)
  const toast = useToast()
  const plan = chat.techPlan
  const [collapsed, setCollapsed] = useStored<number[]>(`gdp.collapsedPhases.${chat.id}`, [])
  const generate = (instruction?: string) => agent.run({ body: instruction ? { instruction } : {} })

  if (agent.running) return <AgentProgress label="Le Chef d’atelier prépare ton plan" log={agent.log} avatar={<TeamAvatar m={member('plan')} size="lg" busy />} expected="1 à 2 minutes" />

  if (!plan)
    return (
      <>
        {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
        <EmptyState
          icon="wrench"
          avatar={<TeamAvatar m={member('plan')} size="lg" />}
          title="Pas encore de plan technique"
          action={
            <Button variant="primary" icon="spark" onClick={() => generate()} disabled={!chat.functionalPlan}>
              Générer le plan technique
            </Button>
          }
        >
          {chat.functionalPlan
            ? 'Le Chef d’atelier traduit le plan du Conseiller en opérations chiffrées, adaptées à ton niveau et à ton budget, puis les relit (sécurité, faisabilité).'
            : 'Commence par le diagnostic avec le conseiller : le plan technique part de ses conclusions.'}
        </EmptyState>
      </>
    )

  const phaseList = Object.values(groupBy(plan.operations, (o) => `${o.phase}`))
  const allCollapsed = phaseList.every((ops) => collapsed.includes(ops[0]!.phase))

  return (
    <div className="stack">
      {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
      {chat.stale.techPlan && (
        <StaleNote action={<Button icon="refresh" onClick={() => generate()}>Régénérer</Button>}>
          Le plan d’action du conseiller a changé depuis ce plan technique.
        </StaleNote>
      )}

      {chat.techTotals && <TotalsBar totals={chat.techTotals} onRegenerate={generate} />}

      <div className="strategy">
        <div className="strategy-head">
          <span className="eyebrow">La stratégie</span>
          <span className="seal">
            <Icon name="check" size={13} /> Relu par le Chef d’atelier
          </span>
        </div>
        <p>{plan.strategy}</p>
        {plan.reviewNotes.length > 0 && (
          <details>
            <summary>Notes de relecture du chef d’atelier ({plan.reviewNotes.length})</summary>
            <ul>
              {plan.reviewNotes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {phaseList.length > 1 && (
        <div className="phase-tools">
          <button type="button" className="link-btn" onClick={() => setCollapsed(allCollapsed ? [] : phaseList.map((ops) => ops[0]!.phase))}>
            {allCollapsed ? 'Tout déplier' : 'Tout replier'}
          </button>
        </div>
      )}

      {phaseList.map((ops) => {
        const phase = ops[0]!.phase
        const open = !collapsed.includes(phase)
        return (
          <PhaseSection
            key={phase}
            ops={ops}
            open={open}
            onToggleOpen={() => setCollapsed((c) => (open ? [...c, phase] : c.filter((p) => p !== phase)))}
          >
            {ops.map((op) => (
              <OperationRow
                key={op.id}
                chat={chat}
                op={op}
                onToggle={(selected) =>
                  select.mutate({ opId: op.id, selected }, { onSuccess: (c) => toast(toggleMessage(selected, chat, c)) })
                }
              />
            ))}
          </PhaseSection>
        )
      })}

      <div className="next-row">
        <Button variant="primary" onClick={onNext}>
          Préparer les courses <Icon name="send" size={16} />
        </Button>
      </div>
    </div>
  )
}

/** Une phase repliable : repliée, elle se résume à une ligne (opérations cochées, coût). */
function PhaseSection({ ops, open, onToggleOpen, children }: { ops: Operation[]; open: boolean; onToggleOpen: () => void; children: ReactNode }) {
  const first = ops[0]!
  const kept = ops.filter((o) => o.selected)
  const bodyId = `phase-${first.phase}`
  return (
    <section className={`phase ${open ? '' : 'is-collapsed'}`}>
      <button type="button" className="phase-head phase-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggleOpen}>
        <span className="phase-num">{first.phase}</span>
        <h3>{first.phaseName}</h3>
        <span className="small muted phase-count">
          {kept.length}/{ops.length} cochée{kept.length > 1 ? 's' : ''}
        </span>
        <span className="mono muted">{euro(kept.reduce((t, o) => t + o.costEur, 0))}</span>
        <span className="phase-chevron">
          <Icon name="chevron" size={16} />
        </span>
      </button>
      {open && (
        <ul className="ops" id={bodyId}>
          {children}
        </ul>
      )}
    </section>
  )
}

/** Message de confirmation : budget engagé, et effet sur la liste de courses s'il y en a une. */
function toggleMessage(selected: boolean, before: ChatDetail, after: ChatDetail) {
  const base = `${selected ? 'Ajoutée' : 'Retirée'} · ${euro(after.techTotals?.selectedCostEur ?? 0)} engagés sur ${euro(after.budgetEur)}`
  if (!before.shopping || !after.shopping) return base
  const delta = after.shopping.items.length - before.shopping.items.length
  if (delta < 0) return `${base} · ${-delta} article${delta < -1 ? 's' : ''} retiré${delta < -1 ? 's' : ''} des courses`
  if (delta > 0) return `${base} · ${delta} article${delta > 1 ? 's' : ''} remis dans les courses`
  if (selected && after.stale.shopping) return `${base} · liste de courses à compléter`
  return base
}

function TotalsBar({ totals, onRegenerate }: { totals: TechTotals; onRegenerate: (instruction?: string) => void }) {
  const [asking, setAsking] = useState(false)
  const [instruction, setInstruction] = useState('')
  const tone: Tone = totals.remainingEur < 0 ? 'bad' : totals.remainingEur < totals.budgetEur * 0.15 ? 'warn' : 'ok'
  return (
    <div className="totals">
      <BudgetRing value={totals.selectedCostEur} max={totals.budgetEur} tone={tone} />
      <div className="totals-main">
        <span className="eyebrow">Opérations retenues</span>
        <div className="totals-figure">
          <b>{euro(totals.selectedCostEur)}</b>
          <span>sur {euro(totals.budgetEur)}</span>
        </div>
        <span className={`small tone-text-${tone}`}>
          {totals.remainingEur >= 0 ? `Il te reste ${euro(totals.remainingEur)} de marge` : `Dépasse de ${euro(-totals.remainingEur)} : décoche une opération`}
        </span>
      </div>
      <dl className="totals-side">
        <div>
          <dt>Opérations</dt>
          <dd>{totals.selectedCount}</dd>
        </div>
        <div>
          <dt>Temps de travail</dt>
          <dd>{duration(totals.selectedDurationMin)}</dd>
        </div>
      </dl>
      <Button variant="ghost" icon="refresh" onClick={() => setAsking((v) => !v)}>
        Revoir le plan
      </Button>
      {asking && (
        <form
          className="replan"
          onSubmit={(e) => {
            e.preventDefault()
            onRegenerate(instruction.trim() || undefined)
          }}
        >
          <label htmlFor="replan-instruction" className="small muted">
            Une consigne pour le Chef d’atelier ? (facultatif)
          </label>
          <div className="replan-row">
            <input
              id="replan-instruction"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="ex. : je préfère tout faire moi-même, sauf la clim ; budget audio 120 € max"
            />
            <button type="submit" className="btn btn-primary">
              Refaire le plan
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function groupBy<T>(items: T[], key: (t: T) => string): Record<string, T[]> {
  return items.reduce<Record<string, T[]>>((acc, it) => {
    ;(acc[key(it)] ??= []).push(it)
    return acc
  }, {})
}

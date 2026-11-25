import type { ChatDetail, Operation, TechTotals } from '@garage/shared'
import { AgentProgress, Badge, BudgetRing, Button, EmptyState, ErrorNote, Icon, StaleNote, type Tone } from '../../components/ui'
import { useToast } from '../../lib/toast'
import { agentRoutes } from '../../lib/api'
import { duration, euro } from '../../lib/format'
import { useSelectOperation } from '../../lib/queries'
import { useAgentRun } from '../../lib/useAgentRun'
import { member } from '../../lib/team'
import { TeamAvatar } from '../../components/TeamAvatar'

/** Onglet 2 : plan d'opérations rédigé par le chef mécanicien et relu par le chef d'gdp. */
export function TechPlanTab({ chat, onNext }: { chat: ChatDetail; onNext: () => void }) {
  const agent = useAgentRun(agentRoutes.techPlan(chat.id))
  const select = useSelectOperation(chat.id)
  const toast = useToast()
  const plan = chat.techPlan
  const generate = () => agent.run()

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
            <Button variant="primary" icon="spark" onClick={generate} disabled={!chat.functionalPlan}>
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

  const phases = groupBy(plan.operations, (o) => `${o.phase}`)

  return (
    <div className="stack">
      {agent.error && <ErrorNote message={agent.error} onClose={agent.clearError} />}
      {chat.stale.techPlan && (
        <StaleNote action={<Button icon="refresh" onClick={generate}>Régénérer</Button>}>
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

      {Object.values(phases).map((ops) => (
        <section key={ops[0]!.phase} className="phase">
          <header className="phase-head">
            <span className="phase-num">{ops[0]!.phase}</span>
            <h3>{ops[0]!.phaseName}</h3>
            <span className="mono muted">{euro(ops.filter((o) => o.selected).reduce((t, o) => t + o.costEur, 0))}</span>
          </header>
          <ul className="ops">
            {ops.map((op) => (
              <OperationRow key={op.id} op={op} onToggle={(selected) =>
                  select.mutate({ opId: op.id, selected }, { onSuccess: (c) => toast(`${selected ? 'Ajoutée' : 'Retirée'} · ${euro(c.techTotals?.selectedCostEur ?? 0)} engagés sur ${euro(c.budgetEur)}`) })
                } />
            ))}
          </ul>
        </section>
      ))}

      <div className="next-row">
        <Button variant="primary" onClick={onNext}>
          Préparer les courses <Icon name="send" size={16} />
        </Button>
      </div>
    </div>
  )
}

function TotalsBar({ totals, onRegenerate }: { totals: TechTotals; onRegenerate: () => void }) {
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
      <Button variant="ghost" icon="refresh" onClick={onRegenerate}>
        Régénérer
      </Button>
    </div>
  )
}

const DIFFICULTY: Record<Operation['difficulty'], { label: string; tone: Tone }> = {
  1: { label: 'Facile', tone: 'ok' },
  2: { label: 'Moyen', tone: 'warn' },
  3: { label: 'Expert / garage', tone: 'bad' },
}

function OperationRow({ op, onToggle }: { op: Operation; onToggle: (selected: boolean) => void }) {
  return (
    <li className={`op ${op.selected ? '' : 'off'}`}>
      <input type="checkbox" id={`op-${op.id}`} checked={op.selected} onChange={(e) => onToggle(e.target.checked)} />
      <label htmlFor={`op-${op.id}`} className="op-body">
        <span className="op-title">{op.title}</span>
        <span className="op-goal">{op.goal}</span>
        {op.condition && (
          <span className="op-condition">
            <Icon name="alert" size={14} /> {op.condition}
          </span>
        )}
        {(op.parts.length > 0 || op.tools.length > 0) && (
          <span className="chips">
            {op.parts.map((p) => (
              <span key={p} className="chip chip-part">{p}</span>
            ))}
            {op.tools.map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
          </span>
        )}
        <span className="op-risk">Attention : {op.risk}</span>
      </label>
      <div className="op-side">
        <b className="mono">{euro(op.costEur, op.costEur % 1 ? 2 : 0)}</b>
        <span className="mono muted">{duration(op.durationMin)}</span>
        <Badge tone={DIFFICULTY[op.difficulty].tone}>{DIFFICULTY[op.difficulty].label}</Badge>
      </div>
    </li>
  )
}

function groupBy<T>(items: T[], key: (t: T) => string): Record<string, T[]> {
  return items.reduce<Record<string, T[]>>((acc, it) => {
    ;(acc[key(it)] ??= []).push(it)
    return acc
  }, {})
}

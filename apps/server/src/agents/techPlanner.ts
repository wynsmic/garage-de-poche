import type { Car, Operation, TechPlan } from '@garage/shared'
import { carContext, functionalPlanText, transcript } from '../ai/context'
import { llm } from '../ai/provider'
import type { ChatRecord } from '../storage/repositories'
import { PLANNER_SYSTEM, REVIEWER_SYSTEM } from './prompts'
import { reviewedTechPlanSchema, techPlanSchema } from './schemas'

/**
 * Deux experts en série : un chef mécanicien rédige le plan d'opérations,
 * un chef d'atelier le relit (sécurité, faisabilité, budget) et le corrige.
 */
export async function runTechPlanner(car: Car, chat: ChatRecord, onStatus: (t: string) => void, instruction?: string): Promise<TechPlan> {
  const brief = [
    `# Véhicule et moyens\n${carContext(car)}`,
    `# Budget plafond du dossier : ${chat.budgetEur} €`,
    `# Plan d'action fonctionnel validé avec le conseiller\n${functionalPlanText(chat)}`,
    `# Échange de diagnostic (extrait)\n${transcript(chat, 30)}`,
    instruction ? `# Consigne du propriétaire pour ce plan\n${instruction}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  onStatus('Le chef mécanicien établit les opérations…')
  const draft = await llm.runStructured({
    label: 'Chef mécanicien',
    system: PLANNER_SYSTEM,
    prompt: brief,
    effort: 'high',
    output: { name: 'submit_tech_plan', description: 'Rend le plan d’opérations techniques.', schema: techPlanSchema },
  })

  onStatus('Le chef d’atelier relit le plan (sécurité, faisabilité, budget)…')
  const reviewed = await llm.runStructured({
    label: 'Chef d’atelier',
    system: REVIEWER_SYSTEM,
    prompt: `${brief}\n\n# Plan proposé par le chef mécanicien\n${JSON.stringify(draft, null, 1)}`,
    effort: 'medium',
    output: {
      name: 'submit_reviewed_plan',
      description: 'Rend le plan corrigé et les notes de relecture.',
      schema: reviewedTechPlanSchema,
    },
  })

  const operations: Operation[] = reviewed.operations
    .map((o, i) => ({
      id: `op-${i + 1}`,
      phase: Math.max(1, o.phase),
      phaseName: o.phaseName,
      title: o.title,
      goal: o.goal,
      difficulty: Math.min(3, Math.max(1, o.difficulty)) as Operation['difficulty'],
      durationMin: Math.max(0, o.durationMin),
      costEur: Math.max(0, o.costEur),
      costDetail: o.costDetail,
      parts: o.parts,
      tools: o.tools,
      condition: o.condition,
      risk: o.risk,
      selected: o.recommended,
      challenges: [],
    }))
    .sort((a, b) => a.phase - b.phase)

  return {
    version: (chat.techPlan?.version ?? 0) + 1,
    generatedAt: new Date().toISOString(),
    basedOnFunctionalVersion: chat.functionalPlan?.version ?? 0,
    selectionRevision: 0,
    strategy: reviewed.strategy,
    reviewNotes: reviewed.reviewNotes,
    operations,
  }
}

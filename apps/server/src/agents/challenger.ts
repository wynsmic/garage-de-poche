import type { Car, Operation, OperationChallenge } from '@garage/shared'
import { carContext } from '../ai/context'
import { AgentError } from '../ai/llm'
import { llm } from '../ai/provider'
import { newId, type ChatRecord } from '../storage/repositories'
import { CHALLENGE_SYSTEM, TRUSTED_SHOPS } from './prompts'
import { challengeSchema } from './schemas'

/** Le Chef d'atelier répond à une remarque sur une opération, et la révise si elle est fondée. */
export async function runChallenge(
  car: Car,
  chat: ChatRecord,
  operationId: string,
  question: string,
  onStatus: (t: string) => void,
): Promise<{ operation: Operation; challenge: OperationChallenge }> {
  const op = chat.techPlan?.operations.find((o) => o.id === operationId)
  if (!op) throw new AgentError('Opération introuvable dans le plan technique.')

  const { challenges, selected: _s, id: _id, phase: _p, phaseName: _pn, ...visible } = op
  const history = challenges.map((c) => `- Propriétaire : ${c.question}\n  Chef d’atelier : ${c.answer}`).join('\n')

  onStatus('Le Chef d’atelier examine ta remarque…')
  const out = await llm.runStructured({
    label: 'Chef d’atelier',
    system: CHALLENGE_SYSTEM,
    prompt: [
      `# Véhicule et moyens\n${carContext(car)}`,
      `# Budget plafond du dossier : ${chat.budgetEur} €`,
      `# Opération concernée\n${JSON.stringify(visible, null, 1)}`,
      history ? `# Échanges précédents sur cette opération\n${history}` : '',
      `# Remarque du propriétaire\n${question}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    effort: 'medium',
    webSearch: { allowedDomains: TRUSTED_SHOPS, maxSearches: 4 },
    output: { name: 'challenge_answer', description: 'Réponse du chef d’atelier et opération révisée.', schema: challengeSchema },
    onStatus,
  })

  const revised = out.operation
  const operation: Operation = out.revised
    ? {
        ...op,
        title: revised.title,
        goal: revised.goal,
        difficulty: Math.min(3, Math.max(1, revised.difficulty)) as Operation['difficulty'],
        durationMin: Math.max(0, revised.durationMin),
        costEur: Math.max(0, revised.costEur),
        costDetail: revised.costDetail,
        parts: revised.parts,
        tools: revised.tools,
        condition: revised.condition,
        risk: revised.risk,
      }
    : op

  const challenge: OperationChallenge = {
    id: newId(),
    question,
    answer: out.answer,
    revised: out.revised,
    previousCostEur: op.costEur,
    createdAt: new Date().toISOString(),
  }
  return { operation: { ...operation, challenges: [...challenges, challenge] }, challenge }
}

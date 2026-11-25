import type { Car, FunctionalPlan } from '@garage/shared'
import { carContext, functionalPlanText } from '../ai/context'
import { llm } from '../ai/provider'
import { newId, type ChatRecord } from '../storage/repositories'
import { ADVISOR_SYSTEM } from './prompts'
import { functionalPlanSchema } from './schemas'

interface AdvisorCallbacks {
  onDelta: (text: string) => void
  onPlan: (plan: FunctionalPlan) => Promise<void>
}

/**
 * Conseiller technico-commercial : répond en streaming et met à jour le plan fonctionnel
 * via un outil. Retourne le texte complet de la réponse.
 */
export async function runAdvisor(car: Car, chat: ChatRecord, cb: AdvisorCallbacks): Promise<string> {
  let plan = chat.functionalPlan

  const context = [
    `# Dossier « ${chat.title} »`,
    `Budget plafond : ${chat.budgetEur} €`,
    carContext(car),
    `# Plan fonctionnel actuel\n${functionalPlanText(chat)}`,
  ].join('\n\n')

  return llm.runChat({
    system: ADVISOR_SYSTEM,
    context,
    history: chat.messages.map((m) => ({ role: m.role, content: m.content })),
    effort: 'medium',
    onDelta: cb.onDelta,
    tool: {
      name: 'update_functional_plan',
      description: 'Remplace le plan d’action fonctionnel affiché au propriétaire par la version complète fournie.',
      schema: functionalPlanSchema,
      run: async (input) => {
        plan = {
          version: (plan?.version ?? 0) + 1,
          updatedAt: new Date().toISOString(),
          headline: input.headline,
          steps: input.steps.map((s) => ({ ...s, id: newId() })),
          openQuestions: input.openQuestions,
        }
        await cb.onPlan(plan)
        return 'Plan mis à jour et affiché.'
      },
    },
  })
}

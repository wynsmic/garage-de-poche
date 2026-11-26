import type { Car, ShoppingList } from '@garage/shared'
import { carContext, selectedOperationsText } from '../ai/context'
import { AgentError } from '../ai/llm'
import { llm } from '../ai/provider'
import { newId, type ChatRecord } from '../storage/repositories'
import { SHOPPER_SYSTEM, TRUSTED_SHOPS } from './prompts'
import { shoppingSchema } from './schemas'

/** Acheteur : recherche sur une liste fermée de marchands sérieux, puis rend la liste de courses. */
export async function runShopper(car: Car, chat: ChatRecord, onStatus: (t: string) => void): Promise<ShoppingList> {
  const plan = chat.techPlan
  if (!plan) throw new AgentError('Génère d’abord le plan technique.')
  const validIds = new Set(plan.operations.filter((o) => o.selected).map((o) => o.id))
  if (!validIds.size) throw new AgentError('Aucune opération cochée dans le plan technique.')

  onStatus('L’acheteur cherche les pièces chez des marchands vérifiés…')
  const out = await llm.runStructured({
    label: 'Acheteur',
    system: SHOPPER_SYSTEM,
    prompt: [
      `# Véhicule\n${carContext(car)}`,
      `# Budget plafond : ${chat.budgetEur} €`,
      `# Opérations retenues\n${selectedOperationsText(chat)}`,
    ].join('\n\n'),
    effort: 'medium',
    webSearch: { allowedDomains: TRUSTED_SHOPS, maxSearches: 10 },
    output: { name: 'submit_shopping_list', description: 'Rend la liste de courses finale.', schema: shoppingSchema },
    onStatus,
  })

  return {
    version: (chat.shopping?.version ?? 0) + 1,
    generatedAt: new Date().toISOString(),
    basedOnTechVersion: plan.version,
    basedOnPartsRevision: plan.partsRevision,
    coveredOperationIds: plan.operations.filter((o) => o.selected).map((o) => o.id),
    summary: out.summary,
    warnings: out.warnings,
    items: out.items.map((i) => ({
      ...i,
      id: newId(),
      operationIds: i.operationIds.filter((id) => validIds.has(id)),
      bought: false,
      skipped: false,
      origin: 'agent' as const,
      verdict: null,
      previousOffer: null,
      addedBy: 'plan' as const,
      section: null,
      subsection: null,
    })),
  }
}

/**
 * Relancer l'Acheteur refait les articles du plan, mais garde ceux ajoutés en plus par le propriétaire.
 * Un article en plus rattaché à une opération qui n'existe plus passe dans une section à part.
 */
export function keepExtras(previous: ChatRecord['shopping'], next: ShoppingList, operationIds: Set<string>): ShoppingList {
  const extras = (previous?.items ?? [])
    .filter((i) => i.addedBy === 'seller')
    .map((i) => {
      const ops = i.operationIds.filter((id) => operationIds.has(id))
      return ops.length || !i.operationIds.length ? { ...i, operationIds: ops } : { ...i, operationIds: [], section: i.section ?? 'En plus' }
    })
  // Un article écarté par le propriétaire reste écarté s'il revient à l'identique.
  const key = (i: { name: string; reference: string }) => `${i.reference.trim().toLowerCase()}|${i.name.trim().toLowerCase()}`
  const skipped = new Set((previous?.items ?? []).filter((i) => i.skipped && i.addedBy === 'plan').map(key))
  const items = next.items.map((i) => (skipped.has(key(i)) ? { ...i, skipped: true } : i))
  return { ...next, items: [...items, ...extras] }
}

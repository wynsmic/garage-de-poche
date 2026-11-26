import type { Car } from '@garage/shared'
import type { z } from 'zod'
import { carContext, selectedOperationsText, shoppingListText } from '../ai/context'
import { llm } from '../ai/provider'
import type { ChatRecord } from '../storage/repositories'
import { SELLER_SYSTEM, TRUSTED_SHOPS } from './prompts'
import { addItemsSchema } from './schemas'

export type NewItems = z.infer<typeof addItemsSchema>['items']

/**
 * L'Acheteur répond aux questions du propriétaire sur ses courses, comme un vendeur au comptoir,
 * et peut ajouter à la liste les articles qu'on lui demande en plus.
 */
export async function runSeller(
  car: Car,
  chat: ChatRecord,
  handlers: { onDelta: (t: string) => void; onStatus: (t: string) => void; onAdd: (items: NewItems) => Promise<string> },
) {
  const reply = await llm.runChat({
    system: SELLER_SYSTEM,
    context: [
      `# Véhicule et moyens\n${carContext(car)}`,
      `# Budget plafond du dossier : ${chat.budgetEur} €`,
      `# Opérations retenues\n${selectedOperationsText(chat)}`,
      `# Liste de courses actuelle\n${shoppingListText(chat)}`,
    ].join('\n\n'),
    history: chat.sellerMessages.slice(-30).map((m) => ({ role: m.role, content: m.content })),
    effort: 'medium',
    tool: {
      name: 'add_to_list',
      description: 'Ajoute à la liste de courses les articles que le propriétaire a demandés ou acceptés, rangés dans une opération, une section et/ou une sous-section.',
      schema: addItemsSchema,
      run: (input) => handlers.onAdd(input.items),
    },
    webSearch: { allowedDomains: TRUSTED_SHOPS, maxSearches: 4 },
    onDelta: handlers.onDelta,
    onStatus: handlers.onStatus,
  })
  // Les liens cités par la recherche web portent un traceur inutile.
  return reply.replace(/[?&]utm_source=openai(?=[)\s]|$)/g, '')
}

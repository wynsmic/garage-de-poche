import type { Car } from '@garage/shared'
import { carContext, selectedOperationsText, shoppingListText } from '../ai/context'
import { llm } from '../ai/provider'
import type { ChatRecord } from '../storage/repositories'
import { SELLER_SYSTEM, TRUSTED_SHOPS } from './prompts'

/** L'Acheteur répond aux questions du propriétaire sur ses courses, comme un vendeur au comptoir. */
export async function runSeller(car: Car, chat: ChatRecord, handlers: { onDelta: (t: string) => void; onStatus: (t: string) => void }) {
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
    webSearch: { allowedDomains: TRUSTED_SHOPS, maxSearches: 4 },
    onDelta: handlers.onDelta,
    onStatus: handlers.onStatus,
  })
  // Les liens cités par la recherche web portent un traceur inutile.
  return reply.replace(/[?&]utm_source=openai(?=[)\s]|$)/g, '')
}

import type { Car, ShoppingItem } from '@garage/shared'
import { carContext } from '../ai/context'
import { AgentError } from '../ai/llm'
import { llm } from '../ai/provider'
import type { ChatRecord } from '../storage/repositories'
import { ALTERNATIVE_SYSTEM, TRUSTED_SHOPS } from './prompts'
import { alternativeSchema } from './schemas'

/** L'Acheteur cherche un équivalent disponible pour un article de la liste. */
export async function runAlternative(car: Car, chat: ChatRecord, itemId: string, note: string | undefined, onStatus: (t: string) => void) {
  const item = chat.shopping?.items.find((i) => i.id === itemId)
  if (!item) throw new AgentError('Article introuvable dans la liste de courses.')
  const ops = chat.techPlan?.operations.filter((o) => item.operationIds.includes(o.id)).map((o) => `- ${o.title} : ${o.parts.join(', ')}`)

  onStatus('L’Acheteur cherche un équivalent disponible…')
  const out = await llm.runStructured({
    label: 'Acheteur',
    system: ALTERNATIVE_SYSTEM,
    prompt: [
      `# Véhicule\n${carContext(car)}`,
      ops?.length ? `# Pour l’opération\n${ops.join('\n')}` : '',
      `# Article à remplacer\n${describe(item)}`,
      item.previousOffer ? `# Offre déjà écartée\n${item.previousOffer.brand} ${item.previousOffer.reference} chez ${item.previousOffer.merchant}` : '',
      `# Remarque du propriétaire\n${note?.trim() || 'Le produit proposé n’est pas disponible.'}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    effort: 'medium',
    webSearch: { allowedDomains: TRUSTED_SHOPS, maxSearches: 5 },
    output: { name: 'submit_alternative', description: 'Rend l’équivalent trouvé (ou l’absence d’équivalent).', schema: alternativeSchema },
    onStatus,
  })
  if (!out.found) throw new AgentError(out.message)
  return { offer: out.offer, message: out.message }
}

const describe = (i: ShoppingItem) =>
  [`${i.name} · ${i.brand} ${i.reference}${i.oeReference ? ` (OE ${i.oeReference})` : ''}`, `Chez ${i.merchant}${i.url ? ` : ${i.url}` : ''} · ${i.priceEur ?? '?'} €`, `Compatibilité : ${i.compatibility}`].join('\n')

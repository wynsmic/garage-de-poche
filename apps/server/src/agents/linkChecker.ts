import type { Car, CompatVerdict, ShoppingItem } from '@garage/shared'
import { carContext } from '../ai/context'
import { AgentError } from '../ai/llm'
import { llm } from '../ai/provider'
import { readProductPage } from '../domain/pageReader'
import type { ChatRecord } from '../storage/repositories'
import { LINK_CHECK_SYSTEM } from './prompts'
import { linkCheckSchema } from './schemas'

/** L'Acheteur lit la page collée par le propriétaire : prix, référence, et verdict de compatibilité. */
export async function runLinkCheck(car: Car, chat: ChatRecord, itemId: string, url: string, note: string | undefined, onStatus: (t: string) => void) {
  const item = chat.shopping?.items.find((i) => i.id === itemId)
  if (!item) throw new AgentError('Article introuvable dans la liste de courses.')
  const host = new URL(url).hostname.replace(/^www\./, '')

  onStatus(`L’Acheteur ouvre la page sur ${host}…`)
  const page = await readProductPage(url)
  onStatus(page.ok ? 'Page lue, vérification de la compatibilité…' : `Page non lisible directement (${page.status}), recherche sur ${host}…`)

  const ops = chat.techPlan?.operations.filter((o) => item.operationIds.includes(o.id)).map((o) => `- ${o.title} : ${o.parts.join(', ')}`)
  const out = await llm.runStructured({
    label: 'Acheteur',
    system: LINK_CHECK_SYSTEM,
    prompt: [
      `# Véhicule\n${carContext(car)}`,
      ops?.length ? `# Pour l’opération\n${ops.join('\n')}` : '',
      `# Article de la liste à remplacer\n${describe(item)}`,
      note?.trim() ? `# Remarque du propriétaire\n${note.trim()}` : '',
      `# Lien collé par le propriétaire\n${url}`,
      page.ok
        ? `# Contenu extrait de la page\nTitre : ${page.title}\n${page.structured ? `Données produit :\n${page.structured}\n` : ''}Texte :\n${page.text}`
        : `# Contenu de la page\nNon récupéré (${page.status}). Consulte la page ou recherche la référence sur ${host}.`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    effort: 'medium',
    webSearch: { allowedDomains: [host], maxSearches: 3 },
    output: { name: 'submit_link_check', description: 'Rend le produit lu sur la page et le verdict de compatibilité.', schema: linkCheckSchema },
    onStatus,
  })
  return { ...out, verdict: out.verdict as CompatVerdict }
}

const describe = (i: ShoppingItem) =>
  [
    `${i.name} · ${i.brand} ${i.reference}${i.oeReference ? ` (référence d’origine ${i.oeReference})` : ''}`,
    `Offre actuelle : ${i.merchant} · ${i.priceEur ?? '?'} €`,
    `Compatibilité connue : ${i.compatibility}`,
  ].join('\n')

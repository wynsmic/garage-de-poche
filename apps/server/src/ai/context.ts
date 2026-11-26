import { carDisplayName, SKILL_LABELS, type Car } from '@garage/shared'
import type { ChatRecord } from '../storage/repositories'

/**
 * Construction du contexte transmis d'un onglet à l'autre.
 * Le VIN et la plaque ne sont jamais transmis aux agents.
 */

/** Date du jour en clair : indispensable pour juger des échéances (CT, distribution…). */
export const todayLine = () =>
  `Date du jour : ${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`

export function carContext(car: Car): string {
  const lines = [
    todayLine(),
    `Véhicule : ${carDisplayName(car)} — ${car.make} ${car.model} ${car.version}`.trim(),
    `Carrosserie : ${car.body || 'n.c.'} · Moteur : ${car.engine || 'n.c.'} · Énergie : ${car.fuel || 'n.c.'}`,
    `Puissance : ${car.powerKw ? `${car.powerKw} kW` : 'n.c.'} · Cylindrée : ${car.displacementCc ? `${car.displacementCc} cm³` : 'n.c.'}`,
    `Type (D.2) : ${car.typeCode ?? 'n.c.'} · 1re immatriculation : ${car.firstRegistration ?? 'n.c.'} · Kilométrage : ${car.mileageKm ? `${car.mileageKm.toLocaleString('fr-FR')} km` : 'n.c.'}`,
    `Moyens du propriétaire : niveau ${SKILL_LABELS[car.means.skill]} · lieu : ${car.means.workspace || 'n.c.'} · outillage : ${car.means.tools || 'n.c.'}`,
  ]
  if (car.means.notes) lines.push(`Notes : ${car.means.notes}`)
  return lines.join('\n')
}

export function transcript(chat: ChatRecord, maxMessages = 40): string {
  return chat.messages
    .slice(-maxMessages)
    .map((m) => `${m.role === 'user' ? 'PROPRIÉTAIRE' : 'CONSEILLER'} : ${m.content}`)
    .join('\n\n')
}

export function functionalPlanText(chat: ChatRecord): string {
  const plan = chat.functionalPlan
  if (!plan) return '(aucun plan fonctionnel)'
  const owner = { diy: 'DIY', garage: 'garage', undecided: 'à décider' } as const
  const status = { to_check: 'à vérifier', decided: 'décidé', dropped: 'abandonné' } as const
  return [
    `Cap : ${plan.headline}`,
    ...plan.steps.map((s) => `- [${status[s.status]} · ${owner[s.owner]} · ${s.costRange}] ${s.title} — ${s.why}`),
    plan.openQuestions.length ? `Questions ouvertes :\n${plan.openQuestions.map((q) => `- ${q}`).join('\n')}` : '',
  ].join('\n')
}

export function selectedOperationsText(chat: ChatRecord): string {
  const ops = chat.techPlan?.operations.filter((o) => o.selected) ?? []
  if (!ops.length) return '(aucune opération retenue)'
  return ops
    .map(
      (o) =>
        `[${o.id}] Phase ${o.phase} ${o.phaseName} — ${o.title} (${o.costEur} €, ${o.durationMin} min, difficulté ${o.difficulty}/3)` +
        `\n  But : ${o.goal}` +
        (o.condition ? `\n  Condition : ${o.condition}` : '') +
        `\n  Pièces : ${o.parts.join(' ; ') || 'aucune'}\n  Outils : ${o.tools.join(' ; ') || 'n.c.'}`,
    )
    .join('\n')
}

export function shoppingForOperation(chat: ChatRecord, operationId: string): string {
  const items = chat.shopping?.items.filter((i) => i.operationIds.includes(operationId)) ?? []
  if (!items.length) return '(aucun article associé)'
  return items.map((i) => `- ${i.name} · ${i.brand} ${i.reference}${i.oeReference ? ` (OE ${i.oeReference})` : ''}`).join('\n')
}

/** Liste de courses telle que le propriétaire la voit (articles des opérations cochées), avec liens et prix. */
export function shoppingListText(chat: ChatRecord): string {
  const list = chat.shopping
  if (!list) return '(pas encore de liste de courses)'
  const selected = new Set(chat.techPlan?.operations.filter((o) => o.selected).map((o) => o.id) ?? [])
  const items = list.items.filter((i) => !i.operationIds.length || i.operationIds.some((id) => selected.has(id)))
  return [
    `Synthèse : ${list.summary}`,
    ...items.map(
      (i) =>
        `- ${i.bought ? '[acheté] ' : ''}${i.skipped ? '[écarté par le propriétaire, ne l’achètera pas] ' : ''}${i.name} · ${i.brand} ${i.reference}${i.oeReference ? ` (OE ${i.oeReference})` : ''} · ${i.merchant} · ${i.priceEur ?? '?'} €` +
        `${i.url ? ` · ${i.url}` : ''} · pour ${i.operationIds.join(', ') || (i.section ? `section « ${i.section} »` : 'divers')}` +
        `${i.subsection ? ` › ${i.subsection}` : ''}${i.addedBy === 'seller' ? ' · ajouté en plus' : ''}\n  Compatibilité : ${i.compatibility}`,
    ),
    list.warnings.length ? `Points d’attention :\n${list.warnings.map((w) => `- ${w}`).join('\n')}` : '',
  ].join('\n')
}

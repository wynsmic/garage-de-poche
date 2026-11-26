import type { ChatDetail, ChatSummary, NextAction, ShoppingItem, ShoppingTotals, Stage, Staleness, TechPlan, TechTotals } from '@garage/shared'
import type { ChatRecord } from '../storage/repositories'

/** Règles métier calculées côté serveur : totaux, péremption des onglets, étape atteinte. */

export function techTotals(plan: TechPlan, budgetEur: number): TechTotals {
  const selected = plan.operations.filter((o) => o.selected)
  const selectedCostEur = round(selected.reduce((t, o) => t + o.costEur, 0))
  return {
    budgetEur,
    selectedCostEur,
    remainingEur: round(budgetEur - selectedCostEur),
    selectedDurationMin: selected.reduce((t, o) => t + o.durationMin, 0),
    selectedCount: selected.length,
  }
}

/**
 * Un article sert le plan tant qu'au moins une de ses opérations est cochée.
 * Décocher une opération met ses articles de côté (sans les perdre) ; la recocher les fait revenir.
 */
export function splitShopping(chat: ChatRecord): { active: ShoppingItem[]; setAside: ShoppingItem[] } {
  const items = chat.shopping?.items ?? []
  const selected = new Set(chat.techPlan?.operations.filter((o) => o.selected).map((o) => o.id) ?? [])
  const inPlan = (i: ShoppingItem) => i.operationIds.length === 0 || i.operationIds.some((id) => selected.has(id))
  return { active: items.filter(inPlan), setAside: items.filter((i) => !inPlan(i)) }
}

export function shoppingTotals(chat: ChatRecord): ShoppingTotals | null {
  if (!chat.shopping) return null
  const items = splitShopping(chat).active.filter((i) => !i.skipped)
  return {
    totalEur: round(items.reduce((t, i) => t + (i.priceEur ?? 0), 0)),
    boughtEur: round(items.filter((i) => i.bought).reduce((t, i) => t + (i.priceEur ?? 0), 0)),
    unknownPriceCount: items.filter((i) => i.priceEur === null).length,
  }
}

export function staleness(chat: ChatRecord): Staleness {
  const fp = chat.functionalPlan?.version ?? 0
  const tp = chat.techPlan?.version ?? 0
  return {
    techPlan: !!chat.techPlan && chat.techPlan.basedOnFunctionalVersion !== fp,
    // Décocher ne périme pas la liste (les articles sont mis de côté) ; cocher une opération
    // que l'Acheteur n'a pas traitée, ou modifier ses pièces, oui.
    shopping:
      !!chat.shopping &&
      (chat.shopping.basedOnTechVersion !== tp ||
        chat.shopping.basedOnPartsRevision !== (chat.techPlan?.partsRevision ?? 0) ||
        !!chat.techPlan?.operations.some((o) => o.selected && !chat.shopping!.coveredOperationIds.includes(o.id))),
    guides: Object.values(chat.guides)
      .filter((g) => g.basedOnTechVersion !== tp)
      .map((g) => g.operationId),
  }
}

export function stage(chat: ChatRecord): Stage {
  if (Object.keys(chat.guides).length) return 'diy'
  if (chat.shopping) return 'shopping'
  if (chat.techPlan) return 'plan'
  return 'diagnostic'
}

/** Une seule prochaine action à la fois : ce que le propriétaire a intérêt à faire maintenant. */
export function nextAction(chat: ChatRecord): NextAction {
  const stale = staleness(chat)
  if (!chat.functionalPlan)
    return { stage: 'diagnostic', label: 'Décris ta panne au Conseiller', hint: 'Il pose les bonnes questions et prépare un plan simple.' }
  if (!chat.techPlan) return { stage: 'plan', label: 'Obtenir le plan technique', hint: 'Opérations chiffrées, adaptées à ton niveau et à ton budget.' }
  if (stale.techPlan) return { stage: 'plan', label: 'Mettre à jour le plan technique', hint: 'Le Conseiller a fait évoluer le plan depuis.' }
  const totals = techTotals(chat.techPlan, chat.budgetEur)
  if (totals.remainingEur < 0) return { stage: 'plan', label: 'Revenir dans le budget', hint: 'Décoche une opération ou augmente le budget.' }
  if (!chat.shopping) return { stage: 'shopping', label: 'Préparer la liste de courses', hint: 'Les bonnes pièces, chez des marchands sérieux.' }
  if (stale.shopping) return { stage: 'shopping', label: 'Mettre à jour la liste de courses', hint: 'Une opération cochée ou ses pièces ont changé.' }
  const toBuy = splitShopping(chat).active.filter((i) => !i.bought && !i.skipped).length
  if (toBuy > 0) return { stage: 'shopping', label: `Acheter les ${toBuy} articles restants`, hint: 'Coche-les au fur et à mesure.' }
  const missing = chat.techPlan.operations.filter((o) => o.selected && !chat.guides[o.id]).length
  if (missing > 0) return { stage: 'diy', label: 'Ouvrir les notices et attaquer', hint: `${missing} notice${missing > 1 ? 's' : ''} à rédiger par le Prof.` }
  return { stage: 'diy', label: 'Tout est prêt', hint: 'Bonne mécanique !' }
}

export function toSummary(chat: ChatRecord): ChatSummary {
  return { id: chat.id, carId: chat.carId, title: chat.title, budgetEur: chat.budgetEur, stage: stage(chat), updatedAt: chat.updatedAt }
}

export function toDetail(chat: ChatRecord): ChatDetail {
  return {
    ...toSummary(chat),
    nextAction: nextAction(chat),
    createdAt: chat.createdAt,
    messages: chat.messages,
    functionalPlan: chat.functionalPlan,
    techPlan: chat.techPlan,
    techTotals: chat.techPlan ? techTotals(chat.techPlan, chat.budgetEur) : null,
    shopping: chat.shopping && { ...chat.shopping, items: splitShopping(chat).active },
    shoppingSetAside: splitShopping(chat).setAside,
    shoppingTotals: shoppingTotals(chat),
    sellerMessages: chat.sellerMessages,
    guides: chat.guides,
    stale: staleness(chat),
  }
}

const round = (n: number) => Math.round(n * 100) / 100

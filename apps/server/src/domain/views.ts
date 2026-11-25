import type { ChatDetail, ChatSummary, ShoppingTotals, Stage, Staleness, TechPlan, TechTotals } from '@garage/shared'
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

export function shoppingTotals(chat: ChatRecord): ShoppingTotals | null {
  if (!chat.shopping) return null
  const items = chat.shopping.items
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
    shopping:
      !!chat.shopping &&
      (chat.shopping.basedOnTechVersion !== tp ||
        chat.shopping.basedOnSelectionRevision !== (chat.techPlan?.selectionRevision ?? 0)),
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

export function toSummary(chat: ChatRecord): ChatSummary {
  return { id: chat.id, carId: chat.carId, title: chat.title, budgetEur: chat.budgetEur, stage: stage(chat), updatedAt: chat.updatedAt }
}

export function toDetail(chat: ChatRecord): ChatDetail {
  return {
    ...toSummary(chat),
    createdAt: chat.createdAt,
    messages: chat.messages,
    functionalPlan: chat.functionalPlan,
    techPlan: chat.techPlan,
    techTotals: chat.techPlan ? techTotals(chat.techPlan, chat.budgetEur) : null,
    shopping: chat.shopping,
    shoppingTotals: shoppingTotals(chat),
    guides: chat.guides,
    stale: staleness(chat),
  }
}

const round = (n: number) => Math.round(n * 100) / 100

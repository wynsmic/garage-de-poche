import type { Store } from './jsonStore'
import { COST_DETAILS, SEED_DATE } from '../seed'
import type { Db } from './repositories'

/** Met à niveau les données enregistrées par une version précédente de l'appli. */
export async function migrate(store: Store<Db>) {
  const db = await store.read()
  const isSeedPlan = (generatedAt?: string) => generatedAt === SEED_DATE
  const needs = db.chats.some((c) =>
    c.techPlan?.operations.some((o) => o.challenges === undefined || o.costDetail === undefined || (!o.costDetail && isSeedPlan(c.techPlan?.generatedAt))),
  )
  const needsShopping = db.chats.some((c) => (c.techPlan && (c.techPlan as { partsRevision?: number }).partsRevision === undefined) || (c.shopping && !c.shopping.coveredOperationIds))
  const needsCars = db.cars.some((c) => c.registrationDoc === undefined) || db.chats.some((c) => c.sellerMessages === undefined) || db.chats.some((c) => c.shopping?.items.some((i) => i.origin === undefined || i.verdict === undefined || i.addedBy === undefined || i.skipped === undefined))
  if (!needs && !needsShopping && !needsCars) return
  await store.update((data) => {
    for (const car of data.cars) car.registrationDoc ??= null
    for (const chat of data.chats) chat.sellerMessages ??= []
    for (const chat of data.chats)
      for (const item of chat.shopping?.items ?? []) {
        item.origin ??= 'agent'
        item.previousOffer ??= null
        item.verdict ??= null
        item.addedBy ??= 'plan'
        item.skipped ??= false
        item.section ??= null
        item.subsection ??= null
        if (item.previousOffer) item.previousOffer.verdict ??= null
      }
    for (const chat of data.chats) {
      // Ancien compteur de (dé)sélection remplacé par un compteur de pièces + opérations couvertes.
      if (chat.techPlan) {
        const plan = chat.techPlan as typeof chat.techPlan & { selectionRevision?: number }
        plan.partsRevision ??= 0
        delete plan.selectionRevision
      }
      if (chat.shopping) {
        const list = chat.shopping as typeof chat.shopping & { basedOnSelectionRevision?: number }
        list.basedOnPartsRevision ??= 0
        delete list.basedOnSelectionRevision
        list.coveredOperationIds ??= [
          ...new Set([...list.items.flatMap((i) => i.operationIds), ...(chat.techPlan?.operations.filter((o) => o.selected).map((o) => o.id) ?? [])]),
        ]
      }
    }
    for (const chat of data.chats)
      for (const op of chat.techPlan?.operations ?? []) {
        op.costDetail ??= ''
        op.challenges ??= []
        // Plan de départ : on reprend le détail des chiffrages établis à la main.
        if (!op.costDetail && isSeedPlan(chat.techPlan?.generatedAt)) op.costDetail = COST_DETAILS[Number(op.id.slice(3))] ?? ''
      }
  })
  console.log('Données mises à niveau')
}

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
  if (!needs) return
  await store.update((data) => {
    for (const chat of data.chats)
      for (const op of chat.techPlan?.operations ?? []) {
        op.costDetail ??= ''
        op.challenges ??= []
        // Plan de départ : on reprend le détail des chiffrages établis à la main.
        if (!op.costDetail && isSeedPlan(chat.techPlan?.generatedAt)) op.costDetail = COST_DETAILS[Number(op.id.slice(3))] ?? ''
      }
  })
  console.log('Données mises à niveau (détail des coûts, contestations)')
}

import { Hono } from 'hono'
import { z } from 'zod'
import { runAdvisor } from '../agents/advisor'
import { runInstructor } from '../agents/instructor'
import { keepExtras, runShopper } from '../agents/shopper'
import { runChallenge } from '../agents/challenger'
import { runAlternative } from '../agents/alternative'
import { runLinkCheck } from '../agents/linkChecker'
import { runSeller } from '../agents/seller'
import { assertPublicUrl } from '../domain/pageReader'
import { AgentError } from '../ai/llm'
import { runTechPlanner } from '../agents/techPlanner'
import { toDetail } from '../domain/views'
import { currentOffer } from '../domain/offers'
import { newId, NotFoundError, type ChatRecord, type Repositories } from '../storage/repositories'
import { agentStream, BadRequestError, parseBody } from './http'

const patchSchema = z.object({ title: z.string().min(1).optional(), budgetEur: z.number().nonnegative().optional() })
const messageSchema = z.object({ content: z.string().trim().min(1) })
const selectSchema = z.object({ selected: z.boolean() })
const itemPatchSchema = z
  .object({ bought: z.boolean().optional(), skipped: z.boolean().optional() })
  .refine((v) => v.bought !== undefined || v.skipped !== undefined, 'bought ou skipped attendu')
const ownLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Lien invalide')
    .refine((u) => {
      try {
        return !!assertPublicUrl(u)
      } catch {
        return false
      }
    }, 'Lien http(s) public attendu'),
  note: z.string().trim().max(500).optional(),
})
/** Article de la liste, ou 404. */
function findItem(chat: ChatRecord, itemId: string) {
  const item = chat.shopping?.items.find((i) => i.id === itemId)
  if (!item) throw new NotFoundError('Article introuvable')
  return item
}

const alternativeBodySchema = z.object({ note: z.string().trim().max(500).optional() })
const planSchema = z.object({ instruction: z.string().trim().max(1000).optional() })
const challengeBodySchema = z.object({ question: z.string().trim().min(3).max(1000) })

export function chatRoutes(repos: Repositories) {
  /** Charge un dossier et son véhicule : contexte commun à tous les agents. */
  const load = async (id: string) => {
    const chat = await repos.chats.get(id)
    return { chat, car: await repos.cars.get(chat.carId) }
  }

  return new Hono()
    .get('/:id', async (c) => c.json(toDetail(await repos.chats.get(c.req.param('id')))))
    .patch('/:id', async (c) => {
      const input = await parseBody(c, patchSchema)
      const chat = await repos.chats.mutate(c.req.param('id'), (chat) => Object.assign(chat, input))
      return c.json(toDetail(chat))
    })
    .delete('/:id', async (c) => {
      await repos.chats.remove(c.req.param('id'))
      return c.body(null, 204)
    })

    /* Onglet 1 : conversation avec le conseiller (flux) */
    .post('/:id/messages', async (c) => {
      const id = c.req.param('id')
      const { content } = await parseBody(c, messageSchema)
      return agentStream(c, async (emit) => {
        const userMessageId = newId()
        const withUser = await repos.chats.mutate(id, (chat) => {
          chat.messages.push({ id: userMessageId, role: 'user', content, createdAt: new Date().toISOString() })
          if (chat.messages.length === 1 && chat.title === 'Nouveau dossier') chat.title = content.slice(0, 60)
        })
        const car = await repos.cars.get(withUser.carId)
        // En cas d'échec, on retire le message pour que l'utilisateur puisse le renvoyer sans doublon.
        const rollback = () => repos.chats.mutate(id, (chat) => void (chat.messages = chat.messages.filter((m) => m.id !== userMessageId)))
        const reply = await runAdvisor(car, withUser, {
          onDelta: (text) => void emit({ type: 'delta', text }),
          onPlan: async (plan) => {
            await repos.chats.mutate(id, (chat) => void (chat.functionalPlan = plan))
            await emit({ type: 'plan', plan })
          },
        }).catch(async (err) => {
          await rollback()
          throw err
        })
        const done = await repos.chats.mutate(id, (chat) => {
          chat.messages.push({ id: newId(), role: 'assistant', content: reply, createdAt: new Date().toISOString() })
        })
        return toDetail(done)
      })
    })

    /* Onglet 2 : plan technique */
    .post('/:id/tech-plan', async (c) => {
      const { instruction } = await parseBody(c, planSchema)
      return agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        if (!chat.functionalPlan) throw new NotFoundError('Commence par le diagnostic : aucun plan fonctionnel pour l’instant.')
        const plan = await runTechPlanner(car, chat, (text) => void emit({ type: 'status', text }), instruction)
        return toDetail(await repos.chats.mutate(chat.id, (ch) => void (ch.techPlan = plan)))
      })
    })
    .post('/:id/operations/:opId/challenge', async (c) => {
      const { question } = await parseBody(c, challengeBodySchema)
      return agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        const opId = c.req.param('opId')
        const { operation } = await runChallenge(car, chat, opId, question, (text) => void emit({ type: 'status', text }))
        const updated = await repos.chats.mutate(chat.id, (ch) => {
          const plan = ch.techPlan
          if (!plan) throw new NotFoundError('Plan technique introuvable')
          const i = plan.operations.findIndex((o) => o.id === opId)
          if (i < 0) throw new NotFoundError('Opération introuvable')
          const changed = plan.operations[i]!.costEur !== operation.costEur || plan.operations[i]!.parts.join() !== operation.parts.join()
          plan.operations[i] = { ...operation, selected: plan.operations[i]!.selected }
          // Pièces ou coût modifiés : la liste de courses devra être revue.
          if (changed) plan.partsRevision++
        })
        return toDetail(updated)
      })
    })
    .patch('/:id/operations/:opId', async (c) => {
      const { selected } = await parseBody(c, selectSchema)
      const chat = await repos.chats.mutate(c.req.param('id'), (chat) => {
        const op = chat.techPlan?.operations.find((o) => o.id === c.req.param('opId'))
        if (!op) throw new NotFoundError('Opération introuvable')
        op.selected = selected
      })
      return c.json(toDetail(chat))
    })

    /* Onglet 3 : courses */
    .post('/:id/shopping', (c) =>
      agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        const list = await runShopper(car, chat, (text) => void emit({ type: 'status', text }))
        const opIds = new Set(chat.techPlan?.operations.map((o) => o.id) ?? [])
        // Les articles ajoutés en plus par le propriétaire survivent à une nouvelle liste.
        return toDetail(await repos.chats.mutate(chat.id, (ch) => void (ch.shopping = keepExtras(ch.shopping, list, opIds))))
      }),
    )
    .patch('/:id/shopping/:itemId', async (c) => {
      const patch = await parseBody(c, itemPatchSchema)
      const chat = await repos.chats.mutate(c.req.param('id'), (chat) => {
        const item = findItem(chat, c.req.param('itemId'))
        if (patch.bought !== undefined) item.bought = patch.bought
        if (patch.skipped !== undefined) item.skipped = patch.skipped
        // Écarté et acheté s'excluent.
        if (patch.skipped) item.bought = false
        if (patch.bought) item.skipped = false
      })
      return c.json(toDetail(chat))
    })
    .delete('/:id/shopping/:itemId', async (c) => {
      const chat = await repos.chats.mutate(c.req.param('id'), (chat) => {
        const item = findItem(chat, c.req.param('itemId'))
        // Seuls les articles en plus se retirent ; ceux du plan suivent les opérations cochées.
        if (item.addedBy !== 'seller') throw new BadRequestError('Cet article vient du plan : décoche son opération pour le retirer.')
        chat.shopping!.items = chat.shopping!.items.filter((i) => i.id !== item.id)
      })
      return c.json(toDetail(chat))
    })

    /* Questions à l'Acheteur, comme à un vendeur (flux) */
    .post('/:id/seller/messages', async (c) => {
      const id = c.req.param('id')
      const { content } = await parseBody(c, messageSchema)
      return agentStream(c, async (emit) => {
        const userMessageId = newId()
        const withUser = await repos.chats.mutate(id, (chat) => {
          chat.sellerMessages.push({ id: userMessageId, role: 'user', content, createdAt: new Date().toISOString() })
        })
        const car = await repos.cars.get(withUser.carId)
        const reply = await runSeller(car, withUser, {
          onDelta: (text) => void emit({ type: 'delta', text }),
          onStatus: (text) => void emit({ type: 'status', text }),
          onAdd: async (items) => {
            const opIds = new Set(withUser.techPlan?.operations.filter((o) => o.selected).map((o) => o.id) ?? [])
            const rows = items.map(({ operationId, section, subsection, ...offer }) => {
              const op = operationId && opIds.has(operationId) ? operationId : null
              return {
                ...offer,
                id: newId(),
                operationIds: op ? [op] : [],
                section: op ? null : (section?.trim() || 'En plus'),
                subsection: subsection?.trim() || null,
                addedBy: 'seller' as const,
                bought: false,
                skipped: false,
                origin: 'agent' as const,
                verdict: null,
                previousOffer: null,
              }
            })
            const saved = await repos.chats.mutate(id, (chat) => {
              if (!chat.shopping) throw new AgentError('Prépare d’abord la liste de courses.')
              chat.shopping.items.push(...rows)
            })
            await emit({ type: 'status', text: `Ajouté à la liste : ${rows.map((r) => r.name).join(', ')}` })
            // La question en cours reste affichée côté client jusqu'à la fin de la réponse.
            const detail = { ...toDetail(saved), sellerMessages: saved.sellerMessages.filter((m) => m.id !== userMessageId) }
            await emit({ type: 'added', chat: detail, names: rows.map((r) => r.name) })
            const opTitle = (opId: string) => withUser.techPlan?.operations.find((o) => o.id === opId)?.title ?? opId
            const place = (r: (typeof rows)[number]) => `« ${r.operationIds[0] ? opTitle(r.operationIds[0]) : r.section} »${r.subsection ? ` › ${r.subsection}` : ''}`
            return `Ajouté : ${rows.map((r) => `${r.name}, rangé dans ${place(r)}`).join(' ; ')}`
          },
        }).catch(async (err) => {
          // Échec : on retire la question pour pouvoir la renvoyer sans doublon.
          await repos.chats.mutate(id, (chat) => void (chat.sellerMessages = chat.sellerMessages.filter((m) => m.id !== userMessageId)))
          throw err
        })
        const done = await repos.chats.mutate(id, (chat) => {
          chat.sellerMessages.push({ id: newId(), role: 'assistant', content: reply, createdAt: new Date().toISOString() })
        })
        return toDetail(done)
      })
    })

    /* Remplacer l'offre d'un article : lien du propriétaire, alternative de l'Acheteur, ou retour arrière. */
    .post('/:id/shopping/:itemId/link', async (c) => {
      const { url, note } = await parseBody(c, ownLinkSchema)
      return agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        const itemId = c.req.param('itemId')
        const check = await runLinkCheck(car, chat, itemId, url, note, (text) => void emit({ type: 'status', text }))
        // Un produit incompatible ne remplace pas l'article : on explique pourquoi.
        if (check.verdict === 'incompatible') throw new AgentError(check.message)
        await emit({ type: 'status', text: check.message })
        const updated = await repos.chats.mutate(chat.id, (ch) => {
          const item = findItem(ch, itemId)
          Object.assign(item, {
            ...check.product,
            url,
            compatibility: check.message,
            verdict: check.verdict,
            previousOffer: currentOffer(item),
            origin: 'owner',
            bought: false,
          })
        })
        return toDetail(updated)
      })
    })
    .post('/:id/shopping/:itemId/alternative', async (c) => {
      const { note } = await parseBody(c, alternativeBodySchema)
      return agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        const itemId = c.req.param('itemId')
        const { offer, message } = await runAlternative(car, chat, itemId, note, (text) => void emit({ type: 'status', text }))
        await emit({ type: 'status', text: message })
        const updated = await repos.chats.mutate(chat.id, (ch) => {
          const item = findItem(ch, itemId)
          Object.assign(item, { ...offer, previousOffer: currentOffer(item), origin: 'alternative', verdict: null, bought: false })
        })
        return toDetail(updated)
      })
    })
    .post('/:id/shopping/:itemId/revert', async (c) => {
      const chat = await repos.chats.mutate(c.req.param('id'), (chat) => {
        const item = findItem(chat, c.req.param('itemId'))
        if (!item.previousOffer) throw new NotFoundError('Pas d’offre précédente')
        const back = item.previousOffer
        Object.assign(item, { ...back, previousOffer: currentOffer(item) })
      })
      return c.json(toDetail(chat))
    })

    /* Onglet 4 : notices DIY */
    .post('/:id/guides/:opId', (c) =>
      agentStream(c, async (emit) => {
        const { chat, car } = await load(c.req.param('id'))
        const opId = c.req.param('opId')
        const guide = await runInstructor(car, chat, opId, (text) => void emit({ type: 'status', text }))
        return toDetail(await repos.chats.mutate(chat.id, (ch) => void (ch.guides[opId] = guide)))
      }),
    )
}

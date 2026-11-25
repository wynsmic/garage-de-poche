import { Hono } from 'hono'
import { z } from 'zod'
import { readRegistration } from '../agents/registration'
import { describeAiError } from '../ai/provider'
import { toSummary } from '../domain/views'
import type { Repositories } from '../storage/repositories'
import { BadRequestError, parseBody } from './http'

const nullableNumber = z.number().nullable()
const nullableString = z.string().nullable()

export const carInputSchema = z.object({
  nickname: z.string(),
  make: z.string().min(1, 'marque obligatoire'),
  model: z.string().min(1, 'modèle obligatoire'),
  version: z.string(),
  body: z.string(),
  engine: z.string(),
  fuel: z.string(),
  powerKw: nullableNumber,
  displacementCc: nullableNumber,
  firstRegistration: nullableString,
  mileageKm: nullableNumber,
  typeCode: nullableString,
  vin: nullableString,
  plate: nullableString,
  source: z.enum(['registration', 'manual']),
  means: z.object({
    skill: z.enum(['debutant', 'intermediaire', 'confirme']),
    workspace: z.string(),
    tools: z.string(),
    notes: z.string(),
  }),
})

const chatCreateSchema = z.object({ title: z.string().optional(), budgetEur: z.number().nonnegative() })

export function carRoutes(repos: Repositories) {
  return new Hono()
    .get('/', async (c) => c.json(await repos.cars.list()))
    .post('/', async (c) => c.json(await repos.cars.create(await parseBody(c, carInputSchema)), 201))
    .put('/:id', async (c) => c.json(await repos.cars.update(c.req.param('id'), await parseBody(c, carInputSchema))))
    .delete('/:id', async (c) => {
      await repos.cars.remove(c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/extract-registration', async (c) => {
      const form = await c.req.formData()
      const file = form.get('file')
      if (!(file instanceof File)) throw new BadRequestError('Fichier manquant')
      if (file.size > 20 * 1024 * 1024) throw new BadRequestError('Fichier trop lourd (20 Mo max)')
      try {
        return c.json(await readRegistration({ data: Buffer.from(await file.arrayBuffer()), mediaType: file.type, filename: file.name }))
      } catch (err) {
        return c.json({ error: describeAiError(err) }, 502)
      }
    })
    .get('/:id/chats', async (c) => {
      await repos.cars.get(c.req.param('id'))
      return c.json((await repos.chats.listByCar(c.req.param('id'))).map(toSummary))
    })
    .post('/:id/chats', async (c) => {
      const car = await repos.cars.get(c.req.param('id'))
      const input = await parseBody(c, chatCreateSchema)
      const chat = await repos.chats.create(car.id, input.title?.trim() || 'Nouveau dossier', input.budgetEur)
      return c.json(toSummary(chat), 201)
    })
}

import { Hono } from 'hono'
import { z } from 'zod'
import { readRegistration } from '../agents/registration'
import { describeAiError } from '../ai/provider'
import { toSummary } from '../domain/views'
import { documents } from '../storage/documents'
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

const ACCEPTED_DOCS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MAX_UPLOAD = 20 * 1024 * 1024

async function uploadedFile(c: { req: { formData: () => Promise<FormData> } }) {
  const file = (await c.req.formData()).get('file')
  if (!(file instanceof File)) throw new BadRequestError('Fichier manquant')
  if (file.size > MAX_UPLOAD) throw new BadRequestError('Fichier trop lourd (20 Mo max)')
  return file
}

const chatCreateSchema = z.object({ title: z.string().optional(), budgetEur: z.number().nonnegative() })

export function carRoutes(repos: Repositories) {
  return new Hono()
    .get('/', async (c) => c.json(await repos.cars.list()))
    .post('/', async (c) => c.json(await repos.cars.create(await parseBody(c, carInputSchema)), 201))
    .put('/:id', async (c) => c.json(await repos.cars.update(c.req.param('id'), await parseBody(c, carInputSchema))))
    .delete('/:id', async (c) => {
      await repos.cars.remove(c.req.param('id'))
      await documents.removeAll(c.req.param('id'))
      return c.body(null, 204)
    })

    /* Carte grise : rangée localement pour pouvoir la consulter. */
    .put('/:id/registration', async (c) => {
      const id = c.req.param('id')
      await repos.cars.get(id)
      const file = await uploadedFile(c)
      if (!ACCEPTED_DOCS.includes(file.type)) throw new BadRequestError('Format accepté : PDF, JPEG, PNG ou WebP')
      await documents.save(id, Buffer.from(await file.arrayBuffer()))
      const car = await repos.cars.setRegistrationDoc(id, {
        fileName: file.name || 'carte-grise',
        mediaType: file.type,
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
      })
      return c.json(car)
    })
    .get('/:id/registration', async (c) => {
      const car = await repos.cars.get(c.req.param('id'))
      if (!car.registrationDoc) return c.json({ error: 'Pas de carte grise enregistrée' }, 404)
      const data = await documents.read(car.id)
      return c.body(new Uint8Array(data), 200, {
        'content-type': car.registrationDoc.mediaType,
        'content-disposition': `inline; filename="${encodeURIComponent(car.registrationDoc.fileName)}"`,
        'cache-control': 'no-store',
      })
    })
    .delete('/:id/registration', async (c) => {
      const id = c.req.param('id')
      await repos.cars.get(id)
      await documents.removeAll(id)
      return c.json(await repos.cars.setRegistrationDoc(id, null))
    })

    .post('/extract-registration', async (c) => {
      const file = await uploadedFile(c)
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

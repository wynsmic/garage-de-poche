import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { logger } from 'hono/logger'
import type { Health } from '@garage/shared'
import { llm } from './ai/provider'
import { hasAiCredentials } from './config'
import { carRoutes } from './routes/cars'
import { chatRoutes } from './routes/chats'
import { BadRequestError } from './routes/http'
import { seedIfEmpty } from './seed'
import { migrate } from './storage/migrations'
import { JsonStore } from './storage/jsonStore'
import { createRepositories, emptyDb, NotFoundError, type Db } from './storage/repositories'
import { config } from './config'

const store = new JsonStore<Db>(config.dataFile, emptyDb)
const repos = createRepositories(store)
await seedIfEmpty(store)
await migrate(store)

const app = new Hono()
  .use(logger())
  .get('/api/health', (c) => c.json<Health>({ ai: hasAiCredentials(), provider: llm.id, model: llm.model }))
  .route('/api/cars', carRoutes(repos))
  .route('/api/chats', chatRoutes(repos))

app.onError((err, c) => {
  if (err instanceof NotFoundError) return c.json({ error: err.message }, 404)
  if (err instanceof BadRequestError) return c.json({ error: err.message }, 400)
  console.error(err)
  return c.json({ error: 'Erreur interne du serveur' }, 500)
})

serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  console.log(`Garage de Poche · API sur http://localhost:${port} · ${llm.id} ${llm.model}${hasAiCredentials() ? '' : ' — ⚠ clé API absente'}`)
})

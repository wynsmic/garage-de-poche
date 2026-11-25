import type { Context } from 'hono'
import { streamSSE } from 'hono/streaming'
import type { AgentEvent, ChatDetail } from '@garage/shared'
import type { z } from 'zod'
import { describeAiError } from '../ai/provider'

export class BadRequestError extends Error {}

export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  const parsed = schema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) throw new BadRequestError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' ; '))
  return parsed.data
}

/**
 * Exécute une tâche d'agent en flux SSE : messages d'état, éventuels deltas de texte,
 * puis le dossier à jour (`done`) ou une erreur lisible.
 */
export function agentStream(c: Context, task: (emit: (e: AgentEvent) => Promise<void>) => Promise<ChatDetail>) {
  return streamSSE(c, async (stream) => {
    const emit = (e: AgentEvent) => stream.writeSSE({ data: JSON.stringify(e) })
    try {
      const chat = await task(emit)
      await emit({ type: 'done', chat })
    } catch (err) {
      console.error(err)
      await emit({ type: 'error', message: describeAiError(err) })
    }
  })
}

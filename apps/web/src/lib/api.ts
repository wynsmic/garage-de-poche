import type {
  AgentEvent,
  Car,
  CarInput,
  ChatCreateInput,
  ChatDetail,
  ChatPatchInput,
  ChatSummary,
  Health,
  RegistrationExtraction,
} from '@garage/shared'

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { 'content-type': 'application/json', ...init?.headers },
  })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error ?? `Erreur ${res.status}`)
  return body as T
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

/** Client typé de l'API : le seul endroit qui connaît les URLs. */
export const api = {
  health: () => request<Health>('/health'),

  cars: {
    list: () => request<Car[]>('/cars'),
    create: (input: CarInput) => request<Car>('/cars', json('POST', input)),
    update: (id: string, input: CarInput) => request<Car>(`/cars/${id}`, json('PUT', input)),
    remove: (id: string) => request<void>(`/cars/${id}`, { method: 'DELETE' }),
    readRegistration: (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<RegistrationExtraction>('/cars/extract-registration', { method: 'POST', body: form })
    },
    uploadRegistration: (id: string, file: File) => {
      const form = new FormData()
      form.append('file', file)
      return request<Car>(`/cars/${id}/registration`, { method: 'PUT', body: form })
    },
    removeRegistration: (id: string) => request<Car>(`/cars/${id}/registration`, { method: 'DELETE' }),
    /** URL du document, versionnée par sa date d'envoi pour éviter un cache périmé. */
    registrationUrl: (car: Car) => `/api/cars/${car.id}/registration?v=${encodeURIComponent(car.registrationDoc?.uploadedAt ?? '')}`,
  },

  chats: {
    list: (carId: string) => request<ChatSummary[]>(`/cars/${carId}/chats`),
    create: (carId: string, input: ChatCreateInput) => request<ChatSummary>(`/cars/${carId}/chats`, json('POST', input)),
    get: (id: string) => request<ChatDetail>(`/chats/${id}`),
    patch: (id: string, input: ChatPatchInput) => request<ChatDetail>(`/chats/${id}`, json('PATCH', input)),
    remove: (id: string) => request<void>(`/chats/${id}`, { method: 'DELETE' }),
    selectOperation: (id: string, opId: string, selected: boolean) =>
      request<ChatDetail>(`/chats/${id}/operations/${opId}`, json('PATCH', { selected })),
    updateItem: (id: string, itemId: string, patch: { bought?: boolean; skipped?: boolean }) =>
      request<ChatDetail>(`/chats/${id}/shopping/${itemId}`, json('PATCH', patch)),
    revertOffer: (id: string, itemId: string) => request<ChatDetail>(`/chats/${id}/shopping/${itemId}/revert`, { method: 'POST' }),
    removeItem: (id: string, itemId: string) => request<ChatDetail>(`/chats/${id}/shopping/${itemId}`, { method: 'DELETE' }),
  },
}

/** Routes des agents, servies en flux SSE. */
export const agentRoutes = {
  message: (chatId: string) => `/chats/${chatId}/messages`,
  techPlan: (chatId: string) => `/chats/${chatId}/tech-plan`,
  shopping: (chatId: string) => `/chats/${chatId}/shopping`,
  guide: (chatId: string, opId: string) => `/chats/${chatId}/guides/${opId}`,
  challenge: (chatId: string, opId: string) => `/chats/${chatId}/operations/${opId}/challenge`,
  seller: (chatId: string) => `/chats/${chatId}/seller/messages`,
  ownLink: (chatId: string, itemId: string) => `/chats/${chatId}/shopping/${itemId}/link`,
  alternative: (chatId: string, itemId: string) => `/chats/${chatId}/shopping/${itemId}/alternative`,
}

/** POST + lecture d'un flux SSE d'événements d'agent. */
export async function streamAgent(path: string, body: unknown, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    signal,
  })
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}))
    throw new ApiError(err.error ?? `Erreur ${res.status}`)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    let sep: number
    while ((sep = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, sep)
      buffer = buffer.slice(sep + 2)
      const data = chunk
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n')
      if (data) onEvent(JSON.parse(data) as AgentEvent)
    }
  }
}

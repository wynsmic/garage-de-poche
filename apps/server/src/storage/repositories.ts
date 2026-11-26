import { randomUUID } from 'node:crypto'
import type { Car, CarInput, StoredDocument, ChatMessage, DiyGuide, FunctionalPlan, Id, ShoppingList, TechPlan } from '@garage/shared'
import type { Store } from './jsonStore'

/** Forme stockée d'un dossier (sans champs calculés). */
export interface ChatRecord {
  id: Id
  carId: Id
  title: string
  budgetEur: number
  createdAt: string
  updatedAt: string
  messages: ChatMessage[]
  functionalPlan: FunctionalPlan | null
  techPlan: TechPlan | null
  shopping: ShoppingList | null
  sellerMessages: ChatMessage[]
  guides: Record<Id, DiyGuide>
}

export interface Db {
  cars: Car[]
  chats: ChatRecord[]
}

export const emptyDb = (): Db => ({ cars: [], chats: [] })

export class NotFoundError extends Error {}

const now = () => new Date().toISOString()
export const newId = () => randomUUID()

export function createRepositories(store: Store<Db>) {
  const cars = {
    async list() {
      return [...(await store.read()).cars].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    },
    async get(id: Id) {
      const car = (await store.read()).cars.find((c) => c.id === id)
      if (!car) throw new NotFoundError(`Véhicule ${id} introuvable`)
      return car
    },
    create(input: CarInput) {
      return store.update((db) => {
        const car: Car = { ...input, registrationDoc: null, id: newId(), createdAt: now(), updatedAt: now() }
        db.cars.push(car)
        return car
      })
    },
    update(id: Id, input: CarInput) {
      return store.update((db) => {
        const i = db.cars.findIndex((c) => c.id === id)
        if (i < 0) throw new NotFoundError(`Véhicule ${id} introuvable`)
        db.cars[i] = { ...db.cars[i]!, ...input, updatedAt: now() }
        return db.cars[i]!
      })
    },
    setRegistrationDoc(id: Id, doc: StoredDocument | null) {
      return store.update((db) => {
        const car = db.cars.find((c) => c.id === id)
        if (!car) throw new NotFoundError(`Véhicule ${id} introuvable`)
        car.registrationDoc = doc
        car.updatedAt = now()
        return car
      })
    },
    remove(id: Id) {
      return store.update((db) => {
        db.cars = db.cars.filter((c) => c.id !== id)
        db.chats = db.chats.filter((c) => c.carId !== id)
      })
    },
  }

  const chats = {
    async listByCar(carId: Id) {
      return (await store.read()).chats
        .filter((c) => c.carId === carId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },
    async get(id: Id) {
      const chat = (await store.read()).chats.find((c) => c.id === id)
      if (!chat) throw new NotFoundError(`Dossier ${id} introuvable`)
      return chat
    },
    create(carId: Id, title: string, budgetEur: number) {
      return store.update((db) => {
        const chat: ChatRecord = {
          id: newId(),
          carId,
          title,
          budgetEur,
          createdAt: now(),
          updatedAt: now(),
          messages: [],
          functionalPlan: null,
          techPlan: null,
          shopping: null,
          sellerMessages: [],
          guides: {},
        }
        db.chats.push(chat)
        return chat
      })
    },
    /** Applique une mutation à un dossier et met à jour sa date. */
    mutate(id: Id, fn: (chat: ChatRecord) => void) {
      return store.update((db) => {
        const chat = db.chats.find((c) => c.id === id)
        if (!chat) throw new NotFoundError(`Dossier ${id} introuvable`)
        fn(chat)
        chat.updatedAt = now()
        return chat
      })
    },
    remove(id: Id) {
      return store.update((db) => {
        db.chats = db.chats.filter((c) => c.id !== id)
      })
    },
  }

  return { cars, chats }
}

export type Repositories = ReturnType<typeof createRepositories>

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CarInput, ChatCreateInput, ChatDetail, ChatPatchInput } from '@garage/shared'
import { api } from './api'

export const keys = {
  health: ['health'] as const,
  cars: ['cars'] as const,
  chats: (carId: string) => ['cars', carId, 'chats'] as const,
  chat: (id: string) => ['chat', id] as const,
}

export const useHealth = () => useQuery({ queryKey: keys.health, queryFn: api.health })
export const useCars = () => useQuery({ queryKey: keys.cars, queryFn: api.cars.list })
export const useChats = (carId: string | null) =>
  useQuery({ queryKey: keys.chats(carId ?? ''), queryFn: () => api.chats.list(carId!), enabled: !!carId })
export const useChat = (id: string | null) =>
  useQuery({ queryKey: keys.chat(id ?? ''), queryFn: () => api.chats.get(id!), enabled: !!id })

/** Met en cache un dossier renvoyé par l'API et rafraîchit la liste du véhicule. */
export function useStoreChat() {
  const qc = useQueryClient()
  return (chat: ChatDetail) => {
    qc.setQueryData(keys.chat(chat.id), chat)
    void qc.invalidateQueries({ queryKey: keys.chats(chat.carId) })
  }
}

export function useSaveCar() {
  const qc = useQueryClient()
  return useMutation({
    /** Enregistre la fiche, puis range la carte grise jointe s'il y en a une. */
    mutationFn: async ({ id, input, registrationFile }: { id?: string; input: CarInput; registrationFile?: File | null }) => {
      const car = id ? await api.cars.update(id, input) : await api.cars.create(input)
      return registrationFile ? api.cars.uploadRegistration(car.id, registrationFile) : car
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.cars }),
  })
}

export function useDeleteCar() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: api.cars.remove, onSuccess: () => qc.invalidateQueries({ queryKey: keys.cars }) })
}

export function useCreateChat(carId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: ChatCreateInput) => api.chats.create(carId, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.chats(carId) }),
  })
}

export function usePatchChat() {
  const store = useStoreChat()
  return useMutation({ mutationFn: ({ id, input }: { id: string; input: ChatPatchInput }) => api.chats.patch(id, input), onSuccess: store })
}

export function useDeleteChat(carId: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: api.chats.remove, onSuccess: () => qc.invalidateQueries({ queryKey: keys.chats(carId) }) })
}

/**
 * Mise à jour optimiste : la case se coche instantanément, le serveur renvoie ensuite
 * les totaux recalculés. En cas d'échec, on revient à l'état précédent.
 */
function useOptimisticChat<V>(chatId: string, request: (v: V) => Promise<ChatDetail>, patch: (chat: ChatDetail, v: V) => ChatDetail) {
  const qc = useQueryClient()
  const store = useStoreChat()
  return useMutation({
    mutationFn: request,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: keys.chat(chatId) })
      const previous = qc.getQueryData<ChatDetail>(keys.chat(chatId))
      if (previous) qc.setQueryData(keys.chat(chatId), patch(previous, v))
      return { previous }
    },
    onError: (_err, _v, ctx) => ctx?.previous && qc.setQueryData(keys.chat(chatId), ctx.previous),
    onSuccess: store,
  })
}

export const useSelectOperation = (chatId: string) =>
  useOptimisticChat(
    chatId,
    ({ opId, selected }: { opId: string; selected: boolean }) => api.chats.selectOperation(chatId, opId, selected),
    (chat, { opId, selected }) =>
      chat.techPlan
        ? { ...chat, techPlan: { ...chat.techPlan, operations: chat.techPlan.operations.map((o) => (o.id === opId ? { ...o, selected } : o)) } }
        : chat,
  )

export const useMarkBought = (chatId: string) =>
  useOptimisticChat(
    chatId,
    ({ itemId, bought }: { itemId: string; bought: boolean }) => api.chats.updateItem(chatId, itemId, { bought }),
    (chat, { itemId, bought }) =>
      chat.shopping
        ? { ...chat, shopping: { ...chat.shopping, items: chat.shopping.items.map((i) => (i.id === itemId ? { ...i, bought, skipped: bought ? false : i.skipped } : i)) } }
        : chat,
  )

/** Écarte un article (on ne l'achètera pas) ou le remet dans la liste. */
export const useSkipItem = (chatId: string) =>
  useOptimisticChat(
    chatId,
    ({ itemId, skipped }: { itemId: string; skipped: boolean }) => api.chats.updateItem(chatId, itemId, { skipped }),
    (chat, { itemId, skipped }) =>
      chat.shopping
        ? { ...chat, shopping: { ...chat.shopping, items: chat.shopping.items.map((i) => (i.id === itemId ? { ...i, skipped, bought: skipped ? false : i.bought } : i)) } }
        : chat,
  )

/** Revient à l'offre précédente d'un article. */
export function useRevertOffer(chatId: string) {
  const store = useStoreChat()
  return useMutation({ mutationFn: (itemId: string) => api.chats.revertOffer(chatId, itemId), onSuccess: store })
}

/** Retire un article ajouté en plus du plan. */
export function useRemoveItem(chatId: string) {
  const store = useStoreChat()
  return useMutation({ mutationFn: (itemId: string) => api.chats.removeItem(chatId, itemId), onSuccess: store })
}

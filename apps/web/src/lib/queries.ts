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
    mutationFn: ({ id, input }: { id?: string; input: CarInput }) => (id ? api.cars.update(id, input) : api.cars.create(input)),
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

export function useSelectOperation(chatId: string) {
  const store = useStoreChat()
  return useMutation({
    mutationFn: ({ opId, selected }: { opId: string; selected: boolean }) => api.chats.selectOperation(chatId, opId, selected),
    onSuccess: store,
  })
}

export function useMarkBought(chatId: string) {
  const store = useStoreChat()
  return useMutation({
    mutationFn: ({ itemId, bought }: { itemId: string; bought: boolean }) => api.chats.markBought(chatId, itemId, bought),
    onSuccess: store,
  })
}

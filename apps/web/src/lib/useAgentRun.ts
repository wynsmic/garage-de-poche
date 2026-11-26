import { useCallback, useSyncExternalStore } from 'react'
import type { AgentEvent } from '@garage/shared'
import { streamAgent } from './api'
import { useStoreChat } from './queries'

/**
 * Suivi global des travaux d'agents, indexé par route : changer d'onglet ne perd pas
 * la progression, et un même travail ne peut pas être lancé deux fois.
 */
interface RunState {
  running: boolean
  log: string[]
  error: string | null
}

const IDLE: RunState = { running: false, log: [], error: null }
const runs = new Map<string, RunState>()
const listeners = new Set<() => void>()
let snapshot: ReadonlyMap<string, RunState> = new Map()

function update(key: string, patch: Partial<RunState>) {
  runs.set(key, { ...(runs.get(key) ?? IDLE), ...patch })
  snapshot = new Map(runs)
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const useRuns = () => useSyncExternalStore(subscribe, () => snapshot)

/** Routes d'agents en cours, pour afficher un indicateur ailleurs dans l'interface. */
export function useRunningPaths(): string[] {
  const all = useRuns()
  return [...all.entries()].filter(([, s]) => s.running).map(([k]) => k)
}

interface RunOptions {
  body?: unknown
  onEvent?: (e: AgentEvent) => void
}

export function useAgentRun(path: string) {
  const storeChat = useStoreChat()
  const state = useRuns().get(path) ?? IDLE

  const run = useCallback(
    async (opts: RunOptions = {}) => {
      if (runs.get(path)?.running) return false
      update(path, { running: true, log: [], error: null })
      let ok = false
      try {
        await streamAgent(path, opts.body, (e) => {
          opts.onEvent?.(e)
          if (e.type === 'status') update(path, { log: [...(runs.get(path)?.log ?? []), e.text] })
          if (e.type === 'error') update(path, { error: e.message })
          if (e.type === 'added') storeChat(e.chat)
          if (e.type === 'done') {
            ok = true
            storeChat(e.chat)
          }
        })
      } catch (err) {
        update(path, { error: (err as Error).message })
      } finally {
        update(path, { running: false })
      }
      return ok
    },
    [path, storeChat],
  )

  return { ...state, run, clearError: () => update(path, { error: null }) }
}

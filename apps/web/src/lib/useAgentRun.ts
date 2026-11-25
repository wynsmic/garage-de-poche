import { useCallback, useRef, useState } from 'react'
import type { AgentEvent } from '@garage/shared'
import { streamAgent } from './api'
import { useStoreChat } from './queries'

interface RunOptions {
  body?: unknown
  onEvent?: (e: AgentEvent) => void
}

/** Lance un agent côté serveur et suit sa progression (états, erreur, résultat mis en cache). */
export function useAgentRun() {
  const storeChat = useStoreChat()
  const [running, setRunning] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)

  const run = useCallback(
    async (path: string, opts: RunOptions = {}) => {
      abort.current?.abort()
      abort.current = new AbortController()
      setRunning(true)
      setError(null)
      setLog([])
      let ok = false
      try {
        await streamAgent(
          path,
          opts.body,
          (e) => {
            opts.onEvent?.(e)
            if (e.type === 'status') setLog((l) => [...l, e.text])
            if (e.type === 'error') setError(e.message)
            if (e.type === 'done') {
              ok = true
              storeChat(e.chat)
            }
          },
          abort.current.signal,
        )
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError((err as Error).message)
      } finally {
        setRunning(false)
      }
      return ok
    },
    [storeChat],
  )

  return { run, running, log, error, clearError: () => setError(null) }
}

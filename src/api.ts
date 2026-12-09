import { useCallback, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import type { PaymentForm } from './model'

export const origin = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
export const asset = (path: string) => (path.startsWith('/api/') ? origin + path : path)
export const session = () => sessionStorage.getItem('degoo-session') || ''
export async function api<T>(
  path: string,
  options: { method?: string; data?: unknown; auth?: boolean; signal?: AbortSignal } = {}
): Promise<T> {
  const form = options.data instanceof FormData
  const headers: Record<string, string> = {}
  if (options.data !== undefined && !form) headers['Content-Type'] = 'application/json'
  if (options.auth) headers.Authorization = 'Bearer ' + session()
  const response = await fetch(origin + '/api' + path, {
    method: options.method,
    headers,
    signal: options.signal,
    body: form
      ? (options.data as FormData)
      : options.data === undefined
        ? undefined
        : JSON.stringify(options.data),
  })
  if (!response.ok) {
    if (response.status === 401 && options.auth) {
      sessionStorage.removeItem('degoo-session')
      window.location.assign('/login')
    }
    const body = await response.json().catch(() => null)
    throw Error(body?.error || 'The service is unavailable. Please try again.')
  }
  return response.json()
}
export async function upload(path: string, file: File, auth = false) {
  const data = new FormData()
  data.append('image', file)
  return (await api<{ path: string }>(path, { method: 'POST', data, auth })).path
}
export function pay({ action, fields }: PaymentForm) {
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = action
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = name
    input.value = value
    form.append(input)
  }
  document.body.append(form)
  form.submit()
}
export function useResource<T>(path: string, auth = false) {
  const [result, setResult] = useState<{ path: string; data: T } | null>(null)
  const [issue, setIssue] = useState<{ path: string; message: string } | null>(null)
  const [version, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    api<T>(path, { auth, signal: controller.signal })
      .then((data) => {
        setResult({ path, data })
        setIssue(null)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setIssue({ path, message: error.message })
      })
    return () => controller.abort()
  }, [path, auth, version])
  return {
    data: result?.path === path ? result.data : null,
    error: issue?.path === path ? issue.message : '',
    reload: useCallback(() => refresh((v) => v + 1), []),
  }
}
export function useLive(event: string, reload: () => void, tracking?: string) {
  useEffect(() => {
    const socket = io(origin || window.location.origin, {
      auth: tracking ? { tracking } : { session: session() },
    })
    socket.on(event, reload)
    socket.on('connect', reload)
    const fallback = window.setInterval(reload, 20000)
    return () => {
      window.clearInterval(fallback)
      socket.disconnect()
    }
  }, [event, reload, tracking])
}

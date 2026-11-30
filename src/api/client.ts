const API_BASE = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')

export interface SiteStats {
  total: number
  today: number
  messages: number
}

export interface GuestbookMessage {
  id: number
  name: string
  content: string
  created_at: string
}

export interface CreateMessagePayload {
  name: string
  content: string
  website?: string
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  })

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `请求失败 (${res.status})`
    throw new ApiError(res.status, message)
  }

  return data as T
}

export function getStats(): Promise<SiteStats> {
  return request<SiteStats>('/api/stats')
}

export function recordVisit(): Promise<SiteStats> {
  return request<SiteStats>('/api/visit', { method: 'POST' })
}

export function getMessages(): Promise<{ messages: GuestbookMessage[] }> {
  return request<{ messages: GuestbookMessage[] }>('/api/messages')
}

export function postMessage(
  payload: CreateMessagePayload
): Promise<{ message?: GuestbookMessage; ok?: boolean }> {
  return request<{ message?: GuestbookMessage; ok?: boolean }>('/api/messages', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

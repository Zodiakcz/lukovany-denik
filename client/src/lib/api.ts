import type { Entry, Item, ItemDetail, Phase } from './types'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `Chyba ${res.status}`)
  }
  return res.json()
}

type Ok = { ok: boolean }
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const api = {
  users: () => request<string[]>('/auth/users'),
  me: () => request<{ userName: string }>('/auth/me'),
  login: (userName: string, password: string) =>
    request<{ userName: string }>('/auth/login', json('POST', { userName, password })),
  logout: () => request<Ok>('/auth/logout', { method: 'POST' }),

  items: () => request<Item[]>('/items'),
  item: (id: number) => request<ItemDetail>(`/items/${id}`),
  createItem: (title: string, phase: Phase = 'NAPAD') => request<Item>('/items', json('POST', { title, phase })),
  updateItem: (id: number, data: { title?: string; phase?: Phase; owner?: string | null }) =>
    request<Item>(`/items/${id}`, json('PATCH', data)),
  deleteItem: (id: number) => request<Ok>(`/items/${id}`, { method: 'DELETE' }),

  entries: (before?: number) =>
    request<{ entries: Entry[]; hasMore: boolean }>(`/entries${before ? `?before=${before}` : ''}`),
  addEntry: (text: string, itemId?: number | null) => request<Entry>('/entries', json('POST', { text, itemId })),
  assignEntry: (id: number, itemId: number | null) => request<Entry>(`/entries/${id}`, json('PATCH', { itemId })),
  deleteEntry: (id: number) => request<Ok>(`/entries/${id}`, { method: 'DELETE' }),
}

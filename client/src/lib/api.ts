import type { Entry, Item, ItemDetail, Me, NewToken, Person, Phase, Poll, PollSummary, Token } from './types'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    // A temporary password: send the person to set their own, wherever they were.
    if (data.code === 'MUST_CHANGE') window.dispatchEvent(new Event('must-change-password'))
    throw new Error(data.error || `Chyba ${res.status}`)
  }
  return res.json()
}

type Ok = { ok: boolean }
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const api = {
  me: () => request<Me>('/auth/me'),
  login: (email: string, password: string) => request<Ok>('/auth/login', json('POST', { email, password })),
  registerCheck: (code: string, email: string) =>
    request<{ name: string }>('/auth/register/check', json('POST', { code, email })),
  register: (code: string, email: string, password: string) =>
    request<Ok>('/auth/register', json('POST', { code, email, password })),
  logout: () => request<Ok>('/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<Ok>('/auth/password', json('POST', { currentPassword, newPassword })),

  users: () => request<string[]>('/users/names'),
  people: () => request<Person[]>('/users'),
  addPerson: (data: { name: string; email: string; isAdmin: boolean }) =>
    request<{ id: number; password: string }>('/users', json('POST', data)),
  inviteCode: () => request<{ code: string }>('/users/invite'),
  renewInviteCode: () => request<{ code: string }>('/users/invite', { method: 'POST' }),
  addPeople: (text: string) =>
    request<{ added: string[]; skipped: { line: string; reason: string }[] }>('/users/bulk', json('POST', { text })),
  resetPassword: (id: number) => request<{ password: string }>(`/users/${id}/reset`, { method: 'POST' }),
  updatePerson: (id: number, data: { active?: boolean; isAdmin?: boolean }) =>
    request<Ok>(`/users/${id}`, json('PATCH', data)),
  logoutEverywhere: (id: number) => request<Ok>(`/users/${id}/logout-all`, { method: 'POST' }),

  tokens: () => request<Token[]>('/tokens'),
  createToken: (name: string) => request<NewToken>('/tokens', json('POST', { name })),
  revokeToken: (id: number) => request<Ok>(`/tokens/${id}`, { method: 'DELETE' }),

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

  polls: () => request<PollSummary[]>('/terminy'),
  createPoll: (title: string, dates: string[]) => request<{ slug: string }>('/terminy', json('POST', { title, dates })),
  poll: (slug: string) => request<Poll>(`/terminy/${slug}`),
  vote: (slug: string, data: { name: string; dates: string[]; key?: string }) =>
    request<{ key: string; poll: Poll }>(`/terminy/${slug}/hlas`, json('POST', data)),
  choosePollDate: (slug: string, date: string | null) => request<Poll>(`/terminy/${slug}/termin`, json('POST', { date })),
  sendInvite: (slug: string, data: { online: boolean; location: string; minutes: number }) =>
    request<Poll>(`/terminy/${slug}/pozvanka`, json('POST', data)),
  deletePoll: (slug: string) => request<Ok>(`/terminy/${slug}`, { method: 'DELETE' }),
}

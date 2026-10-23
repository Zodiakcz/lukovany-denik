export type Phase = 'NAPAD' | 'PRIPRAVA' | 'REALIZACE' | 'HOTOVO'

export interface Item {
  id: number
  title: string
  phase: Phase
  owner: string | null
  createdBy: string
  createdAt: string
  lastActivityAt: string
  noteCount?: number
}

export interface Entry {
  id: number
  itemId: number | null
  author: string
  kind: 'NOTE' | 'CREATED' | 'PHASE' | 'OWNER'
  via: 'WEB' | 'AI'
  text: string
  createdAt: string
  item?: Pick<Item, 'id' | 'title' | 'phase'> | null
}

export type ItemDetail = Item & { entries: Entry[] }

export interface Me {
  id: number
  name: string
  email: string
  isAdmin: boolean
  mustChangePassword: boolean
}

export interface Person {
  id: number
  name: string
  email: string
  isAdmin: boolean
  active: boolean
  mustChangePassword: boolean
  lastLoginAt: string | null
  devices: number
}

export interface Token {
  id: number
  name: string
  prefix: string
  createdAt: string
  lastUsedAt: string | null
}

export interface NewToken {
  id: number
  token: string
  mcpUrl: string
  apiUrl: string
}

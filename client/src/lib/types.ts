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
  text: string
  createdAt: string
  item?: Pick<Item, 'id' | 'title' | 'phase'> | null
}

export type ItemDetail = Item & { entries: Entry[] }

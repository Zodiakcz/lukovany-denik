// Everything the deník can do, shared by the web API and the AI (MCP) tools.
// `actor` is the person acting; `via` says whether they did it in the app or through their AI.
import { prisma, HttpError, isPhase, activeNames, type Phase } from './lib'

export type Via = 'WEB' | 'AI'
export interface Actor {
  name: string
  via: Via
}

const itemSummary = { select: { id: true, title: true, phase: true } }
const FEED_PAGE = 50

export async function listItems() {
  const items = await prisma.item.findMany({
    orderBy: { lastActivityAt: 'desc' },
    include: { _count: { select: { entries: { where: { kind: 'NOTE' } } } } },
  })
  return items.map(({ _count, ...i }) => ({ ...i, noteCount: _count.entries }))
}

export async function getItem(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: { entries: { orderBy: { createdAt: 'desc' } } },
  })
  if (!item) throw new HttpError(404, 'Věc nenalezena')
  return item
}

async function checkOwner(owner: unknown) {
  if (owner === undefined || owner === null) return
  if (typeof owner !== 'string' || !(await activeNames()).includes(owner)) {
    throw new HttpError(400, 'Neznámý člověk')
  }
}

export async function createItem(actor: Actor, data: { title?: unknown; phase?: unknown; owner?: unknown }) {
  const title = String(data.title ?? '').trim()
  const phase = data.phase ?? 'NAPAD'
  if (!title) throw new HttpError(400, 'Chybí název')
  if (!isPhase(phase)) throw new HttpError(400, 'Neplatná fáze')
  await checkOwner(data.owner)
  const owner = (data.owner as string | null | undefined) ?? null
  return prisma.item.create({
    data: {
      title,
      phase,
      owner,
      createdBy: actor.name,
      entries: {
        create: [
          { author: actor.name, via: actor.via, kind: 'CREATED', text: phase },
          ...(owner ? [{ author: actor.name, via: actor.via, kind: 'OWNER', text: owner }] : []),
        ],
      },
    },
  })
}

export async function updateItem(
  actor: Actor,
  id: number,
  data: { title?: unknown; phase?: unknown; owner?: unknown },
) {
  const item = await prisma.item.findUnique({ where: { id } })
  if (!item) throw new HttpError(404, 'Věc nenalezena')
  const { title, phase, owner } = data
  if (phase !== undefined && !isPhase(phase)) throw new HttpError(400, 'Neplatná fáze')
  await checkOwner(owner)

  const newTitle = typeof title === 'string' && title.trim() ? title.trim() : item.title
  const phaseChanged = phase !== undefined && phase !== item.phase
  const ownerChanged = owner !== undefined && owner !== item.owner

  // Phase and owner changes are written into the deník as system rows.
  const by = { author: actor.name, via: actor.via }
  const log = [
    ...(phaseChanged ? [{ ...by, kind: 'PHASE', text: phase as Phase }] : []),
    ...(ownerChanged ? [{ ...by, kind: 'OWNER', text: (owner as string | null) ?? '' }] : []),
  ]

  return prisma.item.update({
    where: { id: item.id },
    data: {
      title: newTitle,
      ...(phaseChanged && { phase: phase as Phase }),
      ...(ownerChanged && { owner: owner as string | null }),
      ...(log.length && { lastActivityAt: new Date(), entries: { create: log } }),
    },
  })
}

export async function deleteItem(id: number) {
  await prisma.item.delete({ where: { id } }).catch(() => null)
}

// The feed, newest first. `before` (an entry id) pages further back; `since` limits by date.
export async function feed(opts: { before?: number | null; since?: Date; limit?: number } = {}) {
  const limit = opts.limit ?? FEED_PAGE
  const entries = await prisma.entry.findMany({
    where: {
      ...(opts.before && { id: { lt: opts.before } }),
      ...(opts.since && { createdAt: { gte: opts.since } }),
    },
    orderBy: { id: 'desc' },
    take: limit,
    include: { item: itemSummary },
  })
  return { entries, hasMore: entries.length === limit }
}

export async function addEntry(actor: Actor, data: { text?: unknown; itemId?: number | null }) {
  const text = String(data.text ?? '').trim()
  const itemId = data.itemId ?? null
  if (!text) throw new HttpError(400, 'Prázdný záznam')
  if (text.length > 5000) throw new HttpError(400, 'Záznam je příliš dlouhý')

  return prisma.$transaction(async (tx) => {
    if (itemId) {
      const item = await tx.item.findUnique({ where: { id: itemId } })
      if (!item) throw new HttpError(404, 'Věc nenalezena')
      await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: new Date() } })
    }
    return tx.entry.create({
      data: { text, itemId, author: actor.name, via: actor.via },
      include: { item: itemSummary },
    })
  })
}

// Attach a loose note to a věc (or detach it). Anyone may do this: tidying is the point.
export async function assignEntry(id: number, itemId: number | null) {
  const entry = await prisma.entry.findUnique({ where: { id } })
  if (!entry || entry.kind !== 'NOTE') throw new HttpError(404, 'Nenalezeno')

  return prisma.$transaction(async (tx) => {
    if (itemId) {
      const item = await tx.item.findUnique({ where: { id: itemId } })
      if (!item) throw new HttpError(404, 'Věc nenalezena')
      if (entry.createdAt > item.lastActivityAt) {
        await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: entry.createdAt } })
      }
    }
    return tx.entry.update({ where: { id: entry.id }, data: { itemId }, include: { item: itemSummary } })
  })
}

export async function deleteEntry(actor: Actor, id: number) {
  const entry = await prisma.entry.findUnique({ where: { id } })
  if (!entry || entry.kind !== 'NOTE') throw new HttpError(404, 'Nenalezeno')
  if (entry.author !== actor.name) throw new HttpError(403, 'Smazat můžete jen svůj záznam')
  await prisma.entry.delete({ where: { id: entry.id } })
}

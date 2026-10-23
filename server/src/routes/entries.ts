import { Router } from 'express'
import { prisma, requireUser, parseId } from '../lib'

const router = Router()
router.use(requireUser)

const PAGE = 50
const itemSummary = { select: { id: true, title: true, phase: true } }

// The feed, newest first. ?before=<entryId> pages further back.
router.get('/', async (req, res) => {
  const before = parseId(String(req.query.before ?? ''))
  const entries = await prisma.entry.findMany({
    where: before ? { id: { lt: before } } : undefined,
    orderBy: { id: 'desc' },
    take: PAGE,
    include: { item: itemSummary },
  })
  res.json({ entries, hasMore: entries.length === PAGE })
})

router.post('/', async (req, res) => {
  const text = String(req.body?.text ?? '').trim()
  const itemId = req.body?.itemId ? parseId(String(req.body.itemId)) : null
  if (!text) return res.status(400).json({ error: 'Prázdný záznam' })
  if (text.length > 5000) return res.status(400).json({ error: 'Záznam je příliš dlouhý' })

  const entry = await prisma.$transaction(async (tx) => {
    if (itemId) {
      await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: new Date() } })
    }
    return tx.entry.create({
      data: { text, itemId, author: req.userName },
      include: { item: itemSummary },
    })
  })
  res.status(201).json(entry)
})

// Attach a loose note to a věc (or detach it). Anyone may do this: tidying is the point.
router.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  const entry = id && (await prisma.entry.findUnique({ where: { id } }))
  if (!entry || entry.kind !== 'NOTE') return res.status(404).json({ error: 'Nenalezeno' })
  const itemId = req.body?.itemId ? parseId(String(req.body.itemId)) : null

  const updated = await prisma.$transaction(async (tx) => {
    if (itemId) {
      const item = await tx.item.findUnique({ where: { id: itemId } })
      if (item && entry.createdAt > item.lastActivityAt) {
        await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: entry.createdAt } })
      }
    }
    return tx.entry.update({ where: { id: entry.id }, data: { itemId }, include: { item: itemSummary } })
  })
  res.json(updated)
})

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  const entry = id && (await prisma.entry.findUnique({ where: { id } }))
  if (!entry || entry.kind !== 'NOTE') return res.status(404).json({ error: 'Nenalezeno' })
  if (entry.author !== req.userName) {
    return res.status(403).json({ error: 'Smazat můžete jen svůj záznam' })
  }
  await prisma.entry.delete({ where: { id: entry.id } })
  res.json({ ok: true })
})

export default router

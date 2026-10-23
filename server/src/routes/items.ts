import { Router } from 'express'
import { prisma, requireUser, isPhase, parseId, USERS } from '../lib'

const router = Router()
router.use(requireUser)

router.get('/', async (_req, res) => {
  const items = await prisma.item.findMany({
    orderBy: { lastActivityAt: 'desc' },
    include: { _count: { select: { entries: { where: { kind: 'NOTE' } } } } },
  })
  res.json(items.map(({ _count, ...i }) => ({ ...i, noteCount: _count.entries })))
})

router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(404).json({ error: 'Nenalezeno' })
  const item = await prisma.item.findUnique({
    where: { id },
    include: { entries: { orderBy: { createdAt: 'desc' } } },
  })
  if (!item) return res.status(404).json({ error: 'Nenalezeno' })
  res.json(item)
})

router.post('/', async (req, res) => {
  const title = String(req.body?.title ?? '').trim()
  const phase = req.body?.phase ?? 'NAPAD'
  if (!title) return res.status(400).json({ error: 'Chybí název' })
  if (!isPhase(phase)) return res.status(400).json({ error: 'Neplatná fáze' })
  const item = await prisma.item.create({
    data: {
      title,
      phase,
      createdBy: req.userName,
      entries: { create: { author: req.userName, kind: 'CREATED', text: phase } },
    },
  })
  res.status(201).json(item)
})

router.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  const item = id && (await prisma.item.findUnique({ where: { id } }))
  if (!item) return res.status(404).json({ error: 'Nenalezeno' })

  const { title, phase, owner } = req.body ?? {}
  if (phase !== undefined && !isPhase(phase)) {
    return res.status(400).json({ error: 'Neplatná fáze' })
  }
  if (owner !== undefined && owner !== null && !USERS.includes(owner)) {
    return res.status(400).json({ error: 'Neznámý člověk' })
  }
  const newTitle = typeof title === 'string' && title.trim() ? title.trim() : item.title
  const phaseChanged = phase !== undefined && phase !== item.phase
  const ownerChanged = owner !== undefined && owner !== item.owner

  // Phase and owner changes are written into the deník as system rows.
  const log = [
    ...(phaseChanged ? [{ author: req.userName, kind: 'PHASE', text: phase }] : []),
    ...(ownerChanged ? [{ author: req.userName, kind: 'OWNER', text: owner ?? '' }] : []),
  ]

  const updated = await prisma.item.update({
    where: { id: item.id },
    data: {
      title: newTitle,
      ...(phaseChanged && { phase }),
      ...(ownerChanged && { owner }),
      ...(log.length && { lastActivityAt: new Date(), entries: { create: log } }),
    },
  })
  res.json(updated)
})

router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(404).json({ error: 'Nenalezeno' })
  await prisma.item.delete({ where: { id } }).catch(() => null)
  res.json({ ok: true })
})

export default router

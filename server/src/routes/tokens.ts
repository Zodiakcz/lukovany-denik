import { Router, Request } from 'express'
import { prisma, HttpError, parseId } from '../lib'
import { createApiToken, requireSessionUser } from '../auth'

// Each person manages only their own AI tokens, and only from the app.
const router = Router()
router.use(requireSessionUser)

const MAX_ACTIVE = 10

export function publicUrl(req: Request) {
  return (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')
}

router.get('/', async (req, res) => {
  const tokens = await prisma.apiToken.findMany({
    where: { userId: req.user!.id, revokedAt: null },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, prefix: true, createdAt: true, lastUsedAt: true },
  })
  res.json(tokens)
})

router.post('/', async (req, res) => {
  const name = String(req.body?.name ?? '').trim().slice(0, 60)
  if (!name) throw new HttpError(400, 'Pojmenujte, kde token použijete, např. Claude v mobilu')
  const active = await prisma.apiToken.count({ where: { userId: req.user!.id, revokedAt: null } })
  if (active >= MAX_ACTIVE) throw new HttpError(400, 'Máte už 10 aktivních propojení, nějaké nejdřív zrušte')

  const { id, token } = await createApiToken(req.user!.id, name)
  const base = publicUrl(req)
  res.status(201).json({ id, token, mcpUrl: `${base}/mcp/${token}`, apiUrl: `${base}/api` })
})

router.delete('/:id', async (req, res) => {
  const id = parseId(String(req.params.id))
  if (!id) throw new HttpError(404, 'Nenalezeno')
  await prisma.apiToken.updateMany({
    where: { id, userId: req.user!.id, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  res.json({ ok: true })
})

export default router

import { Router } from 'express'
import { prisma, HttpError, activeNames, parseId } from '../lib'
import { hashPassword, requireAdmin, requireUser, tempPassword } from '../auth'

const router = Router()

// Everyone signed in: the names for the "Má na starosti" picker.
router.get('/names', requireUser, async (_req, res) => {
  res.json(await activeNames())
})

router.use(requireAdmin)

const publicFields = {
  id: true,
  name: true,
  email: true,
  isAdmin: true,
  active: true,
  mustChangePassword: true,
  lastLoginAt: true,
  _count: { select: { sessions: true } },
} as const

router.get('/', async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }], select: publicFields })
  res.json(users.map(({ _count, ...u }) => ({ ...u, devices: _count.sessions })))
})

// Returns the temporary password once; it is never stored in plain text.
router.post('/', async (req, res) => {
  const name = String(req.body?.name ?? '').trim()
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!name) throw new HttpError(400, 'Chybí jméno')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Neplatný e-mail')
  const clash = await prisma.user.findFirst({ where: { OR: [{ name }, { email }] } })
  if (clash) throw new HttpError(400, clash.email === email ? 'Tento e-mail už tu je' : 'Tohle jméno už tu je')

  const password = tempPassword()
  const user = await prisma.user.create({
    data: { name, email, isAdmin: !!req.body?.isAdmin, passwordHash: await hashPassword(password) },
  })
  res.status(201).json({ id: user.id, password })
})

router.post('/:id/reset', async (req, res) => {
  const id = parseId(String(req.params.id))
  const user = id && (await prisma.user.findUnique({ where: { id } }))
  if (!user) throw new HttpError(404, 'Nenalezeno')
  const password = tempPassword()
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true },
    }),
    // A reset means the old password may be out there: end every session and AI token.
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.apiToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ])
  res.json({ password })
})

router.patch('/:id', async (req, res) => {
  const id = parseId(String(req.params.id))
  const user = id && (await prisma.user.findUnique({ where: { id } }))
  if (!user) throw new HttpError(404, 'Nenalezeno')
  const { active, isAdmin } = req.body ?? {}
  if (user.id === req.user!.id && (active === false || isAdmin === false)) {
    throw new HttpError(400, 'Sami sebe vypnout nebo odebrat správce nemůžete')
  }
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        ...(typeof active === 'boolean' && { active }),
        ...(typeof isAdmin === 'boolean' && { isAdmin }),
      },
    }),
    // A deactivated person is signed out everywhere at once.
    ...(active === false ? [prisma.session.deleteMany({ where: { userId: user.id } })] : []),
  ])
  res.json({ ok: true })
})

router.post('/:id/logout-all', async (req, res) => {
  const id = parseId(String(req.params.id))
  if (!id) throw new HttpError(404, 'Nenalezeno')
  await prisma.session.deleteMany({ where: { userId: id } })
  res.json({ ok: true })
})

export default router

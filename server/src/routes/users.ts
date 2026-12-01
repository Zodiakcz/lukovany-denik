import { Router } from 'express'
import { prisma, HttpError, activeNames, parseId } from '../lib'
import crypto from 'crypto'
import { hashPassword, inviteCode, requireAdmin, requireUser, tempPassword } from '../auth'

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

router.get('/invite', async (_req, res) => {
  res.json({ code: await inviteCode() })
})

// A new code: the old link stops working (say it leaked outside the group).
router.post('/invite', async (_req, res) => {
  res.json({ code: await inviteCode(true) })
})

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Paste a list, one person per line: "Jméno Příjmení, email" (comma, tab or just a space before
// the e-mail). They then register through the link; the password set here is never shown.
router.post('/bulk', async (req, res) => {
  const lines = String(req.body?.text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const added: string[] = []
  const skipped: { line: string; reason: string }[] = []
  for (const line of lines) {
    const m = line.match(/^(.*?)[\s,;]+<?([^\s<>,;]+@[^\s<>,;]+)>?$/)
    const name = m?.[1].replace(/[,;\s]+$/, '').trim()
    const email = m?.[2].toLowerCase()
    if (!m || !name || !email || !EMAIL_RE.test(email)) {
      skipped.push({ line, reason: 'nečitelný řádek' })
      continue
    }
    const clash = await prisma.user.findFirst({ where: { OR: [{ name }, { email }] } })
    if (clash) {
      skipped.push({ line, reason: clash.email === email ? 'e-mail už tu je' : 'jméno už tu je' })
      continue
    }
    await prisma.user.create({
      data: { name, email, passwordHash: await hashPassword(crypto.randomBytes(24).toString('base64url')) },
    })
    added.push(name)
  }
  res.json({ added, skipped })
})

// Returns the temporary password once; it is never stored in plain text.
router.post('/', async (req, res) => {
  const name = String(req.body?.name ?? '').trim()
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!name) throw new HttpError(400, 'Chybí jméno')
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Neplatný e-mail')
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

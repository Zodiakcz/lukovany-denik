import { Router } from 'express'
import { prisma, HttpError } from '../lib'
import {
  createSession,
  destroySession,
  hashPassword,
  requireSession,
  validatePassword,
  verifyPassword,
} from '../auth'

const router = Router()

router.post('/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  const user = email ? await prisma.user.findUnique({ where: { email } }) : null
  // Same answer for an unknown email and a wrong password.
  if (!user || !user.active || !(await verifyPassword(user.passwordHash, password))) {
    throw new HttpError(401, 'Špatný e-mail nebo heslo')
  }
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
  await createSession(req, res, user.id)
  res.json({ ok: true })
})

router.post('/logout', async (req, res) => {
  await destroySession(req, res)
  res.json({ ok: true })
})

router.get('/me', requireSession, (req, res) => {
  res.json(req.user)
})

// Also the way out of a temporary password: the current one is the one the admin handed over.
router.post('/password', requireSession, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {}
  validatePassword(newPassword)
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } })
  if (!(await verifyPassword(user.passwordHash, String(currentPassword ?? '')))) {
    throw new HttpError(400, 'Současné heslo nesedí')
  }
  if (newPassword === currentPassword) throw new HttpError(400, 'Nové heslo musí být jiné než současné')
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), mustChangePassword: false },
  })
  res.json({ ok: true })
})

export default router

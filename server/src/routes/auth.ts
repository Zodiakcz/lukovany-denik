import { Router } from 'express'
import crypto from 'crypto'
import { USERS, COOKIE, requireUser } from '../lib'

const router = Router()
const PASSWORD = process.env.APP_PASSWORD || 'lukovany'

function samePassword(a: string, b: string) {
  const ha = crypto.createHash('sha256').update(a).digest()
  const hb = crypto.createHash('sha256').update(b).digest()
  return crypto.timingSafeEqual(ha, hb)
}

router.get('/users', (_req, res) => {
  res.json(USERS)
})

router.post('/login', (req, res) => {
  const { userName, password } = req.body ?? {}
  if (!USERS.includes(userName) || typeof password !== 'string') {
    return res.status(400).json({ error: 'Vyberte své jméno' })
  }
  if (!samePassword(password, PASSWORD)) {
    return res.status(401).json({ error: 'Špatné heslo' })
  }
  res.cookie(COOKIE, userName, {
    signed: true,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 365 * 24 * 60 * 60 * 1000,
    secure: process.env.NODE_ENV === 'production',
  })
  res.json({ userName })
})

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' })
  res.json({ ok: true })
})

router.get('/me', requireUser, (req, res) => {
  res.json({ userName: req.userName })
})

export default router

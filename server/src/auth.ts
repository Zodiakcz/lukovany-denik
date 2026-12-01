import crypto from 'crypto'
import { promisify } from 'util'
import { Request, Response, NextFunction } from 'express'
import { prisma, HttpError } from './lib'
import type { Actor } from './service'

export const COOKIE = 'denik_session'
const SESSION_DAYS = 365
const MIN_PASSWORD = 8

export interface AuthUser {
  id: number
  name: string
  email: string
  isAdmin: boolean
  mustChangePassword: boolean
  // How this request signed in: the app (session cookie) or an AI assistant (personal token).
  via: 'session' | 'token'
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
      userName: string
    }
  }
}

// ─── Passwords ─────────────────────────────────────────────────────────

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16)
  const key = await scrypt(pw, salt, 64)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(stored: string, pw: string) {
  const [scheme, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !key) return false
  const expected = Buffer.from(key, 'base64')
  const actual = await scrypt(pw, Buffer.from(salt, 'base64'), expected.length)
  return crypto.timingSafeEqual(expected, actual)
}

export function validatePassword(pw: unknown): asserts pw is string {
  if (typeof pw !== 'string' || [...pw].length < MIN_PASSWORD) {
    throw new HttpError(400, `Heslo musí mít alespoň ${MIN_PASSWORD} znaků`)
  }
}

// Readable temporary password for the admin to dictate or text: "toka-4829-mire".
export function tempPassword() {
  const c = 'bcdfghjkmnprstvz'
  const v = 'aeiou'
  const pick = (s: string) => s[crypto.randomInt(s.length)]
  const word = () => pick(c) + pick(v) + pick(c) + pick(v)
  return `${word()}-${crypto.randomInt(1000, 10000)}-${word()}`
}

// ─── Sessions ──────────────────────────────────────────────────────────

const sha256 = (t: string) => crypto.createHash('sha256').update(t).digest('hex')

export async function createSession(req: Request, res: Response, userId: number) {
  const token = crypto.randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await prisma.session.create({
    data: { id: sha256(token), userId, expiresAt, userAgent: (req.get('user-agent') ?? '').slice(0, 200) },
  })
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: expiresAt,
    path: '/',
  })
}

export async function destroySession(req: Request, res: Response) {
  const token = req.cookies?.[COOKIE]
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } })
  res.clearCookie(COOKIE, { path: '/' })
}

// ─── Personal AI tokens ────────────────────────────────────────────────

export const TOKEN_PREFIX = 'dl_'
const TOKEN_RE = /^dl_[A-Za-z0-9_-]{20,}$/

// The plaintext is returned once and never stored.
export async function createApiToken(userId: number, name: string) {
  const token = TOKEN_PREFIX + crypto.randomBytes(32).toString('base64url')
  const row = await prisma.apiToken.create({
    data: { userId, name, tokenHash: sha256(token), prefix: token.slice(0, 8) },
  })
  return { id: row.id, token }
}

export async function userFromToken(token: string): Promise<AuthUser | undefined> {
  if (!TOKEN_RE.test(token)) return undefined
  const t = await prisma.apiToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } })
  if (!t || t.revokedAt || !t.user.active) return undefined
  // lastUsedAt at most once a minute, so a chatty assistant does not write on every call.
  if (!t.lastUsedAt || Date.now() - t.lastUsedAt.getTime() > 60_000) {
    await prisma.apiToken.update({ where: { id: t.id }, data: { lastUsedAt: new Date() } })
  }
  const { id, name, email, isAdmin } = t.user
  return { id, name, email, isAdmin, mustChangePassword: false, via: 'token' }
}

// Fills req.user from a Bearer token or the session cookie. Never rejects; the require* guards do that.
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  const header = req.get('authorization')
  if (header) {
    // A request with an Authorization header never falls back to the cookie.
    const m = header.match(/^Bearer\s+(\S+)$/)
    req.user = m ? await userFromToken(m[1]) : undefined
  } else {
    const token = req.cookies?.[COOKIE]
    if (token) {
      const s = await prisma.session.findUnique({ where: { id: sha256(token) }, include: { user: true } })
      if (s && s.expiresAt > new Date() && s.user.active) {
        const { id, name, email, isAdmin, mustChangePassword } = s.user
        req.user = { id, name, email, isAdmin, mustChangePassword, via: 'session' }
      }
    }
  }
  if (req.user) req.userName = req.user.name
  next()
}

export const actorOf = (req: Request): Actor => ({ name: req.user!.name, via: req.user!.via === 'token' ? 'AI' : 'WEB' })

// Signed in, but possibly still on a temporary password. Only the account routes use this.
export function requireSession(req: Request, _res: Response, next: NextFunction) {
  if (!req.user || req.user.via !== 'session') throw new HttpError(401, 'Nejste přihlášeni')
  next()
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, 'Nejste přihlášeni')
  if (req.user.mustChangePassword) throw new HttpError(403, 'Nejdřív si nastavte vlastní heslo', 'MUST_CHANGE')
  next()
}

// Managing people and tokens needs a person in the app, never a token.
export function requireSessionUser(req: Request, res: Response, next: NextFunction) {
  requireUser(req, res, () => {
    if (req.user!.via !== 'session') throw new HttpError(403, 'Tohle jde jen v aplikaci, ne přes AI')
    next()
  })
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  requireSessionUser(req, res, () => {
    if (!req.user!.isAdmin) throw new HttpError(403, 'Jen pro správce')
    next()
  })
}

// Every *.lankapp.cloud app is the same site to the browser, so SameSite=Lax alone would let a
// page on another subdomain post here with our cookie. Writes must come from our own pages.
export function sameOriginWrites(req: Request, _res: Response, next: NextFunction) {
  const safe = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS'
  const site = req.get('sec-fetch-site')
  if (!safe && site && site !== 'same-origin' && site !== 'none') {
    throw new HttpError(403, 'Požadavek z cizí stránky')
  }
  next()
}

// ─── Registration link ─────────────────────────────────────────────────
// The správce posts /registrace?kod=… in the council's WhatsApp group. With it, a person whose
// e-mail is already on the Lidé list and who has never signed in sets their own password and is in.
// Without the code, knowing someone's (often public) e-mail is not enough to take their account.

export async function inviteCode(renew = false) {
  const existing = await prisma.setting.findUnique({ where: { key: 'inviteCode' } })
  if (existing && !renew) return existing.value
  const value = crypto.randomBytes(9).toString('base64url')
  await prisma.setting.upsert({ where: { key: 'inviteCode' }, update: { value }, create: { key: 'inviteCode', value } })
  return value
}

// The person the link may activate, or a Czech reason why not.
export async function claimableUser(code: unknown, email: unknown) {
  const stored = await prisma.setting.findUnique({ where: { key: 'inviteCode' } })
  const ok =
    stored &&
    typeof code === 'string' &&
    crypto.timingSafeEqual(Buffer.from(sha256(code)), Buffer.from(sha256(stored.value)))
  if (!ok) throw new HttpError(403, 'Odkaz pro registraci už neplatí. Požádejte správce o nový.')
  const addr = String(email ?? '').trim().toLowerCase()
  const user = addr ? await prisma.user.findUnique({ where: { email: addr } }) : null
  if (!user || !user.active) {
    throw new HttpError(404, 'Tenhle e-mail v seznamu zastupitelů není. Zkuste jiný, nebo se ozvěte správci.')
  }
  if (user.lastLoginAt || !user.mustChangePassword) {
    throw new HttpError(409, 'Tenhle účet už je aktivní. Přihlaste se; zapomenuté heslo vám obnoví správce.', 'ACTIVE')
  }
  return user
}

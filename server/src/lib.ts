import { PrismaClient } from '@prisma/client'
import { Request, Response, NextFunction } from 'express'

export const prisma = new PrismaClient()

export const PHASES = ['NAPAD', 'PRIPRAVA', 'REALIZACE', 'HOTOVO'] as const
export type Phase = (typeof PHASES)[number]
export const isPhase = (p: unknown): p is Phase => PHASES.includes(p as Phase)

// Council members, configured per deployment: USERS="Jan Novák,Eva Malá,..."
export const USERS = (process.env.USERS || 'Starosta,Místostarostka,Zastupitel')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean)

export const COOKIE = 'denik_user'

declare global {
  namespace Express {
    interface Request {
      userName: string
    }
  }
}

// The cookie is signed, so a hand-written cookie with a valid name is rejected.
export function requireUser(req: Request, res: Response, next: NextFunction) {
  const name = req.signedCookies?.[COOKIE]
  if (!name || !USERS.includes(name)) {
    return res.status(401).json({ error: 'Nejste přihlášeni' })
  }
  req.userName = name
  next()
}

export function parseId(raw: string): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

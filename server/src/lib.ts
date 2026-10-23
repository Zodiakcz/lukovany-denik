import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()

export const PHASES = ['NAPAD', 'PRIPRAVA', 'REALIZACE', 'HOTOVO'] as const
export type Phase = (typeof PHASES)[number]
export const isPhase = (p: unknown): p is Phase => PHASES.includes(p as Phase)

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

export function parseId(raw: string): number | null {
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : null
}

// Names of people who can be put in charge of a věc.
export async function activeNames() {
  const users = await prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' } })
  return users.map((u) => u.name)
}

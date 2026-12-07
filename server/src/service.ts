// Everything the deník can do, shared by the web API and the AI (MCP) tools.
// `actor` is the person acting; `via` says whether they did it in the app or through their AI.
import crypto from 'crypto'
import { prisma, HttpError, isPhase, activeNames, type Phase } from './lib'
import * as graph from './graph'

export type Via = 'WEB' | 'AI'
export interface Actor {
  name: string
  via: Via
}

const itemSummary = { select: { id: true, title: true, phase: true } }
const FEED_PAGE = 50

export async function listItems() {
  const items = await prisma.item.findMany({
    orderBy: { lastActivityAt: 'desc' },
    include: { _count: { select: { entries: { where: { kind: 'NOTE' } } } } },
  })
  return items.map(({ _count, ...i }) => ({ ...i, noteCount: _count.entries }))
}

export async function getItem(id: number) {
  const item = await prisma.item.findUnique({
    where: { id },
    include: { entries: { orderBy: { createdAt: 'desc' } } },
  })
  if (!item) throw new HttpError(404, 'Věc nenalezena')
  return item
}

async function checkOwner(owner: unknown) {
  if (owner === undefined || owner === null) return
  if (typeof owner !== 'string' || !(await activeNames()).includes(owner)) {
    throw new HttpError(400, 'Neznámý člověk')
  }
}

export async function createItem(actor: Actor, data: { title?: unknown; phase?: unknown; owner?: unknown }) {
  const title = String(data.title ?? '').trim()
  const phase = data.phase ?? 'NAPAD'
  if (!title) throw new HttpError(400, 'Chybí název')
  if (!isPhase(phase)) throw new HttpError(400, 'Neplatná fáze')
  await checkOwner(data.owner)
  const owner = (data.owner as string | null | undefined) ?? null
  return prisma.item.create({
    data: {
      title,
      phase,
      owner,
      createdBy: actor.name,
      entries: {
        create: [
          { author: actor.name, via: actor.via, kind: 'CREATED', text: phase },
          ...(owner ? [{ author: actor.name, via: actor.via, kind: 'OWNER', text: owner }] : []),
        ],
      },
    },
  })
}

export async function updateItem(
  actor: Actor,
  id: number,
  data: { title?: unknown; phase?: unknown; owner?: unknown },
) {
  const item = await prisma.item.findUnique({ where: { id } })
  if (!item) throw new HttpError(404, 'Věc nenalezena')
  const { title, phase, owner } = data
  if (phase !== undefined && !isPhase(phase)) throw new HttpError(400, 'Neplatná fáze')
  await checkOwner(owner)

  const newTitle = typeof title === 'string' && title.trim() ? title.trim() : item.title
  const phaseChanged = phase !== undefined && phase !== item.phase
  const ownerChanged = owner !== undefined && owner !== item.owner

  // Phase and owner changes are written into the deník as system rows.
  const by = { author: actor.name, via: actor.via }
  const log = [
    ...(phaseChanged ? [{ ...by, kind: 'PHASE', text: phase as Phase }] : []),
    ...(ownerChanged ? [{ ...by, kind: 'OWNER', text: (owner as string | null) ?? '' }] : []),
  ]

  return prisma.item.update({
    where: { id: item.id },
    data: {
      title: newTitle,
      ...(phaseChanged && { phase: phase as Phase }),
      ...(ownerChanged && { owner: owner as string | null }),
      ...(log.length && { lastActivityAt: new Date(), entries: { create: log } }),
    },
  })
}

export async function deleteItem(id: number) {
  await prisma.item.delete({ where: { id } }).catch(() => null)
}

// The feed, newest first. `before` (an entry id) pages further back; `since` limits by date.
export async function feed(opts: { before?: number | null; since?: Date; limit?: number } = {}) {
  const limit = opts.limit ?? FEED_PAGE
  const entries = await prisma.entry.findMany({
    where: {
      ...(opts.before && { id: { lt: opts.before } }),
      ...(opts.since && { createdAt: { gte: opts.since } }),
    },
    orderBy: { id: 'desc' },
    take: limit,
    include: { item: itemSummary },
  })
  return { entries, hasMore: entries.length === limit }
}

export async function addEntry(actor: Actor, data: { text?: unknown; itemId?: number | null }) {
  const text = String(data.text ?? '').trim()
  const itemId = data.itemId ?? null
  if (!text) throw new HttpError(400, 'Prázdný záznam')
  if (text.length > 5000) throw new HttpError(400, 'Záznam je příliš dlouhý')

  return prisma.$transaction(async (tx) => {
    if (itemId) {
      const item = await tx.item.findUnique({ where: { id: itemId } })
      if (!item) throw new HttpError(404, 'Věc nenalezena')
      await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: new Date() } })
    }
    return tx.entry.create({
      data: { text, itemId, author: actor.name, via: actor.via },
      include: { item: itemSummary },
    })
  })
}

// Attach a loose note to a věc (or detach it). Anyone may do this: tidying is the point.
export async function assignEntry(id: number, itemId: number | null) {
  const entry = await prisma.entry.findUnique({ where: { id } })
  if (!entry || entry.kind !== 'NOTE') throw new HttpError(404, 'Nenalezeno')

  return prisma.$transaction(async (tx) => {
    if (itemId) {
      const item = await tx.item.findUnique({ where: { id: itemId } })
      if (!item) throw new HttpError(404, 'Věc nenalezena')
      if (entry.createdAt > item.lastActivityAt) {
        await tx.item.update({ where: { id: itemId }, data: { lastActivityAt: entry.createdAt } })
      }
    }
    return tx.entry.update({ where: { id: entry.id }, data: { itemId }, include: { item: itemSummary } })
  })
}

export async function deleteEntry(actor: Actor, id: number) {
  const entry = await prisma.entry.findUnique({ where: { id } })
  if (!entry || entry.kind !== 'NOTE') throw new HttpError(404, 'Nenalezeno')
  if (entry.author !== actor.name) throw new HttpError(403, 'Smazat můžete jen svůj záznam')
  await prisma.entry.delete({ where: { id: entry.id } })
}

// ─── Kdy se sejdeme (termínové hlasování) ──────────────────────────────

export const POLL_TIME = '17:00–19:00'
// Within that window people vote on hour-long slots: "YYYY-MM-DDT17" is 17:00–18:00.
// Polls made before slots existed hold plain days, which stand for the whole 17:00–19:00.
export const POLL_HOURS = [17, 18]
// Polls look ahead as far as the council likes; a year is only a guard against typos.
const POLL_MAX_DAYS = 366
const SLOT_RE = new RegExp(`^\\d{4}-\\d{2}-\\d{2}T(${POLL_HOURS.join('|')})$`)

// Today in Lukovany as YYYY-MM-DD, whatever the server's own time zone.
export const pragueToday = (offsetDays = 0) =>
  new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Prague' })

const splitDates = (s: string) => (s ? s.split(',') : [])

// "středa 3. 12. v 18:00" for a slot; an old whole-evening day starts at 17:00.
export function slotText(slot: string) {
  return `${czechDate(slot)} v ${slot.length > 10 ? slot.slice(11) : '17'}:00`
}

export function czechDate(date: string) {
  return new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  })
}

const votes = (n: number) => `${n} ${n === 1 ? 'hlas' : n >= 2 && n <= 4 ? 'hlasy' : 'hlasů'}`

const sha256 = (t: string) => crypto.createHash('sha256').update(t).digest('hex')

export async function listPolls() {
  const polls = await prisma.poll.findMany({
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: { votes: { select: { name: true } } },
  })
  return polls.map(({ votes, dates, id: _id, ...p }) => ({ ...p, dates: splitDates(dates), voters: votes.map((v) => v.name) }))
}

export async function createPoll(actor: Actor, data: { title?: unknown; dates?: unknown }) {
  const title = String(data.title ?? '').trim() || 'Schůzka zastupitelů'
  if (title.length > 120) throw new HttpError(400, 'Název je příliš dlouhý')
  if (!Array.isArray(data.dates) || !data.dates.length) throw new HttpError(400, 'Vyberte aspoň jeden čas')
  // A day of slack each way, so a phone a few minutes off around midnight is not refused.
  const first = pragueToday(0)
  const last = pragueToday(POLL_MAX_DAYS)
  const dates = [...new Set(data.dates as unknown[])].map(String).sort()
  if (dates.some((d) => !SLOT_RE.test(d) || d.slice(0, 10) < first || d.slice(0, 10) > last)) {
    throw new HttpError(400, 'Dny musí být od dneška nejdéle za rok')
  }
  return prisma.poll.create({
    data: { slug: crypto.randomBytes(9).toString('base64url'), title, dates: dates.join(','), createdBy: actor.name },
  })
}

async function pollBySlug(slug: string) {
  const poll = await prisma.poll.findUnique({ where: { slug }, include: { votes: { orderBy: { createdAt: 'asc' } } } })
  if (!poll) throw new HttpError(404, 'Hlasování nenalezeno, možná bylo smazáno')
  return poll
}

// What anyone with the link sees. `viewer` is the signed-in person, if any.
export async function getPoll(slug: string, viewer?: string) {
  const p = await pollBySlug(slug)
  return {
    slug: p.slug,
    title: p.title,
    time: POLL_TIME,
    dates: splitDates(p.dates),
    createdBy: p.createdBy,
    createdAt: p.createdAt,
    chosenDate: p.chosenDate,
    votes: p.votes.map((v) => ({ name: v.name, dates: splitDates(v.dates), updatedAt: v.updatedAt })),
    viewer: viewer ?? null,
    // Only the organizer may send it (checked on sending); everyone sees that it went out.
    invite: {
      available: graph.invitesEnabled,
      from: graph.inviteMailbox,
      to: graph.inviteTo,
      sentAt: p.inviteSentAt,
      sentBy: p.inviteSentBy,
      online: p.inviteOnline,
      location: p.inviteLocation,
      minutes: p.inviteMinutes,
      // The Teams link is for the council, not for whoever the voting link reaches.
      joinUrl: viewer ? p.inviteJoinUrl : null,
    },
  }
}

// A vote is changed by whoever holds its key (same browser), or by the signed-in person of that name.
export async function vote(slug: string, data: { name?: unknown; dates?: unknown; key?: unknown }, viewer?: string) {
  const poll = await pollBySlug(slug)
  if (poll.chosenDate) throw new HttpError(409, 'Termín už je vybraný, hlasování skončilo')
  const name = String(data.name ?? '').trim().replace(/\s+/g, ' ')
  if (!name) throw new HttpError(400, 'Napište své jméno')
  if (name.length > 60) throw new HttpError(400, 'Jméno je příliš dlouhé')
  const offered = splitDates(poll.dates)
  if (!Array.isArray(data.dates) || data.dates.some((d) => !offered.includes(String(d)))) {
    throw new HttpError(400, 'Neplatné časy')
  }
  const dates = offered.filter((d) => (data.dates as unknown[]).map(String).includes(d)).join(',')
  const key = typeof data.key === 'string' && data.key.length >= 20 ? data.key : null

  const mine = key ? poll.votes.find((v) => v.keyHash === sha256(key)) : undefined
  const sameName = poll.votes.find((v) => v.name.toLocaleLowerCase('cs') === name.toLocaleLowerCase('cs'))
  if (sameName && sameName !== mine && viewer !== sameName.name) {
    throw new HttpError(409, `${sameName.name} už hlasoval(a) z jiného zařízení. Hlasujte z něj, nebo napište jiné jméno.`)
  }
  const target = mine ?? sameName
  if (target && sameName && target !== sameName) {
    // Renaming onto someone else's row would merge two people.
    throw new HttpError(409, `Jméno ${sameName.name} už v hlasování je`)
  }

  const newKey = crypto.randomBytes(24).toString('base64url')
  if (target) {
    await prisma.pollVote.update({
      where: { id: target.id },
      data: { name, dates, ...(target === mine ? {} : { keyHash: sha256(newKey) }) },
    })
  } else {
    await prisma.pollVote.create({ data: { pollId: poll.id, name, dates, keyHash: sha256(newKey) } })
  }
  return { key: target === mine && key ? key : newKey, poll: await getPoll(slug, viewer) }
}

// Picking the termín ends the voting and writes it into the deník; null reopens it.
export async function choosePollDate(actor: Actor, slug: string, date: unknown) {
  const poll = await pollBySlug(slug)
  if (date !== null && !(typeof date === 'string' && splitDates(poll.dates).includes(date))) {
    throw new HttpError(400, 'Ten čas v hlasování není')
  }
  const chosen = date as string | null
  // A sent invitation is for the old termín: call it off, the organizer sends a new one.
  const dropInvite = !!poll.inviteEventId && chosen !== poll.chosenDate
  if (dropInvite) await graph.cancelEvent(poll.inviteEventId!, 'Termín schůzky se mění.')
  await prisma.$transaction([
    prisma.poll.update({
      where: { id: poll.id },
      data: { chosenDate: chosen, ...(dropInvite ? NO_INVITE : {}) },
    }),
    ...(chosen
      ? [
          prisma.entry.create({
            data: {
              author: actor.name,
              via: actor.via,
              text: `${poll.title}: termín je ${slotText(chosen)}, vybraný podle hlasování (${votes(poll.votes.length)}).`,
            },
          }),
        ]
      : []),
  ])
  return getPoll(slug, actor.name)
}

const NO_INVITE = {
  inviteEventId: null,
  inviteOnline: false,
  inviteLocation: null,
  inviteMinutes: null,
  inviteJoinUrl: null,
  inviteSentBy: null,
  inviteSentAt: null,
}

export const INVITE_MINUTES = [60, 90, 120, 180]
const escHtml = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

// The organizer sends (or, after changes, re-sends) a calendar invitation for the chosen termín
// from INVITE_MAILBOX to INVITE_TO: in person only, or in person with a Teams link for whoever
// joins remotely.
export async function sendPollInvite(
  actor: Actor,
  slug: string,
  data: { online?: unknown; location?: unknown; minutes?: unknown },
  pollUrl: string,
) {
  const poll = await pollBySlug(slug)
  if (!poll.chosenDate) throw new HttpError(409, 'Nejdřív vyberte termín')
  if (poll.createdBy !== actor.name) throw new HttpError(403, `Pozvánku posílá ${poll.createdBy}, kdo hlasování založil(a)`)
  if (poll.chosenDate.slice(0, 10) < pragueToday()) throw new HttpError(409, 'Termín už proběhl')

  const online = data.online === true
  const location = String(data.location ?? '').trim()
  if (!location) throw new HttpError(400, 'Napište, kde se sejdete')
  if (location.length > 120) throw new HttpError(400, 'Místo je příliš dlouhé')
  const minutes = Number(data.minutes)
  if (!INVITE_MINUTES.includes(minutes)) throw new HttpError(400, 'Neplatná délka schůzky')

  const day = poll.chosenDate.slice(0, 10)
  const startMin = (poll.chosenDate.length > 10 ? Number(poll.chosenDate.slice(11)) : 17) * 60
  const invite: graph.Invite = {
    subject: poll.title,
    start: `${day}T${hhmm(startMin)}:00`,
    end: `${day}T${hhmm(startMin + minutes)}:00`,
    location,
    online,
    html: [
      `<p>${escHtml(poll.title)}: ${escHtml(slotText(poll.chosenDate))}, ${escHtml(location)}.</p>`,
      online ? '<p>Kdo nemůže přijít osobně, připojí se přes Teams odkazem níže.</p>' : '',
      `<p>Termín vybraný podle hlasování v Deníku obce Lukovany: <a href="${escHtml(pollUrl)}">${escHtml(pollUrl)}</a></p>`,
      `<p>Posílá ${escHtml(actor.name)}.</p>`,
    ].join(''),
  }

  const resend = !!poll.inviteEventId
  let ev: { id: string; joinUrl: string | null } | null = null
  if (poll.inviteEventId) {
    if (poll.inviteOnline && !online) {
      // Teams cannot be taken off an event: call the old one off and send a fresh one.
      await graph.cancelEvent(poll.inviteEventId, 'Schůzka bude jen osobně, přijde nová pozvánka.')
    } else {
      ev = await graph.updateEvent(poll.inviteEventId, invite).catch((e) => {
        if (e instanceof HttpError && e.code === 'EVENT_GONE') return null
        throw e
      })
    }
  }
  ev ??= await graph.createEvent(invite)

  await prisma.$transaction([
    prisma.poll.update({
      where: { id: poll.id },
      data: {
        inviteEventId: ev.id,
        inviteOnline: online,
        inviteLocation: location,
        inviteMinutes: minutes,
        inviteJoinUrl: ev.joinUrl,
        inviteSentBy: actor.name,
        inviteSentAt: new Date(),
      },
    }),
    prisma.entry.create({
      data: {
        author: actor.name,
        via: actor.via,
        text:
          `${poll.title}: ${resend ? 'změněná pozvánka' : 'pozvánka'} do kalendáře odešla z ${graph.inviteMailbox}` +
          ` pro ${graph.inviteTo} na ${slotText(poll.chosenDate)}, ${location}${online ? ', i přes Teams' : ''}.`,
      },
    }),
  ])
  return getPoll(slug, actor.name)
}

export async function deletePoll(slug: string) {
  const poll = await prisma.poll.findUnique({ where: { slug } })
  if (!poll) return
  // A meeting still ahead disappears from everyone's calendar too; a past one is left alone.
  if (poll.inviteEventId && poll.chosenDate && poll.chosenDate.slice(0, 10) >= pragueToday()) {
    await graph.cancelEvent(poll.inviteEventId, 'Schůzka se ruší.')
  }
  await prisma.poll.delete({ where: { slug } }).catch(() => null)
}

// Calendar invitations from the obec's Microsoft 365 mailbox (INVITE_MAILBOX, starosta@lukovany.cz)
// to the council's group address (INVITE_TO, zastupitele@lukovany.cz) through Microsoft Graph,
// app-only. The app may touch that one mailbox only: Exchange RBAC for Applications scopes it
// (CLAUDE.md, "Pozvánky do kalendáře"). Without all five env values the feature is off.
import { HttpError } from './lib'

const { GRAPH_TENANT_ID, GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET, INVITE_MAILBOX, INVITE_TO } = process.env

export const inviteMailbox = INVITE_MAILBOX?.trim().toLowerCase() || null
export const inviteTo = INVITE_TO?.trim().toLowerCase() || null
export const invitesEnabled = !!(GRAPH_TENANT_ID && GRAPH_CLIENT_ID && GRAPH_CLIENT_SECRET && inviteMailbox && inviteTo)

let cached: { token: string; expires: number } | null = null

async function token() {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token
  const res = await fetch(`https://login.microsoftonline.com/${GRAPH_TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: GRAPH_CLIENT_ID!,
      client_secret: GRAPH_CLIENT_SECRET!,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  })
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !data.access_token) {
    console.error('[Graph] token:', res.status, data.error_description)
    throw new HttpError(502, 'Nepodařilo se přihlásit do Microsoft 365')
  }
  cached = { token: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 }
  return cached.token
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!invitesEnabled) throw new HttpError(503, 'Pozvánky do kalendáře nejsou nastavené')
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(inviteMailbox!)}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token()}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }
    console.error(`[Graph] ${method} ${path}:`, res.status, err.error?.code, err.error?.message)
    // A deleted event: the caller treats it as gone.
    if (res.status === 404) throw new HttpError(404, 'Událost v kalendáři už neexistuje', 'EVENT_GONE')
    throw new HttpError(502, `Microsoft 365 pozvánku odmítl (${err.error?.code ?? res.status})`)
  }
  // /cancel answers 202 with no body.
  const text = await res.text()
  return (text ? JSON.parse(text) : {}) as T
}

export interface Invite {
  subject: string
  html: string
  start: string // "YYYY-MM-DDTHH:mm:00", Prague time
  end: string
  location: string
  online: boolean
}

const eventBody = (i: Invite) => ({
  subject: i.subject,
  body: { contentType: 'HTML', content: i.html },
  start: { dateTime: i.start, timeZone: 'Central Europe Standard Time' },
  end: { dateTime: i.end, timeZone: 'Central Europe Standard Time' },
  location: { displayName: i.location },
  // One address: the group, which hands the invitation on to every zastupitel.
  attendees: [{ type: 'required', emailAddress: { address: inviteTo } }],
  ...(i.online ? { isOnlineMeeting: true, onlineMeetingProvider: 'teamsForBusiness' } : {}),
  allowNewTimeProposals: false,
  responseRequested: true,
})

// Creating an event with attendees in the organizer's calendar is what sends the invitations.
export async function createEvent(i: Invite) {
  const ev = await call<{ id: string; onlineMeeting?: { joinUrl?: string } | null }>('POST', '/events', eventBody(i))
  return { id: ev.id, joinUrl: ev.onlineMeeting?.joinUrl ?? null }
}

// Changing time, place or people sends attendees an update. Teams cannot be switched off on an
// existing event (Graph refuses), so the caller cancels and creates a new one instead.
export async function updateEvent(id: string, i: Invite) {
  const ev = await call<{ id: string; onlineMeeting?: { joinUrl?: string } | null }>(
    'PATCH',
    `/events/${encodeURIComponent(id)}`,
    eventBody(i),
  )
  return { id: ev.id, joinUrl: ev.onlineMeeting?.joinUrl ?? null }
}

// Sends attendees a cancellation and removes the event from the organizer's calendar.
export async function cancelEvent(id: string, comment: string) {
  // Switched off since it was sent: the poll must still be reopenable and deletable.
  if (!invitesEnabled) return console.warn(`[Graph] pozvánky vypnuté, událost ${id} zůstává v kalendáři`)
  try {
    await call('POST', `/events/${encodeURIComponent(id)}/cancel`, { comment })
  } catch (e) {
    if (!(e instanceof HttpError && e.code === 'EVENT_GONE')) throw e
  }
}

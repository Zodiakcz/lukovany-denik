// Remote MCP server, so council members can use their own AI (Claude, ChatGPT…) with the deník.
// Stateless Streamable HTTP: every POST gets a fresh server bound to the token's owner.
// The token travels in the URL path (/mcp/<token>) because phone apps cannot set headers;
// an Authorization: Bearer header works too (/mcp).
import { Router, Request, Response } from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { PHASES, activeNames } from './lib'
import { userFromToken, type AuthUser } from './auth'
import * as svc from './service'

const INSTRUCTIONS = `Deník obce Lukovany: a shared log of what the village council (starosta,
místostarostka, zastupitelé) is working on. You act on behalf of one council member; everything
you write is shown under their name, marked "přes AI".

Concepts:
- A "věc" is a topic or project, e.g. "Chodník ke hřbitovu". It has a phase:
  NAPAD (idea) → PRIPRAVA (preparation: planning, permits, money) → REALIZACE (being done) → HOTOVO (closed).
  It may have one person who "má na starosti" (is responsible), chosen from list_people.
- A "záznam" (note) is a short free-text line about what happened: a call, a meeting, a decision.
  It can belong to a věc or stand alone.

How to behave:
- Write notes in Czech, in the user's own words, short and factual. Never invent facts, dates or names.
- Before creating a věc, call list_items and reuse an existing one if it is the same topic.
- Only change a phase or the responsible person when the user asked for it or clearly said so.
- You cannot delete anything; tell the user to do that in the app.`

const text = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 1) }] })

const phaseEnum = z.enum(PHASES)

function buildServer(user: AuthUser) {
  const actor: svc.Actor = { name: user.name, via: 'AI' }
  const server = new McpServer({ name: 'lukovany-denik', version: '1.0.0' }, { instructions: INSTRUCTIONS })

  server.registerTool(
    'list_items',
    {
      title: 'Přehled věcí',
      description: 'List all věci (topics/projects) with phase, responsible person and last activity. Optionally filter by phase.',
      inputSchema: { phase: phaseEnum.optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ phase }) => {
      const items = await svc.listItems()
      return text(
        items
          .filter((i) => !phase || i.phase === phase)
          .map((i) => ({
            id: i.id,
            title: i.title,
            phase: i.phase,
            owner: i.owner,
            lastActivity: i.lastActivityAt,
            notes: i.noteCount,
          })),
      )
    },
  )

  server.registerTool(
    'get_item',
    {
      title: 'Detail věci',
      description: 'One věc with its full history of notes and changes, newest first.',
      inputSchema: { id: z.number().int().positive() },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const item = await svc.getItem(id)
      return text({
        ...item,
        entries: item.entries.map((e) => ({ at: e.createdAt, by: e.author, kind: e.kind, text: e.text })),
      })
    },
  )

  server.registerTool(
    'recent_log',
    {
      title: 'Poslední záznamy',
      description: 'What happened recently across the whole deník: notes and changes from the last N days (default 14).',
      inputSchema: { days: z.number().int().min(1).max(365).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ days }) => {
      const since = new Date(Date.now() - (days ?? 14) * 86_400_000)
      const { entries } = await svc.feed({ since, limit: 200 })
      return text(
        entries.map((e) => ({
          at: e.createdAt,
          by: e.author,
          kind: e.kind,
          text: e.text,
          item: e.item ? { id: e.item.id, title: e.item.title } : null,
        })),
      )
    },
  )

  server.registerTool(
    'list_people',
    {
      title: 'Lidé',
      description: 'Names of council members who can be made responsible for a věc.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => text({ you: user.name, people: await activeNames() }),
  )

  server.registerTool(
    'add_note',
    {
      title: 'Zapsat záznam',
      description: 'Write a note into the deník, optionally attached to a věc (item_id).',
      inputSchema: { text: z.string().min(1).max(5000), item_id: z.number().int().positive().optional() },
    },
    async ({ text: t, item_id }) => {
      const e = await svc.addEntry(actor, { text: t, itemId: item_id ?? null })
      return text({ ok: true, id: e.id, item: e.item?.title ?? null })
    },
  )

  server.registerTool(
    'create_item',
    {
      title: 'Nová věc',
      description: 'Create a new věc (default phase NAPAD). Optionally set the responsible person and a first note.',
      inputSchema: {
        title: z.string().min(1).max(200),
        phase: phaseEnum.optional(),
        owner: z.string().optional(),
        note: z.string().max(5000).optional(),
      },
    },
    async ({ title, phase, owner, note }) => {
      const item = await svc.createItem(actor, { title, phase, owner })
      if (note?.trim()) await svc.addEntry(actor, { text: note, itemId: item.id })
      return text({ ok: true, id: item.id, title: item.title, phase: item.phase })
    },
  )

  server.registerTool(
    'update_item',
    {
      title: 'Změnit věc',
      description:
        'Move a věc to another phase, set or clear (null) the responsible person, or rename it. Each change is logged.',
      inputSchema: {
        id: z.number().int().positive(),
        phase: phaseEnum.optional(),
        owner: z.string().nullable().optional(),
        title: z.string().min(1).max(200).optional(),
      },
    },
    async ({ id, ...changes }) => {
      const item = await svc.updateItem(actor, id, changes)
      return text({ ok: true, id: item.id, title: item.title, phase: item.phase, owner: item.owner })
    },
  )

  return server
}

async function handle(req: Request, res: Response, token: string | undefined) {
  const user = token ? await userFromToken(token) : req.user?.via === 'token' ? req.user : undefined
  if (!user) {
    res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Neplatný nebo zrušený token' }, id: null })
    return
  }
  const server = buildServer(user)
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  res.on('close', () => {
    transport.close()
    server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}

const notAllowed = (_req: Request, res: Response) => {
  res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null })
}

export const mcpRouter = Router()
mcpRouter.post('/', (req, res) => handle(req, res, undefined))
mcpRouter.post('/:token', (req, res) => handle(req, res, req.params.token))
mcpRouter.get('/{*any}', notAllowed)
mcpRouter.delete('/{*any}', notAllowed)

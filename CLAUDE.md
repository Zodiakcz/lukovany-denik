# Deník obce Lukovany

A deliberately tiny "PMO" for the Lukovany council (starosta, místostarostka, zastupitelé).
People who have never used a PM tool write down what happened; the structure around it is
optional and mostly tended by David. Czech UI.

## The product rule

Nobody is ever *required* to update anything. The only ask is "zapište, co se dělo".
Everything else (linking a note to a věc, moving a věc between phases) is one tap and can be
done by anyone later. Before adding a field, a required input, a notification or a status,
ask whether the starosta would still use it. Default answer: no.

## Model

- **Item (věc)**: title + phase `NAPAD → PRIPRAVA → REALIZACE → HOTOVO`, optional `owner`
  (one of `USERS`, "má na starosti"), `lastActivityAt`.
- **Entry (záznam)**: free text, author, optional `itemId`. `kind` is `NOTE` (human), or a
  system row written by the server: `CREATED`, `PHASE` (`text` = new phase), `OWNER`
  (`text` = new owner, empty = nobody).
- Věci in Příprava/Realizace with no activity for 30 days show "N dní bez pohybu" on the board;
  without an owner they show "nikdo nemá na starosti".
- The board moves věci by drag and drop (@dnd-kit/core). Touch needs a 250 ms hold so the
  stacked mobile columns still scroll; the phase buttons on the věc page do the same job.

## Termíny (kdy se sejdeme)

A signed-in person picks days on `/terminy` (paged four weeks at a time, up to a year ahead) and, per day, hour slots inside
17:00–19:00 (nothing outside that window is allowed; `POLL_HOURS` in `service.ts` and
`lib/format.ts`). A slot is stored as `YYYY-MM-DDT17` (17:00–18:00) in `Poll.dates`; polls made
before slots hold plain days, meaning the whole 17:00–19:00. That makes a public link
`/termin/<slug>` (random slug, the only access control) for the WhatsApp group. Anyone with it
votes without an account: a name plus "můžu" per slot, saved on every tap, and sees everyone's
answers at once.

- A vote is edited by the key kept in that browser's localStorage (sha256 in `PollVote.keyHash`)
  or by the signed-in person of the same name. Names are unique per poll, case-insensitively.
- Any signed-in person can pick the termín: voting closes and a NOTE lands in the deník.
- `GET /termin/:slug` is rendered by the server with the poll's own `og:` tags, so the WhatsApp
  preview shows the poll title. Routes in `src/routes/polls.ts`, logic in `src/service.ts`.

### Pozvánky do kalendáře

Once the termín is chosen, the person who created the poll (only them, and only in the app,
never via an AI token) can send a calendar invitation from `INVITE_MAILBOX`
(starosta@lukovany.cz) to `INVITE_TO` (zastupitele@lukovany.cz, always that one address):
in person only, or in person plus a Teams link. Place and length (1–3 h) are editable; it
starts at the chosen slot. `src/graph.ts` talks to Microsoft Graph app-only (client
credentials); the feature is off unless all five env values are set.

- Sending again PATCHes the event (Outlook sends attendees an update). Teams cannot be removed
  from an existing event, so switching Teams off cancels it and creates a new one.
- Reopening the vote or choosing another slot cancels the sent invitation; deleting the poll
  cancels it if the meeting is still ahead. A NOTE lands in the deník for every send.
- If `INVITE_TO` is a Microsoft 365 group (not a distribution list), members get the
  invitation in their own inbox only with "send copies of group conversations and events" on.

Setup: `deploy/setup-invites.ps1`, run on a Windows machine as a tenant admin. It creates the
Entra app (no API permissions, no admin consent: a tenant-wide `Calendars.ReadWrite` would open
every mailbox) and a client secret, scopes the app in Exchange Online to `INVITE_MAILBOX` alone
with RBAC for Applications (`New-ManagementScope` + `New-ManagementRoleAssignment -Role
"Application Calendars.ReadWrite"`), checks it cannot reach another mailbox, and writes
`GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `INVITE_MAILBOX`, `INVITE_TO` into
`.env` on the VM over ssh stdin (old `.env` backed up). Safe to re-run; each run adds a new
secret, which is how to renew it (max 2 years). Exchange may take up to 2 hours to apply the
scope. The mailbox needs a Teams licence for Teams invitations.

## Auth

E-mail + password (scrypt), any e-mail provider. People live in `User`; entries and items refer
to them **by name** so the log reads the same after someone leaves. One `Session` per device
(cookie holds a random token, the DB its sha256), valid a year.

- Registration: Lidé shows a link `/registrace?kod=…` (code in `Setting.inviteCode`, "Nový odkaz"
  replaces it) for the council's WhatsApp group. A person already on the list (added singly, or
  in bulk by pasting "Jméno, e-mail" lines) who has never signed in enters their e-mail, picks a
  password and is in. The code is what stops someone who merely knows a public e-mail address.
- No self-service reset: a správce generates a temporary password on the Lidé page
  (`tempPassword()`, e.g. `toka-4829-mire`). Until it is changed, `requireUser` answers 403
  `MUST_CHANGE` and the client shows only the set-password screen. A reset also ends all the
  person's sessions and revokes their AI tokens. Deactivating ends sessions too.
- The first správce comes from `ADMIN_NAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD`, only on an
  empty database.
- `sameOriginWrites`: a cookie request that writes must have `Sec-Fetch-Site: same-origin`,
  because every `*.lankapp.cloud` app is the same site to the browser.

## AI access

Personal tokens (`ApiToken`, `dl_…`, sha256 stored, shown once), made and revoked on Můj účet.
A token acts as its owner with `via: 'token'`; writes get `Entry.via = 'AI'` and show "přes AI".
Tokens can never manage people or tokens (`requireSessionUser`, `requireAdmin`), and the MCP
tools have no delete.

- REST: `Authorization: Bearer dl_…` on `/api/*`. A request with that header never falls back
  to the cookie.
- MCP: `src/mcp.ts`, stateless Streamable HTTP at `POST /mcp/<token>` (phone apps cannot set
  headers) or `POST /mcp` with Bearer. Tools: list_items, get_item, recent_log, list_people,
  add_note, create_item, update_item. All logic goes through `src/service.ts`, shared with the
  REST routes; add new behaviour there, not in a route.
- **zod must stay on v4.** With zod 3, `registerTool`'s type inference makes `tsc` run out of
  memory (4 GB heap, minutes); with zod 4 it compiles in seconds.
- The token is in the MCP URL, so keep Caddy access logging off for this host.

## Stack and layout

React 19 + Vite + Tailwind 3 (`client/`), Express + Prisma + SQLite (`server/`). One image:
the server serves the built client from `public/`. Styling follows otevrenelukovany.cz
(green `#1a8a3f`, Playfair Display + Source Sans 3, self-hosted via @fontsource), with the
obecní znak (`client/public/znak.png`, source is only 192 px).

Installable web app: `manifest.json`, `sw.js` (offline page for navigations only, `/api` is never
cached), `InstallPrompt` (Android button, iPhone "Sdílet → Přidat na plochu" hint) and a
"Deník v telefonu" section on Můj účet. Everything outside `assets/` is served `no-cache`, or an
installed app would never see `sw.js` change.

Dev: `server/.env` with `DATABASE_URL=file:./dev.db` and the three `ADMIN_*`, then `npm run dev` in both folders
(client on 5173 proxies `/api` to 3000). Schema changes: `npx prisma migrate dev --name x`;
the container runs `prisma migrate deploy` on start, never `db push`.

## Deploy

GitHub Actions → `ghcr.io/zodiakcz/lukovany-denik:{latest,sha-xxxxxxx}` → Watchtower.
`deploy/docker-compose.yml` on the Docker VM publishes `172.17.0.1:8095`; the shared Caddy in
the lankaparty stack routes `lukovany.lankapp.cloud` there (see HomeLab `docs/network.md`).

Watchtower (`--schedule "0 0 4 * * *"`) pulls only at 04:00. To ship now: `ssh docker`, then in
`/home/zodiak/lukovany-denik` run `docker compose pull && docker compose up -d`; back up first
with `docker exec lukovany-denik-app-1 cp /data/denik.db /data/denik.db.bak-YYYYMMDD`.
`/api/health` reports the deployed commit.

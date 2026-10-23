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

## Auth

Shared password (`APP_PASSWORD`) plus picking your name from `USERS` (comma-separated env).
The name lives in a **signed** cookie (`COOKIE_SECRET`), valid a year. Server refuses to start
in production without both secrets.

## Stack and layout

React 19 + Vite + Tailwind 3 (`client/`), Express + Prisma + SQLite (`server/`). One image:
the server serves the built client from `public/`. Styling follows otevrenelukovany.cz
(green `#1a8a3f`, Playfair Display + Source Sans 3, self-hosted via @fontsource), with the
obecní znak (`client/public/znak.png`, source is only 192 px).

Dev: `server/.env` with `DATABASE_URL=file:./dev.db`, then `npm run dev` in both folders
(client on 5173 proxies `/api` to 3000). Schema changes: `npx prisma migrate dev --name x`;
the container runs `prisma migrate deploy` on start, never `db push`.

## Deploy

GitHub Actions → `ghcr.io/zodiakcz/lukovany-denik:{latest,sha-xxxxxxx}` → Watchtower.
`deploy/docker-compose.yml` on the Docker VM publishes `172.17.0.1:8095`; the shared Caddy in
the lankaparty stack routes `lukovany.lankapp.cloud` there (see HomeLab `docs/network.md`).

import 'dotenv/config'
import path from 'path'
import fs from 'fs'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { prisma, HttpError } from './lib'
import { hashPassword, loadUser, sameOriginWrites } from './auth'
import authRoutes from './routes/auth'
import userRoutes from './routes/users'
import itemRoutes from './routes/items'
import entryRoutes from './routes/entries'
import tokenRoutes from './routes/tokens'
import { mcpRouter } from './mcp'

const app = express()
const PORT = Number(process.env.PORT) || 3000

app.set('trust proxy', 1)
app.use(helmet())
app.use(rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }))
app.use(express.json({ limit: '50kb' }))
app.use(cookieParser())
app.use('/api', sameOriginWrites, loadUser)

app.use('/api/auth/login', rateLimit({ windowMs: 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false }))
app.use('/api/auth', authRoutes)
app.use('/api/users', userRoutes)
app.use('/api/items', itemRoutes)
app.use('/api/entries', entryRoutes)
app.use('/api/tokens', tokenRoutes)
app.get('/api/health', (_req, res) => res.json({ status: 'ok', version: process.env.APP_VERSION || 'dev' }))
app.use('/api', (_req, res) => res.status(404).json({ error: 'Nenalezeno' }))
app.use('/mcp', loadUser, mcpRouter)

// In the image the built client sits next to dist/ in public/.
const publicDir = path.join(__dirname, '../public')
if (fs.existsSync(publicDir)) {
  app.use(
    express.static(publicDir, {
      index: false,
      maxAge: '1y',
      immutable: true,
      // Hashed bundles can be cached for ever; these keep their names, so they must be re-checked
      // or an installed app never sees an update.
      setHeaders: (res, file) => {
        if (!/[\\/]assets[\\/]/.test(file)) res.setHeader('Cache-Control', 'no-cache')
      },
    })
  )
  app.get('/{*splat}', (_req, res) => {
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(publicDir, 'index.html'))
  })
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code })
  console.error('[Error]', err.message)
  res.status(500).json({ error: 'Interní chyba serveru' })
})

// On an empty database, ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD create the first správce.
// The password is temporary: it has to be changed at the first sign-in.
async function bootstrapAdmin() {
  if ((await prisma.user.count()) > 0) return
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.warn('Žádný uživatel a chybí ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD, nikdo se nepřihlásí')
    return
  }
  await prisma.user.create({
    data: {
      name: ADMIN_NAME,
      email: ADMIN_EMAIL.toLowerCase(),
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      isAdmin: true,
    },
  })
  console.log(`Založen správce ${ADMIN_EMAIL}`)
}

bootstrapAdmin().then(() =>
  app.listen(PORT, '0.0.0.0', () => console.log(`Obecní deník běží na portu ${PORT}`)),
)

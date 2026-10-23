import 'dotenv/config'
import path from 'path'
import fs from 'fs'
import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { USERS } from './lib'
import authRoutes from './routes/auth'
import itemRoutes from './routes/items'
import entryRoutes from './routes/entries'

const app = express()
const PORT = Number(process.env.PORT) || 3000
const isProd = process.env.NODE_ENV === 'production'

const secret = process.env.COOKIE_SECRET
if (isProd && (!secret || !process.env.APP_PASSWORD)) {
  console.error('COOKIE_SECRET a APP_PASSWORD musí být v produkci nastavené')
  process.exit(1)
}

app.set('trust proxy', 1)
app.use(helmet())
app.use(rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }))
app.use(express.json({ limit: '50kb' }))
app.use(cookieParser(secret || 'dev-secret'))

app.use('/api/auth/login', rateLimit({ windowMs: 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false }))
app.use('/api/auth', authRoutes)
app.use('/api/items', itemRoutes)
app.use('/api/entries', entryRoutes)
app.get('/api/health', (_req, res) => res.json({ status: 'ok', version: process.env.APP_VERSION || 'dev' }))
app.use('/api', (_req, res) => res.status(404).json({ error: 'Nenalezeno' }))

// In the image the built client sits next to dist/ in public/.
const publicDir = path.join(__dirname, '../public')
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir, { index: false, maxAge: '1y', immutable: true }))
  app.get('*', (_req, res) => {
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(publicDir, 'index.html'))
  })
}

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err.message)
  res.status(500).json({ error: 'Interní chyba serveru' })
})

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Obecní deník běží na portu ${PORT}, uživatelé: ${USERS.join(', ')}`)
})

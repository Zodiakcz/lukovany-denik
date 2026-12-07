import { Router } from 'express'
import { actorOf, requireSessionUser, requireUser } from '../auth'
import * as svc from '../service'

// The link is public: reading and voting need no account. Creating, choosing and deleting do.
const router = Router()

// The signed-in person (if any) may edit the vote under their own name from any device.
const viewerOf = (req: { user?: { name: string; mustChangePassword: boolean; via: string } }) =>
  req.user && !req.user.mustChangePassword && req.user.via === 'session' ? req.user.name : undefined

router.get('/', requireUser, async (_req, res) => {
  res.json(await svc.listPolls())
})

router.post('/', requireUser, async (req, res) => {
  res.status(201).json(await svc.createPoll(actorOf(req), req.body ?? {}))
})

router.get('/:slug', async (req, res) => {
  res.json(await svc.getPoll(String(req.params.slug), viewerOf(req)))
})

router.post('/:slug/hlas', async (req, res) => {
  res.json(await svc.vote(String(req.params.slug), req.body ?? {}, viewerOf(req)))
})

router.post('/:slug/termin', requireUser, async (req, res) => {
  res.json(await svc.choosePollDate(actorOf(req), String(req.params.slug), req.body?.date ?? null))
})

// Sends e-mail in the obec's name, so only from the app, never through an AI token.
router.post('/:slug/pozvanka', requireSessionUser, async (req, res) => {
  const slug = String(req.params.slug)
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')
  res.json(await svc.sendPollInvite(actorOf(req), slug, req.body ?? {}, `${base}/termin/${slug}`))
})

router.delete('/:slug', requireUser, async (req, res) => {
  await svc.deletePoll(String(req.params.slug))
  res.json({ ok: true })
})

export default router

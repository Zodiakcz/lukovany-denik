import { Router } from 'express'
import { parseId, HttpError } from '../lib'
import { actorOf, requireUser } from '../auth'
import * as svc from '../service'

const router = Router()
router.use(requireUser)

const idOf = (raw: string) => {
  const id = parseId(raw)
  if (!id) throw new HttpError(404, 'Nenalezeno')
  return id
}
const optionalId = (raw: unknown) => (raw ? parseId(String(raw)) : null)

// ?before=<entryId> pages further back.
router.get('/', async (req, res) => {
  res.json(await svc.feed({ before: optionalId(req.query.before) }))
})

router.post('/', async (req, res) => {
  const entry = await svc.addEntry(actorOf(req), { text: req.body?.text, itemId: optionalId(req.body?.itemId) })
  res.status(201).json(entry)
})

router.patch('/:id', async (req, res) => {
  res.json(await svc.assignEntry(idOf(req.params.id), optionalId(req.body?.itemId)))
})

router.delete('/:id', async (req, res) => {
  await svc.deleteEntry(actorOf(req), idOf(req.params.id))
  res.json({ ok: true })
})

export default router

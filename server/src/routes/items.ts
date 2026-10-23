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

router.get('/', async (_req, res) => {
  res.json(await svc.listItems())
})

router.get('/:id', async (req, res) => {
  res.json(await svc.getItem(idOf(req.params.id)))
})

router.post('/', async (req, res) => {
  res.status(201).json(await svc.createItem(actorOf(req), req.body ?? {}))
})

router.patch('/:id', async (req, res) => {
  res.json(await svc.updateItem(actorOf(req), idOf(req.params.id), req.body ?? {}))
})

router.delete('/:id', async (req, res) => {
  await svc.deleteItem(idOf(req.params.id))
  res.json({ ok: true })
})

export default router

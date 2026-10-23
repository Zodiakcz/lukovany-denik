import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '@/lib/api'
import type { ItemDetail, Phase } from '@/lib/types'
import { PHASES } from '@/lib/phases'
import { groupByDay } from '@/lib/format'
import { Composer } from '@/components/Composer'
import { EntryRow } from '@/components/EntryRow'

export function Vec() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [item, setItem] = useState<ItemDetail | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState('')
  const [users, setUsers] = useState<string[]>([])

  const load = useCallback(() => {
    api.item(id).then(setItem).catch((e) => setError(e.message))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api.users().then(setUsers)
  }, [])

  if (error) return <p className="text-red">{error}</p>
  if (!item) return null

  const move = async (phase: Phase) => {
    if (phase === item.phase) return
    await api.updateItem(item.id, { phase })
    load()
  }

  const setOwner = async (owner: string) => {
    await api.updateItem(item.id, { owner: owner || null })
    load()
  }

  const saveTitle = async () => {
    if (title.trim() && title.trim() !== item.title) await api.updateItem(item.id, { title: title.trim() })
    setEditing(false)
    load()
  }

  const remove = async () => {
    if (!confirm(`Opravdu smazat „${item.title}“ i se všemi záznamy?`)) return
    await api.deleteItem(item.id)
    navigate('/prehled')
  }

  const current = PHASES.findIndex((p) => p.key === item.phase)

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/prehled" className="text-sm text-warm hover:text-green">
        ← Přehled věcí
      </Link>

      {editing ? (
        <div className="mt-2 flex gap-2">
          <input
            className="input font-serif text-2xl font-bold"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveTitle()
              if (e.key === 'Escape') setEditing(false)
            }}
            autoFocus
          />
          <button className="btn-primary" onClick={saveTitle}>
            Uložit
          </button>
        </div>
      ) : (
        <h1
          className="mt-2 cursor-text text-3xl font-bold"
          title="Kliknutím přejmenujete"
          onClick={() => {
            setTitle(item.title)
            setEditing(true)
          }}
        >
          {item.title}
        </h1>
      )}
      <p className="mt-1 text-sm text-warm/70">
        Zapsal(a) {item.createdBy}, {new Date(item.createdAt).toLocaleDateString('cs-CZ')}
      </p>

      <label className="mt-4 flex items-center gap-3">
        <span className="shrink-0 text-sm font-semibold text-warm">Má na starosti:</span>
        <select
          className={`input max-w-xs py-1.5 text-sm ${item.owner ? 'font-semibold' : 'text-warm/60'}`}
          value={item.owner ?? ''}
          onChange={(e) => setOwner(e.target.value)}
        >
          <option value="">Zatím nikdo</option>
          {users.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </label>

      {/* Phase stepper: one tap moves the věc, and the move lands in the deník. */}
      <div className="mt-5 grid grid-cols-4 gap-1">
        {PHASES.map((p, i) => (
          <button
            key={p.key}
            onClick={() => move(p.key)}
            className={`rounded-md px-1 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              i === current
                ? 'bg-green text-white'
                : i < current
                  ? 'bg-green-light text-green-dark hover:bg-green/20'
                  : 'bg-white text-warm ring-1 ring-black/10 hover:ring-green'
            }`}
          >
            {p.label === 'Nápady' ? 'Nápad' : p.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <Composer fixedItemId={item.id} onSaved={load} />
      </div>

      {groupByDay(item.entries).map((g) => (
        <section key={g.day} className="mt-8">
          <h2 className="border-b border-black/10 pb-1 font-sans text-sm font-bold uppercase tracking-wider text-warm/70">
            {g.day}
          </h2>
          <div className="divide-y divide-black/5">
            {g.rows.map((e) => (
              <EntryRow key={e.id} entry={e} showItem={false} onDelete={load} />
            ))}
          </div>
        </section>
      ))}

      <div className="mt-12 border-t border-black/5 pt-4 text-right">
        <button className="text-xs text-warm/60 hover:text-red" onClick={remove}>
          Smazat tuto věc
        </button>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Item, Phase } from '@/lib/types'
import { PHASES, QUIET_DAYS } from '@/lib/phases'
import { daysAgo, relative } from '@/lib/format'

const DONE_SHOWN = 8

function ItemCard({ item }: { item: Item }) {
  const idle = daysAgo(item.lastActivityAt)
  const quiet = (item.phase === 'PRIPRAVA' || item.phase === 'REALIZACE') && idle >= QUIET_DAYS
  return (
    <Link to={`/vec/${item.id}`} className="card block p-3 transition-shadow hover:shadow-md">
      <div className="font-semibold leading-snug">{item.title}</div>
      <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-warm/70">
        <span className={quiet ? 'font-semibold text-red' : ''}>
          {quiet ? `${idle} dní bez pohybu` : `naposledy ${relative(item.lastActivityAt)}`}
        </span>
        {!!item.noteCount && <span>· záznamů: {item.noteCount}</span>}
      </div>
    </Link>
  )
}

function NewIdea({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')

  const save = async () => {
    if (!title.trim()) return
    await api.createItem(title.trim())
    setTitle('')
    setOpen(false)
    onCreated()
  }

  if (!open) {
    return (
      <button
        className="w-full rounded-md border border-dashed border-black/15 py-2 text-sm font-semibold text-warm hover:border-green hover:text-green"
        onClick={() => setOpen(true)}
      >
        + Nový nápad
      </button>
    )
  }
  return (
    <div className="card p-2">
      <input
        className="input text-sm"
        placeholder="Např. Lavičky u rybníka"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') setOpen(false)
        }}
        autoFocus
      />
      <div className="mt-2 flex justify-end gap-2">
        <button className="btn-ghost px-3 py-1 text-sm" onClick={() => setOpen(false)}>
          Zrušit
        </button>
        <button className="btn-primary px-3 py-1 text-sm" onClick={save} disabled={!title.trim()}>
          Přidat
        </button>
      </div>
    </div>
  )
}

export function Prehled() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [showAllDone, setShowAllDone] = useState(false)

  const load = () => api.items().then(setItems)
  useEffect(() => {
    load()
  }, [])

  if (!items) return null

  const byPhase = (p: Phase) => items.filter((i) => i.phase === p)

  return (
    <div className="grid gap-6 md:grid-cols-4 md:gap-4">
      {PHASES.map((p) => {
        let list = byPhase(p.key)
        const total = list.length
        if (p.key === 'HOTOVO' && !showAllDone) list = list.slice(0, DONE_SHOWN)
        return (
          <section key={p.key} className={p.key === 'HOTOVO' ? 'opacity-80' : ''}>
            <header className="mb-3">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <span className={`h-2.5 w-2.5 rounded-full ${p.dot}`} />
                {p.label}
                <span className="font-sans text-sm font-semibold text-warm/60">{total}</span>
              </h2>
              <p className="text-xs text-warm/70">{p.hint}</p>
            </header>
            <div className="flex flex-col gap-2">
              {p.key === 'NAPAD' && <NewIdea onCreated={load} />}
              {list.map((i) => (
                <ItemCard key={i.id} item={i} />
              ))}
              {p.key === 'HOTOVO' && total > DONE_SHOWN && !showAllDone && (
                <button className="text-sm text-warm hover:text-green" onClick={() => setShowAllDone(true)}>
                  Zobrazit všech {total}
                </button>
              )}
              {total === 0 && p.key !== 'NAPAD' && <p className="text-sm italic text-warm/50">Nic tu není.</p>}
            </div>
          </section>
        )
      })}
    </div>
  )
}

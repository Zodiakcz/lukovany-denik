import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { api } from '@/lib/api'
import type { Item, Phase } from '@/lib/types'
import { PHASES, QUIET_DAYS } from '@/lib/phases'
import { daysAgo, initials, relative } from '@/lib/format'

const DONE_SHOWN = 8

function CardBody({ item }: { item: Item }) {
  const idle = daysAgo(item.lastActivityAt)
  const inProgress = item.phase === 'PRIPRAVA' || item.phase === 'REALIZACE'
  const quiet = inProgress && idle >= QUIET_DAYS
  return (
    <>
      <div className="font-semibold leading-snug">{item.title}</div>
      {item.owner ? (
        <div className="mt-1.5 flex items-center gap-1.5 text-sm text-warm">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-light text-[10px] font-bold text-green-dark">
            {initials(item.owner)}
          </span>
          {item.owner}
        </div>
      ) : (
        inProgress && <div className="mt-1.5 text-sm italic text-warm/50">nikdo nemá na starosti</div>
      )}
      <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-warm/70">
        <span className={quiet ? 'font-semibold text-red' : ''}>
          {quiet ? `${idle} dní bez pohybu` : `naposledy ${relative(item.lastActivityAt)}`}
        </span>
        {!!item.noteCount && <span>· záznamů: {item.noteCount}</span>}
      </div>
    </>
  )
}

function ItemCard({ item, suppressClick }: { item: Item; suppressClick: React.RefObject<boolean> }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: item.id })
  return (
    <Link
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      to={`/vec/${item.id}`}
      // A drag that ends where it started still fires a click; don't navigate on it.
      onClick={(e) => suppressClick.current && e.preventDefault()}
      className={`card block cursor-grab touch-manipulation select-none p-3 transition-shadow hover:shadow-md ${
        isDragging ? 'opacity-30' : ''
      }`}
    >
      <CardBody item={item} />
    </Link>
  )
}

function Column({ phase, children }: { phase: Phase; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: phase })
  return (
    <section
      ref={setNodeRef}
      className={`-m-2 rounded-lg p-2 transition-colors ${isOver ? 'bg-green-light ring-2 ring-green/40' : ''} ${
        phase === 'HOTOVO' && !isOver ? 'opacity-80' : ''
      }`}
    >
      {children}
    </section>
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
  const [dragged, setDragged] = useState<Item | null>(null)
  const suppressClick = useRef(false)

  // Mouse drags after a few pixels; on a phone the card has to be held first, so scrolling still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  const load = () => api.items().then(setItems)
  useEffect(() => {
    load()
  }, [])

  if (!items) return null

  const endDrag = async ({ active, over }: DragEndEvent) => {
    setDragged(null)
    suppressClick.current = true
    setTimeout(() => (suppressClick.current = false), 0)

    const item = items.find((i) => i.id === active.id)
    const phase = over?.id as Phase | undefined
    if (!item || !phase || phase === item.phase) return

    // Move it on screen straight away; the server writes the phase change into the deník.
    const now = new Date().toISOString()
    setItems((prev) =>
      prev!
        .map((i) => (i.id === item.id ? { ...i, phase, lastActivityAt: now } : i))
        .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)),
    )
    try {
      await api.updateItem(item.id, { phase })
    } catch {
      load()
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragged(items.find((i) => i.id === active.id) ?? null)}
      onDragEnd={endDrag}
      onDragCancel={() => setDragged(null)}
    >
      <p className="mb-5 text-sm text-warm/70">
        <span className="hidden md:inline">Věc posunete do další fáze přetažením karty do jiného sloupce.</span>
        <span className="md:hidden">Věc posunete tak, že kartu podržíte a přetáhnete jinam.</span>
      </p>
      <div className="grid gap-6 md:grid-cols-4 md:gap-4">
        {PHASES.map((p) => {
          let list = items.filter((i) => i.phase === p.key)
          const total = list.length
          if (p.key === 'HOTOVO' && !showAllDone) list = list.slice(0, DONE_SHOWN)
          return (
            <Column key={p.key} phase={p.key}>
              <header className="mb-3">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <span className={`h-2.5 w-2.5 rounded-full ${p.dot}`} />
                  {p.label}
                  <span className="font-sans text-sm font-semibold text-warm/60">{total}</span>
                </h2>
                <p className="text-xs text-warm/70">{p.hint}</p>
              </header>
              <div className="flex min-h-[64px] flex-col gap-2">
                {p.key === 'NAPAD' && <NewIdea onCreated={load} />}
                {list.map((i) => (
                  <ItemCard key={i.id} item={i} suppressClick={suppressClick} />
                ))}
                {p.key === 'HOTOVO' && total > DONE_SHOWN && !showAllDone && (
                  <button className="text-sm text-warm hover:text-green" onClick={() => setShowAllDone(true)}>
                    Zobrazit všech {total}
                  </button>
                )}
                {total === 0 && p.key !== 'NAPAD' && <p className="text-sm italic text-warm/50">Nic tu není.</p>}
              </div>
            </Column>
          )
        })}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="card rotate-2 cursor-grabbing p-3 shadow-xl ring-2 ring-green/40">
            <CardBody item={dragged} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

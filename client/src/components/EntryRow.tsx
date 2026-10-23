import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Entry, Item, Phase } from '@/lib/types'
import { PHASE_SINGULAR } from '@/lib/phases'
import { initials, time } from '@/lib/format'
import { useUser } from '@/lib/user'
import { PhaseChip } from './PhaseChip'
import { ItemSelect } from './ItemSelect'

export function EntryRow({
  entry,
  items,
  showItem = true,
  onChange,
  onDelete,
}: {
  entry: Entry
  items?: Item[]
  showItem?: boolean
  onChange?: (e: Entry) => void
  onDelete?: (id: number) => void
}) {
  const { userName } = useUser()
  const [assigning, setAssigning] = useState(false)

  if (entry.kind !== 'NOTE') {
    const what =
      entry.kind === 'CREATED'
        ? 'zapsal(a) novou věc'
        : entry.kind === 'OWNER'
          ? entry.text
            ? 'určil(a), kdo má na starosti'
            : 'zrušil(a), kdo má na starosti'
          : `posunul(a) do fáze ${PHASE_SINGULAR[entry.text as Phase] ?? entry.text}`
    const suffix = entry.kind === 'OWNER' && entry.text ? `: ${entry.text}` : ''
    return (
      <div className="flex items-baseline gap-2 py-2 pl-12 text-sm text-warm/80">
        <span className="tabular-nums">{time(entry.createdAt)}</span>
        <span>
          <strong className="font-semibold text-warm">{entry.author}</strong>{' '}
          {entry.via === 'AI' && (
            <span className="rounded-full bg-violet-50 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">
              přes AI
            </span>
          )}{' '}
          {what}
          {showItem && entry.item && (
            <>
              {' '}
              <Link to={`/vec/${entry.item.id}`} className="font-semibold text-green hover:underline">
                {entry.item.title}
              </Link>
            </>
          )}
          {suffix && <strong className="font-semibold text-warm">{suffix}</strong>}
        </span>
      </div>
    )
  }

  const assign = async (v: string) => {
    const updated = await api.assignEntry(entry.id, v ? Number(v) : null)
    setAssigning(false)
    onChange?.(updated)
  }

  const remove = async () => {
    if (!confirm('Smazat tento záznam?')) return
    await api.deleteEntry(entry.id)
    onDelete?.(entry.id)
  }

  return (
    <div className="group flex gap-3 py-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-light text-sm font-bold text-green-dark">
        {initials(entry.author)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-semibold">{entry.author}</span>
          <span className="tabular-nums text-warm/70">{time(entry.createdAt)}</span>
          {entry.via === 'AI' && (
            <span className="rounded-full bg-violet-50 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-violet-700 ring-1 ring-violet-200">
              přes AI
            </span>
          )}
          {showItem && entry.item && (
            <Link to={`/vec/${entry.item.id}`} className="inline-flex items-center gap-1.5 hover:underline">
              <span className="font-semibold text-green">{entry.item.title}</span>
              <PhaseChip value={entry.item.phase} />
            </Link>
          )}
        </div>
        <p className="mt-0.5 whitespace-pre-wrap break-words">{entry.text}</p>
        <div className="mt-1 flex gap-3 text-xs text-warm/70 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
          {showItem && items && !assigning && (
            <button className="hover:text-green" onClick={() => setAssigning(true)}>
              {entry.item ? 'Přeřadit' : 'Přiřadit k věci'}
            </button>
          )}
          {entry.author === userName && (
            <button className="hover:text-red" onClick={remove}>
              Smazat
            </button>
          )}
        </div>
        {assigning && items && (
          <div className="mt-2 flex max-w-sm items-center gap-2">
            <ItemSelect
              items={items}
              value={entry.itemId ? String(entry.itemId) : ''}
              onChange={assign}
              allowNew={false}
              emptyLabel="Nepřiřazeno"
            />
            <button className="text-sm text-warm hover:text-charcoal" onClick={() => setAssigning(false)}>
              Zrušit
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

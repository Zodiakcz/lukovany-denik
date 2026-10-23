import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Entry, Item } from '@/lib/types'
import { groupByDay } from '@/lib/format'
import { Composer } from '@/components/Composer'
import { EntryRow } from '@/components/EntryRow'

export function Denik() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [feed, its] = await Promise.all([api.entries(), api.items()])
    setEntries(feed.entries)
    setHasMore(feed.hasMore)
    setItems(its)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const loadMore = async () => {
    const feed = await api.entries(entries[entries.length - 1]?.id)
    setEntries((prev) => [...prev, ...feed.entries])
    setHasMore(feed.hasMore)
  }

  const replace = (e: Entry) => setEntries((prev) => prev.map((x) => (x.id === e.id ? e : x)))
  const remove = (id: number) => setEntries((prev) => prev.filter((x) => x.id !== id))

  return (
    <div className="mx-auto max-w-2xl">
      {/* A new věc may have been created with the entry, so reload rather than prepend. */}
      <Composer items={items} onSaved={load} />

      {!loading && entries.length === 0 && (
        <div className="mt-10 text-center text-warm">
          <p className="font-serif text-xl">Deník je zatím prázdný.</p>
          <p className="mt-2">Zapište první věc, která se dnes v obci řešila.</p>
        </div>
      )}

      {groupByDay(entries).map((g) => (
        <section key={g.day} className="mt-8">
          <h2 className="border-b border-black/10 pb-1 text-sm font-sans font-bold uppercase tracking-wider text-warm/70 first-letter:uppercase">
            {g.day}
          </h2>
          <div className="divide-y divide-black/5">
            {g.rows.map((e) => (
              <EntryRow key={e.id} entry={e} items={items} onChange={replace} onDelete={remove} />
            ))}
          </div>
        </section>
      ))}

      {hasMore && (
        <div className="mt-6 text-center">
          <button className="btn-ghost" onClick={loadMore}>
            Starší záznamy
          </button>
        </div>
      )}
    </div>
  )
}

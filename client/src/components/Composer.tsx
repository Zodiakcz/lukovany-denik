import { useState } from 'react'
import { api } from '@/lib/api'
import type { Entry, Item } from '@/lib/types'
import { ItemSelect, NEW_ITEM } from './ItemSelect'

// The one thing we ask people to do: write down what happened.
export function Composer({
  items,
  fixedItemId,
  onSaved,
}: {
  items?: Item[]
  fixedItemId?: number
  onSaved: (e: Entry) => void
}) {
  const [text, setText] = useState('')
  const [target, setTarget] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!text.trim()) return
    setSaving(true)
    setError('')
    try {
      let itemId: number | null = fixedItemId ?? null
      if (!fixedItemId && target === NEW_ITEM) {
        if (!newTitle.trim()) throw new Error('Napište, jak se ta věc jmenuje')
        itemId = (await api.createItem(newTitle.trim())).id
      } else if (!fixedItemId && target) {
        itemId = Number(target)
      }
      const entry = await api.addEntry(text.trim(), itemId)
      setText('')
      setTarget('')
      setNewTitle('')
      onSaved(entry)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card p-4">
      <textarea
        className="input min-h-[96px] resize-y text-base"
        placeholder={
          fixedItemId
            ? 'Co je nového? Telefonát, schůzka, rozhodnutí…'
            : 'Co se dnes dělo? Telefonát, schůzka, nápad, rozhodnutí… Stačí pár slov.'
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit()
        }}
      />
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        {!fixedItemId && items && (
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <span className="shrink-0 text-sm text-warm">Týká se:</span>
            <div className="sm:max-w-xs sm:flex-1">
              <ItemSelect items={items} value={target} onChange={setTarget} />
            </div>
            {target === NEW_ITEM && (
              <input
                className="input py-1.5 text-sm sm:flex-1"
                placeholder="Název, např. Oprava chodníku u školy"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                autoFocus
              />
            )}
          </div>
        )}
        <button className="btn-primary sm:ml-auto" onClick={submit} disabled={saving || !text.trim()}>
          {saving ? 'Ukládám…' : 'Zapsat'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red">{error}</p>}
    </div>
  )
}

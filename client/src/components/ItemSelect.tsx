import type { Item } from '@/lib/types'
import { PHASES } from '@/lib/phases'

export const NEW_ITEM = 'new'

// Pick a věc, "nothing" (''), or NEW_ITEM to create one on the spot.
export function ItemSelect({
  items,
  value,
  onChange,
  allowNew = true,
  emptyLabel = 'Nic konkrétního',
}: {
  items: Item[]
  value: string
  onChange: (v: string) => void
  allowNew?: boolean
  emptyLabel?: string
}) {
  return (
    <select className="input py-1.5 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {allowNew && <option value={NEW_ITEM}>+ Nová věc…</option>}
      {PHASES.map((p) => {
        const inPhase = items.filter((i) => i.phase === p.key)
        if (!inPhase.length) return null
        return (
          <optgroup key={p.key} label={p.label}>
            {inPhase.map((i) => (
              <option key={i.id} value={String(i.id)}>
                {i.title}
              </option>
            ))}
          </optgroup>
        )
      })}
    </select>
  )
}

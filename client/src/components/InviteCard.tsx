import { useState } from 'react'
import { api } from '@/lib/api'
import type { Poll } from '@/lib/types'
import { relative, slotLong } from '@/lib/format'

const DURATIONS = [
  { minutes: 60, label: '1 hodina' },
  { minutes: 90, label: '1,5 hodiny' },
  { minutes: 120, label: '2 hodiny' },
  { minutes: 180, label: '3 hodiny' },
]
const DEFAULT_PLACE = 'Obecní úřad Lukovany'

// Once the termín is chosen, the organizer sends a calendar invitation from the obec's mailbox.
// Everyone else only sees that it went out (and the Teams link, if there is one).
export function InviteCard({ poll, isOrganizer, onSent }: { poll: Poll; isOrganizer: boolean; onSent: (p: Poll) => void }) {
  const inv = poll.invite
  const past = poll.chosenDate!.slice(0, 10) < new Date().toLocaleDateString('en-CA')
  const [editing, setEditing] = useState(false)

  if (!inv.available && !inv.sentAt) return null
  if (!isOrganizer && !inv.sentAt) return null

  const showForm = isOrganizer && inv.available && !past && (!inv.sentAt || editing)

  return (
    <div className="mt-4 rounded-md bg-cream/60 p-4">
      {inv.sentAt && !editing && (
        <div>
          <p className="font-semibold">
            Pozvánka do kalendáře odešla {relative(inv.sentAt)}
          </p>
          <p className="mt-1 text-sm text-warm">
            Z {inv.from} pro {inv.to}: {inv.location}
            {inv.online ? ', i přes Teams' : ', jen osobně'}.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {inv.joinUrl && (
              <a className="btn bg-[#5b5fc7] text-white hover:bg-[#4f52b2]" href={inv.joinUrl} target="_blank" rel="noreferrer">
                Připojit se přes Teams
              </a>
            )}
            {isOrganizer && inv.available && !past && (
              <button className="btn-ghost ring-1 ring-black/10" onClick={() => setEditing(true)}>
                Změnit pozvánku
              </button>
            )}
          </div>
        </div>
      )}
      {showForm && <InviteForm poll={poll} onCancel={inv.sentAt ? () => setEditing(false) : undefined} onSent={(p) => (setEditing(false), onSent(p))} />}
    </div>
  )
}

function InviteForm({ poll, onSent, onCancel }: { poll: Poll; onSent: (p: Poll) => void; onCancel?: () => void }) {
  const inv = poll.invite
  const [online, setOnline] = useState(inv.online)
  const [location, setLocation] = useState(inv.location ?? DEFAULT_PLACE)
  const [minutes, setMinutes] = useState(inv.minutes ?? 120)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')


  const send = async () => {
    setSending(true)
    setError('')
    try {
      onSent(await api.sendInvite(poll.slug, { online, location: location.trim(), minutes }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  const switchingOffTeams = inv.sentAt && inv.online && !online

  return (
    <div>
      <p className="font-semibold">{inv.sentAt ? 'Změnit pozvánku' : 'Poslat pozvánku do kalendáře'}</p>
      <p className="text-sm text-warm">
        Z {inv.from} pro {inv.to} na {slotLong(poll.chosenDate!)}. Kdo ji přijme, má schůzku v kalendáři.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jak se sejdeme">
        {[
          { value: false, title: 'Jen osobně', hint: 'na místě' },
          { value: true, title: 'Osobně i Teams', hint: 'kdo nemůže přijít, připojí se' },
        ].map((o) => (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={online === o.value}
            onClick={() => setOnline(o.value)}
            className={`rounded-md p-3 text-left transition-colors ${
              online === o.value ? 'bg-green text-white shadow-sm' : 'bg-white ring-1 ring-black/15 hover:ring-green'
            }`}
          >
            <div className="font-semibold">{o.title}</div>
            <div className={`text-xs ${online === o.value ? 'text-white/80' : 'text-warm'}`}>{o.hint}</div>
          </button>
        ))}
      </div>
      {switchingOffTeams && (
        <p className="mt-2 text-sm text-warm">Teams z pozvánky odebrat nejde: stará se všem zruší a přijde nová.</p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="text-sm font-semibold">Kde</span>
          <input className="input mt-1" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Jak dlouho</span>
          <select className="input mt-1" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {DURATIONS.map((d) => (
              <option key={d.minutes} value={d.minutes}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>


      {error && <p className="mt-3 text-sm text-red">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" disabled={sending || !location.trim()} onClick={send}>
          {sending ? 'Posílám…' : inv.sentAt ? 'Poslat změnu' : 'Poslat pozvánku'}
        </button>
        {onCancel && (
          <button className="btn-ghost" onClick={onCancel}>
            Zpět
          </button>
        )}
      </div>
    </div>
  )
}

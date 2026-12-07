import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import type { PollSummary } from '@/lib/types'
import { dayMonth, isoDay, longDay, POLL_HOURS, relative, slotDay, slotKey, slotLong, weekdayShort } from '@/lib/format'

const WEEKS = 4
const MAX_PAGES = 13 // about a year ahead, the server's limit
const WEEKDAYS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']

// Four whole weeks (Monday first); page 0 starts with the week of tomorrow.
function calendar(page: number) {
  const first = new Date()
  first.setHours(0, 0, 0, 0)
  first.setDate(first.getDate() + 1)
  const start = new Date(first)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + page * WEEKS * 7)
  const days: { iso: string; date: Date; enabled: boolean }[] = []
  for (let i = 0; i < WEEKS * 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    days.push({ iso: isoDay(d), date: d, enabled: d >= first })
  }
  return days
}

// "prosinec" or "prosinec–leden" for the weeks on show.
function monthLabel(days: { date: Date }[]) {
  const m = (d: Date) => d.toLocaleDateString('cs-CZ', { month: 'long' })
  const a = m(days[0].date)
  const b = m(days[days.length - 1].date)
  return a === b ? a : `${a}–${b}`
}

function NewPoll() {
  const navigate = useNavigate()
  const [page, setPage] = useState(0)
  const days = useMemo(() => calendar(page), [page])
  const [title, setTitle] = useState('Schůzka zastupitelů')
  // Chosen day → its hour slots. A new day gets every slot; untick the ones that don't suit.
  const [picked, setPicked] = useState<Record<string, number[]>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pickedDays = Object.keys(picked).sort()

  const toggle = (iso: string) =>
    setPicked(({ [iso]: had, ...rest }) => (had ? rest : { ...rest, [iso]: POLL_HOURS }))

  const toggleHour = (iso: string, h: number) =>
    setPicked(({ [iso]: hours, ...rest }) => {
      const next = hours.includes(h) ? hours.filter((x) => x !== h) : [...hours, h].sort()
      return next.length ? { ...rest, [iso]: next } : rest
    })

  const weekdays = days.filter((d) => d.enabled && d.date.getDay() >= 1 && d.date.getDay() <= 5).map((d) => d.iso)
  const allWeekdays = weekdays.length > 0 && weekdays.every((d) => picked[d])
  const toggleWeekdays = () =>
    setPicked((p) => {
      const next = { ...p }
      for (const d of weekdays) {
        if (allWeekdays) delete next[d]
        else next[d] ??= POLL_HOURS
      }
      return next
    })

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const slots = pickedDays.flatMap((d) => picked[d].map((h) => slotKey(d, h)))
      const poll = await api.createPoll(title, slots)
      navigate(`/termin/${poll.slug}?nove=1`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <section className="card p-5">
      <h2 className="text-xl font-bold">Nové hlasování</h2>
      <p className="mt-1 text-sm text-warm">
        Vyberte dny a u každého hodiny mezi <strong>17:00 a 19:00</strong>, které připadají v úvahu. Pak pošlete odkaz
        do WhatsAppu.
      </p>

      <label className="mt-4 block">
        <span className="text-sm font-semibold text-warm">Co se bude řešit</span>
        <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      </label>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex w-full items-center justify-between gap-1">
          <button
            className="h-9 w-9 rounded-md text-lg text-warm ring-1 ring-black/10 hover:ring-green disabled:opacity-30"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
            aria-label="Předchozí týdny"
          >
            ‹
          </button>
          <span className="text-center font-semibold capitalize">
            {monthLabel(days)}
          </span>
          <button
            className="h-9 w-9 rounded-md text-lg text-warm ring-1 ring-black/10 hover:ring-green disabled:opacity-30"
            disabled={page >= MAX_PAGES - 1}
            onClick={() => setPage(page + 1)}
            aria-label="Další týdny"
          >
            ›
          </button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-center text-xs font-semibold uppercase text-warm/60">
            {w}
          </div>
        ))}
        {days.map((d) => {
          const on = !!picked[d.iso]
          const weekend = d.date.getDay() === 0 || d.date.getDay() === 6
          return (
            <button
              key={d.iso}
              disabled={!d.enabled}
              onClick={() => toggle(d.iso)}
              aria-pressed={on}
              aria-label={longDay(d.iso)}
              className={`flex aspect-square flex-col items-center justify-center rounded-md text-sm transition-colors sm:aspect-[4/3] ${
                !d.enabled
                  ? 'text-black/20'
                  : on
                    ? 'bg-green font-bold text-white shadow-sm'
                    : `bg-white ring-1 ring-black/10 hover:ring-green ${weekend ? 'text-warm/60' : 'text-charcoal'}`
              }`}
            >
              <span className="text-base font-semibold leading-none sm:text-lg">{d.date.getDate()}</span>
              <span className={`mt-0.5 text-[10px] leading-none ${on ? 'text-white/80' : 'text-warm/50'}`}>
                {d.date.getDate() === 1 || d === days[0] ? d.date.toLocaleDateString('cs-CZ', { month: 'short' }) : ''}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-2 text-right">
        <button className="text-sm font-semibold text-green hover:underline" onClick={toggleWeekdays}>
          {allWeekdays ? 'Zrušit všední dny' : 'Všechny všední dny v těchto týdnech'}
        </button>
      </div>

      {pickedDays.length > 0 && (
        <div className="mt-4">
          <span className="text-sm font-semibold text-warm">Časy</span>
          <ul className="mt-1 divide-y divide-black/5">
            {pickedDays.map((d) => (
              <li key={d} className="flex items-center gap-2 py-2">
                <span className="w-20 shrink-0 text-sm">
                  <span className="capitalize">{weekdayShort(d)}</span> {dayMonth(d)}
                </span>
                {POLL_HOURS.map((h) => {
                  const on = picked[d].includes(h)
                  return (
                    <button
                      key={h}
                      onClick={() => toggleHour(d, h)}
                      aria-pressed={on}
                      className={`rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${
                        on ? 'bg-green text-white' : 'bg-white text-warm/60 ring-1 ring-black/10 hover:ring-green'
                      }`}
                    >
                      {h}:00–{h + 1}:00
                    </button>
                  )
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-red">{error}</p>}

      <button className="btn-primary mt-4 w-full sm:w-auto" disabled={!pickedDays.length || busy} onClick={create}>
        Vytvořit odkaz pro hlasování
      </button>
    </section>
  )
}

function PollRow({ poll, onChange }: { poll: PollSummary; onChange: () => void }) {
  const first = slotDay(poll.dates[0])
  const last = slotDay(poll.dates[poll.dates.length - 1])
  const days = new Set(poll.dates.map(slotDay)).size
  const past = last < isoDay(new Date())
  const remove = async () => {
    if (!confirm(`Smazat hlasování „${poll.title}“ i s hlasy?${poll.chosenDate ? " Pokud odešla pozvánka do kalendáře, všem se zruší." : ""}`)) return
    await api.deletePoll(poll.slug)
    onChange()
  }
  return (
    <div className="flex items-start gap-3 py-3">
      <Link to={`/termin/${poll.slug}`} className="min-w-0 flex-1 group">
        <div className="font-semibold group-hover:text-green">{poll.title}</div>
        <div className="mt-0.5 text-sm text-warm">
          {poll.chosenDate ? (
            <span className="font-semibold text-green-dark">Termín: {slotLong(poll.chosenDate)}</span>
          ) : past ? (
            <span className="text-warm/60">Nabízené dny už uplynuly</span>
          ) : (
            <>
              {days} {days === 1 ? 'večer' : days < 5 ? 'večery' : 'večerů'}, {dayMonth(first)}
              {first !== last && `–${dayMonth(last)}`}
            </>
          )}
        </div>
        <div className="mt-0.5 text-xs text-warm/60">
          {poll.voters.length ? `Hlasovali: ${poll.voters.join(', ')}` : 'Zatím nikdo nehlasoval'} · založil(a){' '}
          {poll.createdBy} {relative(poll.createdAt)}
        </div>
      </Link>
      <button className="shrink-0 text-xs text-warm/50 hover:text-red" onClick={remove}>
        Smazat
      </button>
    </div>
  )
}

export function Terminy() {
  const [polls, setPolls] = useState<PollSummary[] | null>(null)
  const load = () => api.polls().then(setPolls)
  useEffect(() => {
    load()
  }, [])

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Kdy se sejdeme</h1>
        <p className="mt-1 text-warm">Navrhněte pár večerů, pošlete odkaz a každý si naklikne, kdy může.</p>
      </div>
      <NewPoll />
      {polls && polls.length > 0 && (
        <section>
          <h2 className="border-b border-black/10 pb-1 font-sans text-sm font-bold uppercase tracking-wider text-warm/70">
            Hlasování
          </h2>
          <div className="divide-y divide-black/5">
            {polls.map((p) => (
              <PollRow key={p.slug} poll={p} onChange={load} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

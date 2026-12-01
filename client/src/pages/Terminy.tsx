import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '@/lib/api'
import type { PollSummary } from '@/lib/types'
import { dayMonth, isoDay, longDay, relative, weekdayShort } from '@/lib/format'

const DAYS_AHEAD = 14
const WEEKDAYS = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']

// Whole weeks (Monday first) covering tomorrow … today + 14.
function calendar() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const first = new Date(today)
  first.setDate(first.getDate() + 1)
  const last = new Date(today)
  last.setDate(last.getDate() + DAYS_AHEAD)
  const start = new Date(first)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const days: { iso: string; date: Date; enabled: boolean }[] = []
  for (const d = new Date(start); d <= last || d.getDay() !== 1; d.setDate(d.getDate() + 1)) {
    days.push({ iso: isoDay(d), date: new Date(d), enabled: d >= first && d <= last })
  }
  return days
}

function NewPoll() {
  const navigate = useNavigate()
  const days = useMemo(calendar, [])
  const [title, setTitle] = useState('Schůzka zastupitelů')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const toggle = (iso: string) =>
    setPicked((p) => (p.includes(iso) ? p.filter((d) => d !== iso) : [...p, iso].sort()))

  const weekdays = days.filter((d) => d.enabled && d.date.getDay() >= 1 && d.date.getDay() <= 5).map((d) => d.iso)

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const poll = await api.createPoll(title, picked)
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
        Vyberte večery, které připadají v úvahu. Vždy <strong>17:00–19:00</strong>. Pak pošlete odkaz do WhatsAppu.
      </p>

      <label className="mt-4 block">
        <span className="text-sm font-semibold text-warm">Co se bude řešit</span>
        <input className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      </label>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm font-semibold text-warm">Dny na příští dva týdny</span>
        <button
          className="text-sm font-semibold text-green hover:underline"
          onClick={() => setPicked(picked.length === weekdays.length ? [] : weekdays)}
        >
          {picked.length === weekdays.length ? 'Zrušit výběr' : 'Všechny všední dny'}
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} className="pb-1 text-center text-xs font-semibold uppercase text-warm/60">
            {w}
          </div>
        ))}
        {days.map((d) => {
          const on = picked.includes(d.iso)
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

      {picked.length > 0 && (
        <p className="mt-3 text-sm text-warm">
          Vybráno {picked.length}: {picked.map((d) => `${weekdayShort(d)} ${dayMonth(d)}`).join(', ')}
        </p>
      )}
      {error && <p className="mt-3 text-sm text-red">{error}</p>}

      <button className="btn-primary mt-4 w-full sm:w-auto" disabled={!picked.length || busy} onClick={create}>
        Vytvořit odkaz pro hlasování
      </button>
    </section>
  )
}

function PollRow({ poll, onChange }: { poll: PollSummary; onChange: () => void }) {
  const past = poll.dates[poll.dates.length - 1] < isoDay(new Date())
  const remove = async () => {
    if (!confirm(`Smazat hlasování „${poll.title}“ i s hlasy?`)) return
    await api.deletePoll(poll.slug)
    onChange()
  }
  return (
    <div className="flex items-start gap-3 py-3">
      <Link to={`/termin/${poll.slug}`} className="min-w-0 flex-1 group">
        <div className="font-semibold group-hover:text-green">{poll.title}</div>
        <div className="mt-0.5 text-sm text-warm">
          {poll.chosenDate ? (
            <span className="font-semibold text-green-dark">Termín: {longDay(poll.chosenDate)} v 17:00</span>
          ) : past ? (
            <span className="text-warm/60">Nabízené dny už uplynuly</span>
          ) : (
            <>
              {poll.dates.length} {poll.dates.length === 1 ? 'večer' : poll.dates.length < 5 ? 'večery' : 'večerů'},{' '}
              {dayMonth(poll.dates[0])}–{dayMonth(poll.dates[poll.dates.length - 1])}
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

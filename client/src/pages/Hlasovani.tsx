import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import type { Poll } from '@/lib/types'
import { useUser } from '@/lib/user'
import { dayMonth, isoDay, slotDay, slotLong, slotRange, weekday } from '@/lib/format'
import { InviteCard } from '@/components/InviteCard'

// The voter's name and edit key live in this browser, so they can come back and change the answer.
interface Stored {
  name: string
  key: string
}
const storeKey = (slug: string) => `termin:${slug}`
function readStored(slug: string): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(storeKey(slug)) ?? 'null')
  } catch {
    return null
  }
}
function writeStored(slug: string, s: Stored) {
  try {
    localStorage.setItem(storeKey(slug), JSON.stringify(s))
  } catch {
    // Private mode: the vote is saved, it just cannot be edited from here later.
  }
}

const same = (a: string, b: string) => a.toLocaleLowerCase('cs') === b.toLocaleLowerCase('cs')

function Share({ poll, highlight }: { poll: Poll; highlight: boolean }) {
  const [copied, setCopied] = useState(false)
  const url = `${location.origin}/termin/${poll.slug}`
  const text = `${poll.title}: kdy se sejdeme? Klikněte, kdy můžete:\n${url}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      prompt('Zkopírujte odkaz:', url)
    }
  }

  return (
    <div className={`rounded-md p-4 ${highlight ? 'border border-green/30 bg-green-light/60' : 'bg-cream/60'}`}>
      {highlight && <p className="mb-3 font-semibold text-green-dark">Hotovo. Teď pošlete odkaz zastupitelům.</p>}
      <div className="flex flex-wrap gap-2">
        <a
          className="btn bg-[#25D366] text-white hover:bg-[#1da851]"
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
        >
          Poslat do WhatsAppu
        </a>
        <button className="btn bg-white text-charcoal ring-1 ring-black/10 hover:ring-green" onClick={copy}>
          {copied ? 'Zkopírováno ✓' : 'Kopírovat odkaz'}
        </button>
      </div>
    </div>
  )
}

export function Hlasovani() {
  const slug = useParams().slug!
  const [params] = useSearchParams()
  const { me } = useUser()
  const signedIn = !!me && !me.mustChangePassword

  const [poll, setPoll] = useState<Poll | null>(null)
  const [error, setError] = useState('')
  const [stored, setStored] = useState<Stored | null>(() => readStored(slug))
  const [name, setName] = useState(() => readStored(slug)?.name ?? '')
  const [editingName, setEditingName] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    api
      .poll(slug)
      .then(setPoll)
      .catch((e) => setError(e.message))
  }, [slug])

  useEffect(() => {
    load()
    // Others vote meanwhile: refresh when the person comes back to the tab, and now and then.
    const onFocus = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onFocus)
    const t = setInterval(onFocus, 30_000)
    return () => {
      document.removeEventListener('visibilitychange', onFocus)
      clearInterval(t)
    }
  }, [load])

  // A signed-in council member votes under their own name by default.
  useEffect(() => {
    if (!name && signedIn) setName(me!.name)
  }, [signedIn, me, name])

  if (error)
    return (
      <Shell>
        <p className="text-red">{error}</p>
      </Shell>
    )
  if (!poll) return <Shell />

  const voterName = (stored?.name ?? (signedIn ? me!.name : '')).trim()
  const myVote = voterName ? poll.votes.find((v) => same(v.name, voterName)) : undefined
  const myDates = myVote?.dates ?? []
  const closed = !!poll.chosenDate
  const today = isoDay(new Date())
  const max = Math.max(0, ...poll.dates.map((d) => poll.votes.filter((v) => v.dates.includes(d)).length))
  const askName = !myVote || editingName
  const days = [...new Set(poll.dates.map(slotDay))]

  const save = async (dates: string[]) => {
    const n = name.trim()
    if (!n) {
      setSaveError('Nejdřív napište své jméno.')
      nameInput.current?.focus()
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const res = await api.vote(slug, { name: n, dates, key: stored?.key })
      const s = { name: n, key: res.key }
      writeStored(slug, s)
      setStored(s)
      setPoll(res.poll)
      setEditingName(false)
    } catch (e) {
      setSaveError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const toggle = (d: string) => save(myDates.includes(d) ? myDates.filter((x) => x !== d) : [...myDates, d])

  const choose = async (d: string | null) => {
    if (d && !confirm(`Vybrat ${slotLong(d)}? Hlasování se uzavře a termín se zapíše do deníku.`)) return
    if (!d && poll.invite.sentAt && !confirm('Pozvánka do kalendáře už odešla. Zrušením výběru se všem pozvaným zruší. Pokračovat?'))
      return
    setPoll(await api.choosePollDate(slug, d))
  }

  return (
    <Shell>
      <h1 className="text-3xl font-bold">{poll.title}</h1>
      <p className="mt-1 text-warm">
        Kdy se sejdeme? Navrhuje {poll.createdBy}.
      </p>

      {closed && (
        <div className="mt-5 rounded-md bg-green p-5 text-white shadow-soft">
          <div className="text-sm font-semibold uppercase tracking-wider text-white/80">Termín je vybraný</div>
          <div className="mt-1 font-serif text-2xl font-bold">
            <span className="capitalize">{weekday(slotDay(poll.chosenDate!))}</span> {dayMonth(slotDay(poll.chosenDate!))},{' '}
            {slotRange(poll.chosenDate!)}
          </div>
          {signedIn && (
            <button className="mt-3 text-sm text-white/80 underline hover:text-white" onClick={() => choose(null)}>
              Zrušit výběr a hlasovat dál
            </button>
          )}
        </div>
      )}

      {signedIn && closed && <InviteCard poll={poll} isOrganizer={me!.name === poll.createdBy} onSent={setPoll} />}

      {signedIn && !closed && (
        <div className="mt-5">
          <Share poll={poll} highlight={params.has('nove')} />
        </div>
      )}

      {!closed && (
        <div className="mt-6">
          {askName ? (
            <label className="block">
              <span className="font-semibold">Jak se jmenujete?</span>
              <input
                ref={nameInput}
                className="input mt-1 text-lg"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jméno a příjmení"
                maxLength={60}
                autoComplete="name"
              />
              <span className="mt-1 block text-sm text-warm/70">
                {myVote && editingName ? 'Uloží se při dalším kliknutí na čas.' : 'Pak klikněte na časy, kdy můžete.'}
              </span>
            </label>
          ) : (
            <p className="text-warm">
              Hlasujete jako <strong className="text-charcoal">{myVote!.name}</strong>
              {!signedIn && (
                <button className="ml-2 text-sm text-green hover:underline" onClick={() => setEditingName(true)}>
                  změnit jméno
                </button>
              )}
            </p>
          )}
          {saveError && <p className="mt-2 text-sm text-red">{saveError}</p>}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {days.map((day) => (
          <div key={day} className={`card p-3 sm:p-4 ${closed && slotDay(poll.chosenDate!) !== day ? 'opacity-60' : ''}`}>
            <div className="font-semibold">
              <span className="capitalize">{weekday(day)}</span> <span className="font-normal text-warm">{dayMonth(day)}</span>
            </div>
            <div className="mt-1 divide-y divide-black/5">
              {poll.dates
                .filter((d) => slotDay(d) === day)
                .map((d) => {
                  const yes = poll.votes.filter((v) => v.dates.includes(d))
                  const no = poll.votes.filter((v) => !v.dates.includes(d))
                  const mine = myDates.includes(d)
                  const best = yes.length > 0 && yes.length === max
                  const chosen = poll.chosenDate === d
                  const past = day < today
                  return (
                    <div
                      key={d}
                      className={`flex items-center gap-3 py-2.5 ${chosen ? '-mx-2 rounded-md px-2 ring-2 ring-green' : ''}`}
                    >
                      <div className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums sm:w-28">{slotRange(d)}</div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          {yes.length ? (
                            <>
                              <span className={`text-lg font-bold ${best ? 'text-green' : 'text-charcoal'}`}>{yes.length}</span>
                              <span className="text-sm text-warm">{yes.length >= 2 && yes.length <= 4 ? 'můžou' : 'může'}</span>
                            </>
                          ) : (
                            <span className="text-sm text-warm/60">zatím nikdo</span>
                          )}
                          {best && poll.votes.length > 1 && !closed && (
                            <span className="rounded-full bg-green-light px-2 py-0.5 text-xs font-semibold text-green-dark">
                              nejvíc lidí
                            </span>
                          )}
                        </div>
                        {yes.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {yes.map((v) => (
                              <span key={v.name} className="rounded-full bg-green-light px-2 py-0.5 text-xs text-green-dark">
                                {v.name}
                              </span>
                            ))}
                          </div>
                        )}
                        {no.length > 0 && (
                          <div className="mt-1 text-xs text-warm/60">Nemůže: {no.map((v) => v.name).join(', ')}</div>
                        )}
                        {signedIn && !closed && poll.votes.length > 0 && (
                          <button className="mt-1 text-xs font-semibold text-green hover:underline" onClick={() => choose(d)}>
                            Vybrat tento termín
                          </button>
                        )}
                      </div>

                      {!closed && (
                        <button
                          disabled={saving || past}
                          onClick={() => toggle(d)}
                          aria-pressed={mine}
                          aria-label={`Můžu ${slotLong(d)}`}
                          className={`flex h-14 w-20 shrink-0 flex-col items-center justify-center rounded-md text-sm font-semibold transition-colors sm:w-24 ${
                            mine ? 'bg-green text-white shadow-sm' : 'bg-white text-warm ring-1 ring-black/15 hover:ring-green'
                          }`}
                        >
                          <span className="text-xl leading-none">{mine ? '✓' : '+'}</span>
                          <span className="mt-0.5">{mine ? 'Můžu' : 'Můžu?'}</span>
                        </button>
                      )}
                    </div>
                  )
                })}
            </div>
          </div>
        ))}
      </div>

      {!closed && (
        <div className="mt-4 text-center">
          {myVote && myDates.length === 0 ? (
            <p className="text-sm text-warm">Uloženo: nemůžete ani jeden z těchto časů.</p>
          ) : (
            !myVote && (
              <button className="text-sm text-warm underline hover:text-charcoal" onClick={() => save([])}>
                Nemůžu ani jeden z těchto časů
              </button>
            )
          )}
          {myVote && myDates.length > 0 && (
            <p className="text-sm text-green-dark">Uloženo ✓ Ostatní vidí vaše odpovědi.</p>
          )}
        </div>
      )}

      <p className="mt-8 text-center text-sm text-warm/70">
        {poll.votes.length
          ? `Hlasovali (${poll.votes.length}): ${poll.votes.map((v) => v.name).join(', ')}`
          : 'Zatím nikdo nehlasoval. Buďte první.'}
      </p>
    </Shell>
  )
}

function Shell({ children }: { children?: React.ReactNode }) {
  const { me } = useUser()
  return (
    <div className="min-h-screen">
      <header className="border-b border-black/5 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-2.5 px-4 py-2">
          <img src="/znak.png" alt="Znak obce Lukovany" className="h-10 w-auto" />
          <div className="leading-tight">
            <div className="font-serif text-lg font-bold">Kdy se sejdeme</div>
            <div className="text-xs font-semibold uppercase tracking-wider text-green">Obec Lukovany</div>
          </div>
          {me && !me.mustChangePassword && (
            <Link to="/terminy" className="ml-auto text-sm text-warm hover:text-green">
              ← Deník
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">{children}</main>
    </div>
  )
}

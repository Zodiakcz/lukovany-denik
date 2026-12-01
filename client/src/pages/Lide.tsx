import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Person } from '@/lib/types'
import { relative } from '@/lib/format'
import { useUser } from '@/lib/user'
import { Secret } from '@/components/Secret'

// The link for the council's WhatsApp group. People already on the list register through it.
function Invite() {
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    api.inviteCode().then((r) => setCode(r.code))
  }, [])
  if (!code) return null

  const url = `${window.location.origin}/registrace?kod=${code}`
  const text = `Deník obce Lukovany: otevřete odkaz, zadejte svůj e-mail a zvolte si heslo.
${url}`
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => null)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const renew = async () => {
    if (!confirm('Vytvořit nový odkaz? Ten současný přestane fungovat.')) return
    setCode((await api.renewInviteCode()).code)
  }

  return (
    <section className="card p-5">
      <h2 className="text-xl font-bold">Odkaz pro registraci</h2>
      <p className="mt-2 text-sm text-warm">
        Pošlete ho do skupiny zastupitelů. Kdo je níže v seznamu a ještě se nepřihlásil, zadá svůj e-mail, zvolí si
        heslo a je uvnitř. Bez odkazu se zaregistrovat nejde, takže nestačí znát něčí e-mail.
      </p>
      <code className="mt-3 block break-all rounded-md bg-cream px-3 py-2 font-mono text-sm">{url}</code>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a
          className="btn bg-[#25D366] text-white hover:bg-[#1da851]"
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
        >
          Poslat do WhatsAppu
        </a>
        <button className="btn-ghost ring-1 ring-black/10" onClick={copy}>
          {copied ? 'Zkopírováno' : 'Kopírovat'}
        </button>
        <button className="ml-auto text-xs text-warm/60 hover:text-red" onClick={renew}>
          Nový odkaz
        </button>
      </div>
    </section>
  )
}

function AddMany({ onAdded }: { onAdded: () => void }) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<{ added: string[]; skipped: { line: string; reason: string }[] } | null>(null)
  const submit = async () => {
    const r = await api.addPeople(text)
    setResult(r)
    setText(r.skipped.map((s) => s.line).join('\n'))
    onAdded()
  }
  return (
    <details className="card p-5">
      <summary className="cursor-pointer text-xl font-bold font-serif">Přidat víc lidí najednou</summary>
      <p className="mt-2 text-sm text-warm">
        Na každý řádek jméno a e-mail, třeba <code>Vendula Klušáková, vendula@seznam.cz</code>. Hesla nedostanou,
        zaregistrují se přes odkaz výše.
      </p>
      <textarea
        className="input mt-3 min-h-32 font-mono text-sm"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'Jméno Příjmení, email@example.cz'}
      />
      {result && (
        <div className="mt-2 text-sm">
          {result.added.length > 0 && <p className="text-green-dark">Přidáno: {result.added.join(', ')}</p>}
          {result.skipped.map((s) => (
            <p key={s.line} className="text-red">
              {s.line}: {s.reason}
            </p>
          ))}
        </div>
      )}
      <button className="btn-primary mt-3" disabled={!text.trim()} onClick={submit}>
        Přidat
      </button>
    </details>
  )
}

// Správce only: add people, hand out temporary passwords, switch people off.
export function Lide() {
  const { me } = useUser()
  const [people, setPeople] = useState<Person[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [isAdmin, setIsAdmin] = useState(false)
  const [handover, setHandover] = useState<{ name: string; email: string; password: string } | null>(null)
  const [error, setError] = useState('')

  const load = () => api.people().then(setPeople)
  useEffect(() => {
    load()
  }, [])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const { password } = await api.addPerson({ name, email, isAdmin })
      setHandover({ name, email, password })
      setName('')
      setEmail('')
      setIsAdmin(false)
      load()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const reset = async (p: Person) => {
    if (!confirm(`Nastavit ${p.name} nové dočasné heslo? Odhlásí se ze všech zařízení a zruší se i propojení s AI.`)) return
    const { password } = await api.resetPassword(p.id)
    setHandover({ name: p.name, email: p.email, password })
    load()
  }

  const toggleActive = async (p: Person) => {
    if (p.active && !confirm(`Vypnout přístup pro ${p.name}? Okamžitě se odhlásí. Záznamy v deníku zůstanou.`)) return
    await api.updatePerson(p.id, { active: !p.active })
    load()
  }

  const toggleAdmin = async (p: Person) => {
    await api.updatePerson(p.id, { isAdmin: !p.isAdmin })
    load()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">Lidé</h1>

      <Invite />

      {handover && (
        <div className="card space-y-3 border border-green/30 p-5">
          <h2 className="text-xl font-bold">{handover.name}</h2>
          <p className="text-sm text-warm">
            Tyto údaje předejte osobně, SMS nebo WhatsAppem. Při prvním přihlášení si nastaví vlastní heslo.
          </p>
          <Secret label="E-mail" value={handover.email} />
          <Secret label="Dočasné heslo" value={handover.password} />
          <Secret label="Adresa" value={window.location.origin} />
          <button className="btn-primary" onClick={() => setHandover(null)}>
            Předáno
          </button>
        </div>
      )}

      <form onSubmit={add} className="card p-5">
        <h2 className="text-xl font-bold">Přidat člověka</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input className="input" placeholder="Jméno a příjmení" value={name} onChange={(e) => setName(e.target.value)} />
          <input
            className="input"
            type="email"
            placeholder="E-mail (jakýkoliv)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-warm">
          <input type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
          Správce (může přidávat lidi a měnit jim hesla)
        </label>
        {error && <p className="mt-2 text-sm text-red">{error}</p>}
        <button className="btn-primary mt-4" disabled={!name.trim() || !email.trim()}>
          Přidat a vytvořit dočasné heslo
        </button>
      </form>

      <AddMany onAdded={load} />

      <ul className="card divide-y divide-black/5">
        {people.map((p) => (
          <li key={p.id} className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center ${p.active ? '' : 'opacity-50'}`}>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {p.name}
                {p.isAdmin && <span className="ml-2 rounded-full bg-cream px-2 py-0.5 text-xs text-warm">správce</span>}
                {!p.active && <span className="ml-2 text-xs text-red">vypnuto</span>}
              </div>
              <div className="text-xs text-warm/70">
                {p.email} ·{' '}
                {p.mustChangePassword && !p.lastLoginAt
                  ? 'čeká na registraci'
                  : p.mustChangePassword
                    ? 'má dočasné heslo'
                  : p.lastLoginAt
                    ? `přihlášen(a) ${relative(p.lastLoginAt)}`
                    : 'zatím nepřihlášen(a)'}
                {p.devices > 0 && ` · zařízení: ${p.devices}`}
              </div>
            </div>
            {p.id !== me?.id && (
              <div className="flex flex-wrap gap-3 text-sm">
                {p.active && (
                  <button className="text-warm hover:text-green" onClick={() => reset(p)}>
                    Nové heslo
                  </button>
                )}
                {p.active && (
                  <button className="text-warm hover:text-green" onClick={() => toggleAdmin(p)}>
                    {p.isAdmin ? 'Odebrat správce' : 'Udělat správcem'}
                  </button>
                )}
                <button className="text-warm hover:text-red" onClick={() => toggleActive(p)}>
                  {p.active ? 'Vypnout' : 'Zapnout'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

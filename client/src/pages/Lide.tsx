import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Person } from '@/lib/types'
import { relative } from '@/lib/format'
import { useUser } from '@/lib/user'
import { Secret } from '@/components/Secret'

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
                {p.mustChangePassword
                  ? 'čeká na první přihlášení'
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

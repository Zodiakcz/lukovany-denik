import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { useUser } from '@/lib/user'

// Opened from the link in the council's WhatsApp group: e-mail, own password, and you're in.
export function Registrace() {
  const code = useSearchParams()[0].get('kod') ?? ''
  const navigate = useNavigate()
  const { refresh } = useUser()
  const [email, setEmail] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>) => {
    setError('')
    setActive(false)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
      if ((e as Error).message.startsWith('Tenhle účet už je aktivní')) setActive(true)
    } finally {
      setBusy(false)
    }
  }

  const check = (e: React.FormEvent) => {
    e.preventDefault()
    run(async () => setName((await api.registerCheck(code, email)).name))
  }

  const finish = (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== again) return setError('Hesla se neshodují')
    run(async () => {
      await api.register(code, email, password)
      await refresh()
      navigate('/', { replace: true })
    })
  }

  const toLogin = () => navigate('/', { replace: true })

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="card w-full max-w-sm p-8">
        <img src="/znak.png" alt="Znak obce Lukovany" className="mx-auto h-24 w-auto" />
        <h1 className="mt-4 text-center text-2xl font-bold">Deník obce</h1>
        <p className="text-center text-sm font-semibold uppercase tracking-wider text-green">Lukovany</p>

        {!code ? (
          <p className="mt-6 text-center text-sm text-warm">
            Registrace funguje jen přes odkaz, který správce poslal do skupiny zastupitelů.
          </p>
        ) : name === null ? (
          <form onSubmit={check}>
            <p className="mt-6 text-sm text-warm">Zadejte e-mail, který o vás obec má.</p>
            <label className="mt-4 block text-sm font-semibold text-warm" htmlFor="email">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              className="input mt-1"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
            />
            <button className="btn-primary mt-5 w-full" disabled={busy || !email.trim()}>
              Pokračovat
            </button>
          </form>
        ) : (
          <form onSubmit={finish}>
            <p className="mt-6 text-center">
              Vítejte, <strong>{name}</strong>.
            </p>
            <p className="mt-1 text-center text-sm text-warm">Zvolte si heslo, ať se příště přihlásíte.</p>
            {/* Lets the browser's password manager pair the new password with this e-mail. */}
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            <label className="mt-4 block text-sm font-semibold text-warm" htmlFor="pw">
              Heslo (alespoň 8 znaků)
            </label>
            <input
              id="pw"
              type="password"
              autoComplete="new-password"
              className="input mt-1"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <label className="mt-3 block text-sm font-semibold text-warm" htmlFor="pw2">
              Heslo ještě jednou
            </label>
            <input
              id="pw2"
              type="password"
              autoComplete="new-password"
              className="input mt-1"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
            />
            <button className="btn-primary mt-5 w-full" disabled={busy || !password || !again}>
              Uložit heslo a vstoupit
            </button>
            <button type="button" className="mt-3 w-full text-sm text-warm hover:text-green" onClick={() => setName(null)}>
              ← Jiný e-mail
            </button>
          </form>
        )}

        {error && <p className="mt-3 text-center text-sm text-red">{error}</p>}
        {(active || code) && (
          <button className="mt-6 w-full text-center text-xs text-warm/70 hover:text-green" onClick={toLogin}>
            {active ? 'Přejít na přihlášení →' : 'Už máte heslo? Přihlaste se'}
          </button>
        )}
      </div>
    </div>
  )
}

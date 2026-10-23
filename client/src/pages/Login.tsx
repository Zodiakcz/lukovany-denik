import { useState } from 'react'
import { useUser } from '@/lib/user'

export function Login() {
  const { login } = useUser()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <img src="/znak.png" alt="Znak obce Lukovany" className="mx-auto h-24 w-auto" />
        <h1 className="mt-4 text-center text-2xl font-bold">Deník obce</h1>
        <p className="text-center text-sm font-semibold uppercase tracking-wider text-green">Lukovany</p>

        <label className="mt-6 block text-sm font-semibold text-warm" htmlFor="email">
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
        <label className="mt-4 block text-sm font-semibold text-warm" htmlFor="pw">
          Heslo
        </label>
        <input
          id="pw"
          type="password"
          autoComplete="current-password"
          className="input mt-1"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className="btn-primary mt-5 w-full" disabled={busy || !email || !password}>
          Přihlásit
        </button>
        {error && <p className="mt-3 text-center text-sm text-red">{error}</p>}
        <p className="mt-6 text-center text-xs text-warm/70">Zapomněli jste heslo? Správce vám nastaví nové.</p>
      </form>
    </div>
  )
}

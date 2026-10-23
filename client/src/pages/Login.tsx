import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { useUser } from '@/lib/user'

export function Login() {
  const { login } = useUser()
  const [users, setUsers] = useState<string[]>([])
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api.users().then(setUsers).catch(() => setError('Server neodpovídá'))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await login(name, password)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-8">
        <img src="/znak.png" alt="Znak obce Lukovany" className="mx-auto h-24 w-auto" />
        <h1 className="mt-4 text-center text-2xl font-bold">Deník obce</h1>
        <p className="text-center text-sm font-semibold uppercase tracking-wider text-green">Lukovany</p>

        <p className="mt-6 text-sm font-semibold text-warm">Kdo jste?</p>
        <div className="mt-2 grid grid-cols-1 gap-2">
          {users.map((u) => (
            <button
              type="button"
              key={u}
              onClick={() => setName(u)}
              className={`rounded-md border px-3 py-2 text-left font-semibold transition-colors ${
                name === u ? 'border-green bg-green-light text-green-dark' : 'border-black/10 hover:border-green/50'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        {name && (
          <>
            <label className="mt-5 block text-sm font-semibold text-warm" htmlFor="pw">
              Heslo
            </label>
            <input
              id="pw"
              type="password"
              className="input mt-1"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <button className="btn-primary mt-4 w-full" disabled={!password}>
              Vstoupit
            </button>
          </>
        )}
        {error && <p className="mt-3 text-center text-sm text-red">{error}</p>}
      </form>
    </div>
  )
}

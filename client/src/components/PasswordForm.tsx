import { useState } from 'react'
import { api } from '@/lib/api'

export function PasswordForm({ temporary, onDone }: { temporary?: boolean; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (next !== again) return setError('Nová hesla se neshodují')
    setBusy(true)
    try {
      await api.changePassword(current, next)
      setCurrent('')
      setNext('')
      setAgain('')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <label className="block text-sm font-semibold text-warm">
          {temporary ? 'Dočasné heslo, které jste dostali' : 'Současné heslo'}
        </label>
        <input
          type="password"
          autoComplete="current-password"
          className="input mt-1"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-warm">Nové heslo (alespoň 8 znaků)</label>
        <input
          type="password"
          autoComplete="new-password"
          className="input mt-1"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-warm">Nové heslo ještě jednou</label>
        <input
          type="password"
          autoComplete="new-password"
          className="input mt-1"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red">{error}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={busy || !current || !next || !again}>
        Uložit heslo
      </button>
    </form>
  )
}

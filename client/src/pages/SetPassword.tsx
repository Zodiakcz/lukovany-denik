import { useUser } from '@/lib/user'
import { PasswordForm } from '@/components/PasswordForm'

// Shown instead of the app while the password is still the temporary one from the správce.
export function SetPassword() {
  const { me, refresh, logout } = useUser()
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="card w-full max-w-sm p-8">
        <img src="/znak.png" alt="Znak obce Lukovany" className="mx-auto h-16 w-auto" />
        <h1 className="mt-4 text-center text-2xl font-bold">Vítejte v deníku</h1>
        <p className="mt-1 text-center text-sm font-semibold text-green">{me?.name}</p>
        <p className="mt-3 text-center text-sm text-warm">
          Než začnete, nastavte si vlastní heslo. Dočasné od správce tím přestane platit.
        </p>
        <div className="mt-6">
          <PasswordForm temporary onDone={refresh} />
        </div>
        <button className="mt-6 w-full text-center text-xs text-warm/70 hover:text-red" onClick={logout}>
          Odhlásit
        </button>
      </div>
    </div>
  )
}

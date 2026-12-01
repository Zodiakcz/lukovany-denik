import { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useUser } from '@/lib/user'
import { InstallPrompt } from './InstallPrompt'

const tab = ({ isActive }: { isActive: boolean }) =>
  `relative py-3 font-semibold transition-colors ${
    isActive ? 'text-green after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-green' : 'text-warm hover:text-green'
  }`

export function Layout({ children }: { children: ReactNode }) {
  const { me, logout } = useUser()

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-black/5 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 pt-2">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/znak.png" alt="Znak obce Lukovany" className="h-10 w-auto" />
            <div className="leading-tight">
              <div className="font-serif text-lg font-bold">Deník obce</div>
              <div className="text-xs font-semibold uppercase tracking-wider text-green">Lukovany</div>
            </div>
          </Link>
          <div className="ml-auto flex items-center gap-3 text-sm text-warm">
            <Link to="/ucet" className="hover:text-green">
              <span className="hidden sm:inline">{me?.name} · </span>Můj účet
            </Link>
            <button className="hover:text-red" onClick={logout}>
              Odhlásit
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-6 px-4">
          <NavLink to="/" end className={tab}>
            Deník
          </NavLink>
          <NavLink to="/prehled" className={tab}>
            Přehled věcí
          </NavLink>
          <NavLink to="/terminy" className={tab}>
            Termíny
          </NavLink>
          {me?.isAdmin && (
            <NavLink to="/lide" className={tab}>
              Lidé
            </NavLink>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <InstallPrompt />
    </div>
  )
}

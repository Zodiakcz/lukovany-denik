import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { api } from './api'
import type { Me } from './types'

interface UserContextType {
  me: Me | null
  userName: string | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
}

const UserContext = createContext<UserContextType>(null!)

export function UserProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setMe(await api.me().catch(() => null))
  }, [])

  useEffect(() => {
    refresh().finally(() => setLoading(false))
    // The server says the password is still temporary: re-read, which shows the change form.
    const onMustChange = () => refresh()
    window.addEventListener('must-change-password', onMustChange)
    return () => window.removeEventListener('must-change-password', onMustChange)
  }, [refresh])

  const login = async (email: string, password: string) => {
    await api.login(email, password)
    await refresh()
  }

  const logout = async () => {
    await api.logout()
    setMe(null)
  }

  return (
    <UserContext.Provider value={{ me, userName: me?.name ?? null, loading, login, logout, refresh }}>
      {children}
    </UserContext.Provider>
  )
}

export function useUser() {
  return useContext(UserContext)
}

import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { UserProvider, useUser } from '@/lib/user'
import { Layout } from '@/components/Layout'
import { Login } from '@/pages/Login'
import { Denik } from '@/pages/Denik'
import { Prehled } from '@/pages/Prehled'
import { Vec } from '@/pages/Vec'
import { Ucet } from '@/pages/Ucet'
import { Lide } from '@/pages/Lide'
import { SetPassword } from '@/pages/SetPassword'
import { Terminy } from '@/pages/Terminy'
import { Hlasovani } from '@/pages/Hlasovani'
import { Registrace } from '@/pages/Registrace'

function AppRoutes() {
  const { me, loading } = useUser()
  const { pathname } = useLocation()

  if (loading) return null
  // The voting link is shared in WhatsApp: anyone with it may vote, signed in or not.
  if (pathname.startsWith('/termin/'))
    return (
      <Routes>
        <Route path="/termin/:slug" element={<Hlasovani />} />
      </Routes>
    )
  if (!me && pathname === '/registrace') return <Registrace />
  if (!me) return <Login />
  if (me.mustChangePassword) return <SetPassword />

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Denik />} />
        <Route path="/prehled" element={<Prehled />} />
        <Route path="/vec/:id" element={<Vec />} />
        <Route path="/terminy" element={<Terminy />} />
        <Route path="/ucet" element={<Ucet />} />
        {me.isAdmin && <Route path="/lide" element={<Lide />} />}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <UserProvider>
        <AppRoutes />
      </UserProvider>
    </BrowserRouter>
  )
}

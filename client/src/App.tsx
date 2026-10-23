import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { UserProvider, useUser } from '@/lib/user'
import { Layout } from '@/components/Layout'
import { Login } from '@/pages/Login'
import { Denik } from '@/pages/Denik'
import { Prehled } from '@/pages/Prehled'
import { Vec } from '@/pages/Vec'
import { Ucet } from '@/pages/Ucet'
import { Lide } from '@/pages/Lide'
import { SetPassword } from '@/pages/SetPassword'

function AppRoutes() {
  const { me, loading } = useUser()

  if (loading) return null
  if (!me) return <Login />
  if (me.mustChangePassword) return <SetPassword />

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Denik />} />
        <Route path="/prehled" element={<Prehled />} />
        <Route path="/vec/:id" element={<Vec />} />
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

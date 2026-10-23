import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { UserProvider, useUser } from '@/lib/user'
import { Layout } from '@/components/Layout'
import { Login } from '@/pages/Login'
import { Denik } from '@/pages/Denik'
import { Prehled } from '@/pages/Prehled'
import { Vec } from '@/pages/Vec'

function AppRoutes() {
  const { userName, loading } = useUser()

  if (loading) return null
  if (!userName) return <Login />

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Denik />} />
        <Route path="/prehled" element={<Prehled />} />
        <Route path="/vec/:id" element={<Vec />} />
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

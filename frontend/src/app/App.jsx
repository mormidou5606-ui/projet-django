import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '#shared/auth/AuthProvider.jsx'
import Layout from './Layout.jsx'

// Chargement à la demande : chaque page n'est téléchargée que quand on l'ouvre
const SettingsPage = lazy(()=>import('#features/administration/pages/SettingsPage.jsx'))
const skeleton = <div className="skeleton" role="status" aria-busy="true"/>
const LoginPage = lazy(() => import('#features/auth/pages/LoginPage.jsx'))
const CartographiePage = lazy(()=>import('#features/cartographie/pages/CartographiePage.jsx'))
const StructuresPage = lazy(() => import('#features/structures/pages/StructuresPage.jsx'))
const UsersPage = lazy(() => import('#features/administration/pages/UsersPage.jsx'))
const MissionsPage = lazy(() => import('#features/missions/pages/MissionsPage.jsx'))
const MissionFormPage = lazy(() => import('#features/missions/pages/MissionFormPage.jsx'))
const MissionDetailPage = lazy(() => import('#features/missions/pages/MissionDetailPage.jsx'))

function Protected({ children }) {
  const { user, loading } = useAuth()
  if (loading) return skeleton
  if (!user) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  return (
    <Suspense fallback={skeleton}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/" element={<Navigate to="/globe" replace />} />
          <Route path="/parametres" element={<SettingsPage />} />
          <Route path="/globe" element={<CartographiePage />} />
          <Route path="/equipes" element={<StructuresPage />} />
          <Route path="/utilisateurs" element={<UsersPage />} />
          <Route path="/missions" element={<MissionsPage />} />
          <Route path="/missions/nouvelle" element={<MissionFormPage key="new" />} />
          <Route path="/missions/:id" element={<MissionDetailPage />} />
          <Route path="/missions/:id/modifier" element={<MissionFormPage key="edit" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

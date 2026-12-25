import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Layout from './components/Layout'

// Chargement à la demande : chaque page n'est téléchargée que quand on l'ouvre
const Settings = lazy(()=>import('./pages/Settings'))
const skeleton = <div className="skeleton" role="status" aria-busy="true"/>
const Login = lazy(() => import('./pages/Login'))
const Globe = lazy(()=>import('./pages/Globe'))
const Teams = lazy(() => import('./pages/Teams'))
const Users = lazy(() => import('./pages/Users'))
const Missions = lazy(() => import('./missions/pages/MissionsPage'))
const MissionForm = lazy(() => import('./missions/pages/MissionFormPage'))
const MissionDetail = lazy(() => import('./missions/pages/MissionDetailPage'))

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
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/" element={<Navigate to="/globe" replace />} />
          <Route path="/parametres" element={<Settings />} />
          <Route path="/globe" element={<Globe />} />
          <Route path="/equipes" element={<Teams />} />
          <Route path="/utilisateurs" element={<Users />} />
          <Route path="/missions" element={<Missions />} />
          <Route path="/missions/nouvelle" element={<MissionForm key="new" />} />
          <Route path="/missions/:id" element={<MissionDetail />} />
          <Route path="/missions/:id/modifier" element={<MissionForm key="edit" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

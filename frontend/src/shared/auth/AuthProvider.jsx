import { createContext, useContext, useEffect, useState } from 'react'
import api, { clearAuthTokens } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(sessionStorage.getItem('access_token')))

  const login = async (username, password) => {
    const { data } = await api.post('/auth/token/', { username, password })
    sessionStorage.setItem('access_token', data.access)
    sessionStorage.setItem('refresh_token', data.refresh)
    try {
      const me = await api.get('/users/me/')
      setUser(me.data)
    } catch (error) {
      clearAuthTokens()
      throw error
    }
  }

  const logout = () => {
    const refresh = sessionStorage.getItem('refresh_token')
    if(refresh) api.post('/auth/logout/',{refresh}).catch(()=>{})
    clearAuthTokens()
    setUser(null)
  }

  useEffect(() => {
    const expired = () => setUser(null)
    window.addEventListener('expired',expired)
    return () => window.removeEventListener('expired',expired)
  }, [])

  useEffect(() => {
    if (!sessionStorage.getItem('access_token')) return
    let active = true
    const restoreSession = async () => {
      try {
        const res = await api.get('/users/me/')
        if (active) setUser(res.data)
      } catch {
        if (active) clearAuthTokens()
      } finally {
        if (active) setLoading(false)
      }
    }
    restoreSession()
    return () => { active = false }
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

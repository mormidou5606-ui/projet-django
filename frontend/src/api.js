import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export function clearAuthTokens() {
  sessionStorage.removeItem('access_token')
  sessionStorage.removeItem('refresh_token')
}

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

localStorage.removeItem('access_token')
localStorage.removeItem('refresh_token')
let renewal
async function renew(refresh) {
  const { data } = await axios.post('/api/auth/token/refresh/', { refresh })
  if (sessionStorage.getItem('refresh_token') !== refresh)
    throw new Error('Session changed')
  sessionStorage.setItem('access_token', data.access)
  sessionStorage.setItem('refresh_token', data.refresh || refresh)
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config
    if (
      error.response?.status !== 401 ||
      !original ||
      original.url.startsWith('/auth/') ||
      original._retry
    )
      throw error
    original._retry = true
    const refresh = sessionStorage.getItem('refresh_token')
    if (!refresh) throw error
    if (
      original.headers.Authorization ===
      'Bearer ' + sessionStorage.getItem('access_token')
    ) {
      try {
        renewal ??= renew(refresh).finally(() => {
          renewal = null
        })
        await renewal
      } catch (e) {
        if (
          sessionStorage.getItem('refresh_token') === refresh &&
          [400, 401, 403].includes(e.response?.status)
        ) {
          clearAuthTokens()
          window.dispatchEvent(new Event('expired'))
        }
        throw e
      }
    }
    return api(original)
  },
)
export default api

// Never forward a Bearer token to a URL supplied in a pagination link.
export async function allPages(endpoint, { params = {}, signal } = {}) {
  const results = []
  let page = 1
  while (true) {
    const { data } = await api.get(endpoint, {
      params: { ...params, page_size: 500, page },
      signal,
    })
    results.push(...(data.results ?? data))
    if (!data.next || !data.results.length) return { data: results }
    page++
  }
}

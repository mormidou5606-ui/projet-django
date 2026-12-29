import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { useWords } from '#shared/i18n/useWords.js'
import { morocco } from '../utils/national.js'
import { normalize } from '../utils/recherche.js'

// Recherche d'un lieu du Maroc : index embarqué, puis GeoNames.
export default function Finder({ places, visit, lang }) {
  const w = useWords(),
    [q, text] = useState(''),
    [remote, result] = useState(null)
  const key = normalize(q)
  const local = key
    ? places
        .filter((p) => p.query.includes(key))
        .sort(
          (a, b) =>
            Number(b.query.startsWith(key)) - Number(a.query.startsWith(key)) ||
            a.name.length - b.name.length,
        )
        .slice(0, 6)
    : []
  useEffect(() => {
    if (key.length < 3) return
    const c = new AbortController()
    const timer = setTimeout(() => {
      fetch(
        'https://geocoding-api.open-meteo.com/v1/search?' +
          new URLSearchParams({ name: key, count: 30, language: lang }),
        {
          signal: c.signal,
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
        },
      )
        .then((r) => r.json())
        .then((d) =>
          result({
            key,
            rows: (d.results || []).filter((v) => morocco([v.longitude, v.latitude])).slice(0, 6).map((v) => ({
              name: v.name,
              lat: v.latitude,
              lng: v.longitude,
              detail: [v.admin1, v.country].filter(Boolean).join(' · '),
              kind: 'city',
            })),
          }),
        )
        .catch(() => {
          if (!c.signal.aborted) result({ key, rows: [], error: true })
        })
    }, 550)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [key, lang])
  const list = [...local, ...(remote?.key === key ? remote.rows : [])]
  function choose(p) {
    if (p) {
      text('')
      visit(p, true)
    }
  }
  return (
    <div className="eg-find">
      <Search />
      <input
        type="search"
        aria-label={w('Rechercher', 'بحث', 'Search')}
        placeholder={w(
          'Ville ou commune du Maroc…',
          'مدينة أو جماعة بالمغرب…',
          'Moroccan city or commune…',
        )}
        value={q}
        onChange={(e) => text(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') choose(list[0])
          if (e.key === 'Escape') text('')
        }}
      />
      {key && (
        <section>
          {list.map((p, i) => (
            <button key={i} onClick={() => choose(p)}>
              {p.name}
              <small>{p.detail || p.kind}</small>
            </button>
          ))}
          <small>
            GeoNames · Open-Meteo{' '}
            {remote?.key === key && remote.error
              ? ' · offline'
              : !list.length
                ? ' · …'
                : ''}
          </small>
        </section>
      )}
    </div>
  )
}

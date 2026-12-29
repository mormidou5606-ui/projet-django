import { useEffect, useRef, useState } from 'react'
import { Search, ArrowUpRight, X, Star, WifiOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLang } from '#shared/i18n/i18n.jsx'
import { useWords } from '#shared/i18n/useWords.js'
import { matches } from '#shared/utils/table.js'
function savedPins() {
  try {
    const values = JSON.parse(localStorage.getItem('nav.pins'))
    return Array.isArray(values) ? values : []
  } catch {
    return []
  }
}
export default function QuickAccess({ groups }) {
  const { t } = useLang(),
    w = useWords(),
    nav = useNavigate()
  const dialog = useRef(null),
    input = useRef(null)
  const [q, set] = useState(''),
    [pins, save] = useState(savedPins),
    [index, select] = useState(0),
    [online, change] = useState(() => navigator.onLine)
  const items = groups
    .flatMap((group) =>
      group.items.map((item) => ({
        ...item,
        group: t(group.labelKey),
        title: t(item.labelKey),
      })),
    )
    .filter((p) => matches([p.title, p.group, p.to.slice(1)].join(' '), q))
    .sort((a, b) => Number(pins.includes(b.to)) - Number(pins.includes(a.to)))
  function open() {
    set('')
    select(0)
    dialog.current.showModal()
    input.current.focus()
  }
  useEffect(() => {
    const shortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog.current.open) dialog.current.close()
        else open()
      }
    }
    const sync = () => change(navigator.onLine)
    window.addEventListener('keydown', shortcut)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])
  function visit(item) {
    if (item) {
      dialog.current.close()
      nav(item.to)
    }
  }
  function toggle(path) {
    const next = pins.includes(path)
      ? pins.filter((k) => k !== path)
      : [path, ...pins]
    save(next)
    localStorage.setItem('nav.pins', JSON.stringify(next))
    select(0)
  }
  const title = w('Accès rapide', 'وصول سريع', 'Quick access')
  return (
    <>
      {!online && (
        <div className="net-state" role="status">
          <WifiOff size={15} />
          {w(
            'Hors connexion · données possiblement anciennes',
            'بدون اتصال · قد تكون البيانات قديمة',
            'Offline · data may be stale',
          )}
        </div>
      )}
      <button
        className="quick-start"
        aria-label={title}
        title={title + ' (Ctrl + K)'}
        onClick={open}
      >
        <Search size={16} />
        <span>{title}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="quick-panel"
        ref={dialog}
        aria-label={title}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close()
        }}
      >
        <section>
          <div className="quick-query">
            <Search size={20} />
            <input
              ref={input}
              aria-label={title}
              value={q}
              placeholder={w(
                'Rechercher une page…',
                'ابحث عن صفحة…',
                'Search pages…',
              )}
              onChange={(e) => {
                set(e.target.value)
                select(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') visit(items[index])
                if (items.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
                  e.preventDefault()
                  const n =
                    (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) %
                    items.length
                  select(n)
                  dialog.current
                    .querySelectorAll('.quick-item')
                    [n]?.scrollIntoView({ block: 'nearest' })
                }
              }}
            />
            <button
              onClick={() => dialog.current.close()}
              aria-label={t('common.close')}
            >
              <X size={18} />
            </button>
          </div>
          <div className="quick-items">
            {items.map((item, i) => {
              const Icon = item.icon,
                pinned = pins.includes(item.to)
              return (
                <div
                  className="quick-item"
                  key={item.to}
                  data-active={index === i}
                >
                  <button onClick={() => visit(item)}>
                    <Icon size={18} />
                    <strong>{item.title}</strong>
                    <small>{item.group}</small>
                    <ArrowUpRight size={15} />
                  </button>
                  <button
                    aria-pressed={pinned}
                    aria-label={
                      w('Favori', 'مفضلة', 'Favorite') + ' · ' + item.title
                    }
                    onClick={() => toggle(item.to)}
                  >
                    <Star size={16} fill={pinned ? 'currentColor' : 'none'} />
                  </button>
                </div>
              )
            })}
            {!items.length && (
              <p>
                {w(
                  'Aucune page trouvée',
                  'لم يتم العثور على صفحة',
                  'No pages found',
                )}
              </p>
            )}
          </div>
          <footer>
            <Star size={14} />
            {w(
              'Marquez vos pages favorites pour les retrouver en tête.',
              'أضف صفحات للمفضلة لتظهر أولاً.',
              'Star a page to move it to the top.',
            )}
          </footer>
        </section>
      </dialog>
    </>
  )
}

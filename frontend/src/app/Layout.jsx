import QuickAccess from './QuickAccess.jsx'
import Toaster from '#shared/components/Toaster.jsx'
import { useEffect, useRef, useState } from 'react'
import { useLocation, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ChevronDown, LogOut, Menu, X, Globe2, ClipboardList, Users, UserCog, Settings } from 'lucide-react'
import { useAuth } from '#shared/auth/AuthProvider.jsx'
import { useLang } from '#shared/i18n/i18n.jsx'
import '#shared/styles/layout.css'

// Modules de l'application. Un groupe à un seul lien s'affiche directement ;
// un groupe à plusieurs liens devient un menu déroulant. Les icônes ne servent
// qu'à la recherche rapide (Ctrl + K), pas à la barre.
const groups = [
  ['monitor', [['/globe', 'globe', Globe2]]],
  ['operations', [['/missions', 'missions', ClipboardList]]],
  ['admin', [['/equipes', 'equipes', Users], ['/utilisateurs', 'utilisateurs', UserCog], ['/parametres', 'settings', Settings]]],
].map(([label, links]) => ({
  labelKey: 'group.' + label,
  items: links.map(([to, key, icon]) => ({ to, labelKey: 'nav.' + key, icon, end: to === '/' })),
}))

const inSection = (pathname, to) => pathname === to || pathname.startsWith(to + '/')

// Ferme un menu au clic extérieur ou sur Échap.
function useDismiss(open, close) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const click = (e) => ref.current && !ref.current.contains(e.target) && close()
    const key = (e) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', click)
      document.removeEventListener('keydown', key)
    }
  }, [open, close])
  return ref
}

function NavGroup({ group, pathname, t, onNavigate }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const ref = useDismiss(open, close)
  if (group.items.length === 1) {
    const item = group.items[0]
    return (
      <NavLink className="topnav-link" to={item.to} end={item.end} onClick={onNavigate}>
        {t(item.labelKey)}
      </NavLink>
    )
  }
  const active = group.items.some((i) => inSection(pathname, i.to))
  return (
    <div className="topnav-group" ref={ref}>
      <button
        type="button"
        className={`topnav-link${active ? ' active' : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {t(group.labelKey)}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="topnav-menu" role="menu">
          {group.items.map((item) => (
            <NavLink
              key={item.to}
              role="menuitem"
              to={item.to}
              end={item.end}
              className="topnav-menu-item"
              onClick={() => {
                close()
                onNavigate()
              }}
            >
              {t(item.labelKey)}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

function Profile({ user, t, onLogout }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const ref = useDismiss(open, close)
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username
  const initials =
    `${user?.first_name?.[0] || ''}${user?.last_name?.[0] || ''}`.toUpperCase() || user?.username?.[0]?.toUpperCase()
  return (
    <div className="topnav-group topnav-profile" ref={ref}>
      <button type="button" className="topnav-avatar-button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="topnav-avatar">{initials}</span>
        <span className="topnav-user">{name}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div className="topnav-menu topnav-menu-end" role="menu">
          <div className="topnav-menu-head">
            <b>{name}</b>
            <small>
              {user?.username}
              {user?.profile?.role ? ' · ' + t(`opt.${user.profile.role}`) : ''}
            </small>
          </div>
          <button type="button" role="menuitem" className="topnav-menu-item" onClick={onLogout}>
            <LogOut size={15} aria-hidden="true" /> {t('common.logout')}
          </button>
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { t } = useLang()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Menu mobile ouvert pour une route donnée : il se referme dès que la route change.
  const [mobilePath, setMobilePath] = useState(null)
  const mobileNav = mobilePath === pathname
  const setMobileNav = (open) => setMobilePath((current) => ((typeof open === 'function' ? open(current === pathname) : open) ? pathname : null))

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="command-shell topnav-shell">
      <header className="topnav">
        <NavLink to="/globe" className="topnav-brand">
          <img src="/logo_far_3d.png" width="44" height="44" alt="" />
          <span>
            <strong>{t('brand.name')}</strong>
            <small>{t('brand.mission')}</small>
          </span>
        </NavLink>

        <nav className={`topnav-links${mobileNav ? ' open' : ''}`} aria-label="Navigation principale">
          {groups.map((g) => (
            <NavGroup key={g.labelKey} group={g} pathname={pathname} t={t} onNavigate={() => setMobileNav(false)} />
          ))}
        </nav>

        <div className="topnav-end">
          <QuickAccess groups={groups} />
          <Profile user={user} t={t} onLogout={handleLogout} />
          <button
            type="button"
            className="topnav-burger"
            onClick={() => setMobileNav((o) => !o)}
            aria-label="Menu"
            aria-expanded={mobileNav}
          >
            {mobileNav ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </header>
      <main key={pathname} data-route={pathname} className="app-main">
        <Outlet />
      </main>
      <Toaster />
    </div>
  )
}

import {startPage} from '../workspace'
import {useWords} from '../insights'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { User, Lock, LogIn, Eye, EyeOff, ChevronDown } from 'lucide-react'
import { useAuth } from '../auth'
import { useLang } from '../i18n'
import { inputStyle, inputFocus, btnPrimary } from '../components/ui'

export default function Login() {
  const demoAccounts = import.meta.env.DEV ? [{username:'admin'}, {username:'utilisateur'}] : []
  const showDemoAccountSelector = demoAccounts.length > 0
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [selectedAccount, setSelectedAccount] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const { login } = useAuth()
  const w=useWords()
  const { t, lang } = useLang()
  const navigate = useNavigate()

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      navigate(startPage(localStorage.getItem('nav.start')), {replace:true})
    } catch {
      setError(t('login.error'))
    } finally {
      setLoading(false)
    }
  }

  const selectDemoAccount = (account) => {
    setSelectedAccount(account.username)
    setUsername(account.username)
    setPassword('')
    setError('')
    setAccountMenuOpen(false)
  }

  return (
    <div className="access" style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(circle at 50% 18%, rgba(138,169,189,.10), transparent 32%), var(--bg, #20262e)', padding: 20, position: 'relative',
    }}>
      {/* Grande carte 2 parties : marque à gauche, formulaire à droite */}
      <div className="login-card" style={{
        display: 'flex', width: '100%', maxWidth: 980, minHeight: 560,
        borderRadius: 24, overflow: 'hidden',
        border: '1px solid var(--border, #334155)',
        boxShadow: '0 30px 70px rgba(0,0,0,.3)',
      }}>
        {/* Panneau marque */}
        <div className="login-brand-panel" style={{
          flex: '0 0 46%', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 20,
          padding: '52px 44px', textAlign: 'center',
          background: 'linear-gradient(155deg, #181f28 0%, #232c38 56%, #33404e 100%)',
          color: 'var(--brand-ivory)', position: 'relative', overflow: 'hidden',
        }}>
          <img
  src="/logo_far_3d.png"
  width="150"
  height="150"
  alt="Logo des Forces Auxiliaires"
  style={{ objectFit: 'contain' }}
/>
          <span className="ma-country">{w('ROYAUME DU MAROC','المملكة المغربية','KINGDOM OF MOROCCO')}</span>
          <h1>{w('Forces Auxiliaires','القوات المساعدة','Auxiliary Forces')}</h1>
          <p>{w('Suivi civil des risques naturels et des incendies','الرصد المدني للمخاطر الطبيعية والحرائق','Civil monitoring of natural hazards and fires')}</p>
          <div className="ma-ribbon">01 — 12 &nbsp; · &nbsp; {w('Régions du Maroc','جهات المغرب','Regions of Morocco')}</div>
        </div>
        {/* Panneau formulaire */}
        <form className="login-form-panel" onSubmit={submit} style={{
          flex: 1, background: 'var(--card, #1e293b)',
          padding: '52px 48px', display: 'flex', flexDirection: 'column',
          justifyContent: 'center', gap: 18,
        }}>
          <div className="login-form-heading" style={{ marginBottom: 16 }}>
            <div style={{
              fontSize: 24, fontWeight: 700, color: 'var(--text-h, #f1f5f9)',
              fontFamily: "'Amiri', Georgia, serif", letterSpacing: '.3px', lineHeight: 1.3,
            }}>
              {lang==='ar'?'تدبير الكوارث والحرائق':lang==='en'?'Disaster & fire management':'Gestion des catastrophes et incendies'}
            </div>
            <div style={{ width: 48, height: 3, borderRadius: 2, background: 'var(--accent-gold)', marginTop: 12 }} />
          </div>

          <strong className="ma-warning">{w('Prototype non officiel · Données à vérifier','نموذج أولي غير رسمي · البيانات قيد المراجعة','Unofficial prototype · Data subject to review')}</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, fontWeight: 600, color: 'var(--text, #cbd5e1)', letterSpacing: '.2px' }}>
            <label htmlFor="login-username" style={{ color: 'var(--muted, #94a3b8)', fontWeight: 600 }}>
              {t('login.username')}
            </label>
            <div
              style={{ position: 'relative' }}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setAccountMenuOpen(false)
              }}
            >
              <User size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted, #9ca3af)' }} />
              <input
                id="login-username"
                style={{ ...inputStyle, paddingLeft: 42, paddingRight: 44, width: '100%', fontSize: 15, paddingTop: 12, paddingBottom: 12 }}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  setSelectedAccount('')
                }}
                autoComplete="username"
                required autoFocus
                {...inputFocus}
              />
              {showDemoAccountSelector && (
                <>
                  <button
                    type="button"
                    aria-label={t('login.choose_account')}
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    title={t('login.demo_account')}
                    onClick={() => setAccountMenuOpen((open) => !open)}
                    style={{
                      position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                      width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      border: 0, borderRadius: 7, background: 'transparent',
                      color: 'var(--muted, #94a3b8)', cursor: 'pointer',
                    }}
                  >
                    <ChevronDown size={17} />
                  </button>
                  {accountMenuOpen && (
                    <div
                      role="menu"
                      style={{
                        position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 5, minWidth: 170,
                        padding: 5, border: '1px solid var(--border, #334155)', borderRadius: 10,
                        background: 'var(--card, #1e293b)', boxShadow: '0 12px 28px rgba(0,0,0,.3)',
                      }}
                    >
                      {demoAccounts.map((account) => (
                        <button
                          key={account.username}
                          type="button"
                          role="menuitem"
                          onClick={() => selectDemoAccount(account)}
                          style={{
                            width: '100%', padding: '9px 10px', border: 0, borderRadius: 7,
                            background: selectedAccount === account.username ? 'var(--primary-ring)' : 'transparent',
                            color: 'var(--text, #cbd5e1)', textAlign: 'left', cursor: 'pointer',
                          }}
                        >
                          {account.username === 'admin' ? t('login.admin_account') : t('login.user_account')}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14, fontWeight: 600, color: 'var(--text, #cbd5e1)', letterSpacing: '.2px' }}>
            <label htmlFor="login-password" style={{ color: 'var(--muted, #94a3b8)', fontWeight: 600 }}>
              {t('login.password')}
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted, #9ca3af)' }} />
              <input
                id="login-password"
                style={{ ...inputStyle, paddingLeft: 42, paddingRight: 44, width: '100%', fontSize: 15, paddingTop: 12, paddingBottom: 12 }}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setSelectedAccount('')
                }}
                autoComplete="current-password"
                required
                {...inputFocus}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? t('login.hide_password') : t('login.show_password')}
                aria-pressed={showPassword}
                style={{
                  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  padding: 4, border: 0, background: 'transparent', color: 'var(--muted, #9ca3af)',
                  cursor: 'pointer',
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" style={{
              color: '#f87171', margin: 0, fontSize: 14, background: 'rgba(248,113,113,.10)',
              padding: '10px 12px', borderRadius: 10, border: '1px solid rgba(248,113,113,.3)',
            }}>{error}</p>
          )}

          <button
            style={{ ...btnPrimary, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px', fontSize: 15 }}
            disabled={loading}
          >
            <LogIn size={17} />
            {loading ? t('common.loading') : t('login.submit')}
          </button>

          <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #9ca3af)', textAlign: 'center' }}>
            {t('login.restricted')}
          </p>
        </form>
      </div>
    </div>
  )
}

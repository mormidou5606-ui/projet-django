import {orderRows} from '../workspace'
import { memo, useEffect, useId, useRef, useState } from 'react'
import { useLang } from '../i18n'

// Traduit un libellé français via la clé col.* (fallback : libellé d'origine)
export function useTr() {
  const { t } = useLang()
  return (s) => {
    if (!s) return s
    const k = `col.${s}`
    const v = t(k)
    return v === k ? s : v
  }
}

// Traduit une option {value,label} via opt.* (fallback : label d'origine)
export function useOpt() {
  const { t } = useLang()
  return (o) => {
    const val = typeof o === 'object' ? o?.value : o
    const k = `opt.${val}`
    const v = t(k)
    return v === k ? (typeof o === 'object' ? (o?.label ?? val) : o) : v
  }
}

export function Badge({ value, label, colors = {} }) {
  const optLabel = useOpt()
  const palette = {
    signale: '#c59a3d', en_cours: '#d8783e', maitrise: '#2f67a8', eteint: '#398466',
    active: '#d65353', resolue: '#398466', planifiee: '#2f67a8', terminee: '#398466', annulee: '#718198',
    disponible: '#398466', indisponible: '#718198', en_mission: '#d8783e', a_confirmer: '#718198',
    faible: '#398466', modere: '#c59a3d', eleve: '#d8783e', critique: '#d65353',
    basse: '#398466', normale: '#2f67a8', haute: '#d8783e', urgente: '#d65353',
    info: '#2f67a8', avertissement: '#c59a3d',
    ...colors,
  }
  const color = palette[value] || '#6b7280'
  const optText = value ? optLabel({ value }) : null
  const text = optText && optText !== value ? optText : (label || value)
  return (
    <span style={{
      background: color + '1a', color, border: `1px solid ${color}40`,
      borderRadius: 999, padding: '3px 11px', fontSize: 12, fontWeight: 600,
      whiteSpace: 'nowrap', display: 'inline-block',
    }}>
      {text}
    </span>
  )
}

export function Modal({ title, onClose, children, wide }) {
  // Dialogue accessible : focus initial, Échap pour fermer, focus rendu à la fermeture.
  const box = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const previous = document.activeElement
    const node = box.current
    if (node && !node.contains(document.activeElement)) node.querySelector('[autofocus], input, select, textarea, button:not([data-close])')?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
      if (e.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled)
      if (!items.length) return
      const [first, last] = [items[0], items[items.length - 1]]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="modal-overlay" onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(17,24,39,.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16,
    }}>
      <div ref={box} className="modal-box" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(e) => e.stopPropagation()} style={{
        background: 'var(--card, #fff)', borderRadius: 14, padding: 22,
        width: wide ? 720 : 460, maxWidth: '95vw', maxHeight: '88vh', overflowY: 'auto',
        boxShadow: '0 20px 50px rgba(0,0,0,.25)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 id={titleId} style={{ margin: 0, fontSize: 16 }}>{title}</h3>
          <button type="button" data-close aria-label="Fermer" className="modal-close" onClick={onClose} style={{
            border: 'none', background: 'var(--theme-secondary-soft)', width: 28, height: 28, borderRadius: '50%',
            fontSize: 16, cursor: 'pointer', lineHeight: 1, color: 'var(--theme-muted)',
          }}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Field({ label, children }) {
  const tr = useTr()
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, fontWeight: 700 }}>
      <span style={{ color: 'var(--muted, #6b7280)' }}>{tr(label)}</span>
      {children}
    </label>
  )
}

export const inputStyle = {
  padding: '7px 11px', borderRadius: 9, border: '1px solid var(--border, #d1d5db)',
  fontSize: 13, fontWeight: 650, background: 'var(--input,#0f172a)', color: 'inherit', outline: 'none',
  transition: 'border-color .15s, box-shadow .15s',
}
export const inputFocus = {
  onFocus: (e) => { e.target.style.borderColor = 'var(--primary)'; e.target.style.boxShadow = '0 0 0 3px var(--primary-ring)' },
  onBlur: (e) => { e.target.style.borderColor = 'var(--border,#d1d5db)'; e.target.style.boxShadow = 'none' },
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      flexWrap: 'wrap', gap: 10, marginBottom: 16,
    }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 19 }}>{title}</h2>
        {subtitle && <p style={{ margin: '3px 0 0', color: 'var(--muted,#6b7280)', fontSize: 13 }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export const DataTable = memo(function DataTable({ columns, rows, onView, onEdit, onDelete, empty }) {
  const { t,lang } = useLang()
  const [sort,change]=useState(null)
  const tr = useTr()
  const emptyText = empty || t('common.no_data')
  if (!rows?.length) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--muted,#6b7280)' }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>📭</div>
        <p style={{ margin: 0 }}>{emptyText}</p>
      </div>
    )
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} aria-sort={sort?.key===c.key?(sort.desc?'descending':'ascending'):'none'} style={{
                textAlign: 'left', padding: '10px 12px', fontSize: 12,
                textTransform: 'uppercase', letterSpacing: '.25px', color: 'var(--text-h,#f8fafc)', fontWeight: 800,
                borderBottom: '1px solid var(--border,#334155)', background: 'rgba(148,163,184,.07)',
              }}><button className="column-order" onClick={()=>change(sort?.key!==c.key?{key:c.key,desc:false}:sort.desc?null:{key:c.key,desc:true})}>{tr(c.label)}<span aria-hidden="true">{sort?.key===c.key?(sort.desc?'↓':'↑'):'↕'}</span></button></th>
            ))}
            {(onView || onEdit || onDelete) && (
              <th style={{ borderBottom: '1px solid var(--border,#334155)', background: 'rgba(148,163,184,.07)' }}>{t('common.actions')}</th>
            )}
          </tr>
        </thead>
        <tbody>
          {orderRows(rows,sort?.key,sort?.desc,lang).map((row, i) => (
            <tr key={row.id} style={{
              borderBottom: '1px solid rgba(148,163,184,.12)',
              background: i % 2 === 1 ? 'rgba(148,163,184,.05)' : 'transparent',
            }}>
              {columns.map((c) => (
                <td key={c.key} style={{ padding: '9px 12px', verticalAlign: 'top' }}>{c.render ? c.render(row) : row[c.key] ?? '—'}</td>
              ))}
              {(onView || onEdit || onDelete) && (
                <td style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}>
                  {onView && <button onClick={() => onView(row)} style={{ ...btnGhost, color: 'var(--primary)', borderColor: 'var(--border)' }}>{t('common.details')}</button>}
                  {onEdit && <button onClick={() => onEdit(row)} style={btnGhost}>{t('common.edit')}</button>}
                  {onDelete && <button onClick={() => onDelete(row)} style={{ ...btnGhost, color: '#d65353', borderColor: 'rgba(214,83,83,.4)' }}>{t('common.delete')}</button>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
})

export const btnPrimary = {
  background: 'var(--theme-primary)', color: 'var(--theme-on-primary)', border: '1px solid var(--theme-primary-hover)',
  borderRadius: 9, padding: '8px 16px', fontWeight: 600, cursor: 'pointer',
  fontSize: 13, boxShadow: '0 2px 10px var(--primary-ring)', transition: 'transform .1s, box-shadow .15s',
}
export const btnGhost = {
  background: 'var(--theme-primary-soft)', border: '1px solid var(--border)', borderRadius: 7,
  padding: '5px 10px', cursor: 'pointer', fontSize: 12.5, marginRight: 5, color: 'inherit',
}

export function Spinner() {
  const { t } = useLang()
  return <div className="skeleton" role="status" aria-label={t('common.loading')} />

}

export function Card({ children, style, className = '' }) {
  return (
    <div className={`app-card ${className}`} style={{
      background: 'var(--card,#fff)', border: '1px solid var(--border,#e5e7eb)',
      borderRadius: 'var(--radius,12px)', padding: 16, boxShadow: 'var(--shadow)', ...style,
    }}>
      {children}
    </div>
  )
}

export function fmtDate(d) {
  if (!d) return '—'
  return new Date(d).toLocaleString(document.documentElement.lang==='ar'?'ar-MA':document.documentElement.lang==='en'?'en-GB':'fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}

import { useEffect, useState } from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { subscribeToasts, dismissToast } from '../utils/toastStore.js'

const ICONS = { success: CheckCircle2, error: AlertTriangle, info: Info }

// Zone d'affichage des toasts (annoncée aux lecteurs d'écran, fermable au clavier).
export default function Toaster() {
  const [list, setList] = useState([])
  useEffect(() => subscribeToasts(setList), [])
  return (
    <div className="toaster" role="region" aria-label="Notifications">
      <div aria-live="polite" aria-atomic="false">
        {list.map((t) => {
          const Icon = ICONS[t.tone] || Info
          return (
            <div key={t.id} className={`toast toast-${t.tone}${t.leaving ? ' is-leaving' : ''}`} role={t.tone === 'error' ? 'alert' : 'status'}>
              <Icon size={18} aria-hidden="true" />
              <span>{t.message}</span>
              <button type="button" aria-label="Fermer la notification" onClick={() => dismissToast(t.id)}>
                <X size={15} />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

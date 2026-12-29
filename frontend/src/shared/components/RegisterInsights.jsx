import { useWords } from '../i18n/useWords.js'
import { useLang } from '../i18n/i18n.jsx'
import {
  Users,
  Shield,
  CheckCircle2,
  Clock,
} from 'lucide-react'

export default function RegisterInsights({ endpoint, rows }) {
  const w = useWords(),
    { t } = useLang()
  const count = (fn) => rows.filter(fn).length
  const records = {
    '/teams/': [
      [
        CheckCircle2,
        t('opt.disponible'),
        () => count((r) => r.status === 'disponible'),
      ],
      [
        Users,
        w('Membres distincts', 'أعضاء مختلفون', 'Distinct members'),
        () => new Set(rows.flatMap((r) => r.members_ids || [])).size,
      ],
      [
        Clock,
        t('opt.a_confirmer'),
        () => count((r) => r.status === 'a_confirmer'),
      ],
    ],
    '/users/': [
      [
        CheckCircle2,
        w('Comptes actifs', 'حسابات نشطة', 'Active accounts'),
        () => count((r) => r.is_active),
      ],
      [
        Shield,
        w('Administrateurs', 'المسؤولون', 'Administrators'),
        () => count((r) => r.profile?.role === 'admin'),
      ],
      [
        Users,
        w('Comptes inactifs', 'حسابات غير نشطة', 'Inactive accounts'),
        () => count((r) => !r.is_active),
      ],
    ],
  }
  return (
    <div className="register-summary">
      {records[endpoint]?.map(([Icon, label, compute]) => (
        <div key={label}>
          <Icon size={19} />
          <span>{label}</span>
          <strong>{compute()}</strong>
        </div>
      ))}
    </div>
  )
}

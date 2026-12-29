import CrudPage from '#shared/components/CrudPage.jsx'
import { UserCog } from 'lucide-react'
import { Badge } from '#shared/components/ui.jsx'
import { roles } from '../data/roles.js'
import { useLang } from '#shared/i18n/i18n.jsx'

const columns = [
  { key: 'username', label: 'Nom d\'utilisateur' },
  { key: 'first_name', label: 'Prénom' },
  { key: 'last_name', label: 'Nom' },
  { key: 'email', label: 'Email' },
  { key: 'profile', label: 'Rôle', render: (r) => <Badge value={r.profile?.role || 'user'} label={r.profile?.role || 'user'} /> },
  { key: 'is_active', label: 'Actif', render: (r) => (r.is_active ? 'Oui' : 'Non') },
]

const fields = [
  { name: 'username', label: 'Nom d\'utilisateur' },
  { name: 'first_name', label: 'Prénom' },
  { name: 'last_name', label: 'Nom' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'password', label: 'Mot de passe (création)', type: 'password', write: true },
  { name: 'role', label: 'Rôle', type: 'select', options: roles },
  { name: 'phone', label: 'Téléphone' },
  { name: 'organization', label: 'Organisation' },
  { name: 'is_active', label: 'Compte actif', type: 'checkbox' },
]

export default function UsersPage() {
  const { t } = useLang()
  return (
    <CrudPage
      title={t('nav.utilisateurs')}
      subtitle={t('pages.users.subtitle')}
      icon={UserCog}
      endpoint="/users/"
      columns={columns}
      fields={fields}
      detailFields={fields}
    />
  )
}

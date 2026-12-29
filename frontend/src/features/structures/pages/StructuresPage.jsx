import CrudPage from '#shared/components/CrudPage.jsx'
import { Users } from 'lucide-react'
import { Badge } from '#shared/components/ui.jsx'
import { teamTypes, teamStatus } from '../data/options.js'
import { useLang } from '#shared/i18n/i18n.jsx'

const columns = [
  {
    key: 'name',
    label: 'Nom',
    render: (r) => (
      <div className="team-name-cell">
        <img src="/assets/atlas-ma.svg" alt="" aria-hidden="true" loading="lazy" />
        <span>{r.name || '—'}</span>
      </div>
    ),
  },
  { key: 'status', label: 'Statut', render: (r) => <Badge value={r.status} label={r.status_display || r.status} /> },
  { key: 'specialization', label: 'Spécialisation' },
  { key: 'address', label: 'Adresse / Lieu', render: (r) => r.address || '—' },
  { key: 'capacity', label: 'Capacité' },
  { key: 'equipment', label: 'Matériel', render: (r) => r.equipment ? (r.equipment.length > 60 ? r.equipment.slice(0, 60) + '…' : r.equipment) : '—' },
  { key: 'members', label: 'Membres', render: (r) => (r.members || []).length },
  { key: 'contact_phone', label: 'Téléphone' },
]

const fields = [
  { name: 'name', label: 'Nom' },
  { name: 'type', label: 'Type', type: 'select', options: teamTypes },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'specialization', label: 'Spécialisation' },
  { name: 'status', label: 'Statut', type: 'select', options: teamStatus },
  { name: 'members_ids', label: 'Membres', type: 'multi', optionsEndpoint: '/users/' },
  { name: 'contact_phone', label: 'Téléphone' },
  { name: 'contact_email', label: 'Email', type: 'email' },
  { name: 'address', label: 'Adresse / Lieu', type: 'address' },
  { name: 'latitude', label: 'Latitude', type: 'number' },
  { name: 'longitude', label: 'Longitude', type: 'number' },
  { name: 'capacity', label: 'Capacité (personnes)', type: 'number' },
  { name: 'equipment', label: 'Matériel / Équipements', type: 'textarea' },
]


const detailFields = [
  ...fields,
]

export default function StructuresPage() {
  const { t } = useLang()
  return (
    <CrudPage
      title={t('nav.equipes')}
      icon={Users}
      endpoint="/teams/"
      columns={columns}
      fields={fields}
      detailFields={detailFields}
      filters={[
        { name: 'status', label: 'Statut', options: teamStatus },
        { name: 'type', label: 'Type', options: teamTypes },
      ]}
    />
  )
}

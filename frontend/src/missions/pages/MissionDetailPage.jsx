import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, PencilLine, ClipboardList, FileText, Eye } from 'lucide-react'
import { TitleBand } from '../../components/System'
import { Badge, Card, Modal, btnPrimary, btnGhost } from '../../components/ui'
import { toast } from '../../components/toastStore'
import { useWords } from '../../insights'
import { useLang } from '../../i18n'
import Tabs from '../components/Tabs'
import PersonnelTab from '../components/PersonnelTab'
import LogistiqueTab from '../components/LogistiqueTab'
import WorkflowBar from '../components/WorkflowBar'
import ReportTab from '../components/ReportTab'
import HistoryTab from '../components/HistoryTab'
import { MISSION_TYPES, STATUS_COLORS, getMission, isEditable, statusLabel } from '../services/missionsService'
import { can } from '../services/missionPermissions'
import { useMissionActor } from '../hooks/useMissionActor'
import { Empty, ErrorState, Facts, DetailSkeleton } from '../components/common'
import { formatDateTime as when, formatSize as size } from '../utils'
import '../missions.css'

// Étape 4 : consultation d'une mission (/missions/:id), en onglets.
// Étape 5 : affectations (personnel, véhicules, matériel) dans les onglets Personnel et Logistique.
// Étape 6 : cycle de vie (statuts), compte rendu, validation hiérarchique et historique.
const TABS = ['infos', 'personnel', 'logistique', 'documents', 'compte-rendu', 'historique']
function duration(start, end, w) {
  const minutes = Math.round((new Date(end) - new Date(start)) / 60000)
  const d = Math.floor(minutes / 1440),
    h = Math.floor((minutes % 1440) / 60),
    m = minutes % 60
  return [d && `${d} ${w('j', 'ي', 'd')}`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '—'
}

export default function MissionDetailPage() {
  const w = useWords(),
    { t } = useLang()
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const saved = location.state?.saved
  const [params, setParams] = useSearchParams()
  const tab = TABS.includes(params.get('onglet')) ? params.get('onglet') : 'infos'
  const [mission, setMission] = useState(undefined)
  const [doc, setDoc] = useState(null)
  const actor = useMissionActor()
  const by = actor.name

  const [loadError, setLoadError] = useState('')
  const fetchMission = () => getMission(id).then(setMission, (e) => setLoadError(e.message || 'Chargement de la mission impossible.'))
  const load = () => {
    setLoadError('')
    fetchMission()
  }
  useEffect(() => {
    fetchMission()
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!saved) return
    toast('Modifications enregistrées.')
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [saved]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loadError)
    return (
      <div className="studio missions">
        <TitleBand icon={ClipboardList} title={t('missions.title')} subtitle={w('Forces Auxiliaires', 'القوات المساعدة', 'Auxiliary Forces')} />
        <ErrorState message={loadError} onRetry={load} />
      </div>
    )

  if (mission === undefined)
    return (
      <div className="studio missions">
        <DetailSkeleton />
      </div>
    )
  if (!mission)
    return (
      <div className="studio missions">
        <TitleBand icon={ClipboardList} title={t('missions.title')} subtitle={w('Forces Auxiliaires', 'القوات المساعدة', 'Auxiliary Forces')} />
        <Card className="missions-empty">
          <p>{w('Mission introuvable.', 'المهمة غير موجودة.', 'Mission not found.')}</p>
          <Link to="/missions">{w('Retour à la liste', 'العودة إلى اللائحة', 'Back to the list')}</Link>
        </Card>
      </div>
    )

  const m = mission
  const locked = !isEditable(m) || !can(actor.role, 'edit')
  const docs = [m.order_file, ...(m.attachments || [])].filter(Boolean)
  const tabs = [
    { key: 'infos', label: w('Informations générales', 'معلومات عامة', 'General') },
    { key: 'personnel', label: w('Personnel', 'الأفراد', 'Personnel'), count: m.personnel?.length || null },
    { key: 'logistique', label: w('Logistique', 'اللوجستيك', 'Logistics'), count: m.vehicle_ids.length + m.materials.length || null },
    { key: 'documents', label: w('Documents', 'الوثائق', 'Documents'), count: docs.length || null },
    { key: 'compte-rendu', label: w('Compte rendu', 'التقرير', 'Report') },
    { key: 'historique', label: w('Historique', 'السجل', 'History'), count: m.history?.length || null },
  ]
  return (
    <div className="studio missions">
      <TitleBand icon={ClipboardList} title={`${m.reference} — ${m.title}`} subtitle={t('missions.title')}>
        <div className="missions-head-actions">
          <Badge value={m.status} label={statusLabel(m.status)} colors={STATUS_COLORS} />
          <Badge value={m.priority} label={m.priority} />
          <button type="button" style={btnGhost} onClick={() => navigate('/missions')}>
            <ArrowLeft size={15} /> {w('Retour', 'رجوع', 'Back')}
          </button>
          <button
            type="button"
            style={btnPrimary}
            disabled={locked}
            title={isEditable(m) ? undefined : w('Mission clôturée', 'مهمة مغلقة', 'Closed mission')}
            onClick={() => navigate(`/missions/${m.id}/modifier`)}
          >
            <PencilLine size={15} /> {t('common.edit')}
          </button>
        </div>
      </TitleBand>

      <WorkflowBar mission={m} role={actor.role} actor={actor} onChange={setMission} />

      <Tabs tabs={tabs} current={tab} id="mission" onChange={(k) => setParams(k === 'infos' ? {} : { onglet: k }, { replace: true, state: null })} />

      <Card>
        <div key={tab} className="missions-panel" role="tabpanel" id="mission-panel" aria-labelledby={`mission-${tab}`} tabIndex={0}>
        {tab === 'infos' && (
          <Facts
            items={[
              [w('Type de mission', 'نوع المهمة', 'Mission type'), MISSION_TYPES.find((o) => o.value === m.type)?.label],
              [w('Objectif', 'الهدف', 'Objective'), m.objective],
              [w('Autorité demandeuse', 'السلطة الطالبة', 'Requesting authority'), m.authority],
              [w("Référence de l'ordre de mission", 'مرجع أمر المهمة', 'Mission order reference'), m.order_ref],
              [w('Unité concernée', 'الوحدة المعنية', 'Unit'), m.unit],
              [w('Région', 'الجهة', 'Region'), m.region_name],
              [w('Préfecture ou province', 'العمالة أو الإقليم', 'Prefecture or province'), m.province_name],
              [w('Commune', 'الجماعة', 'Commune'), m.commune],
              [w('Lieu de mission', 'مكان المهمة', 'Mission site'), m.place],
              [w('Début', 'البداية', 'Start'), when(m.start_at)],
              [w('Fin', 'النهاية', 'End'), when(m.end_at)],
              [w('Durée', 'المدة', 'Duration'), duration(m.start_at, m.end_at, w)],
              [w('Validation', 'المصادقة', 'Approval'), m.validation ? `${m.validation.by} · ${when(m.validation.at)}` : 'Non validée'],
            ]}
          />
        )}

        {tab === 'personnel' && (
          <PersonnelTab mission={m} locked={locked} onChange={setMission} by={by} w={w} />
        )}

        {tab === 'logistique' && <LogistiqueTab mission={m} locked={locked} onChange={setMission} by={by} w={w} />}

        {tab === 'documents' && (
          <>
            <h3>{w('Ordre de mission', 'أمر المهمة', 'Mission order')}</h3>
            {m.order_file ? (
              <DocRow doc={m.order_file} onOpen={setDoc} w={w} />
            ) : (
              <Empty>{w('Aucun ordre de mission joint.', 'لا يوجد أمر مهمة مرفق.', 'No mission order attached.')}</Empty>
            )}
            <h3>{w('Pièces jointes', 'المرفقات', 'Attachments')}</h3>
            {m.attachments?.length ? (
              m.attachments.map((d, i) => <DocRow key={d.name + i} doc={d} onOpen={setDoc} w={w} />)
            ) : (
              <Empty>{w('Aucune pièce jointe.', 'لا توجد مرفقات.', 'No attachments.')}</Empty>
            )}
            <h3>{w('Observations', 'ملاحظات', 'Notes')}</h3>
            {m.notes ? <p className="missions-text">{m.notes}</p> : <Empty>{w('Aucune observation.', 'لا توجد ملاحظات.', 'No notes.')}</Empty>}
          </>
        )}

        {tab === 'compte-rendu' && <ReportTab mission={m} role={actor.role} actor={actor} onChange={setMission} />}

        {tab === 'historique' && <HistoryTab history={m.history} />}
        </div>
      </Card>

      {doc && (
        <Modal title={doc.name} onClose={() => setDoc(null)} wide>
          {doc.url && doc.type?.startsWith('image/') ? (
            <img className="missions-preview" src={doc.url} alt={doc.name} />
          ) : doc.url && doc.type === 'application/pdf' ? (
            <iframe className="missions-preview" src={doc.url} title={doc.name} />
          ) : doc.url ? (
            <p>
              <a href={doc.url} download={doc.name}>
                {w('Télécharger le fichier', 'تحميل الملف', 'Download file')}
              </a>
            </p>
          ) : (
            <Empty>
              {w(
                'Document fictif de démonstration : aucun fichier réel à afficher.',
                'وثيقة تجريبية: لا يوجد ملف حقيقي للعرض.',
                'Demo document: no real file to display.',
              )}
            </Empty>
          )}
          <p className="missions-hint">
            {doc.type || '—'} · {size(doc.size || 0)}
          </p>
        </Modal>
      )}
    </div>
  )
}

function DocRow({ doc, onOpen, w }) {
  return (
    <div className="missions-doc">
      <FileText size={18} />
      <span>
        {doc.name}
        <small>{size(doc.size || 0)}</small>
      </span>
      <button type="button" style={btnGhost} onClick={() => onOpen(doc)}>
        <Eye size={14} /> {w('Consulter', 'عرض', 'View')}
      </button>
    </div>
  )
}

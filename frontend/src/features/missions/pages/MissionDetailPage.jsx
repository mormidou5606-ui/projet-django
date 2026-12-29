import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, PencilLine, ClipboardList, FileText, Eye } from 'lucide-react'
import { TitleBand } from '#shared/components/TitleBand.jsx'
import { Badge, Card, Modal, Spinner, btnPrimary, btnGhost } from '#shared/components/ui.jsx'
import { toast } from '#shared/utils/toastStore.js'
import { useWords } from '#shared/i18n/useWords.js'
import { useLang } from '#shared/i18n/i18n.jsx'
import Tabs from '../components/Tabs.jsx'
import PersonnelTab from '../components/PersonnelTab.jsx'
import LogistiqueTab from '../components/LogistiqueTab.jsx'
import WorkflowBar from '../components/WorkflowBar.jsx'
import ReportTab from '../components/ReportTab.jsx'
import HistoryTab from '../components/HistoryTab.jsx'
import GroupesMission from '../components/GroupesMission.jsx'
import { CONFIDENTIALITY, STATUS_COLORS, documentPath, getMission, isEditable, missionMarker, missionPosition, statusLabel } from '../services/missionsService.js'
import { fetchBlob } from '#shared/api/download.js'
import PositionMap from '#features/cartographie/components/PositionMap.jsx'
import { can } from '../services/missionPermissions.js'
import { useReferentials } from '../hooks/useReferentials.js'
import { Empty, ErrorState, Facts, DetailSkeleton } from '../components/common.jsx'
import { formatDateTime as when, formatSize as size } from '../utils/format.js'
import '../styles/missions.css'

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
  const { refs, error: refsError } = useReferentials()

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
  const internal = Boolean(m.access?.internal)
  const editLocked = !isEditable(m) || !can(m.rights, 'edit')
  const assignLocked = !isEditable(m) || !can(m.rights, 'assign')
  const position = missionPosition(m)
  // Le document est lu avec le jeton, puis affiché depuis une adresse locale.
  const openDoc = async (d) => {
    setDoc(d)
    try {
      const url = URL.createObjectURL(new Blob([await fetchBlob(documentPath(d))], { type: d.type }))
      setDoc((current) => (current?.id === d.id ? { ...d, url: '', local: url } : current))
    } catch (e) {
      setDoc((current) => (current?.id === d.id ? { ...d, failure: e.message } : current))
    }
  }
  const closeDoc = () => {
    if (doc?.local) URL.revokeObjectURL(doc.local)
    setDoc(null)
  }
  const docs = [m.order_file, ...(m.attachments || [])].filter(Boolean)
  const tabs = [
    { key: 'infos', label: w('Informations générales', 'معلومات عامة', 'General') },
    { key: 'personnel', label: w('Personnel', 'الأفراد', 'Personnel'), count: m.personnel?.length || null },
    { key: 'logistique', label: w('Logistique', 'اللوجستيك', 'Logistics'), count: m.assigned_vehicles.length + m.materials.length || null },
    { key: 'documents', label: w('Documents', 'الوثائق', 'Documents'), count: docs.length || null },
    { key: 'compte-rendu', label: w('Compte rendu', 'التقرير', 'Report') },
    { key: 'historique', label: w('Historique', 'السجل', 'History'), count: m.history?.length || null },
  ].filter((x) => internal || x.key === 'infos')
  const current = tabs.some((x) => x.key === tab) ? tab : 'infos'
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
            disabled={editLocked}
            title={isEditable(m) ? undefined : w('Mission clôturée', 'مهمة مغلقة', 'Closed mission')}
            onClick={() => navigate(`/missions/${m.id}/modifier`)}
          >
            <PencilLine size={15} /> {t('common.edit')}
          </button>
        </div>
      </TitleBand>

      {refsError && <ErrorState message={refsError} />}
      <WorkflowBar mission={m} onChange={setMission} />

      <Tabs tabs={tabs} current={current} id="mission" onChange={(k) => setParams(k === 'infos' ? {} : { onglet: k }, { replace: true, state: null })} />

      <Card>
        <div key={current} className="missions-panel" role="tabpanel" id="mission-panel" aria-labelledby={`mission-${current}`} tabIndex={0}>
        {current === 'infos' && (
          <>
          <Facts
            items={[
              [w('Type de mission', 'نوع المهمة', 'Mission type'), refs?.types.find((o) => o.value === m.type)?.label || m.type],
              [w('Description', 'الوصف', 'Description'), m.objective],
              [w('Autorité demandeuse', 'السلطة الطالبة', 'Requesting authority'), m.authority],
              [w("Référence de l'ordre de mission", 'مرجع أمر المهمة', 'Mission order reference'), m.order_ref],
              [w("Fondement d'emploi", 'أساس الاستخدام', 'Legal basis'), refs?.fondements.find((o) => o.value === m.fondement_emploi)?.label],
              m.authorization_ref && [w("Référence de l'autorisation", 'مرجع الترخيص', 'Authorisation reference'), m.authorization_ref],
              m.delegate && [w('Délégataire', 'المفوض', 'Delegate'), refs?.delegates.find((o) => o.value === m.delegate)?.label],
              [w('Confidentialité', 'السرية', 'Confidentiality'), CONFIDENTIALITY.find((o) => o.value === m.confidentialite)?.label],
              [w('Unité concernée', 'الوحدة المعنية', 'Unit'), m.unit],
              [w('Région', 'الجهة', 'Region'), m.region_name],
              [w('Préfecture ou province', 'العمالة أو الإقليم', 'Prefecture or province'), m.province_name],
              [w('Commune', 'الجماعة', 'Commune'), m.commune],
              [w('Lieu de mission', 'مكان المهمة', 'Mission site'), m.place],
              position && [w('Position', 'الموقع', 'Position'), `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)}`],
              [w('Début', 'البداية', 'Start'), when(m.start_at)],
              [w('Fin', 'النهاية', 'End'), when(m.end_at)],
              [w('Durée', 'المدة', 'Duration'), duration(m.start_at, m.end_at, w)],
              [w('Validation', 'المصادقة', 'Approval'), m.validation ? `${m.validation.by} · ${when(m.validation.at)}` : 'Non validée'],
              m.minister_consultation && [
                w('Consultation du ministre', 'استشارة الوزير', 'Minister consultation'),
                `${when(m.minister_consultation.consulte_le)} · ${m.minister_consultation.interlocuteur}`,
              ],
              !internal && [w('Observations', 'ملاحظات', 'Notes'), m.notes],
            ].filter(Boolean)}
          />
          <GroupesMission groups={m.groups} />
          {(position || m.zone.length > 0) && <PositionMap elements={m.elements} zone={m.zone} position={missionMarker(m)} label={m.place} />}
          </>
        )}

        {current === 'personnel' && (
          <PersonnelTab mission={m} functions={refs?.functions || []} locked={assignLocked} onChange={setMission} w={w} />
        )}

        {current === 'logistique' && (
          <LogistiqueTab mission={m} vehicleTypes={refs?.vehicleTypes || []} catalog={refs?.catalog || []} locked={assignLocked} onChange={setMission} w={w} />
        )}

        {current === 'documents' && (
          <>
            <h3>{w('Ordre de mission', 'أمر المهمة', 'Mission order')}</h3>
            {m.order_file ? (
              <DocRow doc={m.order_file} onOpen={openDoc} w={w} />
            ) : (
              <Empty>{w('Aucun ordre de mission joint.', 'لا يوجد أمر مهمة مرفق.', 'No mission order attached.')}</Empty>
            )}
            <h3>{w('Pièces jointes', 'المرفقات', 'Attachments')}</h3>
            {m.attachments?.length ? (
              m.attachments.map((d) => <DocRow key={d.id} doc={d} onOpen={openDoc} w={w} />)
            ) : (
              <Empty>{w('Aucune pièce jointe.', 'لا توجد مرفقات.', 'No attachments.')}</Empty>
            )}
            <h3>{w('Observations', 'ملاحظات', 'Notes')}</h3>
            {m.notes ? <p className="missions-text">{m.notes}</p> : <Empty>{w('Aucune observation.', 'لا توجد ملاحظات.', 'No notes.')}</Empty>}
          </>
        )}

        {current === 'compte-rendu' && <ReportTab mission={m} onChange={setMission} />}

        {current === 'historique' && <HistoryTab history={m.history} />}
        </div>
      </Card>

      {doc && (
        <Modal title={doc.name} onClose={closeDoc} wide>
          {doc.failure ? (
            <p className="missions-error" role="alert">
              {doc.failure}
            </p>
          ) : !doc.local ? (
            <Spinner />
          ) : (
            <>
              {doc.type.startsWith('image/') ? (
                <img className="missions-preview" src={doc.local} alt={doc.name} />
              ) : (
                <iframe className="missions-preview" src={doc.local} title={doc.name} />
              )}
              <p>
                <a href={doc.local} download={doc.name}>
                  {w('Télécharger le fichier', 'تحميل الملف', 'Download file')}
                </a>
              </p>
            </>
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

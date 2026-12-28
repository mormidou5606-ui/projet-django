import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ClipboardPlus, PencilLine, ChevronLeft, ChevronRight, Save, X, Paperclip, Loader2 } from 'lucide-react'
import { TitleBand } from '../../components/System'
import { Card, Field, Spinner, inputStyle, inputFocus, btnPrimary, btnGhost } from '../../components/ui'
import { useReferentials } from '../hooks/useReferentials'
import { useResource } from '../../hooks/useResource'
import { ErrorState } from '../components/common'
import { can } from '../services/missionPermissions'
import PositionMap from '../../components/PositionMap'
import { toast } from '../../components/toastStore'
import { formatSize as size, nowStamp } from '../utils'
import { useWords } from '../../insights'
import { useLang } from '../../i18n'
import Stepper from '../components/Stepper'
import territoire from '../data/territoire.json'
import {
  MISSION_PRIORITIES,
  REQUESTING_AUTHORITIES,
  CONFIDENTIALITY,
  createMission,
  getMission,
  listSites,
  loadReferentials,
  updateMission,
  isEditable,
} from '../services/missionsService'
import {
  EMERGENCY,
  EMPTY_MISSION,
  GENERAL_INTERVENTION,
  STEP_FIELDS,
  MAX_FILE_MB,
  MAX_ATTACHMENTS,
  validateStep,
  firstInvalidStep,
} from '../services/missionValidation'
import '../missions.css'

// Création (/missions/nouvelle) et modification (/missions/:id/modifier) d'une mission
// en 5 étapes. Les listes de choix viennent de l'API.
const FILES = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
const loadSites = (needed) => (needed ? listSites() : Promise.resolve([]))
const withCurrentAll = (list, values) => [...list, ...values.filter((v) => !list.includes(v))]
// Une valeur enregistrée reste proposée même si elle a quitté la liste.
const withCurrent = (list, value) => (value && !list.includes(value) ? [value, ...list] : list)

export default function MissionFormPage() {
  const w = useWords(),
    { t } = useLang()
  const navigate = useNavigate()
  const { id } = useParams()
  const { refs, error: refsError, retry } = useReferentials()
  const [loadError, setLoadError] = useState('')
  const [original, setOriginal] = useState(id ? undefined : null)
  const [data, setData] = useState(EMPTY_MISSION)
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(0)

  // Modification : charge la mission et préremplit toutes les étapes.
  useEffect(() => {
    if (!id) return
    getMission(id).then((m) => {
      setOriginal(m)
      if (!m) return
      setData(Object.fromEntries(Object.keys(EMPTY_MISSION).map((k) => [k, m[k] ?? EMPTY_MISSION[k]])))
      setReached(4)
    }, (e) => setLoadError(e.message))
  }, [id])
  const [errors, setErrors] = useState({})
  const [invalid, setInvalid] = useState([])
  const [saving, setSaving] = useState(false)
  // Validation instantanée : un champ quitté (blur) est ensuite vérifié à chaque frappe.
  const [touched, setTouched] = useState({})
  const [openedAt] = useState(() => new Date())

  const steps = [
    w('Informations générales', 'معلومات عامة', 'General information'),
    w('Localisation et personnel', 'الموقع والأفراد', 'Location and personnel'),
    w('Planification', 'التخطيط', 'Schedule'),
    w('Logistique', 'اللوجستيك', 'Logistics'),
    w('Documents', 'الوثائق', 'Documents'),
  ]
  const messages = {
    required: w('Champ obligatoire.', 'حقل إلزامي.', 'Required field.'),
    too_short: w('Texte trop court.', 'نص قصير جدا.', 'Text too short.'),
    past: w('La date de début doit être dans le futur.', 'يجب أن يكون تاريخ البداية في المستقبل.', 'Start must be in the future.'),
    before_start: w('La fin doit être après le début.', 'يجب أن تكون النهاية بعد البداية.', 'End must be after start.'),
    too_long: w('Durée maximale : 366 jours.', 'المدة القصوى: 366 يوما.', 'Maximum duration: 366 days.'),
    staff_range: w('Nombre entier entre 1 et 2000.', 'عدد صحيح بين 1 و2000.', 'Whole number from 1 to 2000.'),
    staff_below_assigned: w(
      `Inférieur au personnel déjà affecté (${original?.personnel?.length}). Retirez des agents d’abord.`,
      `أقل من عدد الأفراد المعينين (${original?.personnel?.length}). اسحب بعض الأعوان أولا.`,
      `Below staff already assigned (${original?.personnel?.length}). Remove staff first.`,
    ),
    vehicle_range: w('Quantités : nombres entiers de 0 à 50.', 'الكميات: أعداد صحيحة من 0 إلى 50.', 'Quantities: whole numbers 0–50.'),
    file_type: w('Format accepté : PDF, JPG ou PNG.', 'الصيغ المقبولة: PDF أو JPG أو PNG.', 'Accepted: PDF, JPG or PNG.'),
    file_size: w(`Taille maximale : ${MAX_FILE_MB} Mo par fichier.`, `الحجم الأقصى: ${MAX_FILE_MB} ميغا لكل ملف.`, `Max ${MAX_FILE_MB} MB per file.`),
    too_many: w(`${MAX_ATTACHMENTS} pièces jointes au maximum.`, `${MAX_ATTACHMENTS} مرفقات كحد أقصى.`, `${MAX_ATTACHMENTS} attachments max.`),
    both_coordinates: w('Renseignez les deux coordonnées, ou aucune.', 'أدخل الإحداثيتين معا أو اتركهما فارغتين.', 'Enter both coordinates, or none.'),
    bad_coordinates: w('Coordonnées invalides.', 'إحداثيات غير صالحة.', 'Invalid coordinates.'),
    zone_incomplete: w('Zone incomplète : 3 points au minimum, ou retirez-la.', 'المنطقة غير مكتملة: 3 نقاط على الأقل، أو احذفها.', 'Incomplete zone: 3 points minimum, or remove it.'),
    zone_crossed: w('Les côtés de la zone se croisent : déplacez un point ou redessinez-la.', 'أضلاع المنطقة متقاطعة: حرّك إحدى النقاط.', 'The zone sides cross: move a point.'),
    too_long_text: w('1000 caractères au maximum.', '1000 حرف كحد أقصى.', '1000 characters max.'),
  }

  // Disponibilité des véhicules relue à chaque passage sur l'étape de la carte.
  const [parc, setParc] = useState(null)
  useEffect(() => {
    if (step !== 1) return
    let active = true
    loadReferentials().then((r) => active && setParc(r), () => {}) // en cas d'échec, la liste déjà chargée reste
    return () => {
      active = false
    }
  }, [step])

  const siteRequired = Boolean(refs?.types.find((o) => o.value === data.type)?.needsSite)
  const { data: sites, error: sitesError } = useResource(loadSites, siteRequired)
  const units = refs?.units || []
  // Unité hors du périmètre de saisie : affichée, mais non proposée ailleurs.
  const unitChoices = original && !units.some((u) => u.id === original.unit_id) ? [{ id: original.unit_id, name: original.unit }, ...units] : units
  const region = territoire.find((r) => r.code === data.region)
  const province = region?.provinces.find((p) => p.code === data.province)
  const [minStart] = useState(nowStamp)
  const initial = useMemo(
    () => (original ? Object.fromEntries(Object.keys(EMPTY_MISSION).map((k) => [k, original[k] ?? EMPTY_MISSION[k]])) : EMPTY_MISSION),
    [original],
  )
  const dirty = JSON.stringify(data) !== JSON.stringify(initial)
  const back = id ? `/missions/${id}` : '/missions'

  const set = (k, v) => {
    setData((d) => {
      const next = { ...d, [k]: v }
      if (k === 'region') Object.assign(next, { province: '', commune: '' })
      if (k === 'province') next.commune = ''
      return next
    })
    setErrors((e) => {
      const { [k]: _, ...rest } = e
      if (!Object.keys(rest).length) setInvalid((v) => v.filter((x) => x !== step))
      return rest
    })
  }
  const live = useMemo(() => validateStep(step, data, openedAt, original, siteRequired), [step, data, openedAt, original, siteRequired])
  const shown = (k) => errors[k] || (touched[k] && live[k])
  const bind = (k) => ({
    value: data[k],
    onChange: (e) => set(k, e.target.value),
    onFocus: inputFocus.onFocus,
    onBlur: (e) => {
      inputFocus.onBlur(e)
      setTouched((t) => (t[k] ? t : { ...t, [k]: true }))
    },
    'aria-describedby': shown(k) ? `err-${k}` : undefined,
  })
  const error = (k) =>
    shown(k) && (
      <small className="missions-error" id={`err-${k}`} role="alert">
        {messages[shown(k)] || shown(k) /* texte renvoyé par le serveur */}
      </small>
    )
  const label = (text, required) => (required ? text + ' *' : text)
  const input = { ...inputStyle, width: '100%' }

  const check = (i) => {
    const e = validateStep(i, data, new Date(), original, siteRequired)
    setErrors(e)
    setInvalid((v) => (Object.keys(e).length ? [...new Set([...v, i])] : v.filter((x) => x !== i)))
    return !Object.keys(e).length
  }
  const go = (i) => {
    setErrors({})
    setTouched({})
    setStep(i)
    window.scrollTo?.({ top: 0 })
  }
  const next = () => {
    if (!check(step)) return
    setReached((r) => Math.max(r, step + 1))
    go(step + 1)
  }
  const cancel = () => {
    if (dirty && !window.confirm(w('Abandonner la saisie de cette mission ?', 'هل تريد إلغاء إدخال هذه المهمة؟', 'Discard this mission?'))) return
    navigate(back)
  }
  const save = async () => {
    const bad = firstInvalidStep(data, new Date(), original, siteRequired)
    if (bad !== -1) {
      setInvalid([bad])
      go(bad)
      setErrors(validateStep(bad, data, new Date(), original, siteRequired))
      return
    }
    setSaving(true)
    try {
      // Champs masqués par les autres choix : vidés, sauf si rien n'a changé.
      const general = data.fondement_emploi === GENERAL_INTERVENTION
      const payload = {
        ...data,
        ...(general ? {} : { authorization_ref: '', delegate: '' }),
        ...(siteRequired ? {} : { site_id: '' }),
      }
      if (id) {
        const saved = await updateMission(original, payload)
        navigate(saved ? back : '/missions', { state: { saved: true } })
      } else {
        const { mission, warning } = await createMission(payload)
        if (warning) {
          toast(`Mission ${mission.reference} créée. ${warning}`, { tone: 'error' })
          navigate(`/missions/${mission.id}/modifier`)
        } else navigate('/missions', { state: { created: mission.reference } })
      }
    } catch (e) {
      setSaving(false)
      // Champ refusé par le serveur : retour à son étape, avec le message sous le champ.
      const refused = STEP_FIELDS.findIndex((keys) => keys.some((k) => e.fields?.[k]))
      if (refused !== -1) {
        setInvalid([refused])
        go(refused)
        setErrors(e.fields)
      }
      toast(e.message || 'Enregistrement impossible.', { tone: 'error' })
    }
  }

  return (
    <div className="studio missions missions-create">
      <TitleBand
        icon={id ? PencilLine : ClipboardPlus}
        title={
          id
            ? w('Modifier la mission', 'تعديل المهمة', 'Edit mission') + (original ? ' ' + original.reference : '')
            : w('Nouvelle mission', 'مهمة جديدة', 'New mission')
        }
        subtitle={original ? original.title : t('missions.title') + ' · ' + w('Forces Auxiliaires', 'القوات المساعدة', 'Auxiliary Forces')}
      />
      {loadError || refsError ? (
        <ErrorState message={loadError || refsError} onRetry={loadError ? undefined : retry} />
      ) : original === undefined || !refs ? (
        <Spinner />
      ) : id && !original ? (
        <Card className="missions-empty">
          <p>{w('Mission introuvable.', 'المهمة غير موجودة.', 'Mission not found.')}</p>
          <Link to="/missions">{w('Retour à la liste', 'العودة إلى اللائحة', 'Back to the list')}</Link>
        </Card>
      ) : !can(original ? original.rights : refs.rights, original ? 'edit' : 'create') ? (
        <Card className="missions-empty">
          <p>{w('Vous n’avez pas le droit de saisir cette mission.', 'ليس لديك الحق في إدخال هذه المهمة.', 'You are not allowed to edit this mission.')}</p>
          <Link to={back}>{w('Retour', 'رجوع', 'Back')}</Link>
        </Card>
      ) : original && !isEditable(original) ? (
        <Card className="missions-empty">
          <p>{w('Mission clôturée : elle ne peut plus être modifiée.', 'مهمة مغلقة: لا يمكن تعديلها.', 'Closed mission: it can no longer be edited.')}</p>
          <Link to={back}>{w('Retour à la mission', 'العودة إلى المهمة', 'Back to the mission')}</Link>
        </Card>
      ) : (
        <>
      <Stepper steps={steps} current={step} reached={reached} invalid={invalid} onSelect={(i) => i <= reached && go(i)} />

      <Card key={step} className="missions-form">
        <h2>
          {step + 1}. {steps[step]}
        </h2>
        <p className="missions-hint">{w('* Champs obligatoires', '* حقول إلزامية', '* Required fields')}</p>

        {step === 0 && (
          <div className="missions-grid">
            <Field label={label(w('Intitulé de la mission', 'عنوان المهمة', 'Mission title'), true)}>
              <input style={input} {...bind('title')} maxLength={150} aria-invalid={!!shown('title')} />
              {error('title')}
            </Field>
            <Field label={label(w('Type de mission', 'نوع المهمة', 'Mission type'), true)}>
              <select style={input} {...bind('type')} aria-invalid={!!shown('type')}>
                <option value="">—</option>
                {refs.types.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {error('type')}
            </Field>
            <Field label={label(w('Objectif', 'الهدف', 'Objective'), true)}>
              <textarea style={input} rows={3} {...bind('objective')} maxLength={600} aria-invalid={!!shown('objective')} />
              {error('objective')}
            </Field>
            <Field label={label(w('Priorité', 'الأولوية', 'Priority'), true)}>
              <select style={input} {...bind('priority')} aria-invalid={!!shown('priority')}>
                <option value="">—</option>
                {MISSION_PRIORITIES.map((p) => <option key={p} value={p}>{t('opt.' + p)}</option>)}
              </select>
              {error('priority')}
            </Field>
            <Field label={label(w('Autorité demandeuse', 'السلطة الطالبة', 'Requesting authority'), true)}>
              <select style={input} {...bind('authority')} aria-invalid={!!shown('authority')}>
                <option value="">—</option>
                {withCurrent(REQUESTING_AUTHORITIES, original?.authority).map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              {error('authority')}
            </Field>
            <Field label={label(w("Référence de l'ordre de mission", 'مرجع أمر المهمة', 'Mission order reference'), true)}>
              <input style={input} {...bind('order_ref')} placeholder="OM-2027/0123" maxLength={40} aria-invalid={!!shown('order_ref')} />
              {error('order_ref')}
            </Field>
            <Field label={label(w("Fondement d'emploi", 'أساس الاستخدام', 'Legal basis'), true)}>
              <select style={input} {...bind('fondement_emploi')} disabled={original ? original.status !== 'planifiee' : false} aria-invalid={!!shown('fondement_emploi')}>
                {refs.fondements.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {error('fondement_emploi')}
            </Field>
            <Field label={w('Confidentialité', 'السرية', 'Confidentiality')}>
              <select style={input} {...bind('confidentialite')}>
                {CONFIDENTIALITY.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            {data.fondement_emploi === GENERAL_INTERVENTION && (
              <>
                <Field label={label(w("Référence de l'autorisation", 'مرجع الترخيص', 'Authorisation reference'), true)}>
                  <input style={input} {...bind('authorization_ref')} maxLength={120} aria-invalid={!!shown('authorization_ref')} />
                  {error('authorization_ref')}
                </Field>
                <Field label={label(w('Délégataire', 'المفوض', 'Delegate'), true)}>
                  <select style={input} {...bind('delegate')} aria-invalid={!!shown('delegate')}>
                    <option value="">—</option>
                    {refs.delegates.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {error('delegate')}
                </Field>
              </>
            )}
            {data.fondement_emploi === EMERGENCY && (
              <p className="missions-hint">
                {w('La consultation du ministre sera à enregistrer sur la fiche avant la soumission ou le démarrage (art. 21).', 'يجب تسجيل استشارة الوزير في بطاقة المهمة قبل تقديمها أو بدئها (المادة 21).', 'The minister consultation must be recorded on the mission before submission or start (art. 21).')}
              </p>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="missions-grid">
            <Field label={label(w('Région', 'الجهة', 'Region'), true)}>
              <select style={input} {...bind('region')} aria-invalid={!!shown('region')}>
                <option value="">—</option>
                {territoire.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
              </select>
              {error('region')}
            </Field>
            <Field label={label(w('Préfecture ou province', 'العمالة أو الإقليم', 'Prefecture or province'), true)}>
              <select style={input} {...bind('province')} disabled={!region} aria-invalid={!!shown('province')}>
                <option value="">{region ? '—' : w("Choisir d'abord la région", 'اختر الجهة أولا', 'Choose a region first')}</option>
                {region?.provinces.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
              {error('province')}
            </Field>
            <Field label={label(w('Commune', 'الجماعة', 'Commune'), true)}>
              <select style={input} {...bind('commune')} disabled={!province} aria-invalid={!!shown('commune')}>
                <option value="">{province ? '—' : w("Choisir d'abord la province", 'اختر الإقليم أولا', 'Choose a province first')}</option>
                {province?.communes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {error('commune')}
            </Field>
            <Field label={label(w('Lieu de mission', 'مكان المهمة', 'Mission site'), true)}>
              <input style={input} {...bind('place')} maxLength={150} placeholder={w('Ex. : poste frontalier, stade, douar…', 'مثال: مركز حدودي، ملعب، دوار…', 'E.g. border post, stadium, village…')} aria-invalid={!!shown('place')} />
              {error('place')}
            </Field>
            {siteRequired && (
              <Field label={label(w('Site protégé', 'الموقع المحمي', 'Protected site'), true)}>
                <select style={input} {...bind('site_id')} aria-invalid={!!shown('site_id')}>
                  <option value="">—</option>
                  {(sites || []).map((s) => <option key={s.id} value={s.id}>{s.nom} — {s.commune}</option>)}
                </select>
                {sitesError && <small className="missions-error" role="alert">{sitesError}</small>}
                {sites?.length === 0 && <small className="missions-hint">{w('Aucun site accessible : un administrateur doit l’enregistrer.', 'لا يوجد موقع متاح: يجب على المسؤول تسجيله.', 'No accessible site: an administrator must add it.')}</small>}
                {error('site_id')}
              </Field>
            )}
            <Field label={w('Latitude (facultatif)', 'خط العرض (اختياري)', 'Latitude (optional)')}>
              <input type="number" step="any" style={input} {...bind('latitude')} aria-invalid={!!shown('latitude')} />
              {error('latitude')}
            </Field>
            <Field label={w('Longitude (facultatif)', 'خط الطول (اختياري)', 'Longitude (optional)')}>
              <input type="number" step="any" style={input} {...bind('longitude')} aria-invalid={!!shown('longitude') || !!shown('latitude')} />
              {error('longitude')}
            </Field>
          </div>
        )}

        {step === 1 && (
          <>
            <h3>{w('Personnel', 'الأفراد', 'Personnel')}</h3>
            <div className="missions-grid">
              <Field label={label(w('Unité concernée', 'الوحدة المعنية', 'Unit'), true)}>
                <select style={input} {...bind('unit_id')} aria-invalid={!!shown('unit_id')}>
                  <option value="">—</option>
                  {unitChoices.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                {error('unit_id')}
              </Field>
              <Field label={label(w('Chef de mission', 'رئيس المهمة', 'Mission leader'), true)}>
                <input style={input} {...bind('chief')} maxLength={100} placeholder={w('Grade, nom et prénom', 'الرتبة، الاسم الكامل', 'Rank and full name')} aria-invalid={!!shown('chief')} />
                {error('chief')}
              </Field>
              <Field label={label(w('Effectif prévu', 'العدد المتوقع', 'Planned staff'), true)}>
                <input type="number" min={1} max={2000} step={1} style={input} {...bind('staff')} aria-invalid={!!shown('staff')} />
                {error('staff')}
              </Field>
            </div>
            <h3>{w('Position sur la carte', 'الموقع على الخريطة', 'Position on the map')}</h3>
            <p className="missions-hint">{w('Cliquez sur la carte pour choisir la position. Pour ajouter un grade ou un véhicule, choisissez-le dans la palette puis cliquez à sa place, ou glissez-le sur la carte. Les outils « Zones » entourent un secteur : une seule zone par mission, un nouveau tracé la remplace.', 'انقر على الخريطة لاختيار الموقع. لإضافة عون أو مركبة، اخترها من اللوحة ثم انقر على مكانها، أو اسحبها إلى الخريطة. أدوات «Zones» تحيط بمنطقة: منطقة واحدة لكل مهمة، والرسم الجديد يعوضها.', 'Click the map to choose the position. To add an agent or a vehicle, pick it in the palette then click its place, or drag it onto the map. The “Zones” tools outline an area: one zone per mission, a new drawing replaces it.')}</p>
            <PositionMap
              elements={data.elements}
              palette={parc || refs}
              onElements={(v) => set('elements', v)}
              zone={data.zone}
              onZone={(v) => set('zone', v)}
              position={data.latitude !== '' && data.longitude !== '' ? { lat: Number(data.latitude), lng: Number(data.longitude) } : null}
              onPick={({ lat, lng }) => {
                set('latitude', lat)
                set('longitude', lng)
              }}
            />
            {error('elements')}
            {error('zone')}
          </>
        )}

        {step === 2 && (
          <div className="missions-grid">
            <Field label={label(w('Date et heure de début', 'تاريخ وساعة البداية', 'Start date and time'), true)}>
              <input type="datetime-local" style={input} min={id ? undefined : minStart} {...bind('start_at')} aria-invalid={!!shown('start_at')} />
              {error('start_at')}
            </Field>
            <Field label={label(w('Date et heure de fin', 'تاريخ وساعة النهاية', 'End date and time'), true)}>
              <input type="datetime-local" style={input} min={data.start_at || (id ? undefined : minStart)} {...bind('end_at')} aria-invalid={!!shown('end_at')} />
              {error('end_at')}
            </Field>
          </div>
        )}

        {step === 3 && (
          <>
            <h3>{w('Véhicules', 'المركبات', 'Vehicles')}</h3>
            <div className="missions-grid missions-vehicles">
              {refs.vehicleTypes.map((v) => (
                <Field key={v.value} label={v.label}>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={1}
                    style={input}
                    value={data.vehicles[v.value] ?? ''}
                    placeholder="0"
                    onChange={(e) => set('vehicles', { ...data.vehicles, [v.value]: e.target.value })}
                    {...inputFocus}
                  />
                </Field>
              ))}
            </div>
            {error('vehicles')}
            <h3>{w('Matériel et équipements', 'العتاد والتجهيزات', 'Equipment')}</h3>
            <div className="missions-checks">
              {withCurrentAll(refs.catalog.map((c) => c.name), data.equipment).map((item) => (
                <label key={item}>
                  <input
                    type="checkbox"
                    checked={data.equipment.includes(item)}
                    onChange={(e) =>
                      set('equipment', e.target.checked ? [...data.equipment, item] : data.equipment.filter((x) => x !== item))
                    }
                  />
                  {item}
                </label>
              ))}
            </div>
            <Field label={w('Autres équipements', 'تجهيزات أخرى', 'Other equipment')}>
              <input style={input} {...bind('equipment_other')} maxLength={200} />
            </Field>
          </>
        )}

        {step === 4 && (
          <div className="missions-grid">
            <Field label={label(w('Ordre de mission (PDF, JPG ou PNG)', 'أمر المهمة (PDF أو JPG أو PNG)', 'Mission order (PDF, JPG or PNG)'), true)}>
              <input type="file" accept={FILES} style={input} onChange={(e) => e.target.files[0] && set('order_file', e.target.files[0])} aria-invalid={!!shown('order_file')} />
              {data.order_file && (
                <span className="missions-file">
                  <Paperclip size={13} /> {data.order_file.name} · {size(data.order_file.size)}
                </span>
              )}
              {error('order_file')}
            </Field>
            <Field label={w('Pièces jointes (PDF, JPG ou PNG)', 'المرفقات (PDF أو JPG أو PNG)', 'Attachments (PDF, JPG or PNG)')}>
              <input
                type="file"
                multiple
                accept={FILES}
                style={input}
                onChange={(e) => {
                  set('attachments', [...data.attachments, ...e.target.files])
                  e.target.value = ''
                }}
              />
              {data.attachments.map((f, i) => (
                <span key={f.name + i} className="missions-file">
                  <Paperclip size={13} /> {f.name} · {size(f.size)}
                  <button type="button" style={btnGhost} aria-label={t('common.delete')} onClick={() => set('attachments', data.attachments.filter((_, j) => j !== i))}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              {error('attachments')}
            </Field>
            <Field label={w('Observations', 'ملاحظات', 'Notes')}>
              <textarea style={input} rows={4} {...bind('notes')} maxLength={1000} />
              <small className="missions-hint">{data.notes.length}/1000</small>
              {error('notes')}
            </Field>
          </div>
        )}

        <footer className="missions-actions">
          <button type="button" style={btnGhost} onClick={cancel}>
            {t('common.cancel')}
          </button>
          <span />
          <button type="button" style={btnGhost} disabled={step === 0} onClick={() => go(step - 1)}>
            <ChevronLeft size={15} /> {w('Précédent', 'السابق', 'Previous')}
          </button>
          {step < steps.length - 1 ? (
            <button type="button" style={btnPrimary} onClick={next}>
              {w('Suivant', 'التالي', 'Next')} <ChevronRight size={15} />
            </button>
          ) : (
            <button type="button" style={btnPrimary} disabled={saving} aria-busy={saving || undefined} onClick={save}>
              {saving ? <Loader2 size={15} className="mi-spin" /> : <Save size={15} />} {saving ? t('common.saving') : t('common.save')}
            </button>
          )}
        </footer>
      </Card>
        </>
      )}
    </div>
  )
}

import { startPage, startPages } from '#shared/utils/startPage.js'
import {ShieldCheck} from 'lucide-react'
import {useAuth} from '#shared/auth/AuthProvider.jsx'
import { useState } from 'react'
import { Settings as Cog } from 'lucide-react'
import { TitleBand } from '#shared/components/TitleBand.jsx'
import { Card } from '#shared/components/ui.jsx'
import { useWords } from '#shared/i18n/useWords.js'
import { useLang } from '#shared/i18n/i18n.jsx'
export default function SettingsPage() {
  const {user,logout}=useAuth()
  const w = useWords(),
    { t } = useLang()
  const [landing,launch]=useState(()=>startPage(localStorage.getItem('nav.start')))
  const [reduced,reduce]=useState(()=>document.documentElement.dataset.motion==='reduced')
  const [base, choose] = useState(
    () => localStorage.getItem('geo.base') || 'terrain',
  )
  const [density, change] = useState(
    () => localStorage.getItem('density') || 'normal',
  )
  return (
    <div className="studio preferences">
      <TitleBand
        icon={Cog}
        title={t('nav.settings')}
        subtitle={w(
          'Enregistrement automatique sur cet appareil',
          'حفظ تلقائي على هذا الجهاز',
          'Saved automatically on this device',
        )}
      />
      <Card>
        <section>
          <b>{w('Page après connexion','الصفحة بعد تسجيل الدخول','Start page after login')}</b>
          <select className="start-page" value={landing} onChange={e=>{launch(e.target.value);localStorage.setItem('nav.start',e.target.value)}}>
          {Object.entries(startPages).map(([path,label])=><option key={path} value={path}>{t('nav.'+label)}</option>)}
          </select>
        </section>
        <section><label className="motion-option"><input type="checkbox" checked={reduced} onChange={e=>{const checked=e.target.checked;reduce(checked);const value=checked?'reduced':'auto';document.documentElement.dataset.motion=value;localStorage.setItem('ui.motion',value)}}/>{w('Réduire les animations','تقليل الحركة','Reduce motion')}</label><small>{w('Ctrl + K ouvre les raccourcis.','Ctrl + K لفتح الاختصارات.','Ctrl + K opens shortcuts.')}</small></section>
        <section>
          <b>{w('Densité des tableaux', 'كثافة الجداول', 'Table density')}</b>
          <select
            value={density}
            onChange={(e) => {
              change(e.target.value)
              document.documentElement.dataset.density = e.target.value
              localStorage.setItem('density', e.target.value)
            }}
          >
            <option value="normal">
              {w('Confort', 'عادي', 'Comfortable')}
            </option>
            <option value="compact">{w('Compact', 'مكثف', 'Compact')}</option>
          </select>
        </section>
        <section>
          <b>{w('Carte au démarrage', 'الخريطة الافتراضية', 'Default map')}</b>
          <select
            value={base}
            onChange={(e) => {
              choose(e.target.value)
              localStorage.setItem('geo.base', e.target.value)
            }}
          >
            <option value="terrain">
              {w('Relief local', 'تضاريس محلية', 'Local terrain')}
            </option>
            <option value="satellite">Esri</option>
            <option value="topo">OpenTopoMap</option>
            <option value="plan">OpenStreetMap</option>
            <option value="dark">
              OpenStreetMap · {w('Nuit', 'ليلي', 'Night')}
            </option>
          </select>
        </section>
        <small>
          {w(
            'Les fonds externes révèlent au fournisseur la zone affichée. Le relief local fonctionne sans requête externe.',
            'الخرائط الخارجية تكشف المنطقة المعروضة للمزود. التضاريس المحلية لا تتطلب اتصالاً خارجياً.',
            'External maps disclose the viewed area to their provider. Local terrain requires no external requests.',
          )}
        </small>
      </Card>
      <Card style={{marginTop:16}}>
        <section><ShieldCheck size={22}/><b>{w('Session et sécurité','الجلسة والأمان','Session and security')}</b>
        <span>{user.username} · {t('opt.'+user.profile.role)}</span>
        <button onClick={logout}>{t('common.logout')}</button></section>
        <small>{w('Les coordonnées des fiches restent dans l’application.','تبقى إحداثيات السجلات داخل التطبيق.','Record coordinates stay inside the application.')}</small>
      </Card>
    </div>
  )
}

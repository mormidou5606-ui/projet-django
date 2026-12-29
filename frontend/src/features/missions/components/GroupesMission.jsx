import { useWords } from '#shared/i18n/useWords.js'

// Groupes de mission (GM), numérotés par le serveur : même pictogramme générique pour tous.
export default function GroupesMission({ groups }) {
  const w = useWords()
  if (!groups.length) return null
  const compte = (n, un, plusieurs) => n > 0 && `${n} ${n > 1 ? plusieurs : un}`
  return (
    <>
      <h3 id="missions-groupes">{w('Groupe de mission (GM)', 'مجموعة المهمة (GM)', 'Mission group (GM)')}</h3>
      <ul className="missions-groupes" aria-labelledby="missions-groupes">
        {groups.map((g) => (
          <li key={g.id}>
            <span className="missions-gm" aria-hidden="true">
              <small>GM</small>
              {g.id.replace('GM-', '')}
            </span>
            <span>
              <b dir="ltr">{g.id}</b>
              <small>
                {[compte(g.personnel, w('agent', 'عنصر', 'agent'), w('agents', 'عناصر', 'agents')), compte(g.vehicles, w('véhicule', 'مركبة', 'vehicle'), w('véhicules', 'مركبات', 'vehicles'))]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

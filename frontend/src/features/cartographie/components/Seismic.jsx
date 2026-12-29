import { morocco } from '../utils/national.js'
import { useState, useEffect } from 'react'
import { useWords } from '#shared/i18n/useWords.js'
import { eventCounts } from '../utils/events.js'

let archive
function Hazards() {
  const w = useWords()
  const [entry, set] = useState(() =>
    archive && Date.now() - archive.at < 3600000 ? archive : null,
  )
  const labels = {
    wildfires: w('Feux', 'حرائق', 'Wildfires'),
    floods: w('Inondations', 'فيضانات', 'Floods'),
    severeStorms: w('Tempêtes', 'عواصف', 'Storms'),
    volcanoes: w('Volcans', 'براكين', 'Volcanoes'),
    seaLakeIce: w('Glaces', 'جليد', 'Ice'),
    landslides: w('Glissements', 'انهيارات', 'Landslides'),
  }
  useEffect(() => {
    if (entry !== null) return
    const ctrl = new AbortController()
    fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=30', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(25000)]),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!Array.isArray(d.events)) throw Error()
        archive = {
          at: Date.now(),
          counts: eventCounts(
            d.events.filter((e) =>
              e.geometry?.some(
                (g) => g.type === 'Point' && morocco(g.coordinates),
              ),
            ),
          ),
        }
        if (!ctrl.signal.aborted) set(archive)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) set(false)
      })
    return () => ctrl.abort()
  }, [entry])
  return (
    <section className="eg-hazards">
      <strong>
        <a
          href="https://eonet.gsfc.nasa.gov/docs/v3"
          target="_blank"
          rel="noreferrer"
        >
          NASA EONET ↗
        </a>{' '}
        · {w('30 jours', '30 يوماً', '30 days')}
      </strong>
      {entry ? (
        <>
          {!entry.counts.length && (
            <p>
              {w(
                'Aucun événement ponctuel recensé au Maroc dans cet extrait.',
                'لا توجد أحداث نقطية بالمغرب في هذه العينة.',
                'No Moroccan point events in this extract.',
              )}
            </p>
          )}
          {entry.counts.map(([id, n]) => (
            <div className="eg-hist" key={id}>
              <span>{labels[id] || id}</span>
              <meter min="0" max={entry.counts[0][1]} value={n} />
              <b>{n}</b>
            </div>
          ))}
          <small>
            {new Date(entry.at).toISOString().slice(0, 16)} UTC ·{' '}
            {w(
              'Maroc · événements ponctuels par catégorie, couverture partielle.',
              'الأحداث العامة حسب التصنيف الأول، التغطية جزئية.',
              'Morocco · point events by category, partial coverage.',
            )}
          </small>
        </>
      ) : entry === false ? (
        w('Indisponible', 'غير متاح', 'Unavailable')
      ) : (
        '…'
      )}
    </section>
  )
}
export function Seismic({ feed, selected, focus }) {
  const w = useWords()
  if (!feed)
    return (
      <p>
        {w('Catalogue indisponible', 'السجل غير متاح', 'Catalog unavailable')}
      </p>
    )
  const events = feed.features
    .filter(
      (f) => f.properties.type === 'earthquake' && f.properties.mag >= 4.5,
    )
    .sort((a, b) => b.properties.mag - a.properties.mag)
  return (
    <div className="eg-analysis">
      <Hazards />
      <strong>USGS · M ≥ 4.5</strong>
      <p>
        {w(
          'Séismes répertoriés au Maroc sur 7 jours',
          'الزلازل المسجلة بالمغرب خلال 7 أيام',
          'Moroccan earthquakes recorded over 7 days',
        )}{' '}
        · <b>{events.length}</b>
      </p>
      <small>
        {feed.archive ? 'Archive · ' : ''}
        {new Date(feed.metadata.generated).toISOString().slice(0, 16)} UTC
      </small>
      {[4.5, 5, 6, 7].map((a, i) => {
        const b = [5, 6, 7, Infinity][i],
          n = events.filter(
            (x) => x.properties.mag >= a && x.properties.mag < b,
          ).length
        return (
          <div key={a} className="eg-hist">
            <span>
              {a}
              {b === Infinity ? '+' : ' – <' + b}
            </span>
            <meter min={0} max={events.length || 1} value={n} />
            {n}
          </div>
        )
      })}
      <p>
        {w(
          'Les barres comptent les séismes par magnitude. Elles ne mesurent pas les dommages.',
          'الأعمدة تعرض عدد الزلازل حسب القوة ولا تقيس الخسائر.',
          'Bars count earthquakes by magnitude, without measuring damage.',
        )}
      </p>
      {selected && (
        <p>
          <b>
            {selected.place} · M {selected.mag}
          </b>
          <br />
          {new Date(selected.time).toISOString()}
        </p>
      )}
      {events.slice(0, 5).map((f) => (
        <button key={f.id} onClick={() => focus(f)}>
          <b>M {f.properties.mag}</b> {f.properties.place}
        </button>
      ))}
      <a
        href="https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php"
        target="_blank"
        rel="noreferrer"
      >
        USGS ↗
      </a>
    </div>
  )
}

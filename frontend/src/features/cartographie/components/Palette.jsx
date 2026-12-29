import { useState } from 'react'
import { ChevronDown, ChevronRight, Circle, Hexagon, PanelLeftClose, PanelLeftOpen, Search, Spline, Square } from 'lucide-react'
import { correspond, enForme } from '../utils/contenu.js'
import { OUTILS_ZONE } from '../utils/zones.js'

const ICONES = { polygone: Hexagon, cercle: Circle, rectangle: Square, libre: Spline }

function Section({ nom, sous, force, children }) {
  const [ouvert, setOuvert] = useState(!sous)
  const visible = force || ouvert
  const Fleche = visible ? ChevronDown : ChevronRight
  return (
    <section className={sous ? 'el-sous' : 'el-categorie'}>
      <button type="button" className="el-titre" aria-expanded={visible} onClick={() => setOuvert(!visible)}>
        <Fleche size={14} aria-hidden="true" /> <bdi>{nom}</bdi>
      </button>
      {visible && children}
    </section>
  )
}

// Palette de la mission : personnel, véhicules et zones. `outil` est la clé de l'entrée choisie.
export default function Palette({ palette, outil, onChoisir, zones }) {
  const [repliee, setRepliee] = useState(() => innerWidth <= 700)
  const [recherche, setRecherche] = useState('')
  const [choix, setChoix] = useState('')
  const filtre = recherche.trim()
  // Personnel placé par les formes : le grade choisi, sinon le premier qui a un modèle 3D.
  const agents = palette.personnel.flatMap((g) => g.entrees).filter((e) => !e.inactif)
  const agent = agents.find((e) => e.cle === choix) || agents[0]
  const changerAgent = (cle) => {
    setChoix(cle)
    const forme = palette.formes.find((f) => outil?.startsWith(`${f.cle}|`))
    if (forme) onChoisir(enForme(forme, agents.find((e) => e.cle === cle)))
  }
  const garder = (e) => !filtre || correspond(e.nom, filtre)

  if (repliee)
    return (
      <button type="button" className="el-deplier" aria-label="Ouvrir la palette" title="Ouvrir la palette" onClick={() => setRepliee(false)}>
        <PanelLeftOpen size={18} />
      </button>
    )

  const bouton = (e) => ({
    type: 'button',
    'aria-pressed': outil === e.cle,
    disabled: e.inactif,
    title: [e.nom, e.note, !e.inactif && 'cliquer puis choisir la position, ou glisser sur la carte'].filter(Boolean).join(' : '),
    draggable: !e.inactif,
    onDragStart: (d) => {
      d.dataTransfer.setData('text/x-element', e.cle)
      d.dataTransfer.effectAllowed = 'copy'
    },
    onClick: () => onChoisir(e),
  })
  const ligne = (e) => (
    <button key={e.cle} className="el-entree" {...bouton(e)}>
      <bdi>{e.nom}</bdi>
    </button>
  )
  const groupes = (liste) =>
    liste
      .map((g) => ({ ...g, entrees: g.entrees.filter(garder) }))
      .filter((g) => g.entrees.length)
      .map((g) => (
        <Section key={g.nom} nom={g.nom} sous force={Boolean(filtre)}>
          {g.entrees.map(ligne)}
        </Section>
      ))
  const formes = agent ? palette.formes.filter(garder) : []
  const outils = zones ? OUTILS_ZONE.filter(garder) : []
  const personnel = groupes(palette.personnel)
  const vehicules = palette.vehicules.filter(garder)

  return (
    <div className="el-palette" role="group" aria-label="Palette de la mission">
      <div className="el-entete">
        <label>
          <Search size={14} aria-hidden="true" />
          <input type="search" aria-label="Rechercher dans la palette" placeholder="Rechercher…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </label>
        <button type="button" className="el-replier" aria-label="Replier la palette" title="Replier la palette" onClick={() => setRepliee(true)}>
          <PanelLeftClose size={16} />
        </button>
      </div>
      <div className="el-defile">
        {(personnel.length > 0 || formes.length > 0) && (
          <Section nom="Personnel" force={Boolean(filtre)}>
            {personnel}
            {formes.length > 0 && (
              <Section nom="Formes" sous force={Boolean(filtre)}>
                <label className="el-agent">
                  Personnel de la forme
                  <select value={agent.cle} onChange={(e) => changerAgent(e.target.value)}>
                    {palette.personnel.map((g) => (
                      <optgroup key={g.nom} label={g.nom}>
                        {g.entrees.map((e) => (
                          <option key={e.cle} value={e.cle} disabled={e.inactif}>
                            {e.nom}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <div className="el-formes">
                  {formes.map((f) => (
                    <button key={f.cle} {...bouton(enForme(f, agent))}>
                      <svg viewBox="0 0 40 40" aria-hidden="true">
                        {f.points.map(([x, y]) => (
                          <circle key={`${x},${y}`} cx={x} cy={y} r="2.6" />
                        ))}
                      </svg>
                      {f.nom}
                    </button>
                  ))}
                </div>
              </Section>
            )}
          </Section>
        )}
        {vehicules.length > 0 && (
          <Section nom="Véhicules" force={Boolean(filtre)}>
            {vehicules.map(ligne)}
          </Section>
        )}
        {outils.length > 0 && (
          <Section nom="Zones" force={Boolean(filtre)}>
            {outils.map(({ zone, nom, aide }) => {
              const Icone = ICONES[zone]
              const cle = `zone:${zone}`
              return (
                <button key={cle} type="button" className="el-entree el-outil" aria-pressed={outil === cle} title={aide} onClick={() => onChoisir({ cle, nom, zone, aide })}>
                  <Icone size={16} aria-hidden="true" /> {nom}
                </button>
              )
            })}
          </Section>
        )}
        {!personnel.length && !formes.length && !vehicules.length && !outils.length && <small className="el-note">Aucun résultat.</small>}
      </div>
    </div>
  )
}

// Fond « Plan » commun aux cartes : carte vectorielle OpenFreeMap (données OpenStreetMap), sans clé.
// plan.json reprend leur style « Liberty », sans les frontières ni les noms de pays : l'application
// trace les siennes (cadre.js). Les noms, en français, apparaissent à partir du zoom 8.
import style from '../data/plan.json'

export const plan = style
export const montrerPlan = (map, visible) => {
  for (const { id } of plan.layers) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
}

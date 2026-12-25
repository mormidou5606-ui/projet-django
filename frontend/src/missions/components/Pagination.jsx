import { ChevronDown } from 'lucide-react'

const SIZES = [10, 20, 50]

// Numéros affichés : toutes les pages si peu nombreuses, sinon fenêtre autour de la page courante.
function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const sorted = [...set].sort((a, b) => a - b)
  return sorted.flatMap((n, i) => (i && n - sorted[i - 1] > 1 ? ['…' + n, n] : [n]))
}

// Pied de tableau : plage affichée, navigation et nombre de lignes par page.
export default function Pagination({ page, pages, total, size, onPage, onSize }) {
  const first = total ? (page - 1) * size + 1 : 0,
    last = Math.min(page * size, total)
  return (
    <nav className="mp-foot" aria-label="Pagination">
      <span>
        Affichage {first}-{last} de {total} résultat{total > 1 ? 's' : ''}
      </span>
      <div className="mp-pages">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Précédent
        </button>
        {pageList(page, pages).map((n) =>
          typeof n === 'string' ? (
            <i key={n}>…</i>
          ) : (
            <button key={n} type="button" className="mp-num" aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>
              {n}
            </button>
          ),
        )}
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Suivant
        </button>
        <label className="mp-size">
          <select value={size} onChange={(e) => onSize(Number(e.target.value))} aria-label="Lignes par page">
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
      </div>
    </nav>
  )
}

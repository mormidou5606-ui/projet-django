// Sélecteurs de langue et de thème retirés : interface en français, thème unique.

export function TitleBand({ icon: Icon, title, subtitle, children }) {
  // En-tête de page commun : icône, titre, fil d'Ariane et actions à droite.
  return (
    <header className="page-head">
      <span className="page-head-icon" aria-hidden="true">
        <Icon size={22} />
      </span>
      <div className="page-head-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </header>
  )
}

export function CosmeticsView() {
  return (
    <div className="page">
      <h1 className="page-title">Cosmetics</h1>
      <p className="page-sub">
        Cloaks, emotes, and profile flair are planned for Turbo. This page is a UI placeholder —
        there is no store and nothing to purchase here.
      </p>
      <div className="teaser-grid">
        <div className="teaser-card">
          <h3>Cloaks</h3>
          <p>Custom cape overlays designed for the Turbo look. Preview and equip flows coming later.</p>
          <span className="soon">Coming soon</span>
        </div>
        <div className="teaser-card">
          <h3>Emotes</h3>
          <p>Quick expressions for lobbies and servers. Wiring lands after the core client is stable.</p>
          <span className="soon">Coming soon</span>
        </div>
        <div className="teaser-card">
          <h3>Profile flair</h3>
          <p>Badges and name accents tied to your Turbo account — not a paid marketplace.</p>
          <span className="soon">Coming soon</span>
        </div>
      </div>
    </div>
  )
}

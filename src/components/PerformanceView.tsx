export function PerformanceView() {
  return (
    <div className="page">
      <h1 className="page-title">Performance</h1>
      <p className="page-sub">
        Turbo Client ships QoL and performance-minded defaults for Forge 1.8.9. Extra tuning panels
        will appear here without mirroring other launchers’ branding.
      </p>
      <div className="teaser-grid">
        <div className="teaser-card">
          <h3>FPS focus</h3>
          <p>Client-side options aimed at smooth 1.8 PvP without heavy shader stacks.</p>
          <span className="soon">Teaser</span>
        </div>
        <div className="teaser-card">
          <h3>Memory profile</h3>
          <p>Use Settings → RAM slider for heap sizing. Advanced GC presets arrive later.</p>
          <span className="soon">Use Settings</span>
        </div>
        <div className="teaser-card">
          <h3>Visual clarity</h3>
          <p>Hitboxes, scoreboard, and HUD tweaks stay in the client mod — not a fake storefront.</p>
          <span className="soon">In-game</span>
        </div>
      </div>
    </div>
  )
}

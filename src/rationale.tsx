import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'

const homeUrl = import.meta.env.BASE_URL

export default function DefaultFilterRationale() {
  return (
    <main className="app-shell rationale-page">
      <header className="topbar">
        <a className="brand-lockup" href={homeUrl} aria-label="VFeTiCr Alloy Atlas home">
          <span className="brand-mark">V</span>
          <span>VFeTiCr Alloy Atlas</span>
          <span className="brand-divider">/</span>
          <span className="brand-context">Filter rationale</span>
        </a>
        <nav className="top-nav" aria-label="Main navigation">
          <a href={`${homeUrl}#compositions`}>Composition explorer</a>
        </nav>
      </header>

      <article className="rationale-content">
        <p className="eyebrow">VFeTiCr Alloy Atlas / Methodology</p>
        <h1>Default Filter Rationale</h1>
        <p className="section-copy rationale-intro">
          The default filter ranges are derived from published studies on V–Fe–Ti–Cr hydrogen storage alloys,
          expanded slightly with practical buffers to avoid excluding promising boundary compositions:
        </p>
        <ul className="rationale-list">
          <li>
            <strong>Vanadium atomic percentage (30–100 at.%):</strong> In V–Fe–Ti–Cr systems, reducing the
            vanadium content below 30–40 at.% promotes the formation of secondary phases (such as Laves phases)
            at the expense of the primary body-centered cubic (BCC) solid solution. The lower bound is set to
            30 at.% to preserve a predominantly BCC phase structure.
          </li>
          <li>
            <strong>Average VEC (4.98–5.30 electrons/atom):</strong> Literature indicates optimal hydrogen
            absorption performance within a valence electron concentration (VEC) window of approximately
            5.03–5.13 (and up to ~5.25). A small buffer is applied on both ends to capture borderline
            compositions with favorable sorption behavior.
          </li>
          <li>
            <strong>Average lattice parameter (3.026–3.040 Å):</strong> Published data show strong hydrogen
            absorption above ~3.030 Å and peak reversible desorption around ~3.036 Å. The default range
            incorporates a margin around these thresholds to account for compositional screening and
            rule-of-mixtures estimation uncertainty.
          </li>
          <li>
            <strong>V / (V + Fe) weight ratio (0–90 wt.%):</strong> Using commercial ferrovanadium (such as
            FeV80) instead of pure vanadium significantly lowers raw-material costs, imposing a nominal upper
            limit of ~80 wt.% (before accounting for minor impurities in commercial grades). Because alloys
            can still be formulated by blending FeV80 with pure vanadium, the upper limit is set with a buffer
            to 90 wt.%.
          </li>
        </ul>
        <a className="button button-primary rationale-back" href={`${homeUrl}#compositions`}>
          Back to Composition explorer
        </a>
      </article>

      <footer className="site-footer">
        <span>VFETICR ALLOY ATLAS / COMPOSITION EXPLORER</span>
        <a href={homeUrl}>Return to VFeTiCr Alloy Atlas</a>
      </footer>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DefaultFilterRationale />
  </StrictMode>,
)

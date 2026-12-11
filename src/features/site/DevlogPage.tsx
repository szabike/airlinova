import { Button } from '@/ui';
import { useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface DevlogPageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

type DevlogTag = 'all' | 'simulation' | 'fleet' | 'ui';

interface DevlogEntry {
  id: string;
  date: string;
  version: string;
  tag: Exclude<DevlogTag, 'all'>;
  title: string;
  summary: string;
  bullets: string[];
}

const DEVLOG_ENTRIES: readonly DevlogEntry[] = [
  {
    id: 'frontdoor-creator',
    date: 'December 2026',
    version: 'v0.5.0',
    tag: 'ui',
    title: 'Homepage, Devlog, FAQ & Dedicated Airline Creator',
    summary:
      'Airlinova now opens with a clean public front door, searchable FAQ, chronological Devlog, and a full-page Airline Creator studio.',
    bullets: [
      'Added a dedicated Airline Creator (/create) featuring an embedded 4,009-airport Home Hub selector, live SVG Livery Studio, and Era/Difficulty configurator.',
      'Connected the Homepage Play button and the in-game New Game menu action directly into the Airline Creator.',
      'Added automatic Continue Saved Airline detection from local IndexedDB storage.',
    ],
  },
  {
    id: 'four-step-expansion',
    date: 'December 2026',
    version: 'v0.4.0',
    tag: 'fleet',
    title: 'Dynamic Payload Range, SVG Livery Studio, 1-Stop Routes & Dedicated Freighters',
    summary:
      'Major desktop-first aviation depth update expanding fleet customization, network routing, and airfreight operations.',
    bullets: [
      'Dynamic payload-to-range physics: lighter premium cabins unlock up to +12% extra range, with 1-click cabin presets (All-Economy, Balanced, Long-Haul) and a Fully Scheduled aircraft lock.',
      'In-app SVG Livery Studio inside Marketing with 7 fuselage/tail templates, independent engine & winglet color pickers, and custom tail badges across fleet & routes.',
      '1-Stop / fifth-freedom stopover legs (A → VIA → B) rendered as two-segment great-circle arcs plus multi-aircraft uniform assignment on high-frequency trunk routes.',
      'Dedicated Freighter cargo operations (737-800BCF, 767-300F, 777F, A350F) with General, Express, and Cold Chain cargo classes and 0 cabin crew requirement.',
    ],
  },
  {
    id: 'layout-day-night-logo',
    date: 'December 2026',
    version: 'v0.3.2',
    tag: 'ui',
    title: 'Collision-Free Chrome, Laser-Aligned TopBar & Day/Night Planet Logos',
    summary:
      'Overhauled floating panel clearances across mobile, tablet, and desktop and introduced adaptive Day-Planet and Night-Planet branding.',
    bullets: [
      'Docked the Lenses rail on the opposite edge of floating Inspectors and introduced dynamic bottom clearance above the Action Dock and Ticker.',
      'Harmonized every TopBar control to an exact 34px height with 0.00px vertical center offset.',
      'Added frameless Day-Planet (sunlit white) and Night-Planet (obsidian) logos that automatically switch with Light and Dark themes.',
      'Fixed MapLibre GL v6 Web Worker resolution in production builds and fixed Reduce Motion camera re-triggering.',
    ],
  },
  {
    id: 'historical-era-pwa',
    date: 'December 2026',
    version: 'v0.3.0',
    tag: 'simulation',
    title: 'Historical Era (1950–2050), Demand Route Finder, Fuel Hedging & Offline PWA',
    summary:
      'Expanded Airlinova into a full century-spanning airline simulator with treasury analytics and offline installability.',
    bullets: [
      'Added Historical Era (1950–2050) with era-accurate aircraft introductions, retirements, and century completion summary.',
      'Upgraded Finance & Treasury with a 12-week Cash Forecast, RASK/CASK Unit Economics (Grades A–D), Balance Sheet verification, and 7 Fuel Efficiency Programmes.',
      'Added AI competition (5–60 rivals across 6 personalities), 5 global alliances, bilateral codeshares, 8-week liquidation sales, and 22 tiered Board Objectives.',
      'Shipped offline PWA support (service worker + manifest) and verified 25-AI / 3,000-route weekly ticks under 150 ms.',
    ],
  },
];

const TAG_FILTERS: { id: DevlogTag; label: string }[] = [
  { id: 'all', label: 'All Updates' },
  { id: 'fleet', label: 'Fleet & Routing' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'ui', label: 'UI & Design' },
];

export function DevlogPage({ onNavigate, hasSavedGame }: DevlogPageProps) {
  const [tag, setTag] = useState<DevlogTag>('all');
  const visible =
    tag === 'all' ? DEVLOG_ENTRIES : DEVLOG_ENTRIES.filter((entry) => entry.tag === tag);

  return (
    <div className="site-page">
      <SiteHeader currentRoute="devlog" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        <div className="page-head">
          <h1 className="page-head__title">Development Log</h1>
          <p className="page-head__sub">
            Every major milestone, simulation upgrade, and interface refinement shipped in
            Airlinova.
          </p>
        </div>

        <div className="filter-pill-row" role="group" aria-label="Filter devlog entries">
          {TAG_FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              roleVariant="normal"
              aria-pressed={tag === f.id}
              onClick={() => setTag(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>

        <div className="devlog-list">
          {visible.map((entry) => (
            <article key={entry.id} className="devlog-entry">
              <div className="devlog-entry__meta">
                <span className="devlog-badge">{entry.version}</span>
                <span className="t-caption">{entry.date}</span>
              </div>
              <h2 className="t-title-2" style={{ margin: 0 }}>
                {entry.title}
              </h2>
              <p className="t-body" style={{ margin: '6px 0 0', color: 'var(--label-2)' }}>
                {entry.summary}
              </p>
              <ul className="devlog-entry__bullets">
                {entry.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}

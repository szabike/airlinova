import { Button } from '@/ui';
import { ExternalLink, GitCommitHorizontal } from 'lucide-react';
import { useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface DevlogPageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

type DevlogTag = 'all' | 'simulation' | 'fleet' | 'ui';

const GITHUB_REPO = 'https://github.com/szabike/airlinova';

interface DevlogEntry {
  id: string;
  date: string;
  version: string;
  commitSha: string;
  tag: Exclude<DevlogTag, 'all'>;
  title: string;
  summary: string;
  bullets: string[];
}

const DEVLOG_ENTRIES: readonly DevlogEntry[] = [
  {
    id: 'livery-disable',
    date: 'December 2026',
    version: 'v0.5.1',
    commitSha: '03f9240',
    tag: 'ui',
    title: 'Temporarily Disabled Livery Studio & Streamlined Brand Color Selection',
    summary:
      'Paused the Livery Studio editor while it undergoes further design polish, keeping clean Brand Color selection active in the Airline Creator.',
    bullets: [
      'Replaced the Livery Studio editor in Marketing and Airline Creator with a clean "Coming soon" indicator.',
      'Preserved brand color swatches plus custom color support in Airline Creator.',
    ],
  },
  {
    id: 'frontdoor-creator',
    date: 'December 2026',
    version: 'v0.5.0',
    commitSha: '4bf6427',
    tag: 'ui',
    title: 'Homepage, Devlog, FAQ & Dedicated Airline Creator',
    summary:
      'Airlinova now opens with a clean public front door, searchable FAQ, GitHub-linked Devlog, and a full-page Airline Creator studio.',
    bullets: [
      'Added a dedicated Airline Creator (/create) featuring an embedded 4,009-airport Home Hub selector and Difficulty/Competition configurator.',
      'Connected the Homepage Play button and the in-game New Game menu action directly into the Airline Creator.',
      'Added automatic Continue Saved Airline detection from local IndexedDB storage.',
    ],
  },
  {
    id: 'stopover-reduce-motion-fix',
    date: 'December 2026',
    version: 'v0.4.2',
    commitSha: '4375260',
    tag: 'ui',
    title: 'Stopover Dropdown Layout & Reduce Motion Camera Fix',
    summary:
      'Fixed two usability bugs reported during desktop testing: stopover dropdown card overflow and accidental map zoom when toggling Reduce Motion.',
    bullets: [
      'Stacked the Stopover / 1-Stop Leg and Freighter Cargo Class selectors vertically at 100% card width.',
      'Guarded MapView camera requests with a handled-ID ref so Settings toggles never re-trigger map flyTo animations.',
    ],
  },
  {
    id: 'four-step-expansion',
    date: 'December 2026',
    version: 'v0.4.0',
    commitSha: 'a907baa',
    tag: 'fleet',
    title: 'Dynamic Payload Range, 1-Stop Routes, Multi-Aircraft Trunks & Dedicated Freighters',
    summary:
      'Major desktop-first aviation depth update expanding fleet customization, network routing, and airfreight operations.',
    bullets: [
      'Dynamic payload-to-range physics: lighter premium cabins unlock up to +12% extra range, with 1-click cabin presets (All-Economy, Balanced, Long-Haul) and a Fully Scheduled aircraft lock.',
      '1-Stop / fifth-freedom stopover legs (A → VIA → B) rendered as two-segment great-circle arcs plus multi-aircraft uniform assignment on high-frequency trunk routes.',
      'Dedicated Freighter cargo operations (737-800BCF, 767-300F, 777F, A350F) with General, Express, and Cold Chain cargo classes and 0 cabin crew requirement.',
    ],
  },
  {
    id: 'day-night-logo',
    date: 'December 2026',
    version: 'v0.3.2',
    commitSha: 'c70db59',
    tag: 'ui',
    title: 'Collision-Free Chrome, Laser-Aligned TopBar & Day/Night Planet Logos',
    summary:
      'Overhauled floating panel clearances across mobile, tablet, and desktop and introduced adaptive Day-Planet and Night-Planet branding.',
    bullets: [
      'Docked the Lenses rail on the opposite edge of floating Inspectors and introduced dynamic bottom clearance above the Action Dock and Ticker.',
      'Harmonized every TopBar control to an exact 34px height with 0.00px vertical center offset.',
      'Added frameless Day-Planet (sunlit white) and Night-Planet (obsidian) logos that automatically switch with Light and Dark themes.',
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
        <div
          className="page-head"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>
            <h1 className="page-head__title">Development Log</h1>
            <p className="page-head__sub">
              Every major milestone, simulation upgrade, and bug fix - linked directly to its
              commit on GitHub.
            </p>
          </div>
          <a
            href={`${GITHUB_REPO}/commits/main`}
            target="_blank"
            rel="noreferrer"
            className="btn btn--normal btn--sm btn--capsule"
            style={{ textDecoration: 'none' }}
          >
            <GitCommitHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Full commit history on GitHub</span>
            <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
          </a>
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
              <div
                className="devlog-entry__meta"
                style={{ justifyContent: 'space-between', width: '100%' }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span className="devlog-badge">{entry.version}</span>
                  <span className="t-caption">{entry.date}</span>
                </div>
                <a
                  href={`${GITHUB_REPO}/commit/${entry.commitSha}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn--plain btn--sm"
                  style={{ textDecoration: 'none', color: 'var(--tint-text)' }}
                >
                  <GitCommitHorizontal size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span className="t-mono">{entry.commitSha}</span>
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                </a>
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

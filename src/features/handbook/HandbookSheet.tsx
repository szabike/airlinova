import { useGameStore } from '@/state/gameStore';
import { Button, Sheet } from '@/ui';
import { BookOpen, Compass, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

interface HandbookEntry {
  id: string;
  category: string;
  term: string;
  summary: string;
}

const HANDBOOK_ENTRIES: readonly HandbookEntry[] = [
  {
    id: 'load-factor',
    category: 'Route Economics',
    term: 'Load Factor',
    summary:
      'Percentage of available seats filled by paying passengers (pax ÷ seats). Break-even load factor marks the exact threshold where ticket and cargo revenue cover route operating costs.',
  },
  {
    id: 'yield',
    category: 'Route Economics',
    term: 'Yield & CASK / RASK',
    summary:
      'Yield measures ticket revenue per passenger-kilometer (¢/pkm). RASK is revenue per available seat-km; CASK is cost per available seat-km. Healthy airlines keep RASK comfortably above CASK.',
  },
  {
    id: 'maturity',
    category: 'Demand',
    term: 'Route Maturity (16 Weeks)',
    summary:
      'Newly launched routes ramp smoothly from 45% to 100% of full demand over 16 weeks as travelers discover your schedule. The Advisor automatically holds off on low-load pricing warnings until Week 16.',
  },
  {
    id: 'slots',
    category: 'Airports & Hubs',
    term: 'Slots & Gates',
    summary:
      'Each leased airport gate supplies 50 departure slots per week. Every weekly round-trip consumes 1 departure slot at origin and 1 at destination. Lease additional gates in the Airport Inspector.',
  },
  {
    id: 'block-hours',
    category: 'Fleet & Scheduling',
    term: 'Block Hours',
    summary:
      'Total gate-to-gate flying time including taxi and turnaround. Every aircraft is capped at 100 block hours per week to protect schedule reliability and On-Time Performance (OTP).',
  },
  {
    id: 'checks',
    category: 'Fleet & Maintenance',
    term: 'C-Checks & D-Checks',
    summary:
      'Heavy maintenance checks come due every 4,500 BH / 2 years (C-check, 2 weeks) and 24,000 BH / 6 years (D-check, 5 weeks). Book checks proactively in the Fleet Inspector to prevent OTP penalties.',
  },
  {
    id: 'hub-tiers',
    category: 'Airports & Hubs',
    term: 'Hub Tiers & Self-Handling',
    summary:
      'Upgrade stations from Focus City (5+ gates) through International Gateway (20+ gates, 50+ routes) to earn up to +20 route quality bonus. Self-handled stations cut passenger handling fees by 35% and add +3 OTP.',
  },
  {
    id: 'crew-otp',
    category: 'Operations',
    term: 'Crew Pools & OTP',
    summary:
      'Pilots take 10 weeks to train and carry 50% of your On-Time Performance morale weight (ground 30%, cabin 20%). OTP is floored at 35% and directly drives passenger preference and airline reputation.',
  },
  {
    id: 'fuel-hedging',
    category: 'Finance',
    term: 'Fuel Hedging & Efficiency Programmes',
    summary:
      'Jet-A spot prices fluctuate between 0.55× and 1.90× around $1.45/L. Stack 8–52 week hedges up to 100% coverage to stabilize costs, and invest in 7 permanent efficiency programmes (~8.8% lower fuel burn).',
  },
  {
    id: 'loans',
    category: 'Finance',
    term: 'Loans, Leverage & Bankruptcy',
    summary:
      'Total debt is capped at 4× book equity and weekly repayments cannot exceed 50% of 4-week operating cash flow. Six consecutive negative-cash weeks or 3 missed loan payments trigger bankruptcy.',
  },
  {
    id: 'competition',
    category: 'Competition',
    term: 'AI Rivals, Alliances & Liquidations',
    summary:
      'AI airlines monitor corridors above 80% load factor or +10% above reference fare. Join one of 5 global alliances (+10%–18% connecting feed), sign bilateral codeshares, or buy liquidated aircraft at book value for 8 weeks.',
  },
  {
    id: 'historical-era',
    category: 'Game Modes',
    term: 'Historical Era (1950–2050)',
    summary:
      'Start any year between 1950 and 2040 in New Airline. Aircraft unlock by their real-world introduction year, and the era concludes in 2050 ranked globally by Market Capitalization.',
  },
];

export function HandbookSheet() {
  const open = useGameStore((s) => s.handbookOpen);
  const setOpen = useGameStore((s) => s.setHandbookOpen);
  const setOnboardingActive = useGameStore((s) => s.setOnboardingActive);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HANDBOOK_ENTRIES;
    return HANDBOOK_ENTRIES.filter(
      (e) =>
        e.term.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Airlinova Handbook & About"
      subtitle="Mechanics reference, terminology guide & open-data credits"
      detent="large"
      doneLabel="Done"
      onDone={() => setOpen(false)}
      footer={
        <Button
          size="sm"
          roleVariant="normal"
          leadingIcon={<Compass size={14} strokeWidth={1.75} aria-hidden="true" />}
          onClick={() => {
            setOpen(false);
            setOnboardingActive(true, true);
          }}
        >
          Restart First-Route Guide
        </Button>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Search Input */}
        <div style={{ position: 'relative' }}>
          <Search
            size={15}
            strokeWidth={1.75}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--label-3)',
              pointerEvents: 'none',
            }}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search handbook terms"
            className="rp-dest-input"
            style={{ paddingLeft: 34 }}
            placeholder="Search terms (e.g. Load Factor, Slots, Hedging, Alliances)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {/* Entries Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 10,
          }}
        >
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="content-card"
              style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 5 }}
            >
              <span
                className="t-micro"
                style={{ color: 'var(--tint-text)', fontWeight: 600, textTransform: 'uppercase' }}
              >
                {entry.category}
              </span>
              <div className="t-headline" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                {entry.term}
              </div>
              <p className="t-caption" style={{ margin: 0 }}>
                {entry.summary}
              </p>
            </div>
          ))}
        </div>

        {/* About & Open-Data Attributions (Section 12) */}
        <div className="content-card" style={{ padding: 14 }}>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            About Airlinova &amp; Open Data Credits
          </div>
          <p className="t-caption" style={{ margin: '0 0 6px' }}>
            Airlinova is a local-first browser airline-management simulation running
            deterministically in a Web Worker with IndexedDB persistence. All competitor airlines
            are fictional.
          </p>
          <ul
            className="t-caption"
            style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 3 }}
          >
            <li>
              <strong>Airports &amp; Runways:</strong> OurAirports public-domain aviation dataset
              (4,009 scheduled commercial airports).
            </li>
            <li>
              <strong>Basemap &amp; Vector Tiles:</strong> OpenFreeMap &amp; OpenStreetMap
              contributors (ODbL).
            </li>
            <li>
              <strong>Macro &amp; Metro Data:</strong> Derived from Natural Earth populated places
              &amp; World Bank open economic indicators.
            </li>
            <li>
              <strong>Typography &amp; Icons:</strong> System UI font stack with self-hosted Inter
              Variable (SIL OFL) and Lucide icons (ISC).
            </li>
          </ul>
        </div>
      </div>
    </Sheet>
  );
}

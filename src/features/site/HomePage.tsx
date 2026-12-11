import { Button } from '@/ui';
import { ArrowRight, Compass, Globe2, Play, ShieldCheck } from 'lucide-react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
  savedAirlineLabel?: string;
}

const FEATURES = [
  {
    title: '3D Globe & Live Route Planner',
    body: 'Preview great-circle arcs, 1-stop fifth-freedom stopovers, real-time demand elasticity curves, and available in-fleet aircraft before launching a single flight.',
    image: '/screenshots/hero-route-planner.png',
    alt: 'Airlinova 3D globe with live route planner and elasticity curve',
  },
  {
    title: 'Global Demand Heatmap & Route Finder',
    body: 'Scan metro-deduplicated opportunities filtered by region, fleet range, and uncontested airspace — powered by real population and GDP data.',
    image: '/screenshots/demand-route-finder.png',
    alt: 'Airlinova demand heatmap over Europe with Route Finder panel',
  },
  {
    title: 'AI Rivals, Alliances & Global Competition',
    body: 'Compete against 5 to 60 AI airlines with 6 distinct personalities, negotiate bilateral codeshares, join alliances, and buy liquidated fleets.',
    image: '/screenshots/competition-globe.png',
    alt: 'Airlinova light mode globe with live AI rival routes and leaderboard',
  },
  {
    title: 'Treasury, 12-Week Forecast & Fuel Hedging',
    body: 'Track RASK, CASK, break-even load factor, double-entry balance sheets, 12-week cash solvency projections, and Jet-A fuel hedges.',
    image: '/screenshots/finance-forecast.png',
    alt: 'Airlinova Finance and Treasury 12-week cash forecast view',
  },
];

export function HomePage({ onNavigate, hasSavedGame, savedAirlineLabel }: HomePageProps) {
  return (
    <div className="site-page">
      <SiteHeader currentRoute="home" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        {/* Hero */}
        <section className="home-hero" aria-labelledby="home-hero-heading">
          <div>
            <div className="home-eyebrow">
              <Globe2 size={14} strokeWidth={2} aria-hidden="true" />
              <span>Local-First Browser Airline Strategy · Zero Account Required</span>
            </div>
            <h1 id="home-hero-heading" className="home-hero__title">
              Command a global airline on a living 3D globe.
            </h1>
            <p className="home-hero__lead">
              Build your network across 4,009 real-world airports and 64 authentic airliners — from
              regional turboprops and dedicated freighters to 1950–2050 Historical Era campaigns.
              Every turn runs deterministically in your browser with full offline play.
            </p>

            <div className="home-hero__ctas">
              <Button
                size="lg"
                roleVariant="primary"
                shape="capsule"
                leadingIcon={<Play size={16} strokeWidth={2.2} aria-hidden="true" />}
                onClick={() => onNavigate('create')}
              >
                Play — Create Airline
              </Button>
              {hasSavedGame && (
                <Button
                  size="lg"
                  roleVariant="normal"
                  shape="capsule"
                  trailingIcon={<ArrowRight size={15} strokeWidth={2} aria-hidden="true" />}
                  onClick={() => onNavigate('play')}
                >
                  Continue {savedAirlineLabel ?? 'Saved Airline'}
                </Button>
              )}
            </div>

            <div className="home-metrics" aria-label="Key simulation numbers">
              <div className="home-metric-card">
                <div className="home-metric-card__val">4,009</div>
                <div className="home-metric-card__lbl">Real Airports</div>
              </div>
              <div className="home-metric-card">
                <div className="home-metric-card__val">64</div>
                <div className="home-metric-card__lbl">Aircraft &amp; Freighters</div>
              </div>
              <div className="home-metric-card">
                <div className="home-metric-card__val">1950–2050</div>
                <div className="home-metric-card__lbl">Historical Era</div>
              </div>
              <div className="home-metric-card">
                <div className="home-metric-card__val">100%</div>
                <div className="home-metric-card__lbl">Local &amp; Offline</div>
              </div>
            </div>
          </div>

          <div className="home-hero__frame">
            <img
              src="/screenshots/hero-route-planner.png"
              alt="Airlinova dark-mode 3D globe with live great-circle route planner"
            />
          </div>
        </section>

        {/* Feature Showcase */}
        <section className="home-section" aria-labelledby="home-features-heading">
          <div className="home-section__head">
            <div>
              <h2 id="home-features-heading" className="home-section__title">
                Built for deep aviation strategy, desktop-first
              </h2>
              <p className="t-body" style={{ color: 'var(--label-2)', margin: '6px 0 0' }}>
                Custom 4-class cabins with dynamic payload range, 1-stop fifth-freedom routes,
                multi-aircraft trunk routes, and dedicated cargo operations.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="sm" roleVariant="normal" onClick={() => onNavigate('devlog')}>
                Read Devlog
              </Button>
              <Button size="sm" roleVariant="normal" onClick={() => onNavigate('faq')}>
                Browse FAQ
              </Button>
            </div>
          </div>

          <div className="home-showcase-grid">
            {FEATURES.map((feat) => (
              <article key={feat.title} className="home-feature-card">
                <img src={feat.image} alt={feat.alt} className="home-feature-card__img" />
                <div className="home-feature-card__body">
                  <h3 className="t-title-2" style={{ margin: 0 }}>
                    {feat.title}
                  </h3>
                  <p className="t-body" style={{ margin: 0, color: 'var(--label-2)' }}>
                    {feat.body}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom CTA Strip */}
        <section className="home-section">
          <div
            className="creator-card"
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '24px 26px',
            }}
          >
            <div style={{ maxWidth: 620 }}>
              <div
                className="t-micro"
                style={{
                  color: 'var(--tint-text)',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <ShieldCheck size={14} aria-hidden="true" />
                Private · No Login · Instant Browser Launch
              </div>
              <h2 className="t-title-1" style={{ margin: '6px 0 4px' }}>
                Ready to design your airline and pick your home hub?
              </h2>
              <p className="t-body" style={{ margin: 0, color: 'var(--label-2)' }}>
                Choose any of 4,009 global airports, paint your custom aircraft livery, and launch
                your first route in under 2 minutes.
              </p>
            </div>
            <Button
              size="lg"
              roleVariant="primary"
              shape="capsule"
              leadingIcon={<Compass size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => onNavigate('create')}
            >
              Open Airline Creator
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}

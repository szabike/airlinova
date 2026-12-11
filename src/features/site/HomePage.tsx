import { Button } from '@/ui';
import {
  ArrowRight,
  Compass,
  Globe2,
  Landmark,
  PlaneTakeoff,
  Play,
  Route,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
  savedAirlineLabel?: string;
}

const PILLARS = [
  {
    icon: Route,
    title: '3D Globe & Smart Routing',
    body: 'Plan nonstop trunks, 1-stop fifth-freedom routes, and multi-aircraft schedules with live great-circle arcs and demand elasticity curves.',
  },
  {
    icon: PlaneTakeoff,
    title: 'Fleet, Cabins & Cargo',
    body: 'Operate 64 real passenger airliners and dedicated freighters. Customize 4-class cabins with dynamic payload-to-range physics.',
  },
  {
    icon: Landmark,
    title: 'Real Aviation Finance',
    body: 'Manage 12-week cash forecasts, RASK/CASK unit economics, break-even load factors, corporate loans, and Jet-A fuel hedging.',
  },
  {
    icon: Compass,
    title: 'Global Demand Intelligence',
    body: 'Explore metro-deduplicated route demand across 2,496 cities, filtered by region, fleet range, and open airspace.',
  },
  {
    icon: Users,
    title: 'Living AI Competition',
    body: 'Go head-to-head against 5 to 60 AI airlines with 6 distinct personalities, global alliances, codeshares, and fleet liquidations.',
  },
  {
    icon: ShieldCheck,
    title: '100% Local-First & Private',
    body: 'Zero accounts, zero servers, zero tracking. Every save lives in your browser with portable JSON exports and offline PWA play.',
  },
];

export function HomePage({ onNavigate, hasSavedGame, savedAirlineLabel }: HomePageProps) {
  return (
    <div className="site-page">
      <SiteHeader currentRoute="home" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container site-container--home">
        {/* Clean, Spacious Editorial Hero */}
        <section className="home-hero" aria-labelledby="home-hero-heading">
          <div className="home-hero__copy">
            <div className="home-eyebrow">
              <Globe2 size={14} strokeWidth={2} aria-hidden="true" />
              <span>Local-First Airline Management Strategy</span>
            </div>

            <h1 id="home-hero-heading" className="home-hero__title">
              Command a global airline on a living 3D globe.
            </h1>

            <p className="home-hero__lead">
              Build your network across 4,009 real-world airports and 64 authentic airliners - from
              regional hops to intercontinental widebodies and dedicated freighters, running entirely
              in your browser.
            </p>

            <div className="home-hero__ctas">
              <Button
                size="lg"
                roleVariant="primary"
                shape="capsule"
                leadingIcon={<Play size={16} strokeWidth={2.2} aria-hidden="true" />}
                onClick={() => onNavigate('create')}
              >
                Play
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
          </div>

          <div className="home-hero__frame">
            <img
              src="/screenshots/hero-route-planner.png"
              alt="Airlinova dark-mode 3D globe with live great-circle route planner"
            />
          </div>
        </section>

        <div className="home-metrics-band" aria-label="Key simulation numbers">
          <div className="home-metric-card">
            <div className="home-metric-card__val">4,009</div>
            <div className="home-metric-card__lbl">Real Airports</div>
          </div>
          <div className="home-metric-card">
            <div className="home-metric-card__val">2,496</div>
            <div className="home-metric-card__lbl">Metro Demand Pools</div>
          </div>
          <div className="home-metric-card">
            <div className="home-metric-card__val">64</div>
            <div className="home-metric-card__lbl">Aircraft &amp; Freighters</div>
          </div>
          <div className="home-metric-card">
            <div className="home-metric-card__val">100%</div>
            <div className="home-metric-card__lbl">Local &amp; Offline</div>
          </div>
        </div>

        {/* Spacious Feature Pillars */}
        <section className="home-section" aria-labelledby="home-features-heading">
          <div className="home-section__head">
            <div>
              <h2 id="home-features-heading" className="home-section__title">
                Deep aviation strategy, without the clutter
              </h2>
              <p className="t-body" style={{ color: 'var(--label-2)', margin: '8px 0 0' }}>
                Designed desktop-first with turn-based weekly pacing and transparent unit economics.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <Button size="sm" roleVariant="normal" onClick={() => onNavigate('devlog')}>
                Read Devlog
              </Button>
              <Button size="sm" roleVariant="normal" onClick={() => onNavigate('faq')}>
                Browse FAQ
              </Button>
            </div>
          </div>

          <div className="home-pillars-grid">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="home-pillar-card">
                  <span className="home-pillar-card__icon" aria-hidden="true">
                    <Icon size={19} strokeWidth={1.85} />
                  </span>
                  <h3 className="t-title-2" style={{ margin: 0 }}>
                    {item.title}
                  </h3>
                  <p className="t-body" style={{ margin: 0, color: 'var(--label-2)', lineHeight: 1.6 }}>
                    {item.body}
                  </p>
                </article>
              );
            })}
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
              padding: '32px 34px',
              gap: 20,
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
              <h2 className="t-title-1" style={{ margin: '8px 0 6px' }}>
                Ready to design your airline and pick your home hub?
              </h2>
              <p className="t-body" style={{ margin: 0, color: 'var(--label-2)', lineHeight: 1.55 }}>
                Choose any of 4,009 global airports, configure your fleet, and launch your first
                profitable route in under two minutes.
              </p>
            </div>
            <Button
              size="lg"
              roleVariant="primary"
              shape="capsule"
              leadingIcon={<Play size={16} strokeWidth={2.2} aria-hidden="true" />}
              onClick={() => onNavigate('create')}
            >
              Play
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}

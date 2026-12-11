import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Glass } from '@/ui';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, HelpCircle, X } from 'lucide-react';
import './OnboardingGuide.css';

interface StepSpec {
  badge: string;
  title: string;
  body: string;
  where: string;
  ctaLabel?: string;
}

const TOUR_STEPS: readonly StepSpec[] = [
  {
    badge: '1 · Top Bar',
    title: 'Top Bar: Cash, Time & Global Search',
    body: 'Track live Cash, Profit/wk, and Reputation on the left. Click "Next Week" (or press N) to fly a week, toggle Auto-Advance, press ⌘K to search any airport, or click your Airline name for New Game, Save/Load, Overview, and Handbook.',
    where: 'Top edge of the screen',
  },
  {
    badge: '2 · Left Lenses',
    title: 'Lenses Sidebar: Map Views & Fleet',
    body: 'Switch the 3D globe between Network, Demand (heatmaps & Route Finder), Operations (Fleet Inspector & Cabin Configurator), Competition (AI Rivals & Alliances), Market, and Advisor. Expand Layers to toggle overlays or filter routes by aircraft family.',
    where: 'Left side rail ("LENSES")',
  },
  {
    badge: '3 · Action Dock',
    title: 'Bottom Action Dock: Core Management',
    body: 'Your six daily shortcuts live along the bottom: Open route (Route Planner), Order aircraft (Market), Hire & train (Operations & Catering), Hubs & gates (Home Airport), Marketing (Brand Spend), and Finance (Loans, 12-Wk Forecast & Fuel Hedging).',
    where: 'Bottom center dock',
  },
  {
    badge: '4 · First Aircraft',
    title: 'Order & Customize Your First Aircraft',
    body: 'Every airline starts from scratch with 0 planes. Open the Aircraft Market to lease or buy a jet (or pick an instant-delivery used aircraft) and customize its Economy / Premium / Business / First cabin layout before ordering. Lighter premium cabins unlock up to +12% extra range!',
    where: 'Action Dock → Order aircraft  or  Lenses → Operations',
    ctaLabel: 'Open Aircraft Market',
  },
  {
    badge: '5 · First Route',
    title: 'Launch Your First Profitable Route',
    body: 'Once you have an aircraft, open the Route Planner, pick a high-demand destination (or add a 1-Stop leg), choose an Available Plane from your fleet, adjust frequency or fare on the elasticity curve, and press "Launch route".',
    where: 'Action Dock → Open route',
    ctaLabel: 'Open Route Planner',
  },
  {
    badge: '6 · Finance & Weekly Pacing',
    title: 'Fly Weeks & Monitor Your Treasury',
    body: 'Press "Next Week" (N) to fly your schedule and earn revenue. Open Overview (O) for your cash-flow waterfall and Board Objectives, or Finance for 12-week cash forecasts and Jet-A fuel hedges. You are cleared for takeoff!',
    where: 'Top Bar → Next Week (N)  ·  Action Dock → Finance',
    ctaLabel: 'Finish Tutorial',
  },
];

export function OnboardingGuide() {
  const active = useGameStore((s) => s.onboardingActive);
  const step = useGameStore((s) => s.onboardingStep);
  const setActive = useGameStore((s) => s.setOnboardingActive);
  const setStep = useGameStore((s) => s.setOnboardingStep);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);

  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const inspectorSide = useMapStore((s) => s.inspectorSide);

  if (!active) return null;

  const sideClass =
    inspectorSide === 'leading'
      ? 'onboarding-guide-wrap--trailing'
      : 'onboarding-guide-wrap--leading';

  // Step 0 is always the welcoming Yes / No tutorial prompt
  if (step === 0) {
    return (
      <div
        role="dialog"
        aria-label="Tutorial prompt"
        className={['onboarding-guide-wrap', sideClass].join(' ')}
      >
        <Glass elevation="popover" radius="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span
                className="t-micro"
                style={{
                  color: 'var(--tint-text)',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                <HelpCircle size={13} aria-hidden="true" />
                Tutorial
              </span>
              <Button
                size="sm"
                roleVariant="plain"
                iconOnly
                aria-label="Dismiss tutorial prompt"
                onClick={() => setActive(false)}
              >
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>

            <div className="t-headline">Would you like a quick tutorial?</div>
            <p className="t-caption" style={{ margin: 0, lineHeight: 1.5 }}>
              We can walk you through how Airlinova works and show you where every menu, route tool,
              cabin configurator, and finance screen lives.
            </p>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button
                size="sm"
                roleVariant="primary"
                trailingIcon={<ArrowRight size={13} aria-hidden="true" />}
                onClick={() => setStep(1)}
              >
                Yes, show me around
              </Button>
              <Button size="sm" roleVariant="normal" onClick={() => setActive(false)}>
                No, I&apos;ll explore
              </Button>
            </div>
          </div>
        </Glass>
      </div>
    );
  }

  const tourIndex = Math.min(TOUR_STEPS.length - 1, Math.max(0, step - 1));
  const spec = TOUR_STEPS[tourIndex] ?? TOUR_STEPS[0];
  if (!spec) return null;

  const isLast = tourIndex >= TOUR_STEPS.length - 1;

  const handleAction = () => {
    if (tourIndex === 3) {
      setMarketOpen(true);
    } else if (tourIndex === 4) {
      openRoutePlanner(homeAirportId, null);
    } else if (isLast) {
      setActive(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="Airlinova interactive tutorial"
      className={['onboarding-guide-wrap', sideClass].join(' ')}
    >
      <Glass elevation="popover" radius="card" style={{ padding: 15 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span
              className="t-micro"
              style={{
                color: 'var(--tint-text)',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              {isLast ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <Compass size={13} aria-hidden="true" />
              )}
              {spec.badge} ({tourIndex + 1}/{TOUR_STEPS.length})
            </span>
            <Button
              size="sm"
              roleVariant="plain"
              iconOnly
              aria-label="Close tutorial"
              onClick={() => setActive(false)}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>

          <div className="t-headline">{spec.title}</div>
          <p className="t-caption" style={{ margin: 0, lineHeight: 1.5 }}>
            {spec.body}
          </p>
          <div
            className="t-micro"
            style={{
              padding: '5px 8px',
              borderRadius: 8,
              background: 'var(--surface-2)',
              color: 'var(--label)',
            }}
          >
            <strong>Where to find it:</strong> {spec.where}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              marginTop: 4,
            }}
          >
            <Button
              size="sm"
              roleVariant="plain"
              disabled={tourIndex === 0}
              leadingIcon={<ArrowLeft size={12} aria-hidden="true" />}
              onClick={() => setStep(Math.max(1, step - 1))}
            >
              Back
            </Button>
            <div style={{ display: 'flex', gap: 6 }}>
              {spec.ctaLabel && !isLast && (
                <Button size="sm" roleVariant="normal" onClick={handleAction}>
                  {spec.ctaLabel}
                </Button>
              )}
              {isLast ? (
                <Button size="sm" roleVariant="primary" onClick={() => setActive(false)}>
                  Finish Tutorial
                </Button>
              ) : (
                <Button
                  size="sm"
                  roleVariant="primary"
                  trailingIcon={<ArrowRight size={13} aria-hidden="true" />}
                  onClick={() => setStep(step + 1)}
                >
                  Next
                </Button>
              )}
            </div>
          </div>
        </div>
      </Glass>
    </div>
  );
}

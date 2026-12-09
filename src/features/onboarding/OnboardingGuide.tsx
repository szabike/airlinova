import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Glass } from '@/ui';
import { ArrowRight, CheckCircle2, Compass, X } from 'lucide-react';
import { useEffect } from 'react';
import './OnboardingGuide.css';

interface StepSpec {
  title: string;
  body: string;
  ctaLabel?: string;
}

const STEPS: readonly StepSpec[] = [
  {
    title: 'Welcome to Airlinova',
    body: 'Your starter Boeing 737-800 is fueled and waiting at your home hub. Let us launch your first profitable route in under 3 minutes.',
    ctaLabel: 'Open Route Planner',
  },
  {
    title: 'Choose a High-Demand Destination',
    body: 'Search for a major nearby city (like LHR, FRA, or CDG) or click any airport dot directly on the globe to draw a live ghost arc.',
  },
  {
    title: 'Review P&L & Launch Route',
    body: 'Check the projected mature profit, adjust frequency or fare if desired, and click "Launch route" to schedule flights.',
  },
  {
    title: 'Fly Your First Week',
    body: 'Press "Next Week" in the top bar (or press N) to dispatch flights across the globe and collect your first ticket revenue.',
    ctaLabel: 'Advance Next Week',
  },
  {
    title: 'Inspect Your Airline Overview',
    body: 'Press O or open Overview to inspect your 9 KPIs, cash-flow waterfall, Board Objectives, and World Economy.',
    ctaLabel: 'Open Overview',
  },
  {
    title: 'Cleared for Takeoff',
    body: 'You are ready to expand your fleet, lease gates, hedge fuel, and outplay AI rivals. Reopen this guide anytime from the Handbook.',
    ctaLabel: 'Finish Guide',
  },
];

export function OnboardingGuide() {
  const active = useGameStore((s) => s.onboardingActive);
  const step = useGameStore((s) => s.onboardingStep);
  const setActive = useGameStore((s) => s.setOnboardingActive);
  const setStep = useGameStore((s) => s.setOnboardingStep);
  const game = useGameStore((s) => s.game);
  const routePlanner = useGameStore((s) => s.routePlanner);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const advanceWeek = useGameStore((s) => s.advanceWeek);

  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const setOverviewOpen = useMapStore((s) => s.setOverviewOpen);
  const overviewOpen = useMapStore((s) => s.overviewOpen);

  const player = game?.airlines.find((a) => a.isPlayer);
  const routeCount = player?.routes.length ?? 0;
  const week = game?.week ?? 1;

  // Automatically progress steps as the player completes real actions
  useEffect(() => {
    if (!active) return;
    if (step === 0 && routePlanner.open) setStep(1);
    else if (step === 1 && routePlanner.destination) setStep(2);
    else if (step <= 2 && routeCount > 0) setStep(3);
    else if (step === 3 && week > 1 && routeCount > 0) setStep(4);
    else if (step === 4 && overviewOpen) setStep(5);
  }, [
    active,
    step,
    routePlanner.open,
    routePlanner.destination,
    routeCount,
    week,
    overviewOpen,
    setStep,
  ]);

  if (!active) return null;

  const spec = STEPS[step] ?? STEPS[0];
  if (!spec) return null;

  const handlePrimary = async () => {
    if (step === 0) {
      openRoutePlanner(homeAirportId, null);
      setStep(1);
    } else if (step === 3) {
      await advanceWeek();
      setStep(4);
    } else if (step === 4) {
      setOverviewOpen(true);
      setStep(5);
    } else if (step >= STEPS.length - 1) {
      setActive(false);
    } else {
      setStep(step + 1);
    }
  };

  const sideClass =
    inspectorSide === 'leading'
      ? 'onboarding-guide-wrap--trailing'
      : 'onboarding-guide-wrap--leading';

  return (
    <div
      role="region"
      aria-label="First-route onboarding guide"
      className={['onboarding-guide-wrap', sideClass].join(' ')}
    >
      <Glass elevation="popover" radius="card" style={{ padding: 14 }}>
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
              {step === STEPS.length - 1 ? (
                <CheckCircle2 size={13} aria-hidden="true" />
              ) : (
                <Compass size={13} aria-hidden="true" />
              )}
              Step {step + 1} of {STEPS.length}
            </span>
            <Button
              size="sm"
              roleVariant="plain"
              iconOnly
              aria-label="Skip onboarding guide"
              onClick={() => setActive(false)}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>

          <div className="t-headline">{spec.title}</div>
          <p className="t-caption" style={{ margin: 0 }}>
            {spec.body}
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 4,
            }}
          >
            <Button size="sm" roleVariant="plain" onClick={() => setActive(false)}>
              Skip guide
            </Button>
            <div style={{ display: 'flex', gap: 6 }}>
              {step < STEPS.length - 1 && !spec.ctaLabel && (
                <Button size="sm" roleVariant="normal" onClick={() => setStep(step + 1)}>
                  Next
                </Button>
              )}
              {spec.ctaLabel && (
                <Button
                  size="sm"
                  roleVariant="primary"
                  trailingIcon={<ArrowRight size={13} aria-hidden="true" />}
                  onClick={() => void handlePrimary()}
                >
                  {spec.ctaLabel}
                </Button>
              )}
            </div>
          </div>
        </div>
      </Glass>
    </div>
  );
}

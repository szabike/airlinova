import { OPERATIONS } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { getCompetitorsOnPair } from '@/sim/competition';
import { haversineKm } from '@/sim/demand';
import type { CargoClass, RoutePreviewResult, RouteRecommendation } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { AircraftGlyph, Button, Inspector, SegmentedControl } from '@/ui';
import { formatDistance, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { ArrowRight, ChevronDown, ChevronUp, Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import './RoutePlannerInspector.css';

interface RoutePlannerInspectorProps {
  world: WorldDataset | null;
}

const DEMAND_VIEW_OPTIONS = [
  { value: 'mature' as const, label: 'Mature (Wk 16+)' },
  { value: 'launch' as const, label: 'Launch (Wk 1)' },
];

export function RoutePlannerInspector({ world }: RoutePlannerInspectorProps) {
  const game = useGameStore((s) => s.game);
  const draft = useGameStore((s) => s.routePlanner);
  const closeRoutePlanner = useGameStore((s) => s.closeRoutePlanner);
  const setDestination = useGameStore((s) => s.setRoutePlannerDestination);
  const recommendAircraft = useGameStore((s) => s.recommendAircraft);
  const previewRoute = useGameStore((s) => s.previewRoute);
  const launchRoute = useGameStore((s) => s.launchRoute);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const showToast = useMapStore((s) => s.showToast);

  const [destQuery, setDestQuery] = useState('');
  const [viaAirportId, setViaAirportId] = useState<string>('');
  const [cargoClass, setCargoClass] = useState<CargoClass>('general');
  const [recs, setRecs] = useState<RouteRecommendation[]>([]);
  const [showLeaseFallback, setShowLeaseFallback] = useState(false);
  const [selectedRecKey, setSelectedRecKey] = useState<string>('');
  const [freq, setFreq] = useState(14);
  const [fareUsd, setFareUsd] = useState<number | null>(null);
  const [seasonalFares, setSeasonalFares] = useState(false);
  const [demandView, setDemandView] = useState<'mature' | 'launch'>('mature');
  const [preview, setPreview] = useState<RoutePreviewResult | null>(null);
  const [showWhy, setShowWhy] = useState(false);
  const [confirmLossLaunch, setConfirmLossLaunch] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);

  const originAp = world?.airportsByIata.get(draft.origin);
  const destAp = draft.destination ? world?.airportsByIata.get(draft.destination) : undefined;

  // Quick destination suggestions (nearby mega/major hubs sorted by sweet-spot 700–2500 km range)
  const suggestedDestinations = useMemo(() => {
    if (!world || !originAp) return [];
    const q = destQuery.trim().toLowerCase();
    if (q) {
      const matches = [];
      for (const ap of world.airports) {
        if (ap.iata === originAp.iata) continue;
        if (
          ap.iata.toLowerCase().includes(q) ||
          ap.city.toLowerCase().includes(q) ||
          ap.name.toLowerCase().includes(q)
        ) {
          matches.push(ap);
          if (matches.length >= 8) break;
        }
      }
      return matches;
    }

    return world.airports
      .filter((ap) => ap.iata !== originAp.iata && (ap.tier === 'mega' || ap.tier === 'major'))
      .map((ap) => ({
        ap,
        dist: haversineKm(originAp.lat, originAp.lon, ap.lat, ap.lon),
      }))
      .filter((x) => x.dist >= 750 && x.dist <= 2800)
      .sort((a, b) => {
        const tierScore = (t: string) => (t === 'mega' ? 0 : 1);
        return (
          tierScore(a.ap.tier) - tierScore(b.ap.tier) ||
          Math.abs(a.dist - 1250) - Math.abs(b.dist - 1250)
        );
      })
      .slice(0, 6)
      .map((x) => x.ap);
  }, [world, originAp, destQuery]);

  // Load ranked aircraft recommendations whenever origin/destination pair changes
  useEffect(() => {
    if (!draft.open || !draft.destination || !game) {
      setRecs([]);
      setPreview(null);
      return;
    }
    let cancelled = false;
    setConfirmLossLaunch(false);
    setLaunchError(null);
    setFareUsd(null);
    setViaAirportId('');

    recommendAircraft(draft.origin, draft.destination).then((list) => {
      if (cancelled) return;
      setRecs(list);
      const availableFleet = list.filter((r) => r.isOwnedOrInFleet && r.feasible);
      setShowLeaseFallback(availableFleet.length === 0);
      // Strictly prefer available fleet aircraft with enough block hours
      const best = availableFleet[0] ?? list.find((r) => r.feasible) ?? list[0];
      if (best) {
        setSelectedRecKey(`${best.aircraftId ?? 'lease'}:${best.aircraftTypeId}`);
        setFreq(best.recommendedFreq);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [draft.open, draft.origin, draft.destination, game, recommendAircraft]);

  const activeRec = useMemo(
    () =>
      recs.find((r) => `${r.aircraftId ?? 'lease'}:${r.aircraftTypeId}` === selectedRecKey) ??
      recs[0],
    [recs, selectedRecKey],
  );

  // Live P&L preview on every control change (<16ms worker RPC)
  useEffect(() => {
    if (!draft.open || !draft.destination || !activeRec || !game) return;
    let cancelled = false;

    previewRoute({
      a: draft.origin,
      b: draft.destination,
      viaAirportId: viaAirportId || undefined,
      cargoClass: activeRec.aircraftClass === 'freighter' ? cargoClass : undefined,
      aircraftTypeId: activeRec.aircraftTypeId,
      aircraftId: activeRec.aircraftId,
      freqPerWeek: freq,
      fareUsd: fareUsd ?? undefined,
      seasonalFares,
      assumeMature: demandView === 'mature',
    }).then((res) => {
      if (cancelled) return;
      setPreview(res);
      if (fareUsd === null) {
        setFareUsd(res.refFareUsd);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    draft.open,
    draft.origin,
    draft.destination,
    viaAirportId,
    cargoClass,
    activeRec,
    freq,
    fareUsd,
    seasonalFares,
    demandView,
    game,
    previewRoute,
  ]);

  const handleLaunchClick = async () => {
    if (!draft.destination || !activeRec || !preview) return;
    setLaunchError(null);

    if (preview.stats.fullyLoadedProfit < 0 && !confirmLossLaunch) {
      setConfirmLossLaunch(true);
      return;
    }

    setLaunching(true);
    const res = await launchRoute({
      type: 'LAUNCH_ROUTE',
      a: draft.origin,
      b: draft.destination,
      viaAirportId: viaAirportId || undefined,
      cargoClass: activeRec.aircraftClass === 'freighter' ? cargoClass : undefined,
      aircraftId: activeRec.aircraftId ?? 'LEASE_NEW',
      leaseTypeId: activeRec.aircraftId ? undefined : activeRec.aircraftTypeId,
      freqPerWeek: freq,
      fareUsd: fareUsd ?? preview.refFareUsd,
      seasonalFares,
    });
    setLaunching(false);

    if (!res.ok) {
      setLaunchError(res.error ?? 'Could not launch route.');
      return;
    }
    setConfirmLossLaunch(false);
    showToast(
      `Launched ${draft.origin} → ${draft.destination} (${freq}×/wk). Press Next Week to fly!`,
    );
  };

  const totalUpfront = preview
    ? preview.openingCostUsd + preview.destGateCostUsd + preview.leaseDepositUsd
    : 0;
  const bhTotal = preview ? preview.blockHoursUsedOnAircraft + preview.stats.blockHoursPerWeek : 0;
  const bhPct = Math.min(100, Math.round((bhTotal / OPERATIONS.maxBlockHoursPerWeek) * 100));

  return (
    <Inspector
      open={draft.open}
      onClose={closeRoutePlanner}
      side={inspectorSide}
      floating={true}
      defaultWidth={400}
      eyebrow={
        <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
          ROUTE PLANNER
        </span>
      }
      title={destAp ? `${draft.origin} → ${destAp.iata}` : 'Open New Route'}
      subtitle={
        destAp && preview
          ? `${originAp?.city ?? draft.origin} to ${destAp.city} · ${formatDistance(preview.distanceKm, distanceUnit)}`
          : `Select a destination from ${originAp?.city ?? draft.origin} (${draft.origin})`
      }
      footer={
        destAp && preview ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="t-micro">Upfront cost</span>
              <span className="t-callout t-num">{formatMoneyCompact(totalUpfront)}</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button roleVariant="cancel" size="sm" onClick={closeRoutePlanner}>
                Cancel
              </Button>
              <Button
                roleVariant="primary"
                size="sm"
                disabled={!preview.feasible || launching}
                onClick={handleLaunchClick}
              >
                {launching ? 'Launching…' : 'Launch route'}
              </Button>
            </div>
          </>
        ) : (
          <Button roleVariant="cancel" size="sm" onClick={closeRoutePlanner}>
            Cancel
          </Button>
        )
      }
    >
      <div className="rp-stack">
        {/* Pair Header */}
        <div className="rp-pair-bar">
          <div className="rp-airport-pill">
            <span className="t-mono" style={{ fontWeight: 700 }}>
              {draft.origin}
            </span>
            <span className="t-caption" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {originAp?.city ?? 'Origin'}
            </span>
          </div>
          <ArrowRight
            size={15}
            strokeWidth={2}
            style={{ color: 'var(--tint-text)' }}
            aria-hidden="true"
          />
          <div className="rp-airport-pill rp-airport-pill--end">
            {destAp ? (
              <>
                <button
                  type="button"
                  className="t-mono"
                  style={{ fontWeight: 700, color: 'var(--tint-text)' }}
                  onClick={() => setDestination(null)}
                >
                  {destAp.iata} (Change)
                </button>
                <span className="t-caption">{destAp.city}</span>
              </>
            ) : (
              <>
                <span className="t-callout" style={{ color: 'var(--tint-text)' }}>
                  Pick destination
                </span>
                <span className="t-micro">Click map or list</span>
              </>
            )}
          </div>
        </div>

        {/* Step 1: Pick Destination */}
        {!destAp && (
          <div className="rp-stack">
            <input
              type="text"
              className="rp-dest-input"
              placeholder="Search destination city or IATA (e.g. LHR, CDG, MAD)…"
              aria-label="Search destination airport"
              value={destQuery}
              onChange={(e) => setDestQuery(e.target.value)}
            />
            <div className="t-headline">
              {destQuery ? 'Matching Airports' : 'Suggested Profitable Markets'}
            </div>
            <div className="rp-dest-list">
              {suggestedDestinations.map((ap) => {
                const dist = originAp
                  ? Math.round(haversineKm(originAp.lat, originAp.lon, ap.lat, ap.lon))
                  : 0;
                return (
                  <button
                    key={ap.iata}
                    type="button"
                    className="rp-dest-option"
                    onClick={() => setDestination(ap.iata)}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="t-callout">
                        <span
                          className="t-mono"
                          style={{ marginRight: 6, color: 'var(--tint-text)' }}
                        >
                          {ap.iata}
                        </span>
                        {ap.city}
                      </div>
                      <div className="t-caption">{ap.name}</div>
                    </div>
                    <span className="t-caption t-num">{formatDistance(dist, distanceUnit)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Configure Aircraft, Frequency, Fare & Live P&L */}
        {destAp && preview && (
          <>
            {/* Optional 1-Stop / Fifth-Freedom Stopover */}
            <div
              className="rp-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
            >
              <div>
                <div className="t-callout">Stopover / 1-Stop Leg</div>
                <div className="t-micro">
                  {viaAirportId
                    ? `Routing ${draft.origin} → ${viaAirportId} → ${draft.destination} (+14% 5th-freedom demand)`
                    : 'Nonstop · add a hub stopover to extend range'}
                </div>
              </div>
              <select
                aria-label="Optional stopover airport"
                className="rp-dest-input"
                style={{ width: '100%', minHeight: 32, fontSize: '0.75rem' }}
                value={viaAirportId}
                onChange={(e) => setViaAirportId(e.target.value)}
              >
                <option value="">Nonstop</option>
                {['DXB', 'IST', 'DOH', 'SIN', 'FRA', 'LHR', 'CDG', 'JFK', 'HND', 'ICN', 'LAX']
                  .filter((code) => code !== draft.origin && code !== draft.destination)
                  .map((code) => {
                    const ap = world?.airportsByIata.get(code);
                    return (
                      <option key={code} value={code}>
                        Via {code} ({ap?.city ?? code})
                      </option>
                    );
                  })}
              </select>
            </div>

            {/* Dedicated Freighter Cargo Class Picker */}
            {activeRec?.aircraftClass === 'freighter' && (
              <div
                className="rp-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
              >
                <div>
                  <div className="t-callout">Freighter Cargo Class</div>
                  <div className="t-micro">
                    Main-deck airfreight · 0 cabin crew · payload yield tier
                  </div>
                </div>
                <select
                  aria-label="Freighter cargo class"
                  className="rp-dest-input"
                  style={{ width: '100%', minHeight: 32, fontSize: '0.75rem' }}
                  value={cargoClass}
                  onChange={(e) => setCargoClass(e.target.value as CargoClass)}
                >
                  <option value="general">General Freight (1.0×)</option>
                  <option value="express">Express / E-Com (1.28×)</option>
                  <option value="coldchain">Cold Chain / Pharma (1.42×)</option>
                </select>
              </div>
            )}

            {/* Market Demand Summary */}
            <div className="rp-card">
              <div className="rp-row">
                <span className="t-caption">Weekly O&amp;D market</span>
                <span className="t-callout t-num">
                  {preview.marketDemandWeek.toLocaleString()} pax/wk
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Leisure / Business split</span>
                <span className="t-callout t-num">
                  {Math.round(preview.leisureShare * 100)}% /{' '}
                  {Math.round(preview.businessShare * 100)}%
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">Driving leakage · Ref fare</span>
                <span className="t-callout t-num">
                  {preview.drivingLeakagePct}% · ${preview.refFareUsd}
                </span>
              </div>
              <div className="rp-row">
                <span className="t-caption">
                  Available slots ({draft.origin} / {destAp.iata})
                </span>
                <span className="t-callout t-num">
                  {preview.slotsAvailableA} / {preview.slotsAvailableB}
                  {preview.needsDestGate ? ' (+1 new gate)' : ''}
                </span>
              </div>
              {(() => {
                const rivals =
                  game && destAp
                    ? getCompetitorsOnPair(game, draft.origin, destAp.iata, 'player')
                    : [];
                return (
                  <div className="rp-row" style={{ alignItems: 'flex-start' }}>
                    <span className="t-caption">Competitors</span>
                    {rivals.length === 0 ? (
                      <span className="t-caption" style={{ color: 'var(--profit-text)' }}>
                        Uncontested monopoly
                      </span>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                          textAlign: 'right',
                        }}
                      >
                        {rivals.slice(0, 3).map((rv) => (
                          <span key={rv.id} className="t-micro t-num">
                            <span
                              style={{
                                display: 'inline-block',
                                width: 7,
                                height: 7,
                                borderRadius: 99,
                                background: rv.livery,
                                marginRight: 5,
                              }}
                              aria-hidden="true"
                            />
                            {rv.airlineName} · ${rv.fareUsd} · {rv.freqPerWeek}×/wk
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Available Planes (in-fleet aircraft with enough remaining block hours) */}
            <div>
              {(() => {
                const availableFleet = recs.filter((r) => r.isOwnedOrInFleet && r.feasible);
                const leaseOptions = recs.filter((r) => !r.isOwnedOrInFleet && r.feasible);
                const displayed = showLeaseFallback ? leaseOptions.slice(0, 4) : availableFleet;
                return (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 6,
                      }}
                    >
                      <div className="t-headline">
                        {showLeaseFallback
                          ? 'Lease a New Plane'
                          : `Available Planes (${availableFleet.length})`}
                      </div>
                      {availableFleet.length > 0 && leaseOptions.length > 0 && (
                        <Button
                          size="sm"
                          roleVariant="plain"
                          onClick={() => setShowLeaseFallback((v) => !v)}
                        >
                          {showLeaseFallback ? 'Show Available Planes' : 'Or lease new'}
                        </Button>
                      )}
                    </div>

                    {displayed.length === 0 ? (
                      <div
                        className="rp-card"
                        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                      >
                        <div className="t-caption">
                          {(game?.airlines.find((a) => a.isPlayer)?.fleet.length ?? 0) === 0
                            ? 'Your fleet is empty. Visit the Aircraft Market to pick up an instant ACMI wet-lease, a used jet, or order factory-new aircraft.'
                            : 'No aircraft in your fleet have enough remaining block hours or range for this route.'}
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button
                            size="sm"
                            roleVariant="primary"
                            onClick={() => {
                              closeRoutePlanner();
                              setMarketOpen(true);
                            }}
                          >
                            Open Aircraft Market
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="rp-rec-grid">
                        {displayed.map((rec) => {
                          const key = `${rec.aircraftId ?? 'lease'}:${rec.aircraftTypeId}`;
                          const isSelected =
                            activeRec &&
                            key ===
                              `${activeRec.aircraftId ?? 'lease'}:${activeRec.aircraftTypeId}`;
                          return (
                            <button
                              key={key}
                              type="button"
                              className="rp-rec-card"
                              aria-pressed={Boolean(isSelected)}
                              disabled={!rec.feasible}
                              onClick={() => {
                                setSelectedRecKey(key);
                                setFreq(rec.recommendedFreq);
                                setConfirmLossLaunch(false);
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 10,
                                  minWidth: 0,
                                }}
                              >
                                <AircraftGlyph
                                  sizeClass={rec.aircraftClass}
                                  size={22}
                                  bearingDeg={45}
                                  style={{ color: 'var(--tint-text)' }}
                                />
                                <div style={{ minWidth: 0 }}>
                                  <div
                                    className="t-callout"
                                    style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                                  >
                                    {rec.modelName}
                                  </div>
                                  <div className="t-caption t-num">
                                    {rec.seats} seats ·{' '}
                                    {rec.isOwnedOrInFleet
                                      ? `${rec.freeBlockHours}h free · up to ${rec.maxFreqAvailable}×/wk`
                                      : `Lease (${formatMoneyCompact(rec.leaseDepositUsd)} dep)`}
                                  </div>
                                </div>
                              </div>
                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div
                                  className="t-callout t-num"
                                  style={{
                                    color:
                                      rec.projectedProfitWeek >= 0
                                        ? 'var(--profit-text)'
                                        : 'var(--loss-text)',
                                  }}
                                >
                                  {rec.projectedProfitWeek >= 0 ? '▲ ' : '▼ '}
                                  {formatMoneyCompact(rec.projectedProfitWeek, true)}/wk
                                </div>
                                <div className="t-micro t-num">
                                  BE LF {Math.round(rec.breakEvenLoadFactor * 100)}%
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Schedule & Pricing Controls */}
            <div className="rp-card">
              <div className="rp-row">
                <div>
                  <div className="t-callout">Weekly Frequency</div>
                  <div className="t-micro t-num">
                    {freq * 2} flights · {preview.stats.seatsPerWeek.toLocaleString()} seats/wk
                  </div>
                </div>
                <div className="rp-stepper">
                  <Button
                    size="sm"
                    roleVariant="normal"
                    iconOnly
                    aria-label="Decrease weekly frequency"
                    disabled={freq <= 1}
                    onClick={() => setFreq((f) => Math.max(1, f - 1))}
                  >
                    <Minus size={14} strokeWidth={2} aria-hidden="true" />
                  </Button>
                  <span className="t-headline t-num" style={{ minWidth: 36, textAlign: 'center' }}>
                    {freq}×
                  </span>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    iconOnly
                    aria-label="Increase weekly frequency"
                    disabled={freq >= 42}
                    onClick={() => setFreq((f) => Math.min(42, f + 1))}
                  >
                    <Plus size={14} strokeWidth={2} aria-hidden="true" />
                  </Button>
                </div>
              </div>

              {/* Aircraft block-hour utilization bar */}
              <div style={{ paddingTop: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="t-micro">Aircraft block-hours</span>
                  <span className="t-micro t-num">
                    {bhTotal.toFixed(1)} / {OPERATIONS.maxBlockHoursPerWeek} h/wk
                  </span>
                </div>
                <div className="rp-bar-track">
                  <div
                    className={[
                      'rp-bar-fill',
                      bhTotal > OPERATIONS.maxBlockHoursPerWeek
                        ? 'rp-bar-fill--over'
                        : bhPct >= 88
                          ? 'rp-bar-fill--warn'
                          : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ width: `${bhPct}%` }}
                  />
                </div>
              </div>

              {/* Fare slider + Reset to reference + Mini Elasticity SVG */}
              <div style={{ paddingTop: 12 }}>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <label htmlFor="rp-fare-slider" className="t-callout">
                    One-way Fare:{' '}
                    <strong className="t-num">${fareUsd ?? preview.refFareUsd}</strong>
                  </label>
                  <Button
                    size="sm"
                    roleVariant="plain"
                    leadingIcon={<RotateCcw size={12} strokeWidth={1.75} aria-hidden="true" />}
                    onClick={() => setFareUsd(preview.refFareUsd)}
                  >
                    Ref (${preview.refFareUsd})
                  </Button>
                </div>
                <input
                  id="rp-fare-slider"
                  type="range"
                  className="rp-slider"
                  min={Math.round(preview.refFareUsd * 0.5)}
                  max={Math.round(preview.refFareUsd * 3.0)}
                  step={5}
                  value={fareUsd ?? preview.refFareUsd}
                  onChange={(e) => {
                    setFareUsd(Number(e.target.value));
                    setConfirmLossLaunch(false);
                  }}
                />
                <ElasticityMiniChart
                  curve={preview.elasticityCurve}
                  currentFare={fareUsd ?? preview.refFareUsd}
                />
              </div>

              <div className="rp-row" style={{ paddingTop: 8 }}>
                <span className="t-caption">Seasonal fare adjustments (±25%)</span>
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={seasonalFares}
                  onClick={() => setSeasonalFares((v) => !v)}
                >
                  {seasonalFares ? 'On' : 'Off'}
                </Button>
              </div>
            </div>

            {/* Live P&L Preview */}
            <div>
              <div style={{ marginBottom: 8 }}>
                <SegmentedControl
                  label="Route maturity horizon"
                  options={DEMAND_VIEW_OPTIONS}
                  value={demandView}
                  onChange={setDemandView}
                  fullWidth
                />
              </div>

              <div className="rp-card">
                <div className="rp-row">
                  <span className="t-caption">Projected Load Factor</span>
                  <span className="t-callout t-num">
                    {(preview.stats.loadFactor * 100).toFixed(1)}% (
                    {preview.stats.pax.toLocaleString()} pax)
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Weekly Revenue</span>
                  <span className="t-callout t-num">{formatMoneyExact(preview.stats.revenue)}</span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Variable Costs (Fuel &amp; Ops)</span>
                  <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                    {formatMoneyExact(-preview.stats.variableCosts)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-headline">Route Contribution</span>
                  <span className="t-headline t-num">
                    {formatMoneyExact(preview.stats.contribution, true)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Allocated Fixed (Lease/Maint/Crew)</span>
                  <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                    {formatMoneyExact(-preview.stats.allocatedFixedCosts)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-headline">Fully-Loaded Profit / wk</span>
                  <span
                    className="t-headline t-num"
                    style={{
                      color:
                        preview.stats.fullyLoadedProfit >= 0
                          ? 'var(--profit-text)'
                          : 'var(--loss-text)',
                    }}
                  >
                    {preview.stats.fullyLoadedProfit >= 0 ? '▲ ' : '▼ '}
                    {formatMoneyExact(preview.stats.fullyLoadedProfit, true)}
                  </span>
                </div>

                {/* Expandable "Why?" Breakdown */}
                <div style={{ paddingTop: 8 }}>
                  <Button
                    size="sm"
                    roleVariant="plain"
                    trailingIcon={
                      showWhy ? (
                        <ChevronUp size={13} strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={13} strokeWidth={1.75} aria-hidden="true" />
                      )
                    }
                    onClick={() => setShowWhy((v) => !v)}
                  >
                    {showWhy
                      ? 'Hide cost & quality breakdown'
                      : 'Why are these numbers what they are?'}
                  </Button>

                  {showWhy && (
                    <div
                      style={{
                        marginTop: 8,
                        paddingTop: 8,
                        borderTop: '0.5px solid var(--separator)',
                      }}
                    >
                      <div className="rp-row">
                        <span className="t-micro">Fuel · Landing · Booking</span>
                        <span className="t-micro t-num">
                          {formatMoneyCompact(preview.stats.costs.fuel)} ·{' '}
                          {formatMoneyCompact(preview.stats.costs.landing)} ·{' '}
                          {formatMoneyCompact(preview.stats.costs.booking)}
                        </span>
                      </div>
                      <div className="rp-row">
                        <span className="t-micro">Lease · Maint · Crew Fixed</span>
                        <span className="t-micro t-num">
                          {formatMoneyCompact(preview.stats.costs.lease)} ·{' '}
                          {formatMoneyCompact(preview.stats.costs.maintenance)} ·{' '}
                          {formatMoneyCompact(preview.stats.costs.crewFixedAndInsurance)}
                        </span>
                      </div>
                      <div className="rp-row">
                        <span className="t-micro">Route Quality Score</span>
                        <span className="t-micro t-num">
                          {preview.stats.quality.total}/100 (Hub +{preview.stats.quality.hubBonus},
                          Age +{preview.stats.quality.fleetAge})
                        </span>
                      </div>
                      <div className="rp-row">
                        <span className="t-micro">Break-even LF · Yield</span>
                        <span className="t-micro t-num">
                          {Math.round(preview.stats.breakEvenLoadFactor * 100)}% ·{' '}
                          {preview.stats.yieldCentsPerPkm}¢/pkm
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {!preview.feasible && preview.infeasibleReason && (
              <div className="rp-error-banner" role="alert">
                {preview.infeasibleReason}
              </div>
            )}

            {launchError && (
              <div className="rp-error-banner" role="alert">
                {launchError}
              </div>
            )}

            {confirmLossLaunch && (
              <div className="rp-loss-alert" role="alert">
                <div className="t-callout" style={{ color: 'var(--loss-text)' }}>
                  This route is projected to lose{' '}
                  {formatMoneyCompact(Math.abs(preview.stats.fullyLoadedProfit))}/wk - launch
                  anyway?
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    onClick={() => setConfirmLossLaunch(false)}
                  >
                    Adjust fare
                  </Button>
                  <Button size="sm" roleVariant="destructive-solid" onClick={handleLaunchClick}>
                    Launch anyway
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Inspector>
  );
}

function ElasticityMiniChart({
  curve,
  currentFare,
}: {
  curve: { fareRatio: number; fareUsd: number; pax: number; profit: number }[];
  currentFare: number;
}) {
  if (curve.length < 2) return null;
  const w = 310;
  const h = 46;
  const maxPax = Math.max(1, ...curve.map((c) => c.pax));
  const minFare = curve[0]?.fareUsd ?? 50;
  const maxFare = curve[curve.length - 1]?.fareUsd ?? 500;
  const span = Math.max(1, maxFare - minFare);

  const pts = curve
    .map((c) => {
      const x = 6 + ((c.fareUsd - minFare) / span) * (w - 12);
      const y = h - 6 - (c.pax / maxPax) * (h - 12);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const curX = Math.max(6, Math.min(w - 6, 6 + ((currentFare - minFare) / span) * (w - 12)));

  return (
    <svg
      width="100%"
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label="Fare elasticity demand curve"
      style={{ display: 'block', marginTop: 4 }}
    >
      <title>Passenger demand vs fare</title>
      <polyline
        fill="none"
        stroke="var(--tint)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
      <line
        x1={curX}
        y1={4}
        x2={curX}
        y2={h - 4}
        stroke="var(--label-2)"
        strokeDasharray="2 2"
        strokeWidth="1"
      />
    </svg>
  );
}

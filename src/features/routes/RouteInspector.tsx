import { FLEET, TIME } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { defaultDepartureHourForWave, isCurfewAirport } from '@/sim/network';
import type { CabinFareMap, WaveBankId } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Inspector } from '@/ui';
import { formatDistance, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface RouteInspectorProps {
  world: WorldDataset | null;
}

export function RouteInspector({ world }: RouteInspectorProps) {
  const game = useGameStore((s) => s.game);
  const selectedRouteId = useGameStore((s) => s.selectedRouteId);
  const setSelectedRouteId = useGameStore((s) => s.setSelectedRouteId);
  const applyOrder = useGameStore((s) => s.applyOrder);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const showToast = useMapStore((s) => s.showToast);

  const player = game?.airlines.find((a) => a.isPlayer);
  const route = player?.routes.find((r) => r.id === selectedRouteId);
  const aircraft = route ? player?.fleet.find((f) => f.id === route.aircraftId) : undefined;
  const acType = aircraft ? world?.aircraft.find((t) => t.id === aircraft.typeId) : undefined;

  const [freq, setFreq] = useState(route?.freqPerWeek ?? 14);
  const [fare, setFare] = useState(route?.fareUsd ?? 180);
  const [cabinFaresDraft, setCabinFaresDraft] = useState<CabinFareMap | null>(
    route?.cabinFares ?? null,
  );
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    if (!route) return;
    setFreq(route.freqPerWeek);
    setFare(route.fareUsd);
    setCabinFaresDraft(route.cabinFares ?? null);
    setConfirmClose(false);
  }, [route]);

  const dirty = route ? freq !== route.freqPerWeek || fare !== route.fareUsd : false;

  const handleSave = async () => {
    if (!route) return;
    const res = await applyOrder({
      type: 'UPDATE_ROUTE',
      routeId: route.id,
      freqPerWeek: freq,
      fareUsd: fare,
      seasonalFares: route.seasonalFares,
    });
    if (res.ok) {
      showToast(`Updated ${route.a} → ${route.b} (${freq}×/wk, $${fare}).`);
    } else {
      showToast(res.error ?? 'Could not update route.');
    }
  };

  const handleCloseRoute = async () => {
    if (!route) return;
    if (!confirmClose) {
      setConfirmClose(true);
      return;
    }
    const label = `${route.a} → ${route.b}`;
    await applyOrder({ type: 'CLOSE_ROUTE', routeId: route.id });
    setSelectedRouteId(null);
    showToast(`Closed route ${label}.`);
  };

  return (
    <Inspector
      open={Boolean(route)}
      onClose={() => setSelectedRouteId(null)}
      side={inspectorSide}
      floating={true}
      eyebrow={
        route && (
          <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
            ACTIVE ROUTE · WK {Math.min(route.ageWeeks, TIME.routeMaturityWeeks)}/
            {TIME.routeMaturityWeeks} MATURITY
          </span>
        )
      }
      title={
        route
          ? route.viaAirportId
            ? `${route.a} → ${route.viaAirportId} → ${route.b}`
            : `${route.a} → ${route.b}`
          : 'Route'
      }
      subtitle={
        route
          ? `${formatDistance(route.stats.distanceKm, distanceUnit)} · ${acType?.model ?? 'Aircraft'} (${aircraft?.reg ?? ''})${(route.additionalAircraftIds?.length ?? 0) > 0 ? ` +${route.additionalAircraftIds?.length} ac` : ''}`
          : undefined
      }
      footer={
        route && (
          <>
            <Button
              size="sm"
              roleVariant={confirmClose ? 'destructive-solid' : 'destructive'}
              leadingIcon={<Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />}
              onClick={handleCloseRoute}
            >
              {confirmClose ? 'Confirm close' : 'Close route'}
            </Button>
            <Button size="sm" roleVariant="primary" disabled={!dirty} onClick={handleSave}>
              Apply changes
            </Button>
          </>
        )
      }
    >
      {route && (
        <div className="rp-stack">
          <div className="rp-card">
            <div className="rp-row">
              <span className="t-caption">Load factor</span>
              <span className="t-callout t-num">
                {(route.stats.loadFactor * 100).toFixed(1)}% ({route.stats.pax.toLocaleString()} /{' '}
                {route.stats.seatsPerWeek.toLocaleString()})
              </span>
            </div>
            {(route.stats.connectingPax ?? 0) > 0 && (
              <div className="rp-row">
                <span className="t-caption" style={{ color: 'var(--tint-text)' }}>
                  Hub connecting transfers
                </span>
                <span className="t-callout t-num" style={{ color: 'var(--tint-text)' }}>
                  +{(route.stats.connectingPax ?? 0).toLocaleString()} pax · +
                  {formatMoneyCompact(route.stats.connectingRevenueUsd ?? 0)}/wk
                </span>
              </div>
            )}
            <div className="rp-row">
              <span className="t-caption">Weekly revenue</span>
              <span className="t-callout t-num">{formatMoneyExact(route.stats.revenue)}</span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Route contribution</span>
              <span className="t-callout t-num">
                {formatMoneyExact(route.stats.contribution, true)}
              </span>
            </div>
            <div className="rp-row">
              <span className="t-headline">Fully-loaded profit</span>
              <span
                className="t-headline t-num"
                style={{
                  color:
                    route.stats.fullyLoadedProfit >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                }}
              >
                {route.stats.fullyLoadedProfit >= 0 ? '▲ ' : '▼ '}
                {formatMoneyExact(route.stats.fullyLoadedProfit, true)}
              </span>
            </div>
          </div>

          {/* Schedule & Fare Adjustment */}
          <div className="rp-card">
            <div className="rp-row">
              <span className="t-callout">Weekly frequency</span>
              <div className="rp-stepper">
                <Button
                  size="sm"
                  roleVariant="normal"
                  iconOnly
                  aria-label="Decrease route frequency"
                  disabled={freq <= 1}
                  onClick={() => setFreq((f) => Math.max(1, f - 1))}
                >
                  <Minus size={13} strokeWidth={2} aria-hidden="true" />
                </Button>
                <span className="t-headline t-num">{freq}×</span>
                <Button
                  size="sm"
                  roleVariant="normal"
                  iconOnly
                  aria-label="Increase route frequency"
                  disabled={freq >= 42 * (1 + (route.additionalAircraftIds?.length ?? 0))}
                  onClick={() =>
                    setFreq((f) =>
                      Math.min(42 * (1 + (route.additionalAircraftIds?.length ?? 0)), f + 1),
                    )
                  }
                >
                  <Plus size={13} strokeWidth={2} aria-hidden="true" />
                </Button>
              </div>
            </div>
            <div style={{ paddingTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <label htmlFor="ri-fare" className="t-callout">
                  Fare: <strong className="t-num">${fare}</strong>
                </label>
                <span className="t-micro t-num">Ref ${route.stats.refFareUsd}</span>
              </div>
              <input
                id="ri-fare"
                type="range"
                className="rp-slider"
                min={Math.round(route.stats.refFareUsd * 0.5)}
                max={Math.round(route.stats.refFareUsd * 3)}
                step={5}
                value={fare}
                onChange={(e) => setFare(Number(e.target.value))}
              />
            </div>

            {/* Per-Cabin Load Factors & Independent Fare Controls (Y / W / J / F) */}
            {route.stats.cabinLoads && (
              <div style={{ paddingTop: 10, borderTop: '0.5px solid var(--separator)', marginTop: 8 }}>
                <div className="rp-row" style={{ marginBottom: 6 }}>
                  <span className="t-callout">4-Class Cabin Fares &amp; Load</span>
                  {cabinFaresDraft ? (
                    <Button
                      size="sm"
                      roleVariant="plain"
                      onClick={async () => {
                        setCabinFaresDraft(null);
                        await applyOrder({ type: 'SET_CABIN_FARES', routeId: route.id });
                        showToast('Reset route to automatic cabin fare multipliers.');
                      }}
                    >
                      Auto fares
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      roleVariant="plain"
                      onClick={() => {
                        const m = FLEET.cabinFareMultiplier;
                        setCabinFaresDraft({
                          economy: Math.round(fare * m.economy),
                          premium: Math.round(fare * m.premium),
                          business: Math.round(fare * m.business),
                          first: Math.round(fare * m.first),
                        });
                      }}
                    >
                      Custom fares
                    </Button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(
                    [
                      ['economy', 'Y · Econ'],
                      ['premium', 'W · Prem'],
                      ['business', 'J · Biz'],
                      ['first', 'F · First'],
                    ] as const
                  ).map(([cls, lbl]) => {
                    const stats = route.stats.cabinLoads?.[cls];
                    if (!stats || stats.seats <= 0) return null;
                    return (
                      <div key={cls} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <div className="rp-row" style={{ alignItems: 'center' }}>
                          <span className="t-micro">
                            {lbl} · {(stats.lf * 100).toFixed(0)}% ({stats.pax}/{stats.seats})
                          </span>
                          {cabinFaresDraft ? (
                            <input
                              type="number"
                              aria-label={`${lbl} fare USD`}
                              className="rp-dest-input"
                              style={{ width: 76, minHeight: 24, padding: '2px 6px', fontSize: 12 }}
                              min={20}
                              max={9999}
                              value={cabinFaresDraft[cls]}
                              onChange={(e) =>
                                setCabinFaresDraft((prev) =>
                                  prev ? { ...prev, [cls]: Number(e.target.value) || 20 } : prev,
                                )
                              }
                            />
                          ) : (
                            <span className="t-micro t-num">${stats.fareUsd}</span>
                          )}
                        </div>
                        <div
                          style={{
                            height: 5,
                            borderRadius: 99,
                            background: 'var(--fill-2)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${Math.min(100, Math.round(stats.lf * 100))}%`,
                              height: '100%',
                              background: stats.lf >= 0.75 ? 'var(--profit)' : 'var(--tint)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {cabinFaresDraft && (
                    <Button
                      size="sm"
                      roleVariant="primary"
                      onClick={async () => {
                        const res = await applyOrder({
                          type: 'SET_CABIN_FARES',
                          routeId: route.id,
                          cabinFares: cabinFaresDraft,
                        });
                        if (res.ok) showToast('Applied custom 4-class cabin fares.');
                      }}
                    >
                      Save cabin fares
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Hub Wave Bank & Departure Timetable Slot */}
            <div style={{ paddingTop: 10, borderTop: '0.5px solid var(--separator)', marginTop: 8 }}>
              <div className="rp-row" style={{ marginBottom: 6 }}>
                <span className="t-callout">Hub Wave Bank</span>
                <span className="t-micro">Align waves for +28% hub transfers</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {(
                  [
                    ['auto', 'Auto'],
                    ['morning', 'Morning 07:00'],
                    ['midday', 'Midday 12:00'],
                    ['evening', 'Evening 18:00'],
                    ['redeye', 'Red-Eye 23:00'],
                  ] as [WaveBankId, string][]
                ).map(([wb, label]) => (
                  <Button
                    key={wb}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={(route.waveBank ?? 'auto') === wb}
                    onClick={async () => {
                      const depH = defaultDepartureHourForWave(wb);
                      const res = await applyOrder({
                        type: 'SET_ROUTE_SCHEDULE',
                        routeId: route.id,
                        waveBank: wb,
                        departureHour: depH,
                      });
                      if (res.ok) showToast(`Assigned ${route.a} → ${route.b} to ${label} wave.`);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {(route.waveBank ?? 'auto') === 'redeye' &&
                (isCurfewAirport(route.a) || isCurfewAirport(route.b)) && (
                  <div className="t-micro" style={{ color: 'var(--warn-text)', marginTop: 6 }}>
                    Night curfew advisory (23:00-06:00) at{' '}
                    {isCurfewAirport(route.a) ? route.a : route.b} - consider Morning/Evening wave.
                  </div>
                )}
            </div>
          </div>

          {/* Multi-Aircraft Trunk Assignment */}
          {player && (
            <div className="rp-card">
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Assigned Aircraft ({1 + (route.additionalAircraftIds?.length ?? 0)})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="rp-row">
                  <span className="t-callout">
                    {acType?.model ?? 'Primary'} <span className="t-mono">{aircraft?.reg}</span>
                  </span>
                  <span className="t-micro">Primary</span>
                </div>
                {(route.additionalAircraftIds ?? []).map((extraId) => {
                  const extraAc = player.fleet.find((f) => f.id === extraId);
                  const extraType = extraAc
                    ? world?.aircraft.find((x) => x.id === extraAc.typeId)
                    : undefined;
                  return (
                    <div key={extraId} className="rp-row" style={{ alignItems: 'center' }}>
                      <span className="t-callout">
                        {extraType?.model ?? 'Aircraft'}{' '}
                        <span className="t-mono">{extraAc?.reg ?? extraId}</span>
                      </span>
                      <Button
                        size="sm"
                        roleVariant="plain"
                        onClick={async () => {
                          const res = await applyOrder({
                            type: 'ASSIGN_ROUTE_AIRCRAFT',
                            routeId: route.id,
                            aircraftId: extraId,
                            mode: 'remove',
                          });
                          if (res.ok) showToast(`Removed ${extraAc?.reg ?? 'aircraft'} from route.`);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  );
                })}
                {(() => {
                  const assignedSet = new Set([
                    route.aircraftId,
                    ...(route.additionalAircraftIds ?? []),
                  ]);
                  const candidates = player.fleet.filter(
                    (f) =>
                      !assignedSet.has(f.id) &&
                      f.status !== 'delivery' &&
                      f.status !== 'maintenance' &&
                      !f.fullyScheduled,
                  );
                  if (candidates.length === 0) return null;
                  return (
                    <select
                      aria-label="Assign additional aircraft to trunk route"
                      className="rp-dest-input"
                      style={{ minHeight: 30, fontSize: '0.75rem', marginTop: 2 }}
                      value=""
                      onChange={async (e) => {
                        const acId = e.target.value;
                        if (!acId) return;
                        const res = await applyOrder({
                          type: 'ASSIGN_ROUTE_AIRCRAFT',
                          routeId: route.id,
                          aircraftId: acId,
                          mode: 'add',
                        });
                        if (res.ok) {
                          showToast('Added aircraft to trunk route - block-hour cap scaled.');
                        } else if (res.error) {
                          showToast(res.error);
                        }
                      }}
                    >
                      <option value="">+ Assign additional aircraft to scale frequency…</option>
                      {candidates.map((c) => {
                        const t = world?.aircraft.find((x) => x.id === c.typeId);
                        return (
                          <option key={c.id} value={c.id}>
                            {t?.model ?? c.typeId} ({c.reg}) · {c.seatsEconomy} seats
                          </option>
                        );
                      })}
                    </select>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Point-by-point Cost & Quality Breakdown */}
          <div className="rp-card">
            <div className="t-headline" style={{ marginBottom: 6 }}>
              Cost &amp; Quality Breakdown
            </div>
            <div className="rp-row">
              <span className="t-caption">Fuel · Landing · Booking</span>
              <span className="t-caption t-num">
                {formatMoneyCompact(route.stats.costs.fuel)} ·{' '}
                {formatMoneyCompact(route.stats.costs.landing)} ·{' '}
                {formatMoneyCompact(route.stats.costs.booking)}
              </span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Lease · Maint · Crew</span>
              <span className="t-caption t-num">
                {formatMoneyCompact(route.stats.costs.lease)} ·{' '}
                {formatMoneyCompact(route.stats.costs.maintenance)} ·{' '}
                {formatMoneyCompact(route.stats.costs.crewFixedAndInsurance)}
              </span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Quality Score ({route.stats.quality.total}/100)</span>
              <span className="t-caption t-num">
                Seat {route.stats.quality.seatProduct} · Age {route.stats.quality.fleetAge} · Hub{' '}
                {route.stats.quality.hubBonus} · Freq {route.stats.quality.frequency}
              </span>
            </div>
          </div>
        </div>
      )}
    </Inspector>
  );
}

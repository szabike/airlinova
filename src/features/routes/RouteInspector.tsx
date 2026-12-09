import { TIME } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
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
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    if (!route) return;
    setFreq(route.freqPerWeek);
    setFare(route.fareUsd);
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
      title={route ? `${route.a} → ${route.b}` : 'Route'}
      subtitle={
        route
          ? `${formatDistance(route.stats.distanceKm, distanceUnit)} · ${acType?.model ?? 'Aircraft'} (${aircraft?.reg ?? ''})`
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
                  disabled={freq >= 42}
                  onClick={() => setFreq((f) => Math.min(42, f + 1))}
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
          </div>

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

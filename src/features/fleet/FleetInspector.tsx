import { FLEET } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { computeP2FConversionCost, getP2FTargetType } from '@/sim/deepEcon';
import {
  buildCabinPreset,
  computeAircraftResaleValue,
  computeCabinFloorUsed,
  computeCabinSeatProductScore,
  computeCabinYieldMultiplier,
  computeEffectiveRangeDeltaPct,
  computeEffectiveRangeKm,
  computeFleetFamilyStats,
  computeLeaseBuyoutCost,
  computeLeaseEarlyReturnPenalty,
  isCCheckDue,
  isDCheckDue,
} from '@/sim/fleet';
import { buildAircraftWeeklyTimetable } from '@/sim/network';
import type { Aircraft, CabinConfig } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { AircraftGlyph, Button, Inspector, SegmentedControl, TailBadge } from '@/ui';
import { formatInt, formatMoneyCompact } from '@/ui/format';
import { ShoppingBag, Users, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import './FleetInspector.css';

interface FleetInspectorProps {
  world: WorldDataset | null;
}

type FleetTab = 'list' | 'type' | 'summary' | 'museum';

const FLEET_TABS = [
  { value: 'list' as const, label: 'List' },
  { value: 'type' as const, label: 'By Type' },
  { value: 'summary' as const, label: 'Summary' },
  { value: 'museum' as const, label: 'Museum' },
];

export function FleetInspector({ world }: FleetInspectorProps) {
  const open = useGameStore((s) => s.fleetInspectorOpen);
  const setOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const game = useGameStore((s) => s.game);
  const selectedAircraftId = useGameStore((s) => s.selectedAircraftId);
  const setSelectedAircraftId = useGameStore((s) => s.setSelectedAircraftId);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const setOperationsOpen = useGameStore((s) => s.setOperationsOpen);
  const applyOrder = useGameStore((s) => s.applyOrder);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const showToast = useMapStore((s) => s.showToast);

  const [tab, setTab] = useState<FleetTab>('list');
  const [cabinDraft, setCabinDraft] = useState<CabinConfig | null>(null);
  const [editingCabinFor, setEditingCabinFor] = useState<string | null>(null);

  const player = game?.airlines.find((a) => a.isPlayer);
  const fleet = player?.fleet ?? [];

  const aircraftById = useMemo(
    () => new Map((world?.aircraft ?? []).map((t) => [t.id, t])),
    [world],
  );

  const selectedAc: Aircraft | undefined = fleet.find((f) => f.id === selectedAircraftId);
  const selectedType = selectedAc ? aircraftById.get(selectedAc.typeId) : undefined;

  useEffect(() => {
    if (!selectedAc) {
      setEditingCabinFor(null);
      setCabinDraft(null);
    }
  }, [selectedAc]);

  const byType = useMemo(() => {
    const map = new Map<
      string,
      { model: string; count: number; active: number; leaseWk: number }
    >();
    for (const ac of fleet) {
      const t = aircraftById.get(ac.typeId);
      const key = ac.typeId;
      const cur = map.get(key) ?? {
        model: t ? `${t.manufacturer} ${t.model}` : ac.typeId,
        count: 0,
        active: 0,
        leaseWk: 0,
      };
      cur.count += 1;
      if (ac.status === 'active') cur.active += 1;
      cur.leaseWk += ac.leaseWeekUsd;
      map.set(key, cur);
    }
    return Array.from(map.entries());
  }, [fleet, aircraftById]);

  const familyStats = useMemo(() => {
    if (!player || !world) return { families: [], extraFamilies: 0, surchargePct: 0 };
    return computeFleetFamilyStats(player, {
      airportsByIata: world.airportsByIata,
      metrosById: world.metrosById,
      aircraftById,
      aircraftList: world.aircraft,
    });
  }, [player, world, aircraftById]);

  const handleAction = async (order: Parameters<typeof applyOrder>[0], successMsg: string) => {
    const res = await applyOrder(order);
    if (!res.ok) {
      showToast(res.error ?? 'Action failed.');
      return;
    }
    showToast(successMsg);
  };

  return (
    <Inspector
      open={open}
      onClose={() => setOpen(false)}
      side={inspectorSide}
      floating={true}
      defaultWidth={390}
      eyebrow={
        <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
          FLEET &amp; OPERATIONS
        </span>
      }
      title={`Fleet (${fleet.length})`}
      subtitle={`OTP ${player?.otp ?? 91}% · ${familyStats.families.length} fleet famil${familyStats.families.length === 1 ? 'y' : 'ies'}`}
      footer={
        <>
          <Button
            size="sm"
            roleVariant="normal"
            leadingIcon={<Users size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={() => setOperationsOpen(true)}
          >
            Crew &amp; OTP
          </Button>
          <Button
            size="sm"
            roleVariant="primary"
            leadingIcon={<ShoppingBag size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={() => setMarketOpen(true)}
          >
            Order aircraft
          </Button>
        </>
      }
    >
      <div className="flt-stack">
        <SegmentedControl<FleetTab>
          label="Fleet view"
          options={FLEET_TABS}
          value={tab}
          onChange={setTab}
          fullWidth
        />

        {/* Tab 1: Individual Aircraft List + Cabin Editor + Checks + Lease/Resale */}
        {tab === 'list' && (
          <div className="flt-stack">
            {fleet.map((ac) => {
              const acType = aircraftById.get(ac.typeId);
              const isSelected = ac.id === selectedAircraftId;
              const cDue = isCCheckDue(ac);
              const dDue = isDCheckDue(ac);
              const isEditingCabin = editingCabinFor === ac.id && cabinDraft;

              return (
                <div
                  key={ac.id}
                  className={['flt-ac-card', isSelected ? 'flt-ac-card--selected' : '']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <button
                    type="button"
                    className="flt-ac-head"
                    aria-expanded={isSelected}
                    onClick={() => setSelectedAircraftId(isSelected ? null : ac.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <TailBadge
                        design={player?.liveryDesign}
                        fallbackColor={player?.livery}
                        size={22}
                      />
                      {acType && (
                        <AircraftGlyph
                          sizeClass={acType.class}
                          size={18}
                          bearingDeg={45}
                          style={{ color: 'var(--tint-text)' }}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div className="t-headline">
                          {acType?.model ?? ac.typeId}{' '}
                          <span className="t-mono" style={{ color: 'var(--label-2)' }}>
                            {ac.reg}
                          </span>
                        </div>
                        <div className="t-micro t-num">
                          {ac.ownership} · {(ac.ageWeeks / 52).toFixed(1)}y ·{' '}
                          {formatInt(ac.blockHours)} BH · {ac.routeIds.length} route
                          {ac.routeIds.length === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>

                    <span
                      className={[
                        'flt-status-pill',
                        ac.status === 'active'
                          ? 'flt-status-pill--active'
                          : ac.status === 'maintenance' || cDue || dDue
                            ? 'flt-status-pill--warn'
                            : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {ac.status === 'delivery'
                        ? `${ac.deliveryWeeksLeft}w`
                        : ac.status === 'maintenance'
                          ? `${ac.maintenanceType}-chk (${ac.maintenanceWeeksLeft}w)`
                          : cDue || dDue
                            ? 'Check due'
                            : ac.status}
                    </span>
                  </button>

                  {isSelected && acType && (
                    <div
                      className="flt-stack"
                      style={{ paddingTop: 6, borderTop: '0.5px solid var(--separator)' }}
                    >
                      {/* Check timers */}
                      <div className="rp-row">
                        <span className="t-micro">C-Check (every 4,500h / 2y)</span>
                        <span
                          className="t-micro t-num"
                          style={{ color: cDue ? 'var(--loss-text)' : 'var(--label-2)' }}
                        >
                          {formatInt(ac.hoursSinceCCheck)}h · {ac.weeksSinceCCheck}w
                        </span>
                      </div>
                      <div className="rp-row">
                        <span className="t-micro">D-Check (every 24,000h / 6y)</span>
                        <span
                          className="t-micro t-num"
                          style={{ color: dDue ? 'var(--loss-text)' : 'var(--label-2)' }}
                        >
                          {formatInt(ac.hoursSinceDCheck)}h · {ac.weeksSinceDCheck}w
                        </span>
                      </div>

                      {/* Maintenance buttons */}
                      {ac.status !== 'delivery' && ac.status !== 'maintenance' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <Button
                            size="sm"
                            roleVariant={cDue ? 'primary' : 'normal'}
                            leadingIcon={<Wrench size={12} strokeWidth={1.75} aria-hidden="true" />}
                            onClick={() =>
                              void handleAction(
                                { type: 'BOOK_MAINTENANCE', aircraftId: ac.id, checkType: 'C' },
                                `Booked C-check for ${ac.reg} (2 weeks).`,
                              )
                            }
                          >
                            Book C-Check (
                            {formatMoneyCompact(FLEET.cCheckCostByClassUsd[acType.class])})
                          </Button>
                          <Button
                            size="sm"
                            roleVariant="normal"
                            onClick={() =>
                              void handleAction(
                                { type: 'BOOK_MAINTENANCE', aircraftId: ac.id, checkType: 'D' },
                                `Booked D-check for ${ac.reg} (5 weeks).`,
                              )
                            }
                          >
                            D-Check ({formatMoneyCompact(FLEET.dCheckCostByClassUsd[acType.class])})
                          </Button>
                        </div>
                      )}

                      {/* Visual 7-Day Aircraft Timetable (Mon-Sun Gantt) */}
                      {ac.status === 'active' && player && (
                        <div className="rp-card" style={{ padding: 10 }}>
                          <div className="rp-row" style={{ marginBottom: 6 }}>
                            <span className="t-callout">7-Day Timetable (Mon-Sun)</span>
                            <span className="t-micro t-num">
                              {ac.routeIds.length} route{ac.routeIds.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          {(() => {
                            const blocks = buildAircraftWeeklyTimetable(ac, player.routes);
                            const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {days.map((dayLbl, dIdx) => {
                                  const dayBlocks = blocks.filter((b) => b.day === dIdx);
                                  return (
                                    <div
                                      key={dayLbl}
                                      style={{
                                        display: 'grid',
                                        gridTemplateColumns: '28px 1fr',
                                        alignItems: 'center',
                                        gap: 6,
                                      }}
                                    >
                                      <span className="t-micro t-num" style={{ color: 'var(--label-3)' }}>
                                        {dayLbl}
                                      </span>
                                      <div
                                        style={{
                                          position: 'relative',
                                          height: 14,
                                          borderRadius: 4,
                                          background: 'var(--fill-2)',
                                          overflow: 'hidden',
                                        }}
                                      >
                                        {dayBlocks.map((blk, bi) => (
                                          <div
                                            key={`${blk.routeId}-${bi}`}
                                            title={`${blk.label} (${Math.floor(blk.startHour)}:00, ${blk.durationHours.toFixed(1)}h)`}
                                            style={{
                                              position: 'absolute',
                                              left: `${(blk.startHour / 24) * 100}%`,
                                              width: `${Math.max(6, (blk.durationHours / 24) * 100)}%`,
                                              top: 1,
                                              bottom: 1,
                                              borderRadius: 3,
                                              background: blk.curfewConflict
                                                ? 'var(--warn)'
                                                : 'var(--tint)',
                                              fontSize: 9,
                                              color: '#fff',
                                              padding: '0 3px',
                                              overflow: 'hidden',
                                              whiteSpace: 'nowrap',
                                              lineHeight: '12px',
                                            }}
                                          >
                                            {blk.label}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {/* Fully Scheduled Lock + Cabin Configuration Editor */}
                      {ac.status !== 'delivery' && ac.status !== 'maintenance' && (
                        <div className="rp-row" style={{ alignItems: 'center' }}>
                          <div>
                            <div className="t-callout">Fully Scheduled</div>
                            <div className="t-micro">
                              {ac.fullyScheduled
                                ? 'Locked · hidden from Route Planner Available Planes'
                                : 'Available for new route assignments'}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            roleVariant="normal"
                            aria-pressed={Boolean(ac.fullyScheduled)}
                            onClick={() =>
                              void handleAction(
                                { type: 'TOGGLE_FULLY_SCHEDULED', aircraftId: ac.id },
                                ac.fullyScheduled
                                  ? `Unlocked ${ac.reg} for route scheduling.`
                                  : `Marked ${ac.reg} as Fully Scheduled.`,
                              )
                            }
                          >
                            {ac.fullyScheduled ? 'Locked' : 'Mark Full'}
                          </Button>
                        </div>
                      )}

                      {/* Cabin Configuration Editor */}
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span className="t-callout">
                            Cabin ({ac.cabinConfig.economy}Y / {ac.cabinConfig.premium}W /{' '}
                            {ac.cabinConfig.business}J / {ac.cabinConfig.first}F)
                          </span>
                          <Button
                            size="sm"
                            roleVariant="plain"
                            onClick={() => {
                              if (isEditingCabin) {
                                setEditingCabinFor(null);
                                setCabinDraft(null);
                              } else {
                                setEditingCabinFor(ac.id);
                                setCabinDraft({ ...ac.cabinConfig });
                              }
                            }}
                          >
                            {isEditingCabin ? 'Close editor' : 'Configure cabin'}
                          </Button>
                        </div>

                        {isEditingCabin && (
                          <div className="rp-card" style={{ marginTop: 6 }}>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                              {(
                                [
                                  ['dense', 'All-Economy'],
                                  ['balanced', 'Balanced'],
                                  ['premium', 'Long-Haul (+Range)'],
                                ] as const
                              ).map(([presetId, presetLabel]) => (
                                <Button
                                  key={presetId}
                                  size="sm"
                                  roleVariant="normal"
                                  onClick={() =>
                                    setCabinDraft(buildCabinPreset(acType.seatsMax, presetId))
                                  }
                                >
                                  {presetLabel}
                                </Button>
                              ))}
                            </div>
                            <div className="flt-cabin-grid">
                              {(
                                [
                                  ['economy', 'Economy (1.0×)'],
                                  ['premium', 'Premium (1.35×)'],
                                  ['business', 'Business (2.2×)'],
                                  ['first', 'First (3.6×)'],
                                ] as const
                              ).map(([field, label]) => (
                                <label key={field} className="flt-cabin-field">
                                  <span className="t-micro">{label}</span>
                                  <input
                                    type="number"
                                    min={0}
                                    max={acType.seatsMax}
                                    className="rp-dest-input t-num"
                                    style={{ minHeight: 30 }}
                                    value={cabinDraft[field]}
                                    onChange={(e) =>
                                      setCabinDraft({
                                        ...cabinDraft,
                                        [field]: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                  />
                                </label>
                              ))}
                            </div>
                            <div style={{ marginTop: 8 }}>
                              <div className="rp-row">
                                <span className="t-micro">Floor space used</span>
                                <span
                                  className="t-micro t-num"
                                  style={{
                                    color:
                                      computeCabinFloorUsed(cabinDraft) > acType.seatsMax
                                        ? 'var(--loss-text)'
                                        : 'var(--label)',
                                  }}
                                >
                                  {computeCabinFloorUsed(cabinDraft)} / {acType.seatsMax} units
                                </span>
                              </div>
                              <div className="rp-row">
                                <span className="t-micro">Yield · Seat quality</span>
                                <span className="t-micro t-num">
                                  {computeCabinYieldMultiplier(cabinDraft).toFixed(2)}× ·{' '}
                                  {computeCabinSeatProductScore(cabinDraft, acType.seatsMax)}/32 pts
                                </span>
                              </div>
                              {(() => {
                                const effKm = computeEffectiveRangeKm(acType, cabinDraft);
                                const deltaPct = computeEffectiveRangeDeltaPct(acType, cabinDraft);
                                const sign = deltaPct > 0 ? '+' : '';
                                return (
                                  <div className="rp-row">
                                    <span className="t-micro">Effective payload range</span>
                                    <span
                                      className="t-micro t-num"
                                      style={{
                                        color:
                                          deltaPct > 0
                                            ? 'var(--profit-text)'
                                            : deltaPct < 0
                                              ? 'var(--warn-text)'
                                              : 'var(--label)',
                                        fontWeight: deltaPct !== 0 ? 600 : undefined,
                                      }}
                                    >
                                      {formatInt(effKm)} km
                                      {deltaPct !== 0
                                        ? ` (${sign}${(deltaPct * 100).toFixed(1)}%)`
                                        : ' (base)'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </div>
                            <div
                              style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}
                            >
                              <Button
                                size="sm"
                                roleVariant="primary"
                                disabled={computeCabinFloorUsed(cabinDraft) > acType.seatsMax}
                                onClick={async () => {
                                  await handleAction(
                                    {
                                      type: 'CONFIGURE_CABIN',
                                      aircraftId: ac.id,
                                      cabinConfig: cabinDraft,
                                    },
                                    `Updated cabin layout for ${ac.reg}.`,
                                  );
                                  setEditingCabinFor(null);
                                }}
                              >
                                Apply cabin
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Lease Buyout / Early Return / Owned Resale */}
                      {ac.ownership === 'leased' && ac.status !== 'delivery' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <Button
                            size="sm"
                            roleVariant="normal"
                            onClick={() =>
                              void handleAction(
                                { type: 'BUYOUT_LEASED_AIRCRAFT', aircraftId: ac.id },
                                `Bought out ${ac.reg} - lease rent eliminated.`,
                              )
                            }
                          >
                            Buyout ({formatMoneyCompact(computeLeaseBuyoutCost(ac, acType))})
                          </Button>
                          <Button
                            size="sm"
                            roleVariant="destructive"
                            disabled={ac.routeIds.length > 0}
                            onClick={() =>
                              void handleAction(
                                { type: 'RETURN_LEASED_AIRCRAFT', aircraftId: ac.id },
                                `Returned leased ${ac.reg}.`,
                              )
                            }
                          >
                            Return ({formatMoneyCompact(computeLeaseEarlyReturnPenalty(ac))} fee)
                          </Button>
                        </div>
                      )}

                      {ac.ownership === 'owned' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {world &&
                            (() => {
                              const p2fTarget = getP2FTargetType(ac, {
                                airportsByIata: world.airportsByIata,
                                metrosById: world.metrosById,
                                aircraftById,
                                aircraftList: world.aircraft,
                              });
                              if (!p2fTarget) return null;
                              const p2fCost = computeP2FConversionCost(ac, acType);
                              return (
                                <Button
                                  size="sm"
                                  roleVariant="normal"
                                  disabled={ac.routeIds.length > 0 || ac.status === 'maintenance'}
                                  onClick={() =>
                                    void handleAction(
                                      { type: 'CONVERT_P2F', aircraftId: ac.id },
                                      `Started P2F conversion of ${ac.reg} to ${p2fTarget.model} (4 wks).`,
                                    )
                                  }
                                >
                                  Convert P2F → {p2fTarget.model} ({formatMoneyCompact(p2fCost)})
                                </Button>
                              );
                            })()}
                          <Button
                            size="sm"
                            roleVariant="destructive"
                            disabled={ac.routeIds.length > 0}
                            onClick={() =>
                              void handleAction(
                                { type: 'SELL_AIRCRAFT', aircraftId: ac.id },
                                `Sold ${ac.reg} for ${formatMoneyCompact(computeAircraftResaleValue(ac, acType))}.`,
                              )
                            }
                          >
                            Sell aircraft (
                            {formatMoneyCompact(computeAircraftResaleValue(ac, acType))})
                          </Button>
                        </div>
                      )}

                      {/* Airframe Career Logbook snippet */}
                      <div className="rp-row" style={{ opacity: 0.85 }}>
                        <span className="t-micro">
                          Career{ac.isWetLease ? ' (ACMI Wet-Lease)' : ''}
                        </span>
                        <span className="t-micro t-num">
                          {formatInt(ac.lifetimePax ?? 0)} pax ·{' '}
                          {formatMoneyCompact(ac.lifetimeRevenueUsd ?? 0)} rev
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Tab 2: By Type */}
        {tab === 'type' && (
          <div className="rp-card">
            {byType.map(([typeId, info]) => (
              <div key={typeId} className="rp-row">
                <div>
                  <div className="t-callout">{info.model}</div>
                  <div className="t-micro t-num">
                    {info.active}/{info.count} active
                  </div>
                </div>
                <span className="t-callout t-num">{formatMoneyCompact(info.leaseWk)}/wk lease</span>
              </div>
            ))}
          </div>
        )}

        {/* Tab 3: Summary */}
        {tab === 'summary' && (
          <div className="rp-card">
            <div className="rp-row">
              <span className="t-caption">Total airframes</span>
              <span className="t-callout t-num">{fleet.length}</span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Active / Idle / Maint / Delivery</span>
              <span className="t-callout t-num">
                {fleet.filter((f) => f.status === 'active').length} /{' '}
                {fleet.filter((f) => f.status === 'idle').length} /{' '}
                {fleet.filter((f) => f.status === 'maintenance').length} /{' '}
                {fleet.filter((f) => f.status === 'delivery').length}
              </span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Fleet families</span>
              <span className="t-callout">{familyStats.families.join(', ') || 'None'}</span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Type-commonality surcharge</span>
              <span
                className="t-callout t-num"
                style={{
                  color: familyStats.surchargePct > 0 ? 'var(--warn-text)' : 'var(--profit-text)',
                }}
              >
                +{(familyStats.surchargePct * 100).toFixed(1)}%
              </span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Selected model highlight</span>
              <span className="t-caption">
                {selectedType
                  ? `${selectedType.model} routes lit on map`
                  : 'Select aircraft in List'}
              </span>
            </div>
          </div>
        )}

        {/* Tab 4: Retired Fleet Museum & Lifetime Logbook */}
        {tab === 'museum' && (
          <div className="flt-stack">
            {(player?.retiredFleet?.length ?? 0) === 0 ? (
              <div className="rp-card">
                <div className="t-callout">Airline Fleet Museum</div>
                <p className="t-caption" style={{ margin: '4px 0 0' }}>
                  Sold or P2F-converted aircraft are preserved here with their full lifetime flight
                  hours, passengers carried, and cumulative revenue.
                </p>
              </div>
            ) : (
              (player?.retiredFleet ?? []).map((rec) => (
                <div key={`${rec.id}-${rec.retiredWeek}`} className="rp-card">
                  <div className="rp-row">
                    <span className="t-callout" style={{ fontWeight: 600 }}>
                      {rec.model} <span className="t-mono">({rec.reg})</span>
                    </span>
                    <span className="t-micro">
                      {rec.disposition === 'converted_p2f' ? 'P2F Converted' : 'Sold'} · Wk{' '}
                      {rec.retiredWeek}
                    </span>
                  </div>
                  <div className="rp-row">
                    <span className="t-micro">
                      {rec.ageYears}y · {formatInt(rec.blockHours)} BH
                    </span>
                    <span className="t-micro t-num">
                      {formatInt(rec.lifetimePax)} pax ·{' '}
                      {formatMoneyCompact(rec.lifetimeRevenueUsd)} rev
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Inspector>
  );
}

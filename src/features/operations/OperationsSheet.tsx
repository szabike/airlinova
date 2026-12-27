import { CATERING, FLEET, TIME } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { computeCrewRequirements } from '@/sim/fleet';
import type { CateringLevelId, ServiceProfile } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { useMemo, useState } from 'react';

interface OperationsSheetProps {
  world: WorldDataset | null;
}

const OPS_TABS = [
  { value: 'labour' as const, label: 'Labour & Catering' },
  { value: 'service' as const, label: 'Product & Cargo' },
  { value: 'departures' as const, label: 'Departure Board' },
];

const SALARY_OPTIONS = [
  { value: '0.9' as const, label: '90% Lean' },
  { value: '1' as const, label: '100% Market' },
  { value: '1.1' as const, label: '110% Comp.' },
  { value: '1.2' as const, label: '120% Top' },
];

export function OperationsSheet({ world }: OperationsSheetProps) {
  const open = useGameStore((s) => s.operationsOpen);
  const setOpen = useGameStore((s) => s.setOperationsOpen);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const showToast = useMapStore((s) => s.showToast);

  const player = game?.airlines.find((a) => a.isPlayer);
  const [opsTab, setOpsTab] = useState<'labour' | 'service' | 'departures'>('labour');
  const [myFlightsOnly, setMyFlightsOnly] = useState(false);

  const departureRows = useMemo(() => {
    if (!game || !player || !world) return [];
    const hub = player.homeAirportId;
    const rows: {
      id: string;
      time: string;
      flightNo: string;
      destIata: string;
      destCity: string;
      airlineName: string;
      isPlayer: boolean;
      aircraftModel: string;
      gate: string;
      status: string;
      delayed: boolean;
    }[] = [];

    let slotIdx = 0;
    for (const airline of game.airlines) {
      if (airline.liquidated) continue;
      if (myFlightsOnly && !airline.isPlayer) continue;
      for (const r of airline.routes) {
        if (r.a !== hub && r.b !== hub) continue;
        const destIata = r.a === hub ? r.b : r.a;
        const destAp = world.airportsByIata.get(destIata);
        const ac = airline.fleet.find((f) => f.id === r.aircraftId);
        const acType = ac ? world.aircraft.find((t) => t.id === ac.typeId) : undefined;
        const dailyFlights = Math.max(1, Math.min(3, Math.round(r.freqPerWeek / 7)));
        for (let k = 0; k < dailyFlights; k++) {
          const totalMin = 340 + ((slotIdx * 37 + k * 215) % 1020);
          const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
          const mm = String((Math.floor(totalMin % 60) / 5) * 5).padStart(2, '0');
          const code = airline.name.slice(0, 2).toUpperCase();
          const delayed = (slotIdx + game.week) % 9 === 0 && airline.otp < 94;
          rows.push({
            id: `${airline.id}-${r.id}-${k}`,
            time: `${hh}:${mm}`,
            flightNo: `${code}${1020 + slotIdx * 11}`,
            destIata,
            destCity: destAp?.city ?? destIata,
            airlineName: airline.name,
            isPlayer: airline.isPlayer,
            aircraftModel: acType ? `${acType.manufacturer} ${acType.model}` : 'Jetliner',
            gate: `${airline.isPlayer ? 'A' : 'C'}${1 + (slotIdx % 24)}`,
            status: delayed ? `Delayed ${15 + ((slotIdx * 13) % 45)}m` : 'On Time',
            delayed,
          });
          slotIdx += 1;
        }
      }
    }
    return rows.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 28);
  }, [game, player, world, myFlightsOnly]);

  const req = useMemo(() => {
    if (!player || !world) return { pilots: 8, cabin: 5, ground: 12 };
    return computeCrewRequirements(player, {
      airportsByIata: world.airportsByIata,
      metrosById: world.metrosById,
      aircraftById: new Map(world.aircraft.map((a) => [a.id, a])),
      aircraftList: world.aircraft,
    });
  }, [player, world]);

  const hire = async (role: 'pilots' | 'cabin' | 'ground', count: number) => {
    const res = await applyOrder({ type: 'HIRE_CREW', role, count });
    if (!res.ok) {
      showToast(res.error ?? 'Could not hire crew.');
      return;
    }
    showToast(
      role === 'pilots'
        ? `${count} pilots entered ${TIME.pilotTrainingWeeks}-week type-rating training.`
        : `Hired ${count} ${role} staff.`,
    );
  };

  const setSalary = async (val: string) => {
    await applyOrder({ type: 'SET_CREW_SALARY', multiplier: Number(val) });
  };

  const salaryStr = String(
    player?.crew.salaryMultiplier === 0.9
      ? '0.9'
      : player?.crew.salaryMultiplier === 1.1
        ? '1.1'
        : player?.crew.salaryMultiplier === 1.2
          ? '1.2'
          : '1',
  ) as '0.9' | '1' | '1.1' | '1.2';

  const otp = player?.otpBreakdown;
  const trainingCount = player?.crew.pilotsInTraining.reduce((s, b) => s + b.count, 0) ?? 0;

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Crew, Training & On-Time Performance"
      subtitle={`Current OTP: ${player?.otp ?? 91}% · Weighted morale (Pilots 50% / Ground 30% / Cabin 20%)`}
      detent="large"
      cancelLabel="Close"
      doneLabel="Done"
    >
      {player && otp && (
        <div className="ov-stack">
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <SegmentedControl
              label="Operations view"
              options={OPS_TABS}
              value={opsTab}
              onChange={setOpsTab}
            />
          </div>

          {opsTab === 'departures' ? (
            <div className="content-card" style={{ padding: 14, overflowX: 'auto' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                  gap: 8,
                }}
              >
                <div>
                  <div className="t-headline">Departure Board - {player.homeAirportId}</div>
                  <div className="t-caption">Live daily departures from your primary base</div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={myFlightsOnly}
                  onClick={() => setMyFlightsOnly((v) => !v)}
                >
                  My flights only
                </Button>
              </div>
              {departureRows.length === 0 ? (
                <p className="t-caption" style={{ margin: 0 }}>
                  No scheduled flights departing {player.homeAirportId} yet.
                </p>
              ) : (
                <table className="ov-table">
                  <thead>
                    <tr>
                      <th className="t-caption">Time</th>
                      <th className="t-caption">Flight</th>
                      <th className="t-caption">Destination</th>
                      <th className="t-caption">Airline</th>
                      <th className="t-caption">Aircraft</th>
                      <th className="t-caption">Gate</th>
                      <th className="t-caption">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departureRows.map((row) => (
                      <tr key={row.id}>
                        <td className="t-mono">{row.time}</td>
                        <td className="t-mono">{row.flightNo}</td>
                        <td>
                          <strong>{row.destCity}</strong>{' '}
                          <span className="t-mono" style={{ color: 'var(--label-2)' }}>
                            {row.destIata}
                          </span>
                        </td>
                        <td style={{ fontWeight: row.isPlayer ? 700 : 400 }}>{row.airlineName}</td>
                        <td>{row.aircraftModel}</td>
                        <td className="t-mono">{row.gate}</td>
                        <td
                          style={{
                            color: row.delayed ? 'var(--warn-text)' : 'var(--profit-text)',
                            fontWeight: 600,
                          }}
                        >
                          {row.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: 16,
                }}
              >
                {/* Left: Crew Pools & 10-Week Pilot Training */}
                <div
                  className="content-card"
                  style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div className="t-headline">Crew Headcount &amp; Recruiting</div>
                    <Button
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={Boolean(player.autoHireCrew)}
                      onClick={() =>
                        void applyOrder({
                          type: 'SET_AUTO_HIRE_CREW',
                          enabled: !player.autoHireCrew,
                        })
                      }
                    >
                      Auto-staff: {player.autoHireCrew ? 'On' : 'Off'}
                    </Button>
                  </div>

                  {(
                    [
                      {
                        role: 'pilots' as const,
                        label: 'Pilots',
                        have: player.crew.pilots,
                        need: req.pilots,
                        morale: player.crew.morale.pilots,
                        note: `${TIME.pilotTrainingWeeks}-wk training · ${formatMoneyCompact(FLEET.pilotTrainingCostPerHireUsd)}/pilot`,
                      },
                      {
                        role: 'cabin' as const,
                        label: 'Cabin Crew',
                        have: player.crew.cabin,
                        need: req.cabin,
                        morale: player.crew.morale.cabin,
                        note: 'Immediate onboarding',
                      },
                      {
                        role: 'ground' as const,
                        label: 'Ground Operations',
                        have: player.crew.ground,
                        need: req.ground,
                        morale: player.crew.morale.ground,
                        note: 'Immediate onboarding',
                      },
                    ] as const
                  ).map((row) => {
                    const short = row.have < row.need;
                    return (
                      <div key={row.role} className="rp-card">
                        <div className="rp-row">
                          <div>
                            <div className="t-headline">{row.label}</div>
                            <div className="t-micro">{row.note}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div
                              className="t-headline t-num"
                              style={{ color: short ? 'var(--loss-text)' : 'var(--profit-text)' }}
                            >
                              {row.have} / {row.need} req
                            </div>
                            <div className="t-micro t-num">Morale {Math.round(row.morale)}%</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                          <Button
                            size="sm"
                            roleVariant="normal"
                            onClick={() => void hire(row.role, 4)}
                          >
                            Hire +4
                          </Button>
                          <Button
                            size="sm"
                            roleVariant="normal"
                            onClick={() => void hire(row.role, 10)}
                          >
                            Hire +10
                          </Button>
                        </div>
                      </div>
                    );
                  })}

                  {trainingCount > 0 && (
                    <div className="rp-card">
                      <div className="t-headline" style={{ marginBottom: 4 }}>
                        Pilot Training Pipeline ({trainingCount} in training)
                      </div>
                      {player.crew.pilotsInTraining.map((b, idx) => (
                        <div key={`${b.weeksLeft}-${idx}`} className="rp-row">
                          <span className="t-caption">{b.count} pilots</span>
                          <span className="t-callout t-num">
                            {b.weeksLeft} wk{b.weeksLeft === 1 ? '' : 's'} remaining
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Salary Policy & OTP Breakdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div
                    className="content-card"
                    style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div className="t-headline">Crew Compensation Policy</div>
                    <p className="t-caption" style={{ margin: 0 }}>
                      Higher salaries gradually lift crew morale and boost on-time performance
                      across your entire network.
                    </p>
                    <SegmentedControl
                      label="Crew salary tier"
                      options={SALARY_OPTIONS}
                      value={salaryStr}
                      onChange={(v) => void setSalary(v)}
                      fullWidth
                    />
                  </div>

                  <div className="content-card" style={{ padding: 16 }}>
                    <div className="t-headline" style={{ marginBottom: 8 }}>
                      On-Time Performance Breakdown ({otp.total}%)
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Operational baseline</span>
                      <span className="t-callout t-num">{otp.base}%</span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Weighted crew morale (50/30/20)</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color: otp.moraleEffect >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                        }}
                      >
                        {otp.moraleEffect >= 0
                          ? `+${otp.moraleEffect}`
                          : `−${Math.abs(otp.moraleEffect)}%`}
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">High fleet utilization (&gt;85 h/wk)</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color: otp.utilizationPenalty > 0 ? 'var(--loss-text)' : 'var(--label-2)',
                        }}
                      >
                        −{otp.utilizationPenalty}%
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Crew shortfall penalty</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color:
                            otp.crewShortfallPenalty > 0 ? 'var(--loss-text)' : 'var(--label-2)',
                        }}
                      >
                        −{otp.crewShortfallPenalty}%
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Overdue maintenance checks</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color: otp.maintenancePenalty > 0 ? 'var(--loss-text)' : 'var(--label-2)',
                        }}
                      >
                        −{otp.maintenancePenalty}%
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Self-handled stations bonus</span>
                      <span
                        className="t-callout t-num"
                        style={{
                          color: otp.selfHandledBonus > 0 ? 'var(--profit-text)' : 'var(--label-2)',
                        }}
                      >
                        +{otp.selfHandledBonus}%
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-headline">Net OTP (35% floor)</span>
                      <span className="t-headline t-num">{otp.total}%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Default Catering Service Plan (page 14) */}
              <div className="content-card" style={{ padding: 16 }}>
                <div className="t-headline" style={{ marginBottom: 4 }}>
                  Default Catering Service Plan
                </div>
                <p className="t-caption" style={{ margin: '0 0 10px' }}>
                  Controls inflight dining quality, ancillary sales, and per-passenger meal costs
                  across your network.
                </p>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                    gap: 8,
                  }}
                >
                  {CATERING.levels.map((lvl) => {
                    const active = (player.cateringLevel ?? 'partial') === lvl.id;
                    const netPerPax = lvl.ancillaryPerPaxUsd - lvl.costPerPaxUsd;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          void applyOrder({
                            type: 'SET_CATERING_LEVEL',
                            level: lvl.id as CateringLevelId,
                          })
                        }
                        style={{
                          padding: 10,
                          borderRadius: 'var(--radius-control)',
                          border: active
                            ? '1.5px solid var(--tint)'
                            : '0.5px solid var(--separator)',
                          background: active ? 'var(--tint-soft)' : 'var(--bg-elevated)',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <span className="t-callout" style={{ fontWeight: 600 }}>
                            {lvl.name}
                          </span>
                          <span
                            className="t-micro tabular"
                            style={{
                              fontWeight: 700,
                              color:
                                lvl.qualityDelta >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                            }}
                          >
                            {lvl.qualityDelta >= 0 ? `+${lvl.qualityDelta}` : lvl.qualityDelta} qual
                          </span>
                        </div>
                        <span className="t-micro" style={{ color: 'var(--label-2)' }}>
                          {lvl.description}
                        </span>
                        <span className="t-micro tabular" style={{ marginTop: 2 }}>
                          Net {netPerPax >= 0 ? '+' : '−'}${Math.abs(netPerPax).toFixed(2)}/pax
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {opsTab === 'service' && (
            <>
              {/* In-Flight Product & ULCC Ancillary Designer */}
              <div className="content-card" style={{ padding: 14 }}>
                <div className="t-headline" style={{ marginBottom: 4 }}>
                  In-Flight Product &amp; Ancillary Fees
                </div>
                <p className="t-caption" style={{ margin: '0 0 12px' }}>
                  Tune Wi-Fi, IFE, seat pitch, and checked-bag fees to run a five-star full-service
                  carrier or a high-ancillary ULCC.
                </p>
                {(() => {
                  const sp: ServiceProfile = player.serviceProfile ?? {
                    wifiTier: 'paid',
                    ifeTier: 'byod',
                    baggageFeeUsd: 0,
                    seatPitchInches: 31,
                  };
                  const updateSp = (patch: Partial<ServiceProfile>) =>
                    void applyOrder({ type: 'SET_SERVICE_PROFILE', profile: { ...sp, ...patch } });
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="rp-row" style={{ alignItems: 'center' }}>
                        <span className="t-callout">Onboard Wi-Fi</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {(['none', 'paid', 'free'] as const).map((tier) => (
                            <Button
                              key={tier}
                              size="sm"
                              roleVariant="normal"
                              aria-pressed={sp.wifiTier === tier}
                              onClick={() => updateSp({ wifiTier: tier })}
                            >
                              {tier === 'none' ? 'None' : tier === 'paid' ? 'Paid' : 'Free Wi-Fi'}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <div className="rp-row" style={{ alignItems: 'center' }}>
                        <span className="t-callout">Entertainment (IFE)</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {(['none', 'byod', 'seatback'] as const).map((tier) => (
                            <Button
                              key={tier}
                              size="sm"
                              roleVariant="normal"
                              aria-pressed={sp.ifeTier === tier}
                              onClick={() => updateSp({ ifeTier: tier })}
                            >
                              {tier === 'none'
                                ? 'None'
                                : tier === 'byod'
                                  ? 'BYOD Stream'
                                  : 'Seatback 4K'}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <div className="rp-row" style={{ alignItems: 'center' }}>
                        <span className="t-callout">Economy Seat Pitch</span>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {([29, 31, 33] as const).map((pitch) => (
                            <Button
                              key={pitch}
                              size="sm"
                              roleVariant="normal"
                              aria-pressed={sp.seatPitchInches === pitch}
                              onClick={() => updateSp({ seatPitchInches: pitch })}
                            >
                              {pitch}&quot; {pitch === 29 ? '(ULCC)' : pitch === 33 ? '(Spacious)' : ''}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <div className="rp-row" style={{ alignItems: 'center' }}>
                        <div>
                          <div className="t-callout">Checked Baggage Fee (ULCC Ancillary)</div>
                          <div className="t-micro">
                            ${sp.baggageFeeUsd}/bag · adds ancillary revenue on every flight
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          {[0, 25, 40, 55].map((fee) => (
                            <Button
                              key={fee}
                              size="sm"
                              roleVariant="normal"
                              aria-pressed={sp.baggageFeeUsd === fee}
                              onClick={() => updateSp({ baggageFeeUsd: fee })}
                            >
                              {fee === 0 ? 'Free' : `$${fee}`}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Recurring Freighter Cargo Tenders */}
              <div className="content-card" style={{ padding: 14 }}>
                <div className="t-headline" style={{ marginBottom: 4 }}>
                  Freighter Cargo Tenders ({(game?.availableCargoContracts ?? []).length} open)
                </div>
                <p className="t-caption" style={{ margin: '0 0 10px' }}>
                  Accept recurring airfreight contracts and assign a freighter to the listed
                  corridor to collect weekly bonus payouts.
                </p>
                {(player.cargoContracts ?? []).length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                    {(player.cargoContracts ?? []).map((cc) => (
                      <div key={cc.id} className="rp-card" style={{ padding: '8px 10px' }}>
                        <div className="rp-row">
                          <span className="t-callout" style={{ fontWeight: 600 }}>
                            {cc.shipper} ({cc.origin} ↔ {cc.destination})
                          </span>
                          <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
                            +{formatMoneyCompact(cc.weeklyBonusUsd)}/wk · {cc.weeksLeft}w left
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(game?.availableCargoContracts ?? []).map((cc) => (
                    <div key={cc.id} className="rp-row" style={{ alignItems: 'center', padding: '6px 0', borderBottom: '0.5px solid var(--separator)' }}>
                      <div>
                        <div className="t-callout">
                          {cc.shipper} · {cc.origin} ↔ {cc.destination}
                        </div>
                        <div className="t-micro">
                          {cc.cargoClass.toUpperCase()} · {cc.weeklyTonnesRequired}t/wk · +
                          {formatMoneyCompact(cc.weeklyBonusUsd)}/wk ({cc.weeksLeft}w)
                        </div>
                      </div>
                      <Button
                        size="sm"
                        roleVariant="primary"
                        onClick={async () => {
                          const res = await applyOrder({
                            type: 'ACCEPT_CARGO_CONTRACT',
                            contractId: cc.id,
                          });
                          if (res.ok) showToast(`Accepted cargo tender from ${cc.shipper}!`);
                          else if (res.error) showToast(res.error);
                        }}
                      >
                        Accept
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

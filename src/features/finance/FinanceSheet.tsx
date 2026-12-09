import { FINANCE, FUEL } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import { formatGameWeek } from '@/sim/engine';
import { getActiveHedgeCoverage, getEfficiencyFuelMultiplier } from '@/sim/finance';
import type {
  AirportFinancialRow,
  BalanceSheet,
  FleetUnitEconomics,
  LoanEligibility,
  TwelveWeekForecast,
} from '@/sim/types';
import { getSimWorker } from '@/sim/workerClient';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import { SparklineChart } from '@/ui/charts/SparklineChart';
import { formatInt, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { AlertTriangle, Check, CheckCircle2, Flame, Landmark } from 'lucide-react';
import { useEffect, useState } from 'react';

interface FinanceSheetProps {
  world: WorldDataset | null;
}

type FinanceTab = 'statements' | 'forecast' | 'unit_econ' | 'balance' | 'loans' | 'fuel';

type StatementSubView = 'history' | 'by_route' | 'by_airport';

const FINANCE_TABS = [
  { value: 'statements' as const, label: 'Statements' },
  { value: 'forecast' as const, label: 'Forecast' },
  { value: 'unit_econ' as const, label: 'Unit Econ' },
  { value: 'balance' as const, label: 'Balance Sheet' },
  { value: 'loans' as const, label: 'Loans' },
  { value: 'fuel' as const, label: 'Fuel & Hedging' },
];

const STATEMENT_SUBVIEWS = [
  { value: 'history' as const, label: 'Trends & History' },
  { value: 'by_route' as const, label: 'By Route' },
  { value: 'by_airport' as const, label: 'By Airport' },
];

const LOAN_TERMS = [
  { value: '26' as const, label: '26w' },
  { value: '52' as const, label: '1y' },
  { value: '104' as const, label: '2y' },
  { value: '156' as const, label: '3y' },
  { value: '260' as const, label: '5y' },
];

const HEDGE_TERMS = [
  { value: '8' as const, label: '8w (+1.5%)' },
  { value: '13' as const, label: '13w (+2.5%)' },
  { value: '26' as const, label: '26w (+4%)' },
  { value: '52' as const, label: '52w (+6%)' },
];

const HEDGE_COV = [
  { value: '0.25' as const, label: '25%' },
  { value: '0.5' as const, label: '50%' },
  { value: '0.75' as const, label: '75%' },
];

export function FinanceSheet({ world }: FinanceSheetProps) {
  const open = useGameStore((s) => s.financeOpen);
  const setOpen = useGameStore((s) => s.setFinanceOpen);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const showToast = useMapStore((s) => s.showToast);

  const [tab, setTab] = useState<FinanceTab>('statements');
  const [stmtSub, setStmtSub] = useState<StatementSubView>('history');
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheet | null>(null);
  const [byAirport, setByAirport] = useState<AirportFinancialRow[]>([]);
  const [forecast, setForecast] = useState<TwelveWeekForecast | null>(null);
  const [unitEcon, setUnitEcon] = useState<FleetUnitEconomics | null>(null);
  const [loanAmount, setLoanAmount] = useState<number>(FINANCE.baseLoanFacilitiesUsd[0]);
  const [loanTerm, setLoanTerm] = useState<'26' | '52' | '104' | '156' | '260'>('104');
  const [collateralId, setCollateralId] = useState<string>('');
  const [loanElig, setLoanElig] = useState<LoanEligibility | null>(null);

  const [hedgeTerm, setHedgeTerm] = useState<'8' | '13' | '26' | '52'>('26');
  const [hedgeCov, setHedgeCov] = useState<'0.25' | '0.5' | '0.75'>('0.5');

  const player = game?.airlines.find((a) => a.isPlayer);
  const ownedUnpledged = (player?.fleet ?? []).filter(
    (f) =>
      f.ownership === 'owned' &&
      !(player?.loans ?? []).some((l) => l.collateralAircraftId === f.id),
  );

  useEffect(() => {
    if (!open || !game) return;
    let cancelled = false;
    const worker = getSimWorker();
    Promise.all([
      worker.getBalanceSheet(game),
      worker.getByAirportFinancials(game),
      worker.get12WeekForecast(game),
      worker.getUnitEconomics(game),
    ]).then(([bs, aps, fc, ue]) => {
      if (!cancelled) {
        setBalanceSheet(bs);
        setByAirport(aps);
        setForecast(fc);
        setUnitEcon(ue);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [open, game]);

  useEffect(() => {
    if (!open || !game || tab !== 'loans') return;
    let cancelled = false;
    getSimWorker()
      .checkLoan(game, loanAmount, Number(loanTerm), collateralId || undefined)
      .then((res) => {
        if (!cancelled) setLoanElig(res);
      });
    return () => {
      cancelled = true;
    };
  }, [open, game, tab, loanAmount, loanTerm, collateralId]);

  const runOrder = async (order: Parameters<typeof applyOrder>[0], okMsg: string) => {
    const res = await applyOrder(order);
    if (!res.ok) {
      showToast(res.error ?? 'Transaction rejected.');
      return;
    }
    showToast(okMsg);
  };

  const activeCoverage = getActiveHedgeCoverage(player?.fuelHedges ?? []);
  const effMult = getEfficiencyFuelMultiplier(player?.efficiencyPrograms ?? []);

  // Credit rating derived from D/E & missed payments
  const creditGrade = (() => {
    if (!player || !balanceSheet) return { grade: 'A', label: 'Excellent' };
    if (player.missedLoanPayments >= 2 || balanceSheet.debtToEquity > 3) {
      return { grade: 'D', label: 'Distressed' };
    }
    if (player.missedLoanPayments === 1 || balanceSheet.debtToEquity > 2) {
      return { grade: 'C', label: 'Fair' };
    }
    if (balanceSheet.debtToEquity > 1) return { grade: 'B', label: 'Good' };
    return { grade: 'A', label: 'Excellent' };
  })();

  // Fuel cost analytics (pages 3-4)
  const weeklyFuelCost =
    game?.lastReport?.costMix.fuel ??
    player?.routes.reduce((s, r) => s + r.stats.costs.fuel, 0) ??
    0;
  const fuelIdx = game?.fuel.index ?? 1;
  const fuelAtNormal = fuelIdx > 0 ? Math.round(weeklyFuelCost / fuelIdx) : 0;
  const fuelVsNormalDelta = fuelAtNormal - weeklyFuelCost; // positive = saving
  const perTenthIndexImpact = Math.round(fuelAtNormal * 0.1 * (1 - activeCoverage));

  const selectedTermNum = Number(hedgeTerm) as 8 | 13 | 26 | 52;
  const selectedCovNum = Number(hedgeCov) as 0.25 | 0.5 | 0.75;
  const hedgePremium = FUEL.hedgePremiumByTerm[selectedTermNum];
  const lockedIndex = Number((fuelIdx * (1 + hedgePremium)).toFixed(3));
  const lockedPriceL = Number(
    ((game?.fuel.pricePerLiterUsd ?? 1.45) * (1 + hedgePremium)).toFixed(2),
  );
  const fuelCoveredWk = Math.round(weeklyFuelCost * selectedCovNum);
  const weeklyPremiumCost = Math.round(fuelCoveredWk * hedgePremium);

  const fuelMarkerPct = Math.max(
    0,
    Math.min(100, ((fuelIdx - FUEL.minIndex) / (FUEL.maxIndex - FUEL.minIndex)) * 100),
  );
  const normalMarkerPct = ((1.0 - FUEL.minIndex) / (FUEL.maxIndex - FUEL.minIndex)) * 100;

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Finance & Treasury"
      subtitle={`Cash ${formatMoneyCompact(player?.cash ?? 0)} · Debt ${formatMoneyCompact(player?.debt ?? 0)} · Tax 20%`}
      detent="large"
      cancelLabel="Close"
      doneLabel="Done"
    >
      <div className="ov-stack">
        <SegmentedControl<FinanceTab>
          label="Finance section"
          options={FINANCE_TABS}
          value={tab}
          onChange={setTab}
          fullWidth
        />

        {/* Tab 1: Statements, By Route & By Airport */}
        {tab === 'statements' && game && player && (
          <div className="ov-stack">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <SegmentedControl<StatementSubView>
                label="Statements view"
                options={STATEMENT_SUBVIEWS}
                value={stmtSub}
                onChange={setStmtSub}
              />
              <span className="t-caption tabular">
                {player.routes.length} active route{player.routes.length === 1 ? '' : 's'} ·{' '}
                {game.history.length} wks tracked
              </span>
            </div>

            {stmtSub === 'history' && (
              <>
                <div className="content-card" style={{ padding: 16 }}>
                  <div className="t-headline" style={{ marginBottom: 6 }}>
                    Cash Balance History ({game.history.length} wks)
                  </div>
                  <SparklineChart
                    values={game.history.map((h) => h.cash)}
                    label="Weekly cash balance trend"
                    color="var(--tint)"
                    height={68}
                    showZeroLine
                  />
                </div>

                <div className="content-card" style={{ padding: 16, overflowX: 'auto' }}>
                  <div className="t-headline" style={{ marginBottom: 8 }}>
                    Weekly Financial Statements
                  </div>
                  <table className="ov-table">
                    <thead>
                      <tr>
                        <th className="t-caption">Week</th>
                        <th className="t-caption">Revenue</th>
                        <th className="t-caption">Operating Profit</th>
                        <th className="t-caption">Net Profit</th>
                        <th className="t-caption">Cash</th>
                        <th className="t-caption">Fuel</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...game.history]
                        .reverse()
                        .slice(0, 14)
                        .map((row) => (
                          <tr key={row.week}>
                            <td>
                              {formatGameWeek(
                                row.week,
                                game.era === 'historical' ? game.startYear : undefined,
                              )}
                            </td>
                            <td>{formatMoneyCompact(row.revenue)}</td>
                            <td>{formatMoneyCompact(row.operatingProfit, true)}</td>
                            <td
                              style={{
                                color:
                                  row.netProfit >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                              }}
                            >
                              {formatMoneyCompact(row.netProfit, true)}
                            </td>
                            <td>{formatMoneyCompact(row.cash)}</td>
                            <td>{row.fuelIndex.toFixed(2)}×</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {stmtSub === 'by_route' && (
              <div className="content-card" style={{ padding: 16, overflowX: 'auto' }}>
                <div className="t-headline" style={{ marginBottom: 8 }}>
                  Route Breakdown ({player.routes.length} routes)
                </div>
                {player.routes.length === 0 ? (
                  <p className="t-caption" style={{ margin: 0 }}>
                    No active routes yet. Launch a route to view per-route revenue and contribution
                    margins.
                  </p>
                ) : (
                  <table className="ov-table">
                    <thead>
                      <tr>
                        <th className="t-caption">Route</th>
                        <th className="t-caption">Pax/wk</th>
                        <th className="t-caption">Load</th>
                        <th className="t-caption">Revenue</th>
                        <th className="t-caption">Direct Cost</th>
                        <th className="t-caption">Contribution</th>
                        <th className="t-caption">Margin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...player.routes]
                        .sort((a, b) => b.stats.contribution - a.stats.contribution)
                        .map((r) => {
                          const margin =
                            r.stats.revenue > 0
                              ? Math.round((r.stats.contribution / r.stats.revenue) * 100)
                              : 0;
                          return (
                            <tr key={r.id}>
                              <td>
                                <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                                  {r.a} → {r.b}
                                </span>{' '}
                                <span className="t-micro">({r.freqPerWeek}×/wk)</span>
                              </td>
                              <td>{formatInt(r.stats.pax)}</td>
                              <td>{(r.stats.loadFactor * 100).toFixed(1)}%</td>
                              <td>{formatMoneyCompact(r.stats.revenue)}</td>
                              <td style={{ color: 'var(--loss-text)' }}>
                                {formatMoneyCompact(-r.stats.variableCosts)}
                              </td>
                              <td
                                style={{
                                  color:
                                    r.stats.contribution >= 0
                                      ? 'var(--profit-text)'
                                      : 'var(--loss-text)',
                                }}
                              >
                                {formatMoneyCompact(r.stats.contribution, true)}
                              </td>
                              <td>{margin}%</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {stmtSub === 'by_airport' && (
              <div className="content-card" style={{ padding: 16, overflowX: 'auto' }}>
                <div className="t-headline" style={{ marginBottom: 8 }}>
                  Weekly Profitability by Airport
                </div>
                <table className="ov-table">
                  <thead>
                    <tr>
                      <th className="t-caption">Airport</th>
                      <th className="t-caption">Gates</th>
                      <th className="t-caption">Slots Used</th>
                      <th className="t-caption">Alloc. Rev</th>
                      <th className="t-caption">Gates &amp; Station</th>
                      <th className="t-caption">Net Contrib.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byAirport.map((row) => (
                      <tr key={row.iata}>
                        <td>
                          <span
                            className="t-mono"
                            style={{ marginRight: 6, color: 'var(--tint-text)' }}
                          >
                            {row.iata}
                          </span>
                          {row.city}
                        </td>
                        <td>{row.gates}</td>
                        <td>{row.slotsUsed}</td>
                        <td>{formatMoneyCompact(row.allocatedRevenueUsd)}</td>
                        <td style={{ color: 'var(--loss-text)' }}>
                          {formatMoneyCompact(-row.gateAndStationCostUsd)}
                        </td>
                        <td
                          style={{
                            color:
                              row.netContributionUsd >= 0
                                ? 'var(--profit-text)'
                                : 'var(--loss-text)',
                          }}
                        >
                          {formatMoneyCompact(row.netContributionUsd, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: 12-Week Cash Forecast */}
        {tab === 'forecast' && forecast && (
          <div className="ov-stack">
            <div
              className="content-card"
              style={{
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: forecast.staysPositive ? 'var(--profit-soft)' : 'var(--loss-soft)',
                borderColor: forecast.staysPositive ? 'var(--profit)' : 'var(--loss)',
              }}
            >
              {forecast.staysPositive ? (
                <CheckCircle2
                  size={16}
                  style={{ color: 'var(--profit-text)' }}
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle size={16} style={{ color: 'var(--loss-text)' }} aria-hidden="true" />
              )}
              <span
                className="t-callout"
                style={{
                  fontWeight: 600,
                  color: forecast.staysPositive ? 'var(--profit-text)' : 'var(--loss-text)',
                }}
              >
                {forecast.staysPositive
                  ? 'Cash stays positive across all 12 forecast weeks.'
                  : `Warning: projected cash turns negative in Week +${forecast.firstNegativeOffsetWeek}. Arrange financing or cut costs.`}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 10,
              }}
            >
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Cash Now</div>
                <div className="t-title-2 tabular">{formatMoneyCompact(forecast.cashNowUsd)}</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Projected Week +12</div>
                <div
                  className="t-title-2 tabular"
                  style={{
                    color:
                      forecast.projectedWeek12CashUsd >= 0
                        ? 'var(--profit-text)'
                        : 'var(--loss-text)',
                  }}
                >
                  {formatMoneyCompact(forecast.projectedWeek12CashUsd)}
                </div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Peak Revenue</div>
                <div className="t-title-2 tabular">
                  {forecast.peakMonth} {formatMoneyCompact(forecast.peakRevenueUsd)}
                </div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Trough Revenue</div>
                <div className="t-title-2 tabular">
                  {forecast.troughMonth} {formatMoneyCompact(forecast.troughRevenueUsd)}
                </div>
              </div>
            </div>

            <div className="content-card" style={{ padding: 14 }}>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Projected Cash Balance — Next 12 Weeks
              </div>
              <SparklineChart
                values={[forecast.cashNowUsd, ...forecast.rows.map((r) => r.endingCashUsd)]}
                label="12-week projected cash balance"
                color={forecast.staysPositive ? 'var(--profit)' : 'var(--loss)'}
                height={64}
                showZeroLine
              />
            </div>

            <div className="content-card" style={{ padding: 14, overflowX: 'auto' }}>
              <table className="ov-table">
                <thead>
                  <tr>
                    <th className="t-caption">Week</th>
                    <th className="t-caption">Month</th>
                    <th className="t-caption">Seasonality</th>
                    <th className="t-caption">Revenue</th>
                    <th className="t-caption">Op Costs</th>
                    <th className="t-caption">Aircraft</th>
                    <th className="t-caption">Tax</th>
                    <th className="t-caption">Net</th>
                    <th className="t-caption">Cash</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.rows.map((r) => (
                    <tr key={r.offsetWeek}>
                      <td>+{r.offsetWeek}</td>
                      <td>{r.monthLabel}</td>
                      <td
                        style={{
                          color:
                            r.seasonalityDeltaPct >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                        }}
                      >
                        {r.seasonalityDeltaPct >= 0 ? '+' : ''}
                        {r.seasonalityDeltaPct}%
                      </td>
                      <td>{formatMoneyCompact(r.revenueUsd)}</td>
                      <td style={{ color: 'var(--loss-text)' }}>
                        {formatMoneyCompact(-r.opCostsUsd)}
                      </td>
                      <td
                        style={{
                          color:
                            r.aircraftInstallmentsUsd > 0 ? 'var(--warn-text)' : 'var(--label-3)',
                        }}
                      >
                        {r.aircraftInstallmentsUsd > 0
                          ? formatMoneyCompact(-r.aircraftInstallmentsUsd)
                          : '—'}
                      </td>
                      <td>{r.taxUsd > 0 ? formatMoneyCompact(-r.taxUsd) : '—'}</td>
                      <td
                        style={{
                          color: r.netCashDeltaUsd >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                        }}
                      >
                        {formatMoneyCompact(r.netCashDeltaUsd, true)}
                      </td>
                      <td>{formatMoneyCompact(r.endingCashUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Unit Economics (RASK / CASK / Spread / BEP / Grade) */}
        {tab === 'unit_econ' && unitEcon && (
          <div className="ov-stack">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                gap: 10,
              }}
            >
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Fleet RASK</div>
                <div className="t-title-2 tabular">${unitEcon.fleetRaskUsd.toFixed(3)}</div>
                <div className="t-micro">per seat-km</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Fleet CASK</div>
                <div className="t-title-2 tabular" style={{ color: 'var(--loss-text)' }}>
                  ${unitEcon.fleetCaskUsd.toFixed(3)}
                </div>
                <div className="t-micro">all-in seat-km</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">RASK − CASK</div>
                <div
                  className="t-title-2 tabular"
                  style={{
                    color: unitEcon.spreadUsd >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                  }}
                >
                  {unitEcon.spreadUsd >= 0 ? '+' : '−'}${Math.abs(unitEcon.spreadUsd).toFixed(3)}
                </div>
                <div className="t-micro">unit margin</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Yield</div>
                <div className="t-title-2 tabular">${unitEcon.yieldPerPkmUsd.toFixed(3)}</div>
                <div className="t-micro">per pax-km</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">System Load</div>
                <div className="t-title-2 tabular">{unitEcon.systemLoadPct.toFixed(1)}%</div>
                <div className="t-micro">seats filled</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Operating Ratio</div>
                <div className="t-title-2 tabular">{unitEcon.operatingRatioPct.toFixed(1)}%</div>
                <div className="t-micro">cost ÷ revenue</div>
              </div>
            </div>

            <div className="content-card" style={{ padding: 14, overflowX: 'auto' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 8,
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                <span className="t-headline">Route Unit Economics</span>
                <span className="t-micro">
                  Grade: A ≥ +$0.020 · B ≥ +$0.010 · C ≥ $0 · D = loss
                </span>
              </div>
              {unitEcon.routes.length === 0 ? (
                <p className="t-caption" style={{ margin: 0 }}>
                  Launch routes to measure per-corridor ASK, RASK, CASK, and break-even load factor.
                </p>
              ) : (
                <table className="ov-table">
                  <thead>
                    <tr>
                      <th className="t-caption">Route</th>
                      <th className="t-caption">ASK/wk</th>
                      <th className="t-caption">RASK</th>
                      <th className="t-caption">CASK</th>
                      <th className="t-caption">Spread</th>
                      <th className="t-caption">Load %</th>
                      <th className="t-caption">BEP</th>
                      <th className="t-caption">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unitEcon.routes.map((r) => (
                      <tr key={r.routeId}>
                        <td>
                          <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                            {r.pairLabel}
                          </span>
                          <div className="t-micro">
                            {r.aircraftModel} · {r.freqPerWeek}×/wk
                          </div>
                        </td>
                        <td>
                          {r.askPerWeek >= 1_000_000
                            ? `${(r.askPerWeek / 1_000_000).toFixed(1)}M`
                            : `${Math.round(r.askPerWeek / 1_000)}K`}
                        </td>
                        <td>${r.raskUsd.toFixed(3)}</td>
                        <td style={{ color: 'var(--loss-text)' }}>${r.caskUsd.toFixed(3)}</td>
                        <td
                          style={{
                            color: r.spreadUsd >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                          }}
                        >
                          {r.spreadUsd >= 0 ? '+' : '−'}${Math.abs(r.spreadUsd).toFixed(3)}
                        </td>
                        <td>{(r.loadFactor * 100).toFixed(1)}%</td>
                        <td>{(r.bepLoadFactor * 100).toFixed(1)}%</td>
                        <td>
                          <span
                            className="t-mono"
                            style={{
                              padding: '2px 7px',
                              borderRadius: 6,
                              fontWeight: 700,
                              background:
                                r.grade === 'A' || r.grade === 'B'
                                  ? 'var(--profit-soft)'
                                  : r.grade === 'C'
                                    ? 'var(--warn-soft)'
                                    : 'var(--loss-soft)',
                              color:
                                r.grade === 'A' || r.grade === 'B'
                                  ? 'var(--profit-text)'
                                  : r.grade === 'C'
                                    ? 'var(--warn-text)'
                                    : 'var(--loss-text)',
                            }}
                          >
                            {r.grade}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Balance Sheet */}
        {tab === 'balance' && balanceSheet && (
          <div className="ov-stack">
            <div className="ov-grid-2">
              <div className="content-card" style={{ padding: 16 }}>
                <div className="t-headline" style={{ marginBottom: 8 }}>
                  Assets
                </div>
                <div className="rp-row">
                  <span className="t-caption">Cash &amp; Equivalents</span>
                  <span className="t-callout t-num">{formatMoneyExact(balanceSheet.cashUsd)}</span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Owned Aircraft (Book Value)</span>
                  <span className="t-callout t-num">
                    {formatMoneyExact(balanceSheet.ownedAircraftBookUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Aircraft Lease Deposits</span>
                  <span className="t-callout t-num">
                    {formatMoneyExact(balanceSheet.leaseDepositsUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Airport Gate Deposits</span>
                  <span className="t-callout t-num">
                    {formatMoneyExact(balanceSheet.gateDepositsUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-headline">Total Assets</span>
                  <span className="t-headline t-num">
                    {formatMoneyExact(balanceSheet.totalAssetsUsd)}
                  </span>
                </div>
              </div>

              <div className="content-card" style={{ padding: 16 }}>
                <div className="t-headline" style={{ marginBottom: 8 }}>
                  Liabilities, Equity &amp; Valuation
                </div>
                <div className="rp-row">
                  <span className="t-caption">Outstanding Loans</span>
                  <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                    {formatMoneyExact(balanceSheet.totalDebtUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Book Equity (Assets − Debt)</span>
                  <span className="t-headline t-num">
                    {formatMoneyExact(balanceSheet.bookEquityUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Debt-to-Equity Ratio (4.0× max)</span>
                  <span className="t-callout t-num">{balanceSheet.debtToEquity.toFixed(2)}×</span>
                </div>
                <div className="rp-row">
                  <span className="t-caption">Remaining Lease Commitments</span>
                  <span className="t-caption t-num">
                    {formatMoneyCompact(balanceSheet.remainingLeaseCommitmentsUsd)}
                  </span>
                </div>
                <div className="rp-row">
                  <span className="t-headline">Estimated Market Cap</span>
                  <span className="t-headline t-num" style={{ color: 'var(--tint-text)' }}>
                    {formatMoneyCompact(balanceSheet.marketCapUsd)}
                  </span>
                </div>
              </div>
            </div>

            <div
              className="content-card"
              style={{
                padding: '9px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--profit-soft)',
              }}
            >
              <CheckCircle2 size={15} style={{ color: 'var(--profit-text)' }} aria-hidden="true" />
              <span className="t-caption" style={{ color: 'var(--profit-text)', fontWeight: 600 }}>
                Balance sheet balances · Assets ({formatMoneyExact(balanceSheet.totalAssetsUsd)}) =
                Liabilities ({formatMoneyExact(balanceSheet.totalDebtUsd)}) + Equity (
                {formatMoneyExact(balanceSheet.bookEquityUsd)})
              </span>
            </div>
          </div>
        )}

        {/* Tab 5: Loans & Aircraft Finance */}
        {tab === 'loans' && player && (
          <div className="ov-stack">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 10,
              }}
            >
              <div
                className="content-card"
                style={{ padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}
              >
                <span
                  className="t-title-2 t-mono"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background:
                      creditGrade.grade === 'A'
                        ? 'var(--profit-soft)'
                        : creditGrade.grade === 'D'
                          ? 'var(--loss-soft)'
                          : 'var(--warn-soft)',
                    color:
                      creditGrade.grade === 'A'
                        ? 'var(--profit-text)'
                        : creditGrade.grade === 'D'
                          ? 'var(--loss-text)'
                          : 'var(--warn-text)',
                  }}
                >
                  {creditGrade.grade}
                </span>
                <div>
                  <div className="t-caption">Credit Rating</div>
                  <div className="t-headline">{creditGrade.label}</div>
                </div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Active Loans</div>
                <div className="t-title-2 tabular">{player.loans.length}</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Total Debt</div>
                <div className="t-title-2 tabular">{formatMoneyCompact(player.debt)}</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Weekly Repayments</div>
                <div className="t-title-2 tabular">
                  {formatMoneyCompact(player.loans.reduce((s, l) => s + l.weeklyPaymentUsd, 0))}/wk
                </div>
              </div>
            </div>

            <div className="ov-grid-2">
              <div
                className="content-card"
                style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div className="t-headline">Draw New Facility</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FINANCE.baseLoanFacilitiesUsd.map((amt) => (
                    <Button
                      key={amt}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={loanAmount === amt}
                      onClick={() => setLoanAmount(amt)}
                    >
                      {formatMoneyCompact(amt)}
                    </Button>
                  ))}
                </div>

                <div>
                  <div className="t-caption" style={{ marginBottom: 4 }}>
                    Repayment Term
                  </div>
                  <SegmentedControl
                    label="Loan repayment term"
                    options={LOAN_TERMS}
                    value={loanTerm}
                    onChange={setLoanTerm}
                    fullWidth
                  />
                </div>

                {ownedUnpledged.length > 0 && (
                  <div>
                    <div className="t-caption" style={{ marginBottom: 4 }}>
                      Aircraft Finance Collateral (−1.5% APR)
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        roleVariant="normal"
                        aria-pressed={collateralId === ''}
                        onClick={() => setCollateralId('')}
                      >
                        Unsecured
                      </Button>
                      {ownedUnpledged.slice(0, 4).map((ac) => (
                        <Button
                          key={ac.id}
                          size="sm"
                          roleVariant="normal"
                          aria-pressed={collateralId === ac.id}
                          onClick={() => setCollateralId(ac.id)}
                        >
                          Pledge {ac.reg}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {loanElig && (
                  <div className="rp-card">
                    <div className="rp-row">
                      <span className="t-caption">Interest Rate (APR)</span>
                      <span className="t-callout t-num">{(loanElig.apr * 100).toFixed(2)}%</span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Weekly Payment</span>
                      <span className="t-callout t-num">
                        {formatMoneyExact(loanElig.weeklyPaymentUsd)}/wk
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Max Repayment (50% 4w CF)</span>
                      <span className="t-caption t-num">
                        {formatMoneyCompact(loanElig.maxWeeklyRepaymentUsd)}/wk
                      </span>
                    </div>
                    {!loanElig.eligible && loanElig.reason && (
                      <div className="rp-error-banner" role="alert">
                        {loanElig.reason}
                      </div>
                    )}
                  </div>
                )}

                <Button
                  roleVariant="primary"
                  disabled={!loanElig?.eligible}
                  leadingIcon={<Landmark size={14} strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() =>
                    void runOrder(
                      {
                        type: 'TAKE_LOAN',
                        principalUsd: loanAmount,
                        termWeeks: Number(loanTerm),
                        collateralAircraftId: collateralId || undefined,
                      },
                      `Drew ${formatMoneyCompact(loanAmount)} loan facility.`,
                    )
                  }
                >
                  Draw {formatMoneyCompact(loanAmount)} Loan
                </Button>
              </div>

              <div
                className="content-card"
                style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div className="t-headline">
                  Active Loans ({player.loans.length}) · Missed: {player.missedLoanPayments}/3
                </div>
                {player.loans.length === 0 ? (
                  <p className="t-caption" style={{ margin: 0 }}>
                    Debt-free — your balance sheet carries zero loan obligations. Missing 3
                    scheduled payments triggers bankruptcy.
                  </p>
                ) : (
                  player.loans.map((l) => (
                    <div key={l.id} className="rp-card">
                      <div className="rp-row">
                        <span className="t-headline">{l.label}</span>
                        <span className="t-callout t-num">{formatMoneyCompact(l.balanceUsd)}</span>
                      </div>
                      <div className="rp-row">
                        <span className="t-micro t-num">
                          {(l.apr * 100).toFixed(2)}% APR · {formatMoneyCompact(l.weeklyPaymentUsd)}
                          /wk · {l.weeksLeft}w left
                        </span>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runOrder(
                              { type: 'PAYOFF_LOAN', loanId: l.id },
                              `Paid off ${l.label}.`,
                            )
                          }
                        >
                          Pay off
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 6: Fuel, Hedging & 7 Efficiency Programmes */}
        {tab === 'fuel' && game && player && (
          <div className="ov-stack">
            {/* 4-card Fuel Cost KPI Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 10,
              }}
            >
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">What Fuel Is Costing You</div>
                <div className="t-title-2 tabular">{formatMoneyCompact(weeklyFuelCost)}/wk</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">At Normal Prices (1.0×)</div>
                <div className="t-title-2 tabular">{formatMoneyCompact(fuelAtNormal)}/wk</div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">
                  {fuelVsNormalDelta >= 0 ? 'Cheap Fuel Saves You' : 'High Fuel Costs Extra'}
                </div>
                <div
                  className="t-title-2 tabular"
                  style={{
                    color: fuelVsNormalDelta >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                  }}
                >
                  {formatMoneyCompact(Math.abs(fuelVsNormalDelta))}/wk
                </div>
              </div>
              <div className="content-card" style={{ padding: 12 }}>
                <div className="t-caption">Every 0.1× on Index</div>
                <div className="t-title-2 tabular">
                  {formatMoneyCompact(perTenthIndexImpact)}/wk
                </div>
                <div className="t-micro">{Math.round((1 - activeCoverage) * 100)}% unhedged</div>
              </div>
            </div>

            <div className="ov-grid-2">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="content-card" style={{ padding: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <div className="t-headline">Jet-A Fuel Market</div>
                    <span className="t-title-2 t-num">
                      {game.fuel.index.toFixed(2)}× (${game.fuel.pricePerLiterUsd.toFixed(2)}/L)
                    </span>
                  </div>

                  {/* Visual Jet-A Index Range Gauge (0.55x -> 1.0x -> 1.90x) */}
                  <div style={{ marginTop: 10, marginBottom: 8 }}>
                    <div
                      style={{
                        position: 'relative',
                        height: 8,
                        borderRadius: 99,
                        background:
                          'linear-gradient(90deg, var(--profit) 0%, var(--warn) 45%, var(--loss) 100%)',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          left: `${normalMarkerPct}%`,
                          top: -2,
                          width: 2,
                          height: 12,
                          background: 'var(--label)',
                          opacity: 0.45,
                        }}
                        aria-hidden="true"
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: `${fuelMarkerPct}%`,
                          top: -3,
                          width: 14,
                          height: 14,
                          borderRadius: 99,
                          background: 'var(--bg-elevated)',
                          border: '2.5px solid var(--label)',
                          transform: 'translateX(-50%)',
                        }}
                        aria-hidden="true"
                      />
                    </div>
                    <div
                      className="t-micro tabular"
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginTop: 4,
                        color: 'var(--label-2)',
                      }}
                    >
                      <span>0.55×</span>
                      <span>1.00× (normal)</span>
                      <span>1.90×</span>
                    </div>
                  </div>

                  <div style={{ marginTop: 6 }}>
                    <SparklineChart
                      values={game.fuel.history}
                      label="Jet-A fuel index history"
                      color="var(--warn)"
                      height={54}
                    />
                  </div>
                  <div className="t-micro" style={{ marginTop: 6 }}>
                    Active Hedge Coverage: <strong>{Math.round(activeCoverage * 100)}%</strong> /
                    100% · Fleet Burn Factor: <strong>{Math.round(effMult * 100)}%</strong>
                  </div>
                </div>

                <div
                  className="content-card"
                  style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div className="t-headline">Lock Fuel Hedge Contract</div>
                  <SegmentedControl
                    label="Hedge term"
                    options={HEDGE_TERMS}
                    value={hedgeTerm}
                    onChange={setHedgeTerm}
                    fullWidth
                  />
                  <SegmentedControl
                    label="Hedge coverage"
                    options={HEDGE_COV}
                    value={hedgeCov}
                    onChange={setHedgeCov}
                    fullWidth
                  />

                  {/* Contract Preview (page 4) */}
                  <div className="rp-card">
                    <div className="rp-row">
                      <span className="t-caption">Locked strike</span>
                      <span className="t-callout t-num" style={{ color: 'var(--warn-text)' }}>
                        {lockedIndex}× (${lockedPriceL.toFixed(2)}/L)
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Fuel covered / wk</span>
                      <span className="t-callout t-num">
                        {formatMoneyCompact(fuelCoveredWk)}/wk
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">If market stays at {fuelIdx.toFixed(2)}×</span>
                      <span className="t-caption t-num">
                        costs ~{formatMoneyCompact(weeklyPremiumCost)}/wk certainty premium
                      </span>
                    </div>
                    <div className="rp-row">
                      <span className="t-caption">Pays off when spot exceeds</span>
                      <span className="t-caption t-num" style={{ color: 'var(--profit-text)' }}>
                        {lockedIndex}× (${lockedPriceL.toFixed(2)}/L)
                      </span>
                    </div>
                  </div>

                  <Button
                    roleVariant="primary"
                    disabled={activeCoverage + Number(hedgeCov) > 1.0001}
                    leadingIcon={<Flame size={14} strokeWidth={1.75} aria-hidden="true" />}
                    onClick={() =>
                      void runOrder(
                        {
                          type: 'CREATE_FUEL_HEDGE',
                          termWeeks: selectedTermNum,
                          coveragePct: selectedCovNum,
                        },
                        `Locked ${Math.round(selectedCovNum * 100)}% fuel hedge for ${hedgeTerm} weeks.`,
                      )
                    }
                  >
                    Lock {Math.round(selectedCovNum * 100)}% Hedge ({hedgeTerm}w)
                  </Button>

                  {player.fuelHedges.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                      {player.fuelHedges.map((h) => (
                        <div key={h.id} className="rp-card">
                          <div className="rp-row">
                            <span className="t-callout t-num">
                              {Math.round(h.coveragePct * 100)}% @ $
                              {h.strikePricePerLiterUsd.toFixed(2)}/L · {h.weeksLeft}w left
                            </span>
                            <Button
                              size="sm"
                              roleVariant="destructive"
                              onClick={() =>
                                void runOrder(
                                  { type: 'EXIT_FUEL_HEDGE', hedgeId: h.id },
                                  'Exited fuel hedge contract (1.5% haircut applied).',
                                )
                              }
                            >
                              Exit (1.5%)
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 7 Fuel Efficiency Programmes */}
              <div
                className="content-card"
                style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div className="t-headline">
                  Fuel Efficiency Programmes ({player.efficiencyPrograms.length}/7)
                </div>
                <p className="t-caption" style={{ margin: 0 }}>
                  Permanent fleet-wide burn reductions (~8.8% total when all 7 are active).
                </p>
                {FUEL.efficiencyPrograms.map((prog) => {
                  const owned = player.efficiencyPrograms.includes(prog.id);
                  return (
                    <div key={prog.id} className="rp-row">
                      <div>
                        <div className="t-callout">{prog.name}</div>
                        <div className="t-micro t-num">
                          −{(prog.reductionPct * 100).toFixed(1)}% fuel burn
                        </div>
                      </div>
                      {owned ? (
                        <span
                          className="t-callout"
                          style={{
                            color: 'var(--profit-text)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runOrder(
                              { type: 'BUY_EFFICIENCY_PROGRAM', programId: prog.id },
                              `Activated ${prog.name} (−${(prog.reductionPct * 100).toFixed(1)}% burn).`,
                            )
                          }
                        >
                          {formatMoneyCompact(prog.costUsd)}
                        </Button>
                      )}
                    </div>
                  );
                })}
                <div className="t-micro" style={{ marginTop: 4 }}>
                  Fleet catalog tracked: {formatInt(world?.aircraft.length ?? 64)} airframe
                  profiles.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

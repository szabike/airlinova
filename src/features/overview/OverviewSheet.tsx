import { formatGameWeek } from '@/sim/engine';
import type { EconomyPhase, ObjectiveTier, WeeklyReport } from '@/sim/types';
import { getSimWorker } from '@/sim/workerClient';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, SegmentedControl, Sheet, TailBadge } from '@/ui';
import { CostMixBar } from '@/ui/charts/CostMixBar';
import { SparklineChart } from '@/ui/charts/SparklineChart';
import { WaterfallChart } from '@/ui/charts/WaterfallChart';
import { formatInt, formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { Award, CheckCircle2, Info, Lightbulb, Target, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import './OverviewSheet.css';

const SHEET_TABS = [
  { value: 'summary' as const, label: 'Summary' },
  { value: 'routes' as const, label: 'Routes' },
  { value: 'board' as const, label: 'Board & Objectives' },
];

const OBJECTIVE_TIERS: readonly ObjectiveTier[] = [
  'Year 1 · Strategic',
  'Year 2 · Expansion',
  'Year 3 · Global',
  'Legacy',
];

const HORIZON_OPTIONS = [
  { value: 'projected' as const, label: 'This week (proj.)' },
  { value: 'last' as const, label: 'Last week' },
];

const ECON_COPY: Record<EconomyPhase, string> = {
  expanding: 'Above trend and growing. Strong passenger demand, firmer lease rates.',
  slowing: 'Near peak and moderating. Watch fares and lock in efficient aircraft.',
  contracting: 'Below trend and still falling. Cheap leases, thinner passenger loads.',
  recovering: 'Climbing back toward trend. Great window to expand before leases rise.',
};

export function OverviewSheet() {
  const open = useMapStore((s) => s.overviewOpen);
  const setOpen = useMapStore((s) => s.setOverviewOpen);
  const game = useGameStore((s) => s.game);
  const advisorTips = useGameStore((s) => s.advisorTips);
  const setFinanceOpen = useGameStore((s) => s.setFinanceOpen);
  const setFleetInspectorOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const setAdvisorInspectorOpen = useGameStore((s) => s.setAdvisorInspectorOpen);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const setSelectedRouteId = useGameStore((s) => s.setSelectedRouteId);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const showToast = useMapStore((s) => s.showToast);

  const [tab, setTab] = useState<'summary' | 'routes' | 'board'>('summary');
  const [routeSearch, setRouteSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<'all' | 'profit' | 'loss' | 'lowload'>('all');
  const [routeSort, setRouteSort] = useState<'profit' | 'freq' | 'load' | 'revenue'>('profit');
  const [selectedRouteIds, setSelectedRouteIds] = useState<string[]>([]);
  const [horizon, setHorizon] = useState<'projected' | 'last'>('projected');
  const [projected, setProjected] = useState<WeeklyReport | null>(null);
  const [advisorDismissed, setAdvisorDismissed] = useState(false);
  const [activeWhyTile, setActiveWhyTile] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !game) return;
    let cancelled = false;
    getSimWorker()
      .getProjectedReport(game)
      .then((rep) => {
        if (!cancelled) setProjected(rep);
      });
    return () => {
      cancelled = true;
    };
  }, [open, game]);

  const player = game?.airlines.find((a) => a.isPlayer);
  const lastReport = game?.lastReport ?? null;
  const activeReport = horizon === 'last' && lastReport ? lastReport : (projected ?? lastReport);

  const idleCount = (player?.fleet ?? []).filter((f) => f.status === 'idle').length;
  const unhedgedSpike = (game?.fuel.index ?? 1) >= 1.15 && (player?.fuelHedges.length ?? 0) === 0;

  const topTip = advisorTips[0];
  const advisorMsg = topTip
    ? {
        text: `${topTip.title} - ${topTip.why}`,
        cta: 'Open Advisor',
        onCta: () => {
          setOpen(false);
          setAdvisorInspectorOpen(true);
        },
      }
    : (player?.fleet.length ?? 0) === 0
      ? {
          text: 'Your fleet is empty - visit the Aircraft Market to lease or buy your first aircraft.',
          cta: 'Order aircraft',
          onCta: () => {
            setOpen(false);
            setMarketOpen(true);
          },
        }
      : (player?.routes.length ?? 0) === 0
        ? {
            text: 'Your aircraft is sitting idle on the ramp - launch your first route to begin earning revenue.',
            cta: 'Open route',
            onCta: () => {
              setOpen(false);
              openRoutePlanner(player?.homeAirportId ?? 'VIE', null);
            },
          }
      : unhedgedSpike
        ? {
            text: `Jet-A fuel is elevated (${game?.fuel.index.toFixed(2)}×) with 0% hedged. Lock in protection or activate efficiency programmes.`,
            cta: 'Open Finance',
            onCta: () => {
              setOpen(false);
              setFinanceOpen(true);
            },
          }
        : idleCount > 0
          ? {
              text: `${idleCount} idle aircraft on the ramp still incurring weekly lease and crew costs.`,
              cta: 'Inspect Fleet',
              onCta: () => {
                setOpen(false);
                setFleetInspectorOpen(true);
              },
            }
          : null;

  const kpis = activeReport?.kpis;
  const fuelDeltaVsBase = activeReport
    ? Math.round(
        (activeReport.costMix.fuel * (1 - (game?.fuel.index ?? 1))) /
          Math.max(0.5, game?.fuel.index ?? 1),
      )
    : 0;

  const tiles = [
    {
      id: 'cash',
      label: 'Cash Balance',
      value: formatMoneyCompact(player?.cash ?? 10_000_000),
      sub: lastReport
        ? `${lastReport.kpis.cashDelta >= 0 ? '▲ ' : '▼ '}${formatMoneyCompact(lastReport.kpis.cashDelta, true)} last wk`
        : 'Starting capital',
      tone: (lastReport?.kpis.cashDelta ?? 0) >= 0 ? 'profit' : 'loss',
      why: `Liquid cash on hand (${formatMoneyExact(player?.cash ?? 0)}). 6 consecutive negative weeks triggers bankruptcy.`,
    },
    {
      id: 'profit',
      label: 'Projected Profit/wk',
      value: formatMoneyCompact(projected?.pnl.netProfit ?? 0, true),
      sub: `Margin ${projected?.kpis.profitMarginPct ?? 0}%`,
      tone: (projected?.pnl.netProfit ?? 0) >= 0 ? 'profit' : 'loss',
      why: 'Route contribution minus fleet, crew, gates, brand, loan interest, and 20% corporate tax.',
    },
    {
      id: 'rev',
      label: 'Revenue/wk',
      value: formatMoneyCompact(kpis?.revenue ?? 0),
      sub: kpis?.revenueDeltaPct
        ? `${kpis.revenueDeltaPct >= 0 ? '▲ +' : '▼ '}${kpis.revenueDeltaPct}%`
        : 'Ticket + cargo',
      tone: 'neutral',
      why: 'Weekly ticket fares across all cabins plus belly cargo revenue.',
    },
    {
      id: 'brand',
      label: 'Brand Marketing/wk',
      value: formatMoneyCompact(Math.abs(activeReport?.waterfall.brand ?? 0)),
      sub: `${Math.round((player?.brandSpendPct ?? 0.02) * 100)}% of revenue`,
      tone: 'neutral',
      why: 'Weekly brand spend building awareness and long-term passenger loyalty.',
    },
    {
      id: 'fleet',
      label: 'Fleet',
      value: `${player?.fleet.length ?? 0} aircraft`,
      sub: `${player?.routes.length ?? 0} active routes`,
      tone: 'neutral',
      why: `${idleCount} idle airframes currently on ramp. Keep utilization near 80–90 h/wk.`,
    },
    {
      id: 'net',
      label: 'Network',
      value: `${kpis?.airportsCount ?? Object.keys(player?.gates ?? {}).length} airports`,
      sub: `${kpis?.countriesCount ?? 1} countr${(kpis?.countriesCount ?? 1) === 1 ? 'y' : 'ies'}`,
      tone: 'neutral',
      why: 'Airports where you hold active gate leases and departure slots.',
    },
    {
      id: 'lf',
      label: 'Load Factor',
      value: kpis ? `${(kpis.loadFactor * 100).toFixed(1)}%` : '0.0%',
      sub: `${formatInt(kpis?.paxPerWeek ?? 0)} pax/wk`,
      tone:
        (kpis?.loadFactor ?? 0) >= 0.78
          ? 'profit'
          : (kpis?.loadFactor ?? 0) < 0.6 && (player?.routes.length ?? 0) > 0
            ? 'loss'
            : 'neutral',
      why: 'Percentage of flown seats filled. 80%+ is healthy; under 60% signals excess capacity or high fares.',
    },
    {
      id: 'yield',
      label: 'Yield',
      value: `${kpis?.yieldCentsPerPkm ?? 0}¢/pkm`,
      sub: `Avg $${kpis?.avgFarePerPax ?? 0}/pax`,
      tone: 'neutral',
      why: 'Ticket revenue earned per passenger-kilometer flown.',
    },
    {
      id: 'fuel',
      label: 'Jet-A Fuel',
      value: `${(game?.fuel.index ?? 1).toFixed(2)}×`,
      sub:
        fuelDeltaVsBase >= 0
          ? `▲ ${formatMoneyCompact(fuelDeltaVsBase)} saved vs 1×`
          : `▼ ${formatMoneyCompact(Math.abs(fuelDeltaVsBase))} above 1×`,
      tone: (game?.fuel.index ?? 1) <= 1.0 ? 'profit' : 'loss',
      why: `Spot $${(game?.fuel.pricePerLiterUsd ?? 1.45).toFixed(2)}/L vs $1.45/L base. Hedge up to 100% in Finance.`,
    },
  ] as const;

  const handleExportAnnualReport = () => {
    if (!game || !player) return;
    const topRoutes = [...player.routes]
      .sort((a, b) => b.stats.fullyLoadedProfit - a.stats.fullyLoadedProfit)
      .slice(0, 10);
    const md = [
      `# ${player.name} - Executive Annual Report (Week ${game.week})`,
      '',
      `- **Home Hub:** ${player.homeAirportId}`,
      `- **Airline Valuation:** ${formatMoneyExact(player.valuationUsd)}`,
      `- **Cash on Hand:** ${formatMoneyExact(player.cash)}`,
      `- **Debt:** ${formatMoneyExact(player.debt)}`,
      `- **Fleet Size:** ${player.fleet.length} active/ordered · ${player.retiredFleet?.length ?? 0} retired in museum`,
      `- **Active Routes:** ${player.routes.length}`,
      `- **Reputation / OTP:** ${player.reputation.toFixed(1)}/100 · ${player.otp}%`,
      `- **Frequent Flyer Members:** ${formatInt(player.ffp?.members ?? 0)}`,
      '',
      '## Top Performing Routes',
      ...(topRoutes.length === 0
        ? ['- No active routes yet.']
        : topRoutes.map(
            (r) =>
              `- **${r.a} → ${r.b}** (${r.freqPerWeek}×/wk, $${r.fareUsd}): ${(r.stats.loadFactor * 100).toFixed(1)}% LF, ${formatMoneyExact(r.stats.fullyLoadedProfit, true)}/wk`,
          )),
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${player.name.toLowerCase().replace(/\s+/g, '-')}-annual-report-wk${game.week}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded Executive Annual Report (.md).');
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title={player ? `${player.name} - Overview` : 'Airline Overview'}
      subtitle={game ? `${formatGameWeek(game.week)} · Valuation ${formatMoneyCompact(player?.valuationUsd ?? 10_000_000)}` : undefined}
      detent="large"
      cancelLabel="Close"
      doneLabel="Done"
      footer={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Button size="sm" roleVariant="normal" onClick={handleExportAnnualReport}>
            Annual Report (.md)
          </Button>
          <Button
            size="sm"
            roleVariant="normal"
            onClick={() => {
              setOpen(false);
              setFleetInspectorOpen(true);
            }}
          >
            Fleet Inspector
          </Button>
          <Button
            size="sm"
            roleVariant="primary"
            onClick={() => {
              setOpen(false);
              setFinanceOpen(true);
            }}
          >
            Open Finance (Loans &amp; Fuel)
          </Button>
        </div>
      }
    >
      <div className="ov-stack">
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <SegmentedControl
            label="Overview section"
            options={SHEET_TABS}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'routes' && game && player ? (
          <div className="ov-stack">
            {(() => {
              const q = routeSearch.trim().toLowerCase();
              const filteredRoutes = player.routes
                .filter((r) => {
                  if (q && !`${r.a} ${r.b}`.toLowerCase().includes(q)) return false;
                  if (routeFilter === 'profit' && r.stats.fullyLoadedProfit < 0) return false;
                  if (routeFilter === 'loss' && r.stats.fullyLoadedProfit >= 0) return false;
                  if (routeFilter === 'lowload' && r.stats.loadFactor >= 0.65) return false;
                  return true;
                })
                .sort((x, y) => {
                  if (routeSort === 'freq') return y.freqPerWeek - x.freqPerWeek;
                  if (routeSort === 'load') return y.stats.loadFactor - x.stats.loadFactor;
                  if (routeSort === 'revenue') return y.stats.revenue - x.stats.revenue;
                  return y.stats.fullyLoadedProfit - x.stats.fullyLoadedProfit;
                });
              const allChecked =
                filteredRoutes.length > 0 &&
                filteredRoutes.every((r) => selectedRouteIds.includes(r.id));

              const runBulk = async (
                opts: {
                  fareMultiplier?: number;
                  resetToRefFare?: boolean;
                  seasonalFares?: boolean;
                },
                msg: string,
              ) => {
                if (selectedRouteIds.length === 0) return;
                const res = await applyOrder({
                  type: 'BULK_UPDATE_ROUTES',
                  routeIds: selectedRouteIds,
                  ...opts,
                });
                if (res.ok) showToast(msg);
              };

              return (
                <>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        type="text"
                        className="rp-dest-input"
                        aria-label="Filter routes by airport"
                        placeholder="Filter routes (e.g. VIE, LHR)…"
                        style={{ maxWidth: 210 }}
                        value={routeSearch}
                        onChange={(e) => setRouteSearch(e.target.value)}
                      />
                      <select
                        aria-label="Sort routes by"
                        className="rp-dest-input"
                        style={{ width: 'auto', minHeight: 32 }}
                        value={routeSort}
                        onChange={(e) =>
                          setRouteSort(e.target.value as 'profit' | 'freq' | 'load' | 'revenue')
                        }
                      >
                        <option value="profit">Sort: Profit/wk</option>
                        <option value="freq">Sort: Weekly freq</option>
                        <option value="load">Sort: Load factor</option>
                        <option value="revenue">Sort: Revenue/wk</option>
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(
                        [
                          ['all', `All (${player.routes.length})`],
                          [
                            'profit',
                            `Profit (${player.routes.filter((r) => r.stats.fullyLoadedProfit >= 0).length})`,
                          ],
                          [
                            'loss',
                            `Losing (${player.routes.filter((r) => r.stats.fullyLoadedProfit < 0).length})`,
                          ],
                          [
                            'lowload',
                            `Low Load (${player.routes.filter((r) => r.stats.loadFactor < 0.65).length})`,
                          ],
                        ] as const
                      ).map(([k, lbl]) => (
                        <Button
                          key={k}
                          size="sm"
                          roleVariant="normal"
                          aria-pressed={routeFilter === k}
                          onClick={() => setRouteFilter(k)}
                        >
                          {lbl}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {selectedRouteIds.length > 0 && (
                    <div
                      className="content-card"
                      style={{
                        padding: '10px 14px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        background: 'var(--tint-soft)',
                      }}
                    >
                      <span className="t-callout" style={{ fontWeight: 600 }}>
                        {selectedRouteIds.length} route{selectedRouteIds.length === 1 ? '' : 's'}{' '}
                        selected - Bulk Action:
                      </span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runBulk(
                              { fareMultiplier: 0.9 },
                              `Reduced fares −10% on ${selectedRouteIds.length} routes.`,
                            )
                          }
                        >
                          −10% Fare
                        </Button>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runBulk(
                              { fareMultiplier: 0.95 },
                              `Reduced fares −5% on ${selectedRouteIds.length} routes.`,
                            )
                          }
                        >
                          −5% Fare
                        </Button>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runBulk(
                              { resetToRefFare: true },
                              `Reset ${selectedRouteIds.length} routes to reference fare.`,
                            )
                          }
                        >
                          Reset Ref
                        </Button>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runBulk(
                              { fareMultiplier: 1.05 },
                              `Raised fares +5% on ${selectedRouteIds.length} routes.`,
                            )
                          }
                        >
                          +5% Fare
                        </Button>
                        <Button
                          size="sm"
                          roleVariant="normal"
                          onClick={() =>
                            void runBulk(
                              { fareMultiplier: 1.1 },
                              `Raised fares +10% on ${selectedRouteIds.length} routes.`,
                            )
                          }
                        >
                          +10% Fare
                        </Button>
                        <Button
                          size="sm"
                          roleVariant="primary"
                          onClick={() =>
                            void runBulk(
                              { seasonalFares: true },
                              `Enabled seasonal fares on ${selectedRouteIds.length} routes.`,
                            )
                          }
                        >
                          Seasonal On
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Executive Route Profitability Matrix (Load Factor vs Yield Scatter Plot) */}
                  {filteredRoutes.length >= 2 && (
                    <div className="content-card" style={{ padding: 14 }}>
                      <div className="rp-row" style={{ marginBottom: 6 }}>
                        <span className="t-headline">Route Profitability Matrix</span>
                        <span className="t-micro">
                          X: Load Factor % · Y: Yield (¢/pkm) · Click any dot to inspect
                        </span>
                      </div>
                      {(() => {
                        const maxYield = Math.max(
                          25,
                          ...filteredRoutes.map((r) => r.stats.yieldCentsPerPkm),
                        );
                        return (
                          <svg
                            viewBox="0 0 420 140"
                            style={{ width: '100%', height: 140, display: 'block' }}
                            role="img"
                            aria-label="Route profitability scatter plot"
                          >
                            <line
                              x1="32"
                              y1="116"
                              x2="404"
                              y2="116"
                              stroke="currentColor"
                              strokeOpacity="0.2"
                            />
                            <line
                              x1="32"
                              y1="14"
                              x2="32"
                              y2="116"
                              stroke="currentColor"
                              strokeOpacity="0.2"
                            />
                            <line
                              x1="32"
                              y1="65"
                              x2="404"
                              y2="65"
                              stroke="currentColor"
                              strokeOpacity="0.1"
                              strokeDasharray="3 3"
                            />
                            <text x="36" y="132" fontSize="9" fill="currentColor" opacity="0.55">
                              0% LF
                            </text>
                            <text x="200" y="132" fontSize="9" fill="currentColor" opacity="0.55">
                              50% LF
                            </text>
                            <text x="368" y="132" fontSize="9" fill="currentColor" opacity="0.55">
                              100% LF
                            </text>
                            <text x="4" y="22" fontSize="9" fill="currentColor" opacity="0.55">
                              {Math.round(maxYield)}¢
                            </text>
                            {filteredRoutes.map((r) => {
                              const cx = 32 + Math.min(1, Math.max(0, r.stats.loadFactor)) * 368;
                              const cy =
                                114 -
                                Math.min(1, Math.max(0, r.stats.yieldCentsPerPkm / maxYield)) * 96;
                              const fill =
                                r.stats.fullyLoadedProfit > 0
                                  ? 'var(--profit)'
                                  : r.stats.fullyLoadedProfit < -25_000
                                    ? 'var(--loss)'
                                    : 'var(--warn)';
                              return (
                                <circle
                                  key={r.id}
                                  cx={cx}
                                  cy={cy}
                                  r={5.5}
                                  fill={fill}
                                  fillOpacity={0.85}
                                  stroke="var(--bg-elevated)"
                                  strokeWidth={1.2}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`Inspect route ${r.a} to ${r.b}`}
                                  style={{ cursor: 'pointer' }}
                                  onClick={() => {
                                    setOpen(false);
                                    setSelectedRouteId(r.id);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setOpen(false);
                                      setSelectedRouteId(r.id);
                                    }
                                  }}
                                >
                                  <title>
                                    {r.a}→{r.b} · {(r.stats.loadFactor * 100).toFixed(0)}% LF ·{' '}
                                    {r.stats.yieldCentsPerPkm}¢/pkm ·{' '}
                                    {formatMoneyCompact(r.stats.fullyLoadedProfit, true)}/wk
                                  </title>
                                </circle>
                              );
                            })}
                          </svg>
                        );
                      })()}
                    </div>
                  )}

                  <div className="content-card" style={{ padding: 14, overflowX: 'auto' }}>
                    {filteredRoutes.length === 0 ? (
                      <p className="t-caption" style={{ margin: 0 }}>
                        No routes match this filter.
                      </p>
                    ) : (
                      <table className="ov-table">
                        <thead>
                          <tr>
                            <th style={{ width: 28 }}>
                              <input
                                type="checkbox"
                                aria-label="Select all visible routes"
                                checked={allChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedRouteIds(filteredRoutes.map((r) => r.id));
                                  } else {
                                    setSelectedRouteIds([]);
                                  }
                                }}
                              />
                            </th>
                            <th className="t-caption">Route</th>
                            <th className="t-caption">Freq</th>
                            <th className="t-caption">Fare</th>
                            <th className="t-caption">Load</th>
                            <th className="t-caption">Quality</th>
                            <th className="t-caption">Rev/wk</th>
                            <th className="t-caption">Full Profit/wk</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRoutes.map((r) => {
                            const checked = selectedRouteIds.includes(r.id);
                            return (
                              <tr key={r.id}>
                                <td>
                                  <input
                                    type="checkbox"
                                    aria-label={`Select route ${r.a} to ${r.b}`}
                                    checked={checked}
                                    onChange={(e) => {
                                      setSelectedRouteIds((prev) =>
                                        e.target.checked
                                          ? [...prev, r.id]
                                          : prev.filter((id) => id !== r.id),
                                      );
                                    }}
                                  />
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="t-mono"
                                    style={{
                                      color: 'var(--tint-text)',
                                      fontWeight: 600,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 6,
                                    }}
                                    onClick={() => {
                                      setOpen(false);
                                      setSelectedRouteId(r.id);
                                    }}
                                  >
                                    <TailBadge
                                      design={player.liveryDesign}
                                      fallbackColor={player.livery}
                                      size={16}
                                    />
                                    <span>
                                      {r.viaAirportId
                                        ? `${r.a} → ${r.viaAirportId} → ${r.b}`
                                        : `${r.a} → ${r.b}`}
                                      {(r.additionalAircraftIds?.length ?? 0) > 0
                                        ? ` (+${r.additionalAircraftIds?.length})`
                                        : ''}
                                    </span>
                                  </button>
                                </td>
                                <td>{r.freqPerWeek}×</td>
                                <td>
                                  ${r.fareUsd}
                                  {r.seasonalFares ? ' · S' : ''}
                                </td>
                                <td>{(r.stats.loadFactor * 100).toFixed(1)}%</td>
                                <td>{r.stats.quality.total}</td>
                                <td>{formatMoneyCompact(r.stats.revenue)}</td>
                                <td
                                  style={{
                                    color:
                                      r.stats.fullyLoadedProfit >= 0
                                        ? 'var(--profit-text)'
                                        : 'var(--loss-text)',
                                  }}
                                >
                                  {formatMoneyCompact(r.stats.fullyLoadedProfit, true)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        ) : tab === 'board' && game ? (
          <>
            {/* Quarterly Board Mandate Card */}
            <div className="content-card" style={{ padding: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginBottom: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Target
                    size={17}
                    strokeWidth={1.75}
                    style={{ color: 'var(--tint-text)' }}
                    aria-hidden="true"
                  />
                  <span className="t-headline">Quarterly Board Mandate</span>
                </div>
                <span className="t-caption tabular">
                  Total Board Rewards Earned:{' '}
                  <strong style={{ color: 'var(--profit-text)' }}>
                    {formatMoneyCompact(game.board.totalRewardsEarnedUsd)}
                  </strong>
                </span>
              </div>
              {game.board.mandate ? (
                (() => {
                  const m = game.board.mandate;
                  const pct = Math.max(
                    0,
                    Math.min(100, Math.round((m.currentValue / Math.max(1, m.targetValue)) * 100)),
                  );
                  const weeksLeft = Math.max(0, m.endWeek - game.week);
                  return (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 16,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <svg
                          width="56"
                          height="56"
                          viewBox="0 0 56 56"
                          role="img"
                          aria-label={`Mandate progress ${pct}%`}
                        >
                          <circle
                            cx="28"
                            cy="28"
                            r="22"
                            fill="none"
                            stroke="var(--fill-2)"
                            strokeWidth="5"
                          />
                          <circle
                            cx="28"
                            cy="28"
                            r="22"
                            fill="none"
                            stroke="var(--tint)"
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={`${(pct / 100) * 138.2} 138.2`}
                            transform="rotate(-90 28 28)"
                          />
                          <text
                            x="28"
                            y="32"
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill="var(--label)"
                          >
                            {pct}%
                          </text>
                        </svg>
                        <div>
                          <div className="t-headline">
                            Q{m.quarter} · {m.title}
                          </div>
                          <p className="t-caption" style={{ margin: '2px 0' }}>
                            {m.detail}
                          </p>
                          <span className="t-micro tabular" style={{ color: 'var(--label-2)' }}>
                            Progress: {m.currentValue.toLocaleString('en-US')} /{' '}
                            {m.targetValue.toLocaleString('en-US')} · {weeksLeft} wks left
                          </span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="t-caption">Completion Bonus</div>
                        <div className="t-title-2 tabular" style={{ color: 'var(--profit-text)' }}>
                          {formatMoneyCompact(m.bonusUsd)}
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                <p className="t-caption" style={{ margin: 0 }}>
                  Your first Quarterly Board Mandate begins in Q2 (Week 14,{' '}
                  {Math.max(0, 14 - game.week)} weeks away) with a {formatMoneyCompact(1_500_000)}{' '}
                  completion bonus.
                </p>
              )}
            </div>

            {/* 22 Tiered Board Objectives */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {OBJECTIVE_TIERS.map((tier) => {
                const objs = game.board.objectives.filter((o) => o.tier === tier);
                const doneCount = objs.filter((o) => o.completedWeek !== undefined).length;
                return (
                  <div key={tier} className="content-card" style={{ padding: 14 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 10,
                      }}
                    >
                      <span
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        className="t-headline"
                      >
                        <Award
                          size={15}
                          strokeWidth={1.75}
                          style={{ color: 'var(--tint-text)' }}
                          aria-hidden="true"
                        />
                        {tier}
                      </span>
                      <span className="t-caption tabular">
                        {doneCount} / {objs.length} completed
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                        gap: 8,
                      }}
                    >
                      {objs.map((obj) => {
                        const completed = obj.completedWeek !== undefined;
                        const pct = Math.min(
                          100,
                          Math.round((obj.progress / Math.max(1, obj.target)) * 100),
                        );
                        return (
                          <div
                            key={obj.id}
                            style={{
                              padding: 10,
                              borderRadius: 'var(--radius-control)',
                              border: completed
                                ? '1px solid var(--profit)'
                                : '0.5px solid var(--separator)',
                              background: completed ? 'var(--profit-soft)' : 'var(--bg-elevated)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <div
                              style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}
                            >
                              <span className="t-callout" style={{ fontWeight: 600 }}>
                                {obj.title}
                              </span>
                              <span
                                className="t-micro tabular"
                                style={{
                                  color: completed ? 'var(--profit-text)' : 'var(--tint-text)',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {completed ? (
                                  <span
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
                                  >
                                    <CheckCircle2 size={12} aria-hidden="true" /> Paid
                                  </span>
                                ) : (
                                  formatMoneyCompact(obj.rewardUsd)
                                )}
                              </span>
                            </div>
                            <span className="t-micro" style={{ color: 'var(--label-2)' }}>
                              {obj.detail}
                            </span>
                            <div
                              style={{
                                height: 4,
                                borderRadius: 99,
                                background: 'var(--fill-2)',
                                overflow: 'hidden',
                                marginTop: 2,
                              }}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  background: completed ? 'var(--profit)' : 'var(--tint)',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {/* 1. Advisor Strip */}
            {advisorMsg && !advisorDismissed && (
              <div className="ov-advisor">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Lightbulb
                    size={16}
                    strokeWidth={1.75}
                    style={{ color: 'var(--tint-text)' }}
                    aria-hidden="true"
                  />
                  <span className="t-callout">{advisorMsg.text}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <Button size="sm" roleVariant="primary" onClick={advisorMsg.onCta}>
                    {advisorMsg.cta}
                  </Button>
                  <Button
                    size="sm"
                    roleVariant="plain"
                    iconOnly
                    aria-label="Dismiss advisor tip"
                    onClick={() => setAdvisorDismissed(true)}
                  >
                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}

            {/* 2. Nine KPI Tiles */}
            <div className="ov-kpi-grid">
              {tiles.map((t) => (
                <div key={t.id} className="content-card ov-kpi-tile">
                  <div className="ov-kpi-head">
                    <span className="t-caption">{t.label}</span>
                    <button
                      type="button"
                      aria-label={`Explain ${t.label}`}
                      aria-expanded={activeWhyTile === t.id}
                      style={{ color: 'var(--label-3)', display: 'inline-flex' }}
                      onClick={() => setActiveWhyTile(activeWhyTile === t.id ? null : t.id)}
                    >
                      <Info size={13} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="t-title-1 t-num">{t.value}</div>
                  <div
                    className="t-micro t-num"
                    style={{
                      color:
                        t.tone === 'profit'
                          ? 'var(--profit-text)'
                          : t.tone === 'loss'
                            ? 'var(--loss-text)'
                            : 'var(--label-2)',
                    }}
                  >
                    {t.sub}
                  </div>
                  {activeWhyTile === t.id && (
                    <div className="t-micro" style={{ marginTop: 4, color: 'var(--label-2)' }}>
                      {t.why}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* 3. Where the Money Went Waterfall */}
            {activeReport && (
              <div className="content-card" style={{ padding: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 8,
                  }}
                >
                  <div className="t-headline">Where the Money Went</div>
                  <SegmentedControl
                    label="Waterfall time period"
                    options={HORIZON_OPTIONS}
                    value={horizon}
                    onChange={setHorizon}
                  />
                </div>
                <WaterfallChart waterfall={activeReport.waterfall} />
              </div>
            )}

            {/* 4. Weekly P&L Table + Cost Mix + World Economy */}
            <div className="ov-grid-2">
              <div className="content-card" style={{ padding: 16 }}>
                <div className="t-headline" style={{ marginBottom: 8 }}>
                  Weekly P&amp;L Statement
                </div>
                <table className="ov-table">
                  <thead>
                    <tr>
                      <th className="t-caption">Line Item</th>
                      <th className="t-caption">Last Wk</th>
                      <th className="t-caption">Projected</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Revenue</td>
                      <td>{formatMoneyCompact(lastReport?.pnl.revenue ?? 0)}</td>
                      <td>{formatMoneyCompact(projected?.pnl.revenue ?? 0)}</td>
                    </tr>
                    <tr>
                      <td>Route Operating Profit</td>
                      <td>{formatMoneyCompact(lastReport?.pnl.routeOperatingProfit ?? 0, true)}</td>
                      <td>{formatMoneyCompact(projected?.pnl.routeOperatingProfit ?? 0, true)}</td>
                    </tr>
                    <tr>
                      <td>Fixed &amp; Overhead</td>
                      <td style={{ color: 'var(--loss-text)' }}>
                        {formatMoneyCompact(-(lastReport?.pnl.fixedAndOverhead ?? 0))}
                      </td>
                      <td style={{ color: 'var(--loss-text)' }}>
                        {formatMoneyCompact(-(projected?.pnl.fixedAndOverhead ?? 0))}
                      </td>
                    </tr>
                    <tr>
                      <td>Operating Profit</td>
                      <td>{formatMoneyCompact(lastReport?.pnl.operatingProfit ?? 0, true)}</td>
                      <td>{formatMoneyCompact(projected?.pnl.operatingProfit ?? 0, true)}</td>
                    </tr>
                    <tr>
                      <td>Corporate Tax (20%)</td>
                      <td>{formatMoneyCompact(-(lastReport?.pnl.corporateTax ?? 0))}</td>
                      <td>{formatMoneyCompact(-(projected?.pnl.corporateTax ?? 0))}</td>
                    </tr>
                    <tr>
                      <td>Net Profit</td>
                      <td
                        style={{
                          color:
                            (lastReport?.pnl.netProfit ?? 0) >= 0
                              ? 'var(--profit-text)'
                              : 'var(--loss-text)',
                        }}
                      >
                        {formatMoneyCompact(lastReport?.pnl.netProfit ?? 0, true)}
                      </td>
                      <td
                        style={{
                          color:
                            (projected?.pnl.netProfit ?? 0) >= 0
                              ? 'var(--profit-text)'
                              : 'var(--loss-text)',
                        }}
                      >
                        {formatMoneyCompact(projected?.pnl.netProfit ?? 0, true)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="content-card" style={{ padding: 16 }}>
                  <div className="t-headline" style={{ marginBottom: 10 }}>
                    Weekly Cost Mix
                  </div>
                  {activeReport && <CostMixBar costMix={activeReport.costMix} />}
                </div>

                {game && (
                  <div className="content-card" style={{ padding: 16 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        marginBottom: 4,
                      }}
                    >
                      <div className="t-headline">
                        World Economy ·{' '}
                        <span style={{ textTransform: 'capitalize', color: 'var(--tint-text)' }}>
                          {game.economy.phase}
                        </span>
                      </div>
                      <span className="t-micro t-num">
                        Demand {game.economy.demandMultiplier >= 1 ? '+' : ''}
                        {Math.round((game.economy.demandMultiplier - 1) * 100)}% · Leases{' '}
                        {game.economy.leaseRateMultiplier >= 1 ? '+' : ''}
                        {Math.round((game.economy.leaseRateMultiplier - 1) * 100)}%
                      </span>
                    </div>
                    <p className="t-caption" style={{ margin: '0 0 8px' }}>
                      {ECON_COPY[game.economy.phase]}
                    </p>
                    <SparklineChart
                      values={game.history.map((h) => h.netProfit)}
                      label="Weekly net profit trend"
                      color="var(--tint)"
                      height={44}
                      showZeroLine
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

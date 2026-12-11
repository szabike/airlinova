import type { WorldDataset } from '@/data/worldLoader';
import { formatGameWeek } from '@/sim/engine';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Glass, Popover, SegmentedControl } from '@/ui';
import { formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import {
  Bell,
  BookOpen,
  ChevronRight,
  Compass,
  FileBarChart2,
  FolderOpen,
  Home,
  MapPin,
  Menu,
  Palette,
  Pause,
  Play,
  PlusCircle,
  Search,
  Settings,
  SkipForward,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import './TopBar.css';

interface TopBarProps {
  world: WorldDataset | null;
  onNavigateStyleGuide: () => void;
  onNavigateNewGame: () => void;
  onNavigateHome: () => void;
}

const NEWS_FILTERS = [
  { value: 'all' as const, label: 'All' },
  { value: 'important' as const, label: 'Major' },
  { value: 'critical' as const, label: 'Critical' },
];

export function TopBar({
  world,
  onNavigateStyleGuide,
  onNavigateNewGame,
  onNavigateHome,
}: TopBarProps) {
  const setCommandPaletteOpen = useMapStore((s) => s.setCommandPaletteOpen);
  const setOverviewOpen = useMapStore((s) => s.setOverviewOpen);
  const setSettingsOpen = useMapStore((s) => s.setSettingsOpen);
  const toggleUiHidden = useMapStore((s) => s.toggleUiHidden);
  const showToast = useMapStore((s) => s.showToast);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const selectAirport = useMapStore((s) => s.selectAirport);

  const game = useGameStore((s) => s.game);
  const isAdvancingWeek = useGameStore((s) => s.isAdvancingWeek);
  const weekAnimProgress = useGameStore((s) => s.weekAnimProgress);
  const prevCashForAnim = useGameStore((s) => s.prevCashForAnim);
  const autoAdvance = useGameStore((s) => s.autoAdvance);
  const advanceWeek = useGameStore((s) => s.advanceWeek);
  const setAutoAdvance = useGameStore((s) => s.setAutoAdvance);
  const setWeeklyReportOpen = useGameStore((s) => s.setWeeklyReportOpen);
  const setSaveLoadOpen = useGameStore((s) => s.setSaveLoadOpen);
  const setHandbookOpen = useGameStore((s) => s.setHandbookOpen);
  const setOnboardingActive = useGameStore((s) => s.setOnboardingActive);

  const [menuOpen, setMenuOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [profitOpen, setProfitOpen] = useState(false);
  const [repOpen, setRepOpen] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [newsFilter, setNewsFilter] = useState<'all' | 'important' | 'critical'>('all');

  const player = game?.airlines.find((a) => a.isPlayer);
  const report = game?.lastReport;
  const targetCash = player?.cash ?? 10_000_000;
  const displayedCash = isAdvancingWeek
    ? prevCashForAnim + (targetCash - prevCashForAnim) * weekAnimProgress
    : targetCash;

  const projectedRouteProfit =
    report?.pnl.netProfit ?? player?.routes.reduce((s, r) => s + r.stats.fullyLoadedProfit, 0) ?? 0;

  const handleNextWeek = async () => {
    const nextReport = await advanceWeek();
    if (nextReport) {
      const sign = nextReport.pnl.netProfit >= 0 ? '▲' : '▼';
      showToast(
        `${formatGameWeek(nextReport.week)}: ${sign} ${formatMoneyCompact(nextReport.pnl.netProfit, true)} net · ${(nextReport.kpis.loadFactor * 100).toFixed(0)}% load`,
      );
    }
  };

  // Continuous Auto-Advance loop
  useEffect(() => {
    if (!autoAdvance || isAdvancingWeek) return;
    const timer = window.setTimeout(() => {
      void advanceWeek();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, isAdvancingWeek, advanceWeek]);

  return (
    <header className="topbar-wrap">
      <Glass elevation="chrome" radius="inspector" className="topbar">
        {/* Leading group: Brand menu + 3 live glanceable KPIs */}
        <div className="topbar__group">
          <Popover
            open={menuOpen}
            onOpenChange={setMenuOpen}
            ariaLabel="Airlinova menu"
            trigger={
              <button
                type="button"
                className="topbar__brand"
                aria-expanded={menuOpen}
                aria-label={`${player?.name ?? 'Airlinova'} menu`}
                onClick={() => setMenuOpen((v) => !v)}
              >
                <img
                  src="/icon-light.svg"
                  alt=""
                  width={28}
                  height={28}
                  className="topbar__brand-mark topbar__brand-mark--light"
                  aria-hidden="true"
                />
                <img
                  src="/icon.svg"
                  alt=""
                  width={28}
                  height={28}
                  className="topbar__brand-mark topbar__brand-mark--dark"
                  aria-hidden="true"
                />
                <span className="topbar__brand-name">{player?.name ?? 'Airlinova'}</span>
                <Menu
                  size={14}
                  strokeWidth={1.75}
                  style={{ color: 'var(--label-2)' }}
                  aria-hidden="true"
                />
              </button>
            }
          >
            <div className="topbar-menu-list">
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateNewGame();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <PlusCircle size={14} strokeWidth={1.75} aria-hidden="true" />
                  New Game
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateHome();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Home size={14} strokeWidth={1.75} aria-hidden="true" />
                  Homepage
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setSaveLoadOpen(true);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                  Save / Load
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                disabled={!report}
                onClick={() => {
                  setMenuOpen(false);
                  setWeeklyReportOpen(true);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FileBarChart2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  Weekly Report
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setOverviewOpen(true);
                }}
              >
                <span>Airline Overview</span>
                <span className="topbar__kbd">O</span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  toggleUiHidden();
                }}
              >
                <span>Hide Interface</span>
                <span className="topbar__kbd">H</span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setHandbookOpen(true);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                  Handbook &amp; Credits
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setOnboardingActive(true, true);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Compass size={14} strokeWidth={1.75} aria-hidden="true" />
                  First-Route Guide
                </span>
              </button>
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
              >
                <span>Settings</span>
                <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <hr className="sidebar__divider" style={{ margin: '4px 0', width: '100%' }} />
              <button
                type="button"
                className="topbar-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateStyleGuide();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Palette size={14} strokeWidth={1.75} aria-hidden="true" />
                  Design System (/styleguide)
                </span>
              </button>
            </div>
          </Popover>

          <span className="topbar__divider" aria-hidden="true" />

          {/* Live Cash KPI */}
          <Popover
            open={cashOpen}
            onOpenChange={setCashOpen}
            ariaLabel="Cash balance breakdown"
            trigger={
              <button
                type="button"
                className="topbar__kpi"
                aria-expanded={cashOpen}
                onClick={() => setCashOpen((v) => !v)}
              >
                <span className="topbar__kpi-label">Cash</span>
                <span
                  className="topbar__kpi-value"
                  style={{ color: displayedCash < 0 ? 'var(--loss-text)' : undefined }}
                >
                  {formatMoneyCompact(displayedCash)}
                </span>
              </button>
            }
          >
            <div style={{ minWidth: 230 }}>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Cash Balance
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Exact cash</span>
                <span className="t-callout t-num">{formatMoneyExact(targetCash)}</span>
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Last week Δ</span>
                <span
                  className="t-callout t-num"
                  style={{
                    color:
                      (report?.kpis.cashDelta ?? 0) >= 0
                        ? 'var(--profit-text)'
                        : 'var(--loss-text)',
                  }}
                >
                  {formatMoneyExact(report?.kpis.cashDelta ?? 0, true)}
                </span>
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Active routes / fleet</span>
                <span className="t-callout t-num">
                  {player?.routes.length ?? 0} / {player?.fleet.length ?? 0}
                </span>
              </div>
            </div>
          </Popover>

          {/* Live Profit/wk KPI */}
          <Popover
            open={profitOpen}
            onOpenChange={setProfitOpen}
            ariaLabel="Projected weekly profit breakdown"
            trigger={
              <button
                type="button"
                className="topbar__kpi topbar__kpi--profit"
                aria-expanded={profitOpen}
                onClick={() => setProfitOpen((v) => !v)}
              >
                <span className="topbar__kpi-label">Profit/wk</span>
                <span
                  className="topbar__kpi-value"
                  style={{
                    color:
                      projectedRouteProfit > 0
                        ? 'var(--profit-text)'
                        : projectedRouteProfit < 0
                          ? 'var(--loss-text)'
                          : 'var(--label-2)',
                  }}
                >
                  {projectedRouteProfit > 0 ? '▲ ' : projectedRouteProfit < 0 ? '▼ ' : ''}
                  {formatMoneyCompact(projectedRouteProfit, true)}
                </span>
              </button>
            }
          >
            <div style={{ minWidth: 240 }}>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Weekly P&amp;L Breakdown
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Revenue</span>
                <span className="t-callout t-num">
                  {formatMoneyExact(report?.pnl.revenue ?? 0)}
                </span>
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Route operating profit</span>
                <span className="t-callout t-num">
                  {formatMoneyExact(report?.pnl.routeOperatingProfit ?? 0, true)}
                </span>
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">Fixed, overhead &amp; tax</span>
                <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                  {formatMoneyExact(
                    -((report?.pnl.fixedAndOverhead ?? 0) + (report?.pnl.corporateTax ?? 0)),
                  )}
                </span>
              </div>
              {report && (
                <div style={{ marginTop: 8 }}>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    onClick={() => {
                      setProfitOpen(false);
                      setWeeklyReportOpen(true);
                    }}
                  >
                    Open full Weekly Report
                  </Button>
                </div>
              )}
            </div>
          </Popover>

          {/* Live Reputation KPI */}
          <Popover
            open={repOpen}
            onOpenChange={setRepOpen}
            ariaLabel="Airline reputation breakdown"
            trigger={
              <button
                type="button"
                className="topbar__kpi topbar__kpi--rep"
                aria-expanded={repOpen}
                onClick={() => setRepOpen((v) => !v)}
              >
                <span className="topbar__kpi-label">Reputation</span>
                <span className="topbar__kpi-value">{Math.round(player?.reputation ?? 68)} ▲</span>
              </button>
            }
          >
            <div style={{ minWidth: 210 }}>
              <div className="t-headline" style={{ marginBottom: 6 }}>
                Reputation &amp; Operations
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">On-time performance</span>
                <span className="t-callout t-num">{player?.otp ?? 91}%</span>
              </div>
              <div className="topbar-kpi-row">
                <span className="t-caption">World economy</span>
                <span className="t-callout" style={{ textTransform: 'capitalize' }}>
                  {game?.economy.phase ?? 'expanding'}
                </span>
              </div>
            </div>
          </Popover>
        </div>

        {/* Center group: Live Date & Time controls */}
        <div className="topbar__group">
          <div className="topbar__date">
            <span className="t-headline t-num">
              {formatGameWeek(
                game?.week ?? 1,
                game?.era === 'historical' ? game.startYear : undefined,
              )}
            </span>
            <span className="t-micro t-num">
              Fuel {(game?.fuel.index ?? 1).toFixed(2)}× · $
              {(game?.fuel.pricePerLiterUsd ?? 1.45).toFixed(2)}/L
            </span>
          </div>

          <Button
            roleVariant="primary"
            size="sm"
            shape="capsule"
            disabled={isAdvancingWeek || Boolean(player?.bankrupt)}
            leadingIcon={<SkipForward size={14} strokeWidth={2} aria-hidden="true" />}
            onClick={() => void handleNextWeek()}
          >
            {isAdvancingWeek ? 'Flying…' : 'Next Week'}
          </Button>

          <Button
            roleVariant="normal"
            size="sm"
            shape="capsule"
            className="topbar__auto-btn"
            aria-pressed={autoAdvance}
            aria-label={autoAdvance ? 'Pause auto-advance' : 'Enable auto-advance'}
            leadingIcon={
              autoAdvance ? (
                <Pause size={13} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Play size={13} strokeWidth={2} aria-hidden="true" />
              )
            }
            onClick={() => setAutoAdvance(!autoAdvance)}
          >
            {autoAdvance ? '1×' : 'Auto'}
          </Button>
        </div>

        {/* Trailing group: Search, Notifications, Settings */}
        <div className="topbar__group">
          <button
            type="button"
            className="topbar__search"
            onClick={() => setCommandPaletteOpen(true)}
          >
            <span className="topbar__search-inner">
              <Search size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="topbar__search-label">Search airports</span>
            </span>
            <span className="topbar__kbd" aria-hidden="true">
              ⌘K
            </span>
          </button>

          <Popover
            open={newsOpen}
            onOpenChange={setNewsOpen}
            align="end"
            ariaLabel="Notifications and news"
            trigger={
              <div className="topbar__bell-wrap">
                <Button
                  roleVariant="plain"
                  size="sm"
                  iconOnly
                  shape="capsule"
                  aria-label="Notifications"
                  aria-expanded={newsOpen}
                  onClick={() => setNewsOpen((v) => !v)}
                >
                  <Bell size={16} strokeWidth={1.75} aria-hidden="true" />
                </Button>
                {(game?.recentEvents.length ?? 0) > 0 && (
                  <span className="topbar__bell-badge" aria-hidden="true" />
                )}
              </div>
            }
          >
            <div style={{ width: 320 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span className="t-headline">News &amp; World Alerts</span>
                <span className="t-caption">{game?.disruptions.length ?? 0} active events</span>
              </div>
              <div style={{ marginBottom: 8 }}>
                <SegmentedControl
                  label="Filter news alerts"
                  options={NEWS_FILTERS}
                  value={newsFilter}
                  onChange={setNewsFilter}
                  fullWidth
                />
              </div>
              <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                {(game?.recentEvents ?? [])
                  .filter((ev) => {
                    if (newsFilter === 'all') return true;
                    if (newsFilter === 'critical') return ev.severity === 'critical';
                    return ev.severity === 'important' || ev.severity === 'critical';
                  })
                  .slice(0, 10)
                  .map((ev) => (
                    <div
                      key={ev.id}
                      className="topbar-kpi-row"
                      style={{ flexDirection: 'column', gap: 3, alignItems: 'stretch' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span
                          className="t-callout"
                          style={{
                            fontWeight: 600,
                            color:
                              ev.severity === 'critical'
                                ? 'var(--loss-text)'
                                : ev.severity === 'important'
                                  ? 'var(--warn-text)'
                                  : 'var(--label)',
                          }}
                        >
                          {ev.title}
                        </span>
                        {ev.airportId && (
                          <Button
                            size="sm"
                            roleVariant="plain"
                            leadingIcon={<MapPin size={11} aria-hidden="true" />}
                            onClick={() => {
                              const ap = world?.airportsByIata.get(ev.airportId ?? '');
                              if (ap) {
                                selectAirport(ap.iata);
                                requestCamera({
                                  lon: ap.lon,
                                  lat: ap.lat,
                                  zoom: 5,
                                  withInspectorOffset: true,
                                });
                              }
                              setNewsOpen(false);
                            }}
                          >
                            {ev.airportId}
                          </Button>
                        )}
                      </div>
                      <span className="t-caption">{ev.detail}</span>
                    </div>
                  ))}
              </div>
            </div>
          </Popover>

          <Button
            roleVariant="plain"
            size="sm"
            iconOnly
            shape="capsule"
            aria-label="Open settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      </Glass>
    </header>
  );
}

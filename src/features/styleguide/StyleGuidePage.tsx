import worldMetadata from '@/data/metadata.json';
import { useThemeStore } from '@/state/themeStore';
import type { AppearanceMode } from '@/state/themeStore';
import {
  AircraftGlyph,
  Button,
  Glass,
  Inspector,
  Popover,
  SegmentedControl,
  Sheet,
  Sidebar,
} from '@/ui';
import type { AircraftSizeClass, InspectorSide, SidebarSection } from '@/ui';
import {
  Compass,
  Eye,
  Flame,
  Gauge,
  Globe,
  Info,
  Layers,
  Lightbulb,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import './StyleGuidePage.css';

const APPEARANCE_OPTIONS = [
  { value: 'system' as const, label: 'System' },
  { value: 'light' as const, label: 'Light' },
  { value: 'dark' as const, label: 'Dark' },
];

const BACKDROP_OPTIONS = [
  { value: 'ocean' as const, label: 'Bright Ocean' },
  { value: 'night' as const, label: 'Dark Night Side' },
  { value: 'muted' as const, label: 'Muted Basemap' },
];

const FLEET_TAB_OPTIONS = [
  { value: 'list' as const, label: 'List' },
  { value: 'type' as const, label: 'By Type' },
  { value: 'summary' as const, label: 'Summary' },
];

const AIRCRAFT_CLASSES: { id: AircraftSizeClass; label: string; example: string }[] = [
  { id: 'turboprop', label: 'Turboprop', example: 'Dash 8 Q400' },
  { id: 'regional', label: 'Regional Jet', example: 'E195-E2' },
  { id: 'narrow', label: 'Narrowbody', example: '737-800 / A321XLR' },
  { id: 'wide', label: 'Widebody', example: '787-9 / A350-900' },
  { id: 'freighter', label: 'Freighter', example: '777F / A350F' },
  { id: 'flagship', label: 'Flagship', example: 'A380-800 / 777-9' },
];

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    id: 'lenses',
    label: 'Lenses',
    items: [
      {
        id: 'network',
        label: 'Network',
        icon: <Globe size={18} strokeWidth={1.75} />,
        shortcut: '1',
      },
      {
        id: 'demand',
        label: 'Demand',
        icon: <Flame size={18} strokeWidth={1.75} />,
        shortcut: '2',
      },
      {
        id: 'operations',
        label: 'Operations',
        icon: <Gauge size={18} strokeWidth={1.75} />,
        shortcut: '3',
      },
      {
        id: 'competition',
        label: 'Competition',
        icon: <Compass size={18} strokeWidth={1.75} />,
        shortcut: '4',
      },
      {
        id: 'market',
        label: 'Market',
        icon: <Tag size={18} strokeWidth={1.75} />,
        hasAttentionDot: true,
        shortcut: '5',
      },
      {
        id: 'advisor',
        label: 'Advisor',
        icon: <Lightbulb size={18} strokeWidth={1.75} />,
        badge: 3,
        shortcut: '6',
      },
    ],
  },
];

const SYSTEM_SWATCHES = [
  { name: 'System Blue', token: '--sys-blue', role: 'Selection & Focus' },
  { name: 'Tint Fill (AA)', token: '--tint-fill', role: 'Primary Action' },
  { name: 'System Green', token: '--sys-green', role: 'Profit Signal' },
  { name: 'System Red', token: '--sys-red', role: 'Loss / Alert' },
  { name: 'System Orange', token: '--sys-orange', role: 'Marginal / Warn' },
  { name: 'System Yellow', token: '--sys-yellow', role: 'Attention Dot' },
  { name: 'Gray 1', token: '--gray', role: 'Neutral Marker' },
  { name: 'Gray 4', token: '--gray-4', role: 'Subtle Stroke' },
  { name: 'Background', token: '--bg', role: 'Base Layer' },
  { name: 'Elevated', token: '--bg-elevated', role: 'Content Card' },
];

export function StyleGuidePage({ onBackToMap }: { onBackToMap?: () => void } = {}) {
  const appearance = useThemeStore((s) => s.appearance);
  const reduceMotion = useThemeStore((s) => s.reduceMotion);
  const reduceTransparency = useThemeStore((s) => s.reduceTransparency);
  const increaseContrast = useThemeStore((s) => s.increaseContrast);
  const setAppearance = useThemeStore((s) => s.setAppearance);
  const setReduceMotion = useThemeStore((s) => s.setReduceMotion);
  const setReduceTransparency = useThemeStore((s) => s.setReduceTransparency);
  const setIncreaseContrast = useThemeStore((s) => s.setIncreaseContrast);
  const resetPreferences = useThemeStore((s) => s.resetPreferences);

  const [backdrop, setBackdrop] = useState<'ocean' | 'night' | 'muted'>('ocean');
  const [fleetTab, setFleetTab] = useState<'list' | 'type' | 'summary'>('list');
  const [selectedLens, setSelectedLens] = useState('network');
  const [sidebarCompact, setSidebarCompact] = useState(false);

  const [cashPopoverOpen, setCashPopoverOpen] = useState(false);
  const [profitPopoverOpen, setProfitPopoverOpen] = useState(false);

  const [mediumSheetOpen, setMediumSheetOpen] = useState(false);
  const [largeSheetOpen, setLargeSheetOpen] = useState(false);
  const [simulateUnsaved, setSimulateUnsaved] = useState(false);

  const [floatingInspectorOpen, setFloatingInspectorOpen] = useState(false);
  const [inspectorSide, setInspectorSide] = useState<InspectorSide>('trailing');
  const [pinnedToggle, setPinnedToggle] = useState(true);
  const [glyphBearing, setGlyphBearing] = useState(45);

  const isReducedMotionOn = reduceMotion === 'on';
  const isReducedGlassOn = reduceTransparency === 'on';
  const isHighContrastOn = increaseContrast === 'on';

  return (
    <div className="sg-page">
      <a className="skip-link" href="#styleguide-main">
        Skip to main content
      </a>

      {/* Floating Liquid Glass Toolbar */}
      <div className="sg-topbar-wrap">
        <Glass elevation="chrome" radius="inspector" className="sg-topbar">
          <div className="sg-brand">
            <img
              src="/icon-light.svg"
              alt=""
              width={32}
              height={32}
              className="sg-brand-mark sg-brand-mark--light"
              aria-hidden="true"
            />
            <img
              src="/icon.svg"
              alt=""
              width={32}
              height={32}
              className="sg-brand-mark sg-brand-mark--dark"
              aria-hidden="true"
            />
            <div>
              <div className="t-headline">Airlinova Design System</div>
              <div className="t-caption">Phase 0 Foundations · /styleguide</div>
            </div>
            {onBackToMap && (
              <Button size="sm" roleVariant="normal" onClick={onBackToMap}>
                Back to Map
              </Button>
            )}
          </div>

          <div
            className="sg-controls"
            role="group"
            aria-label="Appearance and accessibility toggles"
          >
            <SegmentedControl<AppearanceMode>
              label="Theme appearance"
              options={APPEARANCE_OPTIONS}
              value={appearance}
              onChange={setAppearance}
            />

            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={isReducedMotionOn}
              onClick={() => setReduceMotion(isReducedMotionOn ? 'off' : 'on')}
            >
              Reduce Motion
            </Button>

            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={isReducedGlassOn}
              onClick={() => setReduceTransparency(isReducedGlassOn ? 'off' : 'on')}
            >
              Reduce Glass
            </Button>

            <Button
              size="sm"
              roleVariant="normal"
              aria-pressed={isHighContrastOn}
              onClick={() => setIncreaseContrast(isHighContrastOn ? 'off' : 'on')}
            >
              High Contrast
            </Button>

            <Button
              size="sm"
              roleVariant="plain"
              iconOnly
              aria-label="Reset accessibility overrides to system defaults"
              title="Reset to system defaults"
              onClick={resetPreferences}
            >
              <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </Glass>
      </div>

      <main id="styleguide-main" className="sg-main">
        {/* Hero */}
        <header className="sg-hero">
          <div className="sg-hero__copy">
            <h1 className="t-large-title" style={{ margin: 0 }}>
              Liquid Glass &amp; Interface Foundations
            </h1>
            <p className="t-body" style={{ margin: '8px 0 0', color: 'var(--label-2)' }}>
              Two-layer discipline: Liquid Glass belongs exclusively to the functional chrome
              (toolbars, sidebars, popovers, sheets, inspectors). Content surfaces (maps, charts,
              tables) stay calm and opaque so routes and aircraft remain the focal point.
            </p>
          </div>
          <div className="sg-row">
            <span className="sg-status sg-status--profit">
              <TrendingUp size={13} strokeWidth={2} aria-hidden="true" />
              WCAG AA Ready
            </span>
            <span className="sg-status sg-status--accent">
              <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
              {worldMetadata.counts.airports.toLocaleString()} Airports Loaded
            </span>
          </div>
        </header>

        {/* 1. Glass over Map Contrast Lab */}
        <section className="sg-section" aria-labelledby="sec-glass">
          <div className="sg-section__head">
            <div>
              <h2 id="sec-glass" className="t-title-2" style={{ margin: 0 }}>
                1. Liquid Glass Materials (Over Worst-Case Map Backdrops)
              </h2>
              <p className="t-caption" style={{ margin: '4px 0 0' }}>
                Verify legibility over bright daytime ocean and dark night-side terminator. Nested
                cards inside glass automatically degrade to solid surface-2 with no double blur.
              </p>
            </div>
            <SegmentedControl
              label="Simulated map backdrop"
              options={BACKDROP_OPTIONS}
              value={backdrop}
              onChange={setBackdrop}
            />
          </div>

          <div className={`sg-map-stage sg-map-stage--${backdrop}`}>
            {/* Regular Glass */}
            <Glass
              variant="regular"
              elevation="chrome"
              radius="inspector"
              className="sg-glass-sample"
            >
              <div className="sg-stack">
                <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                  <span className="t-headline">Regular Glass</span>
                  <span className="sg-status sg-status--profit">▲ +$3.21M/wk</span>
                </div>
                <p className="t-caption" style={{ margin: 0 }}>
                  Default material for any floating surface carrying text or tabular metrics.
                </p>
                {/* Nested Glass automatically becomes solid --surface-2 */}
                <Glass radius="control" className="sg-nested-box">
                  <div className="t-callout">Nested card (auto-solid, no double blur)</div>
                  <div className="t-caption t-num">VIE → LHR · 14/wk · 82.4% load</div>
                </Glass>
              </div>
              <div className="sg-row">
                <Button roleVariant="primary" size="sm">
                  Launch route
                </Button>
                <Button roleVariant="normal" size="sm">
                  Inspect
                </Button>
              </div>
            </Glass>

            {/* Clear Glass (media-rich with 35%+ dark dim layer) */}
            <Glass
              variant="clear"
              elevation="chrome"
              radius="inspector"
              className="sg-glass-sample"
            >
              <div className="sg-stack">
                <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                  <span className="t-headline">Clear Glass (Dimmed)</span>
                  <span className="t-mono">0.74× FUEL</span>
                </div>
                <p className="t-caption" style={{ margin: 0 }}>
                  Reserved for lightweight map badges over rich imagery. Uses a dark dimming layer
                  so white text clears 7:1 contrast over bright ocean.
                </p>
              </div>
              <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                <span className="t-title-1 t-num">$70.79M</span>
                <span className="t-callout">Wk 3 · Oct · Y3</span>
              </div>
            </Glass>

            {/* Content Layer (Never Glass) */}
            <div className="content-card sg-glass-sample">
              <div className="sg-stack">
                <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                  <span className="t-headline">Content Layer (Opaque)</span>
                  <span className="sg-status sg-status--loss">▼ −$43K/wk</span>
                </div>
                <p className="t-caption" style={{ margin: 0 }}>
                  Charts, P&amp;L statements, and data tables stay flat and opaque for effortless
                  scanning.
                </p>
                <div className="sg-kpi-row">
                  <span className="t-caption">737-800 · 1,100 km</span>
                  <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
                    ▲ +$133K/wk
                  </span>
                </div>
              </div>
              <div className="sg-row">
                <span className="sg-status sg-status--warn">! Fuel spike risk</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Semantic Color Tokens */}
        <section className="sg-section" aria-labelledby="sec-colors">
          <div className="sg-section__head">
            <h2 id="sec-colors" className="t-title-2" style={{ margin: 0 }}>
              2. Semantic Color System
            </h2>
            <span className="t-caption">
              Apple HIG verified RGB→hex tokens with Light, Dark, and Increased-Contrast mappings
            </span>
          </div>
          <div className="sg-swatch-grid">
            {SYSTEM_SWATCHES.map((sw) => (
              <div key={sw.token} className="sg-swatch">
                <span
                  className="sg-swatch__chip"
                  style={{ background: `var(${sw.token})` }}
                  aria-hidden="true"
                />
                <div style={{ minWidth: 0 }}>
                  <div className="t-callout">{sw.name}</div>
                  <div
                    className="t-caption"
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                  >
                    {sw.role}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Typography & Concentric Geometry */}
        <section className="sg-section" aria-labelledby="sec-type">
          <h2 id="sec-type" className="t-title-2" style={{ margin: 0 }}>
            3. Typography, Tabular Figures &amp; Concentric Radii
          </h2>
          <div className="sg-grid-2">
            <div className="content-card sg-card">
              <div className="sg-type-row">
                <span className="t-caption">Large Title · 26/32</span>
                <span className="t-large-title">Network Overview</span>
                <span className="t-mono">−0.02em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Title 1 · 22/26</span>
                <span className="t-title-1 t-num">$70,792,410</span>
                <span className="t-mono">−0.012em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Title 2 · 17/22</span>
                <span className="t-title-2">Vienna International (VIE)</span>
                <span className="t-mono">−0.026em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Headline · 13/16</span>
                <span className="t-headline">Projected weekly contribution</span>
                <span className="t-mono">−0.006em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Body · 13/18</span>
                <span className="t-body">
                  New routes mature over 16 weeks from 45% to 100% demand.
                </span>
                <span className="t-mono">−0.006em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Callout · 12/15 floor</span>
                <span className="t-callout t-num">▲ +$269K contrib · ▼ −$34K unhedged</span>
                <span className="t-mono">0em</span>
              </div>
              <div className="sg-type-row">
                <span className="t-caption">Mono · 12/16</span>
                <span className="t-mono">LOWW · VIE → EGLL · LHR · B738</span>
                <span className="t-mono">tnum</span>
              </div>
            </div>

            <div className="content-card sg-card sg-stack">
              <div>
                <h3 className="t-headline" style={{ margin: '0 0 4px' }}>
                  Concentric Geometry (inner = outer − padding)
                </h3>
                <p className="t-caption" style={{ margin: 0 }}>
                  Sheets (24px) → Inspector (20px) → Cards (16px) → Controls (10px) → Capsules.
                </p>
              </div>
              <div className="sg-concentric-outer">
                <div className="sg-concentric-mid">
                  <div className="sg-concentric-inner">
                    <span className="t-callout">Outer 24px − 8px = 16px − 6px = 10px</span>
                    <span className="t-mono">4pt grid</span>
                  </div>
                </div>
              </div>
              <div className="sg-stack" style={{ marginTop: 8 }}>
                <div className="t-headline">Dual-Channel Status Indicators</div>
                <div className="sg-row">
                  <span className="sg-status sg-status--profit">
                    <TrendingUp size={13} strokeWidth={2} aria-hidden="true" />
                    Profitable (+18.4%)
                  </span>
                  <span className="sg-status sg-status--warn">! Marginal (+1.2%)</span>
                  <span className="sg-status sg-status--loss">
                    <TrendingDown size={13} strokeWidth={2} aria-hidden="true" />
                    Losing (−$43K/wk)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Buttons & Segmented Control */}
        <section className="sg-section" aria-labelledby="sec-controls">
          <h2 id="sec-controls" className="t-title-2" style={{ margin: 0 }}>
            4. Buttons &amp; Segmented Control
          </h2>
          <div className="sg-grid-2">
            <div className="content-card sg-card sg-stack">
              <div className="t-headline">Button Roles &amp; States</div>
              <div className="sg-row">
                <Button roleVariant="primary" leadingIcon={<Plus size={15} strokeWidth={2} />}>
                  Launch route
                </Button>
                <Button roleVariant="normal">Order aircraft</Button>
                <Button roleVariant="cancel">Cancel</Button>
                <Button roleVariant="plain">Dismiss</Button>
                <Button roleVariant="destructive">Close route</Button>
              </div>
              <div className="t-headline" style={{ marginTop: 6 }}>
                Sizes, Toggle &amp; Disabled
              </div>
              <div className="sg-row">
                <Button size="sm" roleVariant="normal">
                  Small (28px)
                </Button>
                <Button size="md" roleVariant="normal">
                  Default (34px)
                </Button>
                <Button size="lg" roleVariant="primary" shape="capsule">
                  Next Week (44px)
                </Button>
                <Button
                  roleVariant="normal"
                  aria-pressed={pinnedToggle}
                  onClick={() => setPinnedToggle((v) => !v)}
                >
                  {pinnedToggle ? 'Pinned' : 'Pin hub'}
                </Button>
                <Button roleVariant="primary" disabled>
                  Insufficient slots
                </Button>
              </div>
            </div>

            <div className="content-card sg-card sg-stack">
              <div className="t-headline">Segmented Control (Spring Thumb + Arrow Keys)</div>
              <p className="t-caption" style={{ margin: 0 }}>
                Equal-width segments with critically damped spring indicator. Use Left/Right arrow
                keys when focused.
              </p>
              <div>
                <SegmentedControl
                  label="Fleet view mode"
                  options={FLEET_TAB_OPTIONS}
                  value={fleetTab}
                  onChange={setFleetTab}
                  fullWidth
                />
              </div>
              <div className="t-callout" style={{ color: 'var(--label-2)' }}>
                Active view:{' '}
                <strong style={{ color: 'var(--label)' }}>
                  {FLEET_TAB_OPTIONS.find((o) => o.value === fleetTab)?.label}
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Sidebar, Popover, Inspector & Sheet */}
        <section className="sg-section" aria-labelledby="sec-overlays">
          <h2 id="sec-overlays" className="t-title-2" style={{ margin: 0 }}>
            5. Sidebar, Popover, Inspector &amp; Sheet
          </h2>

          <div className="sg-grid-2">
            {/* Sidebar showcase */}
            <div className="content-card sg-card sg-stack">
              <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div className="t-headline">Mode List Sidebar</div>
                  <div className="t-caption">
                    Selected lens: <strong style={{ color: 'var(--label)' }}>{selectedLens}</strong>
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={sidebarCompact}
                  onClick={() => setSidebarCompact((v) => !v)}
                >
                  {sidebarCompact ? 'Expand labels' : 'Compact rail'}
                </Button>
              </div>

              <div className="sg-inspector-stage">
                <Sidebar
                  ariaLabel="Map lens navigation"
                  sections={SIDEBAR_SECTIONS}
                  selectedId={selectedLens}
                  onSelect={setSelectedLens}
                  compact={sidebarCompact}
                  footer={
                    <button
                      type="button"
                      className="sidebar__item"
                      onClick={() => setSidebarCompact((v) => !v)}
                    >
                      <span className="sidebar__icon" aria-hidden="true">
                        <Layers size={18} strokeWidth={1.75} />
                      </span>
                      <span className="sidebar__label">Layers</span>
                    </button>
                  }
                />

                <div className="sg-stack" style={{ flex: '1 1 200px' }}>
                  <div className="t-headline">Popovers (One at a Time)</div>
                  <p className="t-caption" style={{ margin: 0 }}>
                    Top-bar KPIs open compact glass popovers scaled from their trigger. Opening a
                    second popover automatically dismisses the first.
                  </p>
                  <div className="sg-row">
                    <Popover
                      open={cashPopoverOpen}
                      onOpenChange={setCashPopoverOpen}
                      ariaLabel="Cash breakdown"
                      trigger={
                        <Button
                          roleVariant="normal"
                          leadingIcon={<Info size={15} strokeWidth={1.75} />}
                          aria-expanded={cashPopoverOpen}
                          onClick={() => setCashPopoverOpen((v) => !v)}
                        >
                          Cash $70.79M
                        </Button>
                      }
                    >
                      <div className="sg-stack">
                        <div className="t-headline">Cash Breakdown</div>
                        <div className="sg-kpi-row">
                          <span className="t-caption">Opening cash</span>
                          <span className="t-callout t-num">$67.58M</span>
                        </div>
                        <div className="sg-kpi-row">
                          <span className="t-caption">Last week net</span>
                          <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
                            ▲ +$3.21M
                          </span>
                        </div>
                        <div className="sg-kpi-row">
                          <span className="t-caption">Lease deposits held</span>
                          <span className="t-callout t-num">$4.12M</span>
                        </div>
                      </div>
                    </Popover>

                    <Popover
                      open={profitPopoverOpen}
                      onOpenChange={setProfitPopoverOpen}
                      ariaLabel="Weekly profit breakdown"
                      trigger={
                        <Button
                          roleVariant="normal"
                          aria-expanded={profitPopoverOpen}
                          onClick={() => setProfitPopoverOpen((v) => !v)}
                        >
                          Profit/wk +$3.21M
                        </Button>
                      }
                    >
                      <div className="sg-stack">
                        <div className="t-headline">Projected Weekly P&amp;L</div>
                        <div className="sg-kpi-row">
                          <span className="t-caption">Route operating profit</span>
                          <span className="t-callout t-num">$5.14M</span>
                        </div>
                        <div className="sg-kpi-row">
                          <span className="t-caption">Fixed &amp; corporate tax</span>
                          <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                            ▼ −$1.93M
                          </span>
                        </div>
                      </div>
                    </Popover>
                  </div>

                  <div className="t-headline" style={{ marginTop: 8 }}>
                    Sheets &amp; Floating Inspector
                  </div>
                  <div className="sg-row">
                    <Button
                      roleVariant="primary"
                      size="sm"
                      onClick={() => setMediumSheetOpen(true)}
                    >
                      Medium Sheet
                    </Button>
                    <Button roleVariant="normal" size="sm" onClick={() => setLargeSheetOpen(true)}>
                      Large Overview Sheet
                    </Button>
                    <Button
                      roleVariant="normal"
                      size="sm"
                      aria-pressed={floatingInspectorOpen}
                      onClick={() => setFloatingInspectorOpen((v) => !v)}
                    >
                      {floatingInspectorOpen
                        ? 'Hide Floating Inspector'
                        : 'Open Floating Inspector'}
                    </Button>
                  </div>
                  <div className="sg-row">
                    <Button
                      size="sm"
                      roleVariant="plain"
                      leadingIcon={<SlidersHorizontal size={14} strokeWidth={1.75} />}
                      onClick={() =>
                        setInspectorSide((s) => (s === 'trailing' ? 'leading' : 'trailing'))
                      }
                    >
                      Inspector side: {inspectorSide}
                    </Button>
                    <Button
                      size="sm"
                      roleVariant="plain"
                      aria-pressed={simulateUnsaved}
                      onClick={() => setSimulateUnsaved((v) => !v)}
                    >
                      Sheet unsaved guard: {simulateUnsaved ? 'On' : 'Off'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Inline Inspector preview */}
            <div className="content-card sg-card sg-stack">
              <div className="t-headline">
                Inline Resizable Inspector (320–520px, drag left edge)
              </div>
              <div style={{ height: 340, display: 'flex', justifyContent: 'flex-end' }}>
                <Inspector
                  open={true}
                  floating={false}
                  side="trailing"
                  defaultWidth={360}
                  eyebrow={
                    <>
                      <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                        VIE · LOWW
                      </span>
                      <span className="sg-status sg-status--accent">Mega Hub</span>
                    </>
                  }
                  title="Vienna International"
                  subtitle="Austria · 3,600 m runway · UTC+1"
                  footer={
                    <>
                      <span className="t-caption t-num">Slots: 42 / 50 (1 gate)</span>
                      <Button roleVariant="primary" size="sm">
                        Open route
                      </Button>
                    </>
                  }
                >
                  <div className="sg-stack">
                    <div className="sg-kpi-row">
                      <span className="t-caption">Metro population</span>
                      <span className="t-callout t-num">5,800,000</span>
                    </div>
                    <div className="sg-kpi-row">
                      <span className="t-caption">Narrowbody landing fee</span>
                      <span className="t-callout t-num">$3,800</span>
                    </div>
                    <div className="sg-kpi-row">
                      <span className="t-caption">Weekly gate rent</span>
                      <span className="t-callout t-num">$38,000</span>
                    </div>
                    <div className="sg-kpi-row">
                      <span className="t-caption">Hub tier bonus</span>
                      <span className="t-callout" style={{ color: 'var(--profit-text)' }}>
                        ▲ +8 route quality
                      </span>
                    </div>
                  </div>
                </Inspector>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Custom Aircraft Silhouettes & World Data */}
        <section className="sg-section" aria-labelledby="sec-glyphs">
          <div className="sg-section__head">
            <div>
              <h2 id="sec-glyphs" className="t-title-2" style={{ margin: 0 }}>
                6. Aircraft Silhouettes &amp; Generated World Data
              </h2>
              <p className="t-caption" style={{ margin: '4px 0 0' }}>
                Original top-down vector glyphs rotated to route bearing, paired with our Phase 0
                open-data pipeline output.
              </p>
            </div>
            <Button
              size="sm"
              roleVariant="normal"
              leadingIcon={<Eye size={14} strokeWidth={1.75} />}
              onClick={() => setGlyphBearing((b) => (b + 45) % 360)}
            >
              Rotate bearing ({glyphBearing}°)
            </Button>
          </div>

          <div className="sg-glyph-grid">
            {AIRCRAFT_CLASSES.map((ac) => (
              <div key={ac.id} className="sg-glyph-card">
                <AircraftGlyph
                  sizeClass={ac.id}
                  size={28}
                  bearingDeg={glyphBearing}
                  style={{ color: 'var(--tint-text)' }}
                />
                <div className="t-headline">{ac.label}</div>
                <div className="t-caption">{ac.example}</div>
              </div>
            ))}
          </div>

          <div className="content-card sg-card">
            <div className="sg-grid-4">
              <div>
                <div className="t-caption">Scheduled Airports</div>
                <div className="t-title-1 t-num">
                  {worldMetadata.counts.airports.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="t-caption">Metro Demand Pools</div>
                <div className="t-title-1 t-num">
                  {worldMetadata.counts.metros.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="t-caption">Countries &amp; Territories</div>
                <div className="t-title-1 t-num">
                  {worldMetadata.counts.countries.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="t-caption">Aircraft Catalogue</div>
                <div className="t-title-1 t-num">{worldMetadata.counts.aircraftTypes} types</div>
              </div>
            </div>
            <p className="t-caption" style={{ margin: '14px 0 0' }}>
              Data sources:{' '}
              {worldMetadata.sources.map((s) => `${s.name} (${s.license})`).join(' · ')}. Ruleset{' '}
              {worldMetadata.ruleset}.
            </p>
          </div>
        </section>
      </main>

      {/* Interactive Floating Inspector */}
      <Inspector
        open={floatingInspectorOpen}
        onClose={() => setFloatingInspectorOpen(false)}
        side={inspectorSide}
        floating={true}
        eyebrow={<span className="t-mono">B738 · OE-MRD</span>}
        title="Route Planner Preview"
        subtitle="VIE → LHR · 1,274 km"
        footer={
          <>
            <Button roleVariant="cancel" size="sm" onClick={() => setFloatingInspectorOpen(false)}>
              Close
            </Button>
            <Button roleVariant="primary" size="sm" onClick={() => setFloatingInspectorOpen(false)}>
              Launch route
            </Button>
          </>
        }
      >
        <div className="sg-stack">
          <p className="t-body" style={{ margin: 0 }}>
            Floating inspectors sit on the {inspectorSide} edge with no modal scrim so you can keep
            panning the map and inspecting airports live.
          </p>
          <div className="sg-kpi-row">
            <span className="t-caption">Est. load factor</span>
            <span className="t-callout t-num">79.0%</span>
          </div>
          <div className="sg-kpi-row">
            <span className="t-caption">Weekly contribution</span>
            <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
              ▲ +$269,000
            </span>
          </div>
          <div className="sg-kpi-row">
            <span className="t-caption">Fully-loaded profit</span>
            <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
              ▲ +$133,000
            </span>
          </div>
        </div>
      </Inspector>

      {/* Medium Sheet */}
      <Sheet
        open={mediumSheetOpen}
        onClose={() => setMediumSheetOpen(false)}
        title="Order Aircraft"
        subtitle="Medium detent · drag grabber down or press Esc"
        detent="medium"
        doneLabel="Place order"
        onDone={() => setMediumSheetOpen(false)}
        hasUnsavedChanges={simulateUnsaved}
      >
        <div className="sg-stack">
          <p className="t-body" style={{ margin: 0 }}>
            Sheets handle scoped, brief tasks over a dimmed, pushed-back canvas. Cancel is always
            top-leading and the single prominent action is top-trailing.
          </p>
          <div className="content-card sg-card">
            <div className="sg-kpi-row">
              <span className="t-caption">Selected model</span>
              <span className="t-headline">Boeing 737-800 (189 seats)</span>
            </div>
            <div className="sg-kpi-row">
              <span className="t-caption">Weekly lease / 12-wk deposit</span>
              <span className="t-callout t-num">$68,000 / $816,000</span>
            </div>
            <div className="sg-kpi-row">
              <span className="t-caption">Estimated delivery wait</span>
              <span className="t-callout t-num">6 weeks</span>
            </div>
          </div>
        </div>
      </Sheet>

      {/* Large Sheet */}
      <Sheet
        open={largeSheetOpen}
        onClose={() => setLargeSheetOpen(false)}
        title="Airline Overview"
        subtitle="Large detent · max 1100×760"
        detent="large"
        cancelLabel="Close"
        doneLabel="Done"
      >
        <div className="sg-grid-3">
          <div className="content-card sg-card">
            <div className="t-caption">Cash Balance</div>
            <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
              $70.79M
            </div>
            <span className="sg-status sg-status--profit">▲ +$3.21M last wk</span>
          </div>
          <div className="content-card sg-card">
            <div className="t-caption">Load Factor</div>
            <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
              82.4%
            </div>
            <span className="sg-status sg-status--accent">41,820 pax/wk</span>
          </div>
          <div className="content-card sg-card">
            <div className="t-caption">Fuel Index</div>
            <div className="t-title-1 t-num" style={{ margin: '4px 0' }}>
              0.74×
            </div>
            <span className="sg-status sg-status--profit">▲ $214K saved/wk</span>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

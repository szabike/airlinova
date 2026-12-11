import type { WorldDataset } from '@/data/worldLoader';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { Button, FADE_REDUCED, SPRING_SNAPPY, SegmentedControl, getTransition } from '@/ui';
import { InsideGlassContext } from '@/ui/Glass';
import {
  Compass,
  EyeOff,
  Globe,
  MapPin,
  Plane,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import './CommandPalette.css';

interface CommandPaletteProps {
  world: WorldDataset | null;
  onNavigateStyleGuide: () => void;
}

type SearchScope = 'all' | 'airport' | 'aircraft' | 'rival' | 'command';

interface PaletteItem {
  id: string;
  group: 'Recent Airports' | 'Airports' | 'Aircraft' | 'Rivals' | 'Commands';
  title: string;
  subtitle: string;
  code?: string;
  onSelect: () => void;
}

const SCOPE_OPTIONS = [
  { value: 'all' as const, label: 'All' },
  { value: 'airport' as const, label: 'Airports' },
  { value: 'aircraft' as const, label: 'Aircraft' },
  { value: 'rival' as const, label: 'Rivals' },
  { value: 'command' as const, label: 'Commands' },
];

export function CommandPalette({ world, onNavigateStyleGuide }: CommandPaletteProps) {
  const open = useMapStore((s) => s.commandPaletteOpen);
  const setOpen = useMapStore((s) => s.setCommandPaletteOpen);
  const recentSearchIds = useMapStore((s) => s.recentSearchIds);
  const addRecentSearch = useMapStore((s) => s.addRecentSearch);
  const selectAirport = useMapStore((s) => s.selectAirport);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const toggleUiHidden = useMapStore((s) => s.toggleUiHidden);
  const setOverviewOpen = useMapStore((s) => s.setOverviewOpen);
  const setSettingsOpen = useMapStore((s) => s.setSettingsOpen);
  const setLens = useMapStore((s) => s.setLens);
  const showToast = useMapStore((s) => s.showToast);
  const game = useGameStore((s) => s.game);
  const setCompetitionInspectorOpen = useGameStore((s) => s.setCompetitionInspectorOpen);
  const setFocusedRivalId = useGameStore((s) => s.setFocusedRivalId);
  const setDemandInspectorOpen = useGameStore((s) => s.setDemandInspectorOpen);
  const setHandbookOpen = useGameStore((s) => s.setHandbookOpen);

  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setScope('all');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const commands: PaletteItem[] = useMemo(
    () => [
      {
        id: 'cmd-home',
        group: 'Commands',
        title: `Fly to Home Hub (${homeAirportId})`,
        subtitle: 'Center camera on your primary hub',
        code: 'Space',
        onSelect: () => {
          const home = world?.airportsByIata.get(homeAirportId);
          if (home) {
            selectAirport(home.iata, { lon: home.lon, lat: home.lat, zoom: 5.8 });
          }
        },
      },
      {
        id: 'cmd-reset',
        group: 'Commands',
        title: 'Reset Globe View',
        subtitle: 'North-up, home hub overview',
        code: 'R',
        onSelect: () => {
          const home = world?.airportsByIata.get(homeAirportId);
          requestCamera({
            lon: home?.lon ?? 16.5697,
            lat: home?.lat ?? 48.1103,
            zoom: 2.6,
            bearing: 0,
            pitch: 0,
          });
        },
      },
      {
        id: 'cmd-overview',
        group: 'Commands',
        title: 'Open Airline Overview',
        subtitle: 'KPIs, P&L summary, and Board status',
        code: 'O',
        onSelect: () => setOverviewOpen(true),
      },
      {
        id: 'cmd-demand',
        group: 'Commands',
        title: 'Open Demand Market Dossier',
        subtitle: 'Highlight demand heatmap & ranked top routes from your hubs',
        onSelect: () => {
          setLens('demand');
          setDemandInspectorOpen(true);
        },
      },
      {
        id: 'cmd-handbook',
        group: 'Commands',
        title: 'Open Airlinova Handbook & Credits',
        subtitle: 'Searchable mechanics reference & data attributions',
        onSelect: () => setHandbookOpen(true),
      },
      {
        id: 'cmd-hide',
        group: 'Commands',
        title: 'Hide Interface Chrome',
        subtitle: 'Show pure full-bleed globe',
        code: 'H',
        onSelect: () => toggleUiHidden(),
      },
      {
        id: 'cmd-settings',
        group: 'Commands',
        title: 'Open Settings & Accessibility',
        subtitle: 'Appearance, glass, motion, units, inspector side',
        onSelect: () => setSettingsOpen(true),
      },
      {
        id: 'cmd-styleguide',
        group: 'Commands',
        title: 'Open Design System (/styleguide)',
        subtitle: 'Inspect Liquid Glass tokens & components',
        onSelect: () => onNavigateStyleGuide(),
      },
    ],
    [
      homeAirportId,
      world,
      selectAirport,
      requestCamera,
      setOverviewOpen,
      setLens,
      setDemandInspectorOpen,
      setHandbookOpen,
      toggleUiHidden,
      setSettingsOpen,
      onNavigateStyleGuide,
    ],
  );

  const items: PaletteItem[] = useMemo(() => {
    // Support scope tokens like "airport:vie" or "aircraft:737"
    let effectiveScope = scope;
    let term = query.trim().toLowerCase();
    if (term.startsWith('airport:')) {
      effectiveScope = 'airport';
      term = term.slice('airport:'.length).trim();
    } else if (term.startsWith('aircraft:')) {
      effectiveScope = 'aircraft';
      term = term.slice('aircraft:'.length).trim();
    } else if (term.startsWith('rival:')) {
      effectiveScope = 'rival';
      term = term.slice('rival:'.length).trim();
    } else if (term.startsWith('command:')) {
      effectiveScope = 'command';
      term = term.slice('command:'.length).trim();
    }

    const results: PaletteItem[] = [];

    if (!term) {
      // Recents & suggestions before typing (Apple HIG Search)
      if (effectiveScope === 'all' || effectiveScope === 'airport') {
        for (const iata of recentSearchIds) {
          const ap = world?.airportsByIata.get(iata);
          if (!ap) continue;
          results.push({
            id: `recent-${ap.iata}`,
            group: 'Recent Airports',
            title: `${ap.city} - ${ap.name}`,
            subtitle: `${ap.countryId} · ${ap.tier} · ${ap.runwayM.toLocaleString()} m runway`,
            code: ap.iata,
            onSelect: () => {
              addRecentSearch(ap.iata);
              selectAirport(ap.iata, { lon: ap.lon, lat: ap.lat, zoom: 6.2 });
            },
          });
        }
      }
      if (effectiveScope === 'all' || effectiveScope === 'command') {
        results.push(...commands);
      }
      if (effectiveScope === 'rival' && game) {
        for (const rv of game.airlines.filter((a) => !a.isPlayer && !a.liquidated).slice(0, 10)) {
          results.push({
            id: `rival-${rv.id}`,
            group: 'Rivals',
            title: rv.name,
            subtitle: `Hub ${rv.homeAirportId} · ${rv.routes.length} routes · ${rv.personality ?? 'balanced'}`,
            code: rv.homeAirportId,
            onSelect: () => {
              setLens('competition');
              setFocusedRivalId(rv.id);
              setCompetitionInspectorOpen(true, 'rivals');
              const ap = world?.airportsByIata.get(rv.homeAirportId);
              if (ap) {
                requestCamera({ lon: ap.lon, lat: ap.lat, zoom: 4.5, withInspectorOffset: true });
              }
            },
          });
        }
      }
      if (effectiveScope === 'aircraft' && world) {
        for (const ac of world.aircraft.slice(0, 12)) {
          results.push({
            id: `ac-${ac.id}`,
            group: 'Aircraft',
            title: `${ac.manufacturer} ${ac.model}`,
            subtitle: `${ac.seatsMax} seats · ${ac.rangeKm.toLocaleString()} km · $${(ac.leaseWeekUsd / 1000).toFixed(0)}K/wk lease`,
            code: ac.class,
            onSelect: () => {
              setLens('market');
              showToast(`${ac.manufacturer} ${ac.model}: ${ac.rangeKm.toLocaleString()} km range.`);
            },
          });
        }
      }
      return results;
    }

    // Active query filtering
    if ((effectiveScope === 'all' || effectiveScope === 'airport') && world) {
      const exact: PaletteItem[] = [];
      const prefix: PaletteItem[] = [];
      const contains: PaletteItem[] = [];

      for (const ap of world.airports) {
        const iataL = ap.iata.toLowerCase();
        const icaoL = ap.icao.toLowerCase();
        const cityL = ap.city.toLowerCase();
        const nameL = ap.name.toLowerCase();

        const makeItem = (): PaletteItem => ({
          id: `ap-${ap.iata}`,
          group: 'Airports',
          title: `${ap.city} - ${ap.name}`,
          subtitle: `${ap.countryId} · ${ap.tier} · ${ap.runwayM.toLocaleString()} m runway`,
          code: ap.iata,
          onSelect: () => {
            addRecentSearch(ap.iata);
            selectAirport(ap.iata, { lon: ap.lon, lat: ap.lat, zoom: 6.4 });
          },
        });

        if (iataL === term || icaoL === term) {
          exact.push(makeItem());
        } else if (iataL.startsWith(term) || cityL.startsWith(term)) {
          if (prefix.length < 14) prefix.push(makeItem());
        } else if (nameL.includes(term) || cityL.includes(term)) {
          if (contains.length < 10) contains.push(makeItem());
        }
      }
      results.push(...exact, ...prefix, ...contains);
    }

    if ((effectiveScope === 'all' || effectiveScope === 'rival') && game) {
      let rCount = 0;
      for (const rv of game.airlines) {
        if (rv.isPlayer || rv.liquidated) continue;
        const hay = `${rv.name} ${rv.homeAirportId} ${rv.personality ?? ''}`.toLowerCase();
        if (hay.includes(term)) {
          results.push({
            id: `rival-${rv.id}`,
            group: 'Rivals',
            title: rv.name,
            subtitle: `Hub ${rv.homeAirportId} · ${rv.routes.length} routes · ${rv.personality ?? 'balanced'}`,
            code: rv.homeAirportId,
            onSelect: () => {
              setLens('competition');
              setFocusedRivalId(rv.id);
              setCompetitionInspectorOpen(true, 'rivals');
              const ap = world?.airportsByIata.get(rv.homeAirportId);
              if (ap) {
                requestCamera({ lon: ap.lon, lat: ap.lat, zoom: 4.5, withInspectorOffset: true });
              }
            },
          });
          rCount += 1;
          if (rCount >= 8) break;
        }
      }
    }

    if ((effectiveScope === 'all' || effectiveScope === 'aircraft') && world) {
      let count = 0;
      for (const ac of world.aircraft) {
        const hay = `${ac.manufacturer} ${ac.model} ${ac.family} ${ac.class}`.toLowerCase();
        if (hay.includes(term)) {
          results.push({
            id: `ac-${ac.id}`,
            group: 'Aircraft',
            title: `${ac.manufacturer} ${ac.model}`,
            subtitle: `${ac.seatsMax} seats · ${ac.rangeKm.toLocaleString()} km · $${(ac.leaseWeekUsd / 1000).toFixed(0)}K/wk lease`,
            code: ac.class,
            onSelect: () => {
              setLens('market');
              showToast(`${ac.manufacturer} ${ac.model}: ${ac.rangeKm.toLocaleString()} km range.`);
            },
          });
          count += 1;
          if (count >= 8) break;
        }
      }
    }

    if (effectiveScope === 'all' || effectiveScope === 'command') {
      for (const cmd of commands) {
        if (`${cmd.title} ${cmd.subtitle}`.toLowerCase().includes(term)) {
          results.push(cmd);
        }
      }
    }

    return results.slice(0, 24);
  }, [
    query,
    scope,
    recentSearchIds,
    world,
    game,
    commands,
    addRecentSearch,
    selectAirport,
    requestCamera,
    setLens,
    setFocusedRivalId,
    setCompetitionInspectorOpen,
    showToast,
  ]);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, items.length - 1));

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = items[safeActiveIndex];
      if (chosen) {
        setOpen(false);
        chosen.onSelect();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    }
  };

  const renderIcon = (group: PaletteItem['group'], id: string) => {
    if (group === 'Airports' || group === 'Recent Airports') {
      return <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (group === 'Aircraft') {
      return <Plane size={15} strokeWidth={1.75} aria-hidden="true" />;
    }
    if (id.includes('reset')) return <RotateCcw size={15} strokeWidth={1.75} aria-hidden="true" />;
    if (id.includes('hide')) return <EyeOff size={15} strokeWidth={1.75} aria-hidden="true" />;
    if (id.includes('settings'))
      return <Settings size={15} strokeWidth={1.75} aria-hidden="true" />;
    if (id.includes('demand')) return <Compass size={15} strokeWidth={1.75} aria-hidden="true" />;
    return <Globe size={15} strokeWidth={1.75} aria-hidden="true" />;
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="palette-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? FADE_REDUCED : { duration: 0.16 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search airports, aircraft, and commands"
            className="glass glass--sheet palette-shell"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={reducedMotion ? FADE_REDUCED : getTransition(false, SPRING_SNAPPY)}
          >
            <InsideGlassContext.Provider value={true}>
              <div className="palette-input-row">
                <Search
                  size={17}
                  strokeWidth={1.75}
                  style={{ color: 'var(--label-2)' }}
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  type="text"
                  className="palette-input"
                  placeholder="Search airports, cities, aircraft, commands…"
                  aria-label="Search airports, cities, aircraft, and commands"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleKeyDown}
                />
                <Button
                  roleVariant="plain"
                  size="sm"
                  iconOnly
                  shape="capsule"
                  aria-label="Close search"
                  onClick={() => setOpen(false)}
                >
                  <X size={15} strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>

              <div className="palette-scopes">
                <SegmentedControl<SearchScope>
                  label="Search scope"
                  options={SCOPE_OPTIONS}
                  value={scope}
                  onChange={(next) => {
                    setScope(next);
                    setActiveIndex(0);
                  }}
                />
              </div>

              <div
                className="palette-results scroll-edge-mask"
                role="listbox"
                tabIndex={-1}
                aria-label="Search results"
              >
                {items.length === 0 ? (
                  <div className="t-caption" style={{ padding: '24px 12px', textAlign: 'center' }}>
                    No matches for “{query}”. Try an IATA code like VIE, LHR, JFK, or HND.
                  </div>
                ) : (
                  items.map((item, idx) => {
                    const prevGroup = idx > 0 ? items[idx - 1]?.group : null;
                    const showGroup = item.group !== prevGroup;
                    const selected = idx === safeActiveIndex;
                    return (
                      <div key={item.id}>
                        {showGroup && <div className="palette-group-label">{item.group}</div>}
                        <button
                          type="button"
                          role="option"
                          aria-selected={selected}
                          className="palette-row"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            setOpen(false);
                            item.onSelect();
                          }}
                        >
                          <div className="palette-row__left">
                            {renderIcon(item.group, item.id)}
                            <div style={{ minWidth: 0 }}>
                              <div className="palette-row__title">{item.title}</div>
                              <div className="palette-row__sub">{item.subtitle}</div>
                            </div>
                          </div>
                          {item.code && <span className="t-mono">{item.code}</span>}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="palette-footer">
                <span>Tip: prefix with airport: or aircraft:</span>
                <span className="t-mono">↑↓ navigate · ↵ select · Esc close</span>
              </div>
            </InsideGlassContext.Provider>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

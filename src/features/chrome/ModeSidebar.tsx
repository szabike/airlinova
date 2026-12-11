import type { WorldDataset } from '@/data/worldLoader';
import type { Aircraft } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import type { InterfaceLayers, LayerPreset, LensId, WorldLayers } from '@/state/mapStore';
import { Button, Glass, SegmentedControl, Sidebar } from '@/ui';
import type { SidebarSection } from '@/ui';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  CloudLightning,
  Compass,
  DollarSign,
  EyeOff,
  Flame,
  Gauge,
  Globe,
  Hash,
  Layers,
  Lightbulb,
  MapPin,
  Moon,
  Percent,
  RotateCcw,
  Route,
  Tag,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import './ModeSidebar.css';

interface ModeSidebarProps {
  world: WorldDataset | null;
}

const LENS_SECTIONS: SidebarSection[] = [
  {
    id: 'lenses',
    label: 'Lenses',
    items: [
      {
        id: 'network',
        label: 'Network',
        icon: <Globe size={17} strokeWidth={1.75} />,
      },
      {
        id: 'demand',
        label: 'Demand',
        icon: <Flame size={17} strokeWidth={1.75} />,
      },
      {
        id: 'operations',
        label: 'Operations',
        icon: <Gauge size={17} strokeWidth={1.75} />,
      },
      {
        id: 'competition',
        label: 'Competition',
        icon: <Compass size={17} strokeWidth={1.75} />,
      },
      {
        id: 'market',
        label: 'Market',
        icon: <Tag size={17} strokeWidth={1.75} />,
        hasAttentionDot: true,
      },
      {
        id: 'advisor',
        label: 'Advisor',
        icon: <Lightbulb size={17} strokeWidth={1.75} />,
      },
    ],
  },
];

const PRESET_OPTIONS = [
  { value: 'clean' as const, label: 'Clean' },
  { value: 'analyst' as const, label: 'Analyst' },
  { value: 'cinematic' as const, label: 'Cinema' },
];

const WORLD_LAYER_ITEMS: { key: keyof WorldLayers; label: string; icon: typeof Route }[] = [
  { key: 'routes', label: 'Routes', icon: Route },
  { key: 'profitColoring', label: 'Profit', icon: DollarSign },
  { key: 'loadFactorColoring', label: 'Load %', icon: Percent },
  { key: 'frequencyLabels', label: 'Freq', icon: Hash },
  { key: 'rivalRoutes', label: 'Rivals', icon: Compass },
  { key: 'demandHeat', label: 'Demand', icon: Flame },
  { key: 'airportTiers', label: 'Airports', icon: MapPin },
  { key: 'dayNight', label: 'Day/Night', icon: Moon },
  { key: 'weatherDisruptions', label: 'Weather', icon: CloudLightning },
  { key: 'placeLabels', label: 'Labels', icon: Type },
];

const INTERFACE_LAYER_ITEMS: { key: keyof InterfaceLayers; label: string }[] = [
  { key: 'ticker', label: 'Ticker' },
  { key: 'dock', label: 'Action Dock' },
  { key: 'perfHud', label: 'FPS HUD' },
];

const EMPTY_FLEET: Aircraft[] = [];

export function ModeSidebar({ world }: ModeSidebarProps) {
  const activeLens = useMapStore((s) => s.activeLens);
  const setLens = useMapStore((s) => s.setLens);
  const layersOpen = useMapStore((s) => s.layersOpen);
  const toggleLayersOpen = useMapStore((s) => s.toggleLayersOpen);
  const worldLayers = useMapStore((s) => s.worldLayers);
  const interfaceLayers = useMapStore((s) => s.interfaceLayers);
  const toggleWorldLayer = useMapStore((s) => s.toggleWorldLayer);
  const toggleInterfaceLayer = useMapStore((s) => s.toggleInterfaceLayer);
  const applyLayerPreset = useMapStore((s) => s.applyLayerPreset);
  const toggleUiHidden = useMapStore((s) => s.toggleUiHidden);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const routeAircraftFilter = useMapStore((s) => s.routeAircraftFilter);
  const setRouteAircraftFilter = useMapStore((s) => s.setRouteAircraftFilter);
  const setInspectorOpen = useMapStore((s) => s.setInspectorOpen);
  const playerFleet = useGameStore(
    (s) => s.game?.airlines.find((a) => a.isPlayer)?.fleet ?? EMPTY_FLEET,
  );
  const fleetFamilies = useMemo(() => {
    if (!world) return [] as string[];
    const set = new Set<string>();
    for (const ac of playerFleet) {
      const t = world.aircraft.find((x) => x.id === ac.typeId);
      if (t) set.add(t.family);
    }
    return Array.from(set).sort();
  }, [playerFleet, world]);
  const advisorTipsCount = useGameStore((s) => s.advisorTips.length);
  const hasLiquidation = useGameStore((s) => (s.game?.liquidationOffers.length ?? 0) > 0);
  const setFleetInspectorOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const setCompetitionInspectorOpen = useGameStore((s) => s.setCompetitionInspectorOpen);
  const setAdvisorInspectorOpen = useGameStore((s) => s.setAdvisorInspectorOpen);
  const setDemandInspectorOpen = useGameStore((s) => s.setDemandInspectorOpen);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const closeRoutePlanner = useGameStore((s) => s.closeRoutePlanner);
  const setSelectedRouteId = useGameStore((s) => s.setSelectedRouteId);

  const lensSections = useMemo<SidebarSection[]>(
    () =>
      LENS_SECTIONS.map((sec) => ({
        ...sec,
        items: sec.items.map((item) => {
          if (item.id === 'advisor') {
            return { ...item, badge: advisorTipsCount > 0 ? advisorTipsCount : undefined };
          }
          if (item.id === 'competition') {
            return { ...item, hasAttentionDot: hasLiquidation };
          }
          return item;
        }),
      })),
    [advisorTipsCount, hasLiquidation],
  );

  const [preset, setPreset] = useState<LayerPreset>('clean');
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1180,
  );

  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 1180);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleResetView = () => {
    const home = world?.airportsByIata.get(homeAirportId);
    requestCamera({
      lon: home?.lon ?? 16.5697,
      lat: home?.lat ?? 48.1103,
      zoom: 2.6,
      bearing: 0,
      pitch: 0,
      withInspectorOffset: false,
    });
  };

  // Dock the Lenses rail on the opposite edge of the floating Inspector so they never collide
  const railSideClass =
    inspectorSide === 'leading' ? 'mode-rail-stack--trailing' : 'mode-rail-stack--leading';

  const closeOtherInspectors = () => {
    setInspectorOpen(false);
    closeRoutePlanner();
    setSelectedRouteId(null);
    setFleetInspectorOpen(false);
    setCompetitionInspectorOpen(false);
    setAdvisorInspectorOpen(false);
    setDemandInspectorOpen(false);
  };

  const handleSelectLens = (id: string) => {
    const lens = id as LensId;
    setLens(lens);
    if (lens === 'demand') {
      closeOtherInspectors();
      setDemandInspectorOpen(true);
    } else if (lens === 'operations') {
      closeOtherInspectors();
      setFleetInspectorOpen(true);
    } else if (lens === 'competition') {
      closeOtherInspectors();
      setCompetitionInspectorOpen(true);
    } else if (lens === 'advisor') {
      closeOtherInspectors();
      setAdvisorInspectorOpen(true);
    } else if (lens === 'market') {
      setMarketOpen(true);
    }
  };

  return (
    <div className={['mode-rail-stack', railSideClass].join(' ')}>
      <Sidebar
        ariaLabel="Map lenses"
        sections={lensSections}
        selectedId={activeLens}
        onSelect={handleSelectLens}
        compact={compact}
        footer={
          <>
            <button
              type="button"
              className="sidebar__item"
              aria-expanded={layersOpen}
              title={compact ? 'Layers' : undefined}
              aria-label={compact ? 'Toggle layers panel' : undefined}
              onClick={toggleLayersOpen}
            >
              <span className="sidebar__icon" aria-hidden="true">
                <Layers size={17} strokeWidth={1.75} />
              </span>
              <span className="sidebar__label">Layers</span>
              {!compact &&
                (layersOpen ? (
                  <ChevronUp size={14} strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
                ))}
            </button>
            <button
              type="button"
              className="sidebar__item"
              title={compact ? 'Hide UI (H)' : undefined}
              aria-label={compact ? 'Hide UI' : undefined}
              onClick={toggleUiHidden}
            >
              <span className="sidebar__icon" aria-hidden="true">
                <EyeOff size={17} strokeWidth={1.75} />
              </span>
              <span className="sidebar__label">Hide UI</span>
              <span className="sidebar__shortcut" aria-hidden="true">
                H
              </span>
            </button>
          </>
        }
      />

      {layersOpen && (
        <Glass
          elevation="chrome"
          radius="inspector"
          className="layers-card"
          aria-label="Map layers"
        >
          <SegmentedControl<LayerPreset>
            label="Layer preset"
            options={PRESET_OPTIONS}
            value={preset}
            fullWidth
            onChange={(next) => {
              setPreset(next);
              applyLayerPreset(next);
            }}
          />

          <div>
            <div className="layers-card__section-title">World</div>
            <div className="layers-grid">
              {WORLD_LAYER_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = worldLayers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    className="layer-toggle"
                    aria-pressed={active}
                    onClick={() => toggleWorldLayer(item.key)}
                  >
                    <Icon size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="layers-card__section-title">Interface</div>
            <div className="layers-grid">
              {INTERFACE_LAYER_ITEMS.map((item) => {
                const active = interfaceLayers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    className="layer-toggle"
                    aria-pressed={active}
                    onClick={() => toggleInterfaceLayer(item.key)}
                  >
                    <Activity size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {fleetFamilies.length > 0 && (
            <div>
              <div className="layers-card__section-title">Route Aircraft Filter</div>
              <select
                aria-label="Filter map routes by aircraft family"
                className="rp-dest-input"
                style={{ minHeight: 30, fontSize: '0.75rem', width: '100%' }}
                value={routeAircraftFilter ?? ''}
                onChange={(e) => setRouteAircraftFilter(e.target.value || null)}
              >
                <option value="">All aircraft families</option>
                {fleetFamilies.map((fam) => (
                  <option key={fam} value={fam}>
                    {fam} only
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="layers-footer">
            <Button
              size="sm"
              roleVariant="normal"
              leadingIcon={<EyeOff size={13} strokeWidth={1.75} aria-hidden="true" />}
              onClick={toggleUiHidden}
            >
              Hide (H)
            </Button>
            <Button
              size="sm"
              roleVariant="normal"
              leadingIcon={<RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />}
              onClick={handleResetView}
            >
              Reset (R)
            </Button>
          </div>
        </Glass>
      )}
    </div>
  );
}

import type { WorldDataset } from '@/data/worldLoader';
import type { Aircraft, Airline, MapDisruption, Route } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { resolveReducedMotion, useThemeStore } from '@/state/themeStore';
import { Glass } from '@/ui';
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import {
  buildDisruptionZonesGeoJson,
  buildLiveFlightsGeoJson,
  buildSolarTerminatorGeoJson,
} from './globeEffects';
import {
  buildAirportGeoJson,
  buildDisruptionsGeoJson,
  buildGhostArcGeoJson,
  buildLiveRivalRoutesGeoJson,
  buildLiveRoutesGeoJson,
} from './layers/airportsGeoJson';
import { createMutedMapStyle } from './styles/mutedStyle';
import type { MapTheme } from './styles/mutedStyle';
import 'maplibre-gl/dist/maplibre-gl.css';
import './MapView.css';

// Ensure MapLibre GL v6 resolves its module worker in both Vite dev and production bundles
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface MapViewProps {
  world: WorldDataset | null;
}

const EMPTY_ROUTES: Route[] = [];
const EMPTY_FLEET: Aircraft[] = [];
const EMPTY_AIRLINES: Airline[] = [];
const EMPTY_DISRUPTIONS: MapDisruption[] = [];

function resolveMapTheme(appearance: 'system' | 'light' | 'dark'): MapTheme {
  if (appearance === 'light' || appearance === 'dark') return appearance;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function criticallyDampedEase(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function MapView({ world }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const lastCameraIdRef = useRef<number>(0);
  const styleReadyRef = useRef(false);
  const currentThemeRef = useRef<MapTheme>('light');

  const appearance = useThemeStore((s) => s.appearance);
  const reduceMotionPref = useThemeStore((s) => s.reduceMotion);
  const reducedMotion = resolveReducedMotion(reduceMotionPref);

  const selectedAirportId = useMapStore((s) => s.selectedAirportId);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const inspectorOpen = useMapStore((s) => s.inspectorOpen);
  const worldLayers = useMapStore((s) => s.worldLayers);
  const interfaceLayers = useMapStore((s) => s.interfaceLayers);
  const uiHidden = useMapStore((s) => s.uiHidden);
  const cameraRequest = useMapStore((s) => s.cameraRequest);
  const selectAirport = useMapStore((s) => s.selectAirport);

  const playerRoutes = useGameStore((s) => s.game?.airlines[0]?.routes ?? EMPTY_ROUTES);
  const allAirlines = useGameStore((s) => s.game?.airlines ?? EMPTY_AIRLINES);
  const disruptions = useGameStore((s) => s.game?.disruptions ?? EMPTY_DISRUPTIONS);
  const focusedRivalId = useGameStore((s) => s.focusedRivalId);
  const selectedAircraftId = useGameStore((s) => s.selectedAircraftId);
  const routePlanner = useGameStore((s) => s.routePlanner);
  const weekAnimProgress = useGameStore((s) => s.weekAnimProgress);
  const isAdvancingWeek = useGameStore((s) => s.isAdvancingWeek);

  const [fps, setFps] = useState(60);
  const [mapTheme, setMapTheme] = useState<MapTheme>(() => resolveMapTheme(appearance));

  useEffect(() => {
    const update = () => setMapTheme(resolveMapTheme(appearance));
    update();
    if (appearance !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [appearance]);

  const syncOverlays = useRef<(map: MapLibreMap, theme: MapTheme) => void>(() => {});
  syncOverlays.current = (map: MapLibreMap, theme: MapTheme) => {
    if (!world) return;
    const currentRoutes = useGameStore.getState().game?.airlines[0]?.routes ?? [];
    const currentDraft = useGameStore.getState().routePlanner;
    const currentHome = useMapStore.getState().homeAirportId;
    const { priority, clustered } = buildAirportGeoJson(
      world.airports,
      world.metrosById,
      currentHome,
    );
    const liveRoutes = buildLiveRoutesGeoJson(currentRoutes, world.airportsByIata);
    const currentState = useGameStore.getState();
    const rivalRoutes = buildLiveRivalRoutesGeoJson(
      currentState.game?.airlines ?? [],
      world.airportsByIata,
      currentState.focusedRivalId,
    );
    const disruptionsGeo = buildDisruptionsGeoJson(currentState.game?.disruptions ?? []);
    const ghostArc = buildGhostArcGeoJson(
      currentDraft.open ? currentDraft.origin : null,
      currentDraft.open ? currentDraft.destination : null,
      world.airportsByIata,
    );
    const flights = buildLiveFlightsGeoJson(
      currentRoutes,
      currentState.game?.airlines.find((a) => a.isPlayer)?.fleet ?? EMPTY_FLEET,
      world.airportsByIata,
      useGameStore.getState().weekAnimProgress,
    );
    const terminator = buildSolarTerminatorGeoJson(currentState.game?.week ?? 1);
    const disruptionZones = buildDisruptionZonesGeoJson(currentState.game?.disruptions ?? []);

    const isDark = theme === 'dark';
    const accent = isDark ? '#0091FF' : '#0088FF';
    const profitColor = isDark ? '#30D158' : '#24A148';
    const warnColor = isDark ? '#FF9230' : '#E07010';
    const lossColor = isDark ? '#FF4245' : '#D9262C';
    const labelColor = isDark ? '#F5F7FA' : '#111827';
    const haloColor = isDark ? 'rgba(11, 18, 32, 0.92)' : 'rgba(255, 255, 255, 0.92)';

    // 1. Day/Night Terminator
    if (!map.getSource('terminator')) {
      map.addSource('terminator', { type: 'geojson', data: terminator });
      map.addLayer({
        id: 'layer-terminator',
        type: 'fill',
        source: 'terminator',
        paint: {
          'fill-color': isDark ? '#02050C' : '#122238',
          'fill-opacity': isDark ? 0.36 : 0.12,
        },
      });
    }

    // 2. Demand Heatmap
    if (!map.getSource('demand-heat')) {
      map.addSource('demand-heat', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [...priority.features, ...clustered.features],
        },
      });
      map.addLayer({
        id: 'layer-demand-heat',
        type: 'heatmap',
        source: 'demand-heat',
        layout: { visibility: worldLayers.demandHeat ? 'visible' : 'none' },
        paint: {
          'heatmap-weight': ['get', 'demandWeight'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 6, 1.8],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 14, 6, 36],
          'heatmap-opacity': 0.72,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0, 136, 255, 0)',
            0.25,
            'rgba(0, 136, 255, 0.35)',
            0.55,
            'rgba(255, 141, 40, 0.65)',
            0.85,
            'rgba(255, 56, 60, 0.85)',
          ],
        },
      });
    }

    // 3. Rival Ghost Routes (live AI competitor networks colored by livery)
    if (!map.getSource('rival-routes')) {
      map.addSource('rival-routes', { type: 'geojson', data: rivalRoutes });
      map.addLayer({
        id: 'layer-rival-routes',
        type: 'line',
        source: 'rival-routes',
        layout: {
          visibility: worldLayers.rivalRoutes ? 'visible' : 'none',
          'line-cap': 'round',
        },
        paint: {
          'line-color': ['coalesce', ['get', 'livery'], isDark ? '#A78BFA' : '#7C3AED'],
          'line-width': ['case', ['==', ['get', 'focused'], 1], 2.8, 1.35],
          'line-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            1.5,
            ['case', ['==', ['get', 'focused'], 1], 0.88, 0.24],
            4.5,
            ['case', ['==', ['get', 'focused'], 1], 0.88, 0.38],
            7,
            ['case', ['==', ['get', 'focused'], 1], 0.88, 0.56],
          ],
          'line-dasharray': [2, 2],
        },
      });
    }

    // 3b. Live Map Disruptions (weather fronts, ash plumes, strikes, tourism booms)
    if (!map.getSource('disruption-zones')) {
      map.addSource('disruption-zones', { type: 'geojson', data: disruptionZones });
      map.addLayer({
        id: 'layer-disruptions-zone',
        type: 'fill',
        source: 'disruption-zones',
        layout: {
          visibility: worldLayers.weatherDisruptions ? 'visible' : 'none',
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'kind'],
            'boom',
            profitColor,
            'strike',
            lossColor,
            'ash',
            lossColor,
            warnColor,
          ],
          'fill-opacity': 0.16,
        },
      });
    }
    if (!map.getSource('map-disruptions')) {
      map.addSource('map-disruptions', { type: 'geojson', data: disruptionsGeo });
      map.addLayer({
        id: 'layer-disruptions-ring',
        type: 'circle',
        source: 'map-disruptions',
        layout: {
          visibility: worldLayers.weatherDisruptions ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': 14,
          'circle-color': [
            'match',
            ['get', 'kind'],
            'boom',
            profitColor,
            'strike',
            lossColor,
            'ash',
            lossColor,
            warnColor,
          ],
          'circle-opacity': 0.24,
          'circle-stroke-width': 2,
          'circle-stroke-color': [
            'match',
            ['get', 'kind'],
            'boom',
            profitColor,
            'strike',
            lossColor,
            'ash',
            lossColor,
            warnColor,
          ],
        },
      });
      map.addLayer({
        id: 'layer-disruptions-label',
        type: 'symbol',
        source: 'map-disruptions',
        layout: {
          visibility: worldLayers.weatherDisruptions ? 'visible' : 'none',
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 10.5,
          'text-offset': [0, -1.7],
        },
        paint: {
          'text-color': labelColor,
          'text-halo-color': haloColor,
          'text-halo-width': 1.5,
        },
      });
    }

    // 4. Live Player Routes (solid for profitable/marginal, dashed for losing)
    if (!map.getSource('live-routes')) {
      map.addSource('live-routes', { type: 'geojson', data: liveRoutes });
      map.addLayer({
        id: 'layer-routes-healthy',
        type: 'line',
        source: 'live-routes',
        filter: ['!=', ['get', 'status'], 'loss'],
        layout: {
          visibility: worldLayers.routes ? 'visible' : 'none',
          'line-cap': 'round',
        },
        paint: {
          'line-color': worldLayers.profitColoring
            ? ['case', ['==', ['get', 'status'], 'profit'], profitColor, warnColor]
            : accent,
          'line-width': ['interpolate', ['linear'], ['get', 'freq'], 1, 1.8, 21, 3.6],
          'line-opacity': 0.86,
        },
      });
      map.addLayer({
        id: 'layer-routes-loss',
        type: 'line',
        source: 'live-routes',
        filter: ['==', ['get', 'status'], 'loss'],
        layout: {
          visibility: worldLayers.routes ? 'visible' : 'none',
          'line-cap': 'round',
        },
        paint: {
          'line-color': lossColor,
          'line-width': 2.4,
          'line-opacity': 0.9,
          'line-dasharray': [3, 2],
        },
      });
      map.addLayer({
        id: 'layer-routes-labels',
        type: 'symbol',
        source: 'live-routes',
        layout: {
          visibility: worldLayers.routes && worldLayers.frequencyLabels ? 'visible' : 'none',
          'symbol-placement': 'line-center',
          'text-field': ['get', 'label'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11.5,
        },
        paint: {
          'text-color': labelColor,
          'text-halo-color': haloColor,
          'text-halo-width': 1.5,
        },
      });
    }

    // 4b. Route Planner Live Ghost Arc
    if (!map.getSource('ghost-route')) {
      map.addSource('ghost-route', { type: 'geojson', data: ghostArc });
      map.addLayer({
        id: 'layer-ghost-route',
        type: 'line',
        source: 'ghost-route',
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': accent,
          'line-width': 2.8,
          'line-opacity': 0.92,
          'line-dasharray': [2.5, 2],
        },
      });
    }

    // 4c. Highlighted Aircraft Routes (when inspecting an aircraft in FleetInspector)
    if (!map.getSource('aircraft-highlight-routes')) {
      map.addSource('aircraft-highlight-routes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'layer-aircraft-highlight-routes',
        type: 'line',
        source: 'aircraft-highlight-routes',
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': accent,
          'line-width': 5.5,
          'line-opacity': 0.55,
        },
      });
    }

    // 5. Clustered Regional & Minor Airports
    if (!map.getSource('airports-clustered')) {
      map.addSource('airports-clustered', {
        type: 'geojson',
        data: clustered,
        cluster: true,
        clusterMaxZoom: 6,
        clusterRadius: 44,
      });

      map.addLayer({
        id: 'layer-airport-clusters',
        type: 'circle',
        source: 'airports-clustered',
        filter: ['has', 'point_count'],
        minzoom: 2.2,
        paint: {
          'circle-color': isDark ? 'rgba(38, 48, 66, 0.88)' : 'rgba(255, 255, 255, 0.9)',
          'circle-stroke-color': isDark ? 'rgba(255,255,255,0.22)' : 'rgba(17,24,39,0.22)',
          'circle-stroke-width': 1,
          'circle-radius': ['step', ['get', 'point_count'], 11, 15, 13, 60, 16],
        },
      });

      map.addLayer({
        id: 'layer-airport-cluster-count',
        type: 'symbol',
        source: 'airports-clustered',
        filter: ['has', 'point_count'],
        minzoom: 2.2,
        layout: {
          'text-field': ['concat', '+', ['get', 'point_count_abbreviated']],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
        },
        paint: {
          'text-color': isDark ? '#CBD5E1' : '#334155',
        },
      });

      map.addLayer({
        id: 'layer-airports-unclustered',
        type: 'circle',
        source: 'airports-clustered',
        filter: ['!', ['has', 'point_count']],
        minzoom: 3.5,
        paint: {
          'circle-radius': ['match', ['get', 'tier'], 'major', 4.5, 'regional', 3.3, 2.4],
          'circle-color': [
            'match',
            ['get', 'tier'],
            'major',
            isDark ? '#7DD3FC' : '#0284C7',
            'regional',
            isDark ? '#94A3B8' : '#64748B',
            isDark ? '#64748B' : '#94A3B8',
          ],
          'circle-stroke-color': isDark ? '#0B1220' : '#FFFFFF',
          'circle-stroke-width': 1.2,
        },
      });

      map.addLayer({
        id: 'layer-airports-unclustered-label',
        type: 'symbol',
        source: 'airports-clustered',
        filter: ['!', ['has', 'point_count']],
        minzoom: 5.5,
        layout: {
          'text-field': ['get', 'iata'],
          'text-font': ['Noto Sans Bold'],
          'text-size': 11,
          'text-offset': [0, 1.15],
          'text-anchor': 'top',
          'symbol-sort-key': ['-', 10, ['get', 'tierRank']],
        },
        paint: {
          'text-color': labelColor,
          'text-halo-color': haloColor,
          'text-halo-width': 1.3,
        },
      });
    }

    // 6. Priority Mega Hubs + Player Home Hub
    if (!map.getSource('airports-priority')) {
      map.addSource('airports-priority', { type: 'geojson', data: priority });

      map.addLayer({
        id: 'layer-home-hub-ring',
        type: 'circle',
        source: 'airports-priority',
        filter: ['==', ['get', 'isHome'], true],
        paint: {
          'circle-radius': 13,
          'circle-color': accent,
          'circle-opacity': 0.18,
          'circle-stroke-color': accent,
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 0.8,
        },
      });

      map.addLayer({
        id: 'layer-airports-priority',
        type: 'circle',
        source: 'airports-priority',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isHome'], true], 6.5, 5],
          'circle-color': [
            'case',
            ['==', ['get', 'isHome'], true],
            accent,
            isDark ? '#F8FAFC' : '#1E293B',
          ],
          'circle-stroke-color': isDark ? '#0B1220' : '#FFFFFF',
          'circle-stroke-width': 1.8,
        },
      });

      map.addLayer({
        id: 'layer-airports-priority-label',
        type: 'symbol',
        source: 'airports-priority',
        minzoom: 1.5,
        layout: {
          'text-field': ['get', 'iata'],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['case', ['==', ['get', 'isHome'], true], 12.5, 11.5],
          'text-offset': [0, 1.2],
          'text-anchor': 'top',
          'symbol-sort-key': ['-', 10, ['get', 'tierRank']],
        },
        paint: {
          'text-color': ['case', ['==', ['get', 'isHome'], true], accent, labelColor],
          'text-halo-color': haloColor,
          'text-halo-width': 1.5,
        },
      });
    }

    // 7. Live Moving Aircraft Markers
    if (!map.getSource('live-flights')) {
      map.addSource('live-flights', { type: 'geojson', data: flights });
      map.addLayer({
        id: 'layer-live-flights-glow',
        type: 'circle',
        source: 'live-flights',
        paint: {
          'circle-radius': 8,
          'circle-color': accent,
          'circle-opacity': 0.25,
        },
      });
      map.addLayer({
        id: 'layer-live-flights',
        type: 'circle',
        source: 'live-flights',
        paint: {
          'circle-radius': 4,
          'circle-color': '#FFFFFF',
          'circle-stroke-color': accent,
          'circle-stroke-width': 2,
        },
      });
    }

    // 8. Selected Airport Halo Ring
    if (!map.getSource('airport-selection')) {
      const selIata = useMapStore.getState().selectedAirportId;
      const selAp = selIata ? world.airportsByIata.get(selIata) : undefined;
      map.addSource('airport-selection', {
        type: 'geojson',
        data: selAp
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { iata: selAp.iata },
                  geometry: { type: 'Point', coordinates: [selAp.lon, selAp.lat] },
                },
              ],
            }
          : { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'layer-selection-halo',
        type: 'circle',
        source: 'airport-selection',
        paint: {
          'circle-radius': 18,
          'circle-color': accent,
          'circle-opacity': 0.2,
          'circle-stroke-color': accent,
          'circle-stroke-width': 2.2,
        },
      });
    }
  };

  // Mount MapLibre GL instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initialTheme = resolveMapTheme(useThemeStore.getState().appearance);
    currentThemeRef.current = initialTheme;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: createMutedMapStyle(initialTheme),
      center: [16.5697, 48.1103],
      zoom: 2.6,
      minZoom: 1.2,
      maxZoom: 14,
      attributionControl: false,
      pitchWithRotate: true,
    });

    mapRef.current = map;

    map.on('style.load', () => {
      styleReadyRef.current = true;
      syncOverlays.current(map, currentThemeRef.current);
    });

    const handleAirportClick = (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      const iata = feature?.properties?.iata as string | undefined;
      if (!iata || !feature?.geometry || feature.geometry.type !== 'Point') return;
      const [lon, lat] = feature.geometry.coordinates as [number, number];

      const gState = useGameStore.getState();

      // 1. Picking home hub for New Game directly on globe
      if (gState.pickingHomeOnMap) {
        useMapStore.setState({ homeAirportId: iata });
        gState.setPickingHomeOnMap(false);
        gState.setNewGameOpen(true);
        return;
      }

      // 2. Picking destination in Route Planner directly on globe
      if (gState.routePlanner.open && iata !== gState.routePlanner.origin) {
        gState.setRoutePlannerDestination(iata);
        useMapStore.getState().requestCamera({
          lon,
          lat,
          zoom: Math.max(map.getZoom(), 4.2),
          withInspectorOffset: true,
        });
        return;
      }

      // 3. Default: inspect airport
      gState.setSelectedRouteId(null);
      gState.setFleetInspectorOpen(false);
      useMapStore.getState().selectAirport(iata, {
        lon,
        lat,
        zoom: Math.max(map.getZoom(), 5.8),
      });
    };

    const handleRouteClick = (e: maplibregl.MapLayerMouseEvent) => {
      const routeId = e.features?.[0]?.properties?.id as string | undefined;
      if (!routeId) return;
      useMapStore.getState().setInspectorOpen(false);
      useGameStore.getState().closeRoutePlanner();
      useGameStore.getState().setSelectedRouteId(routeId);
    };

    const handleClusterClick = async (e: maplibregl.MapLayerMouseEvent) => {
      const feature = e.features?.[0];
      const clusterId = feature?.properties?.cluster_id as number | undefined;
      if (clusterId === undefined || !feature?.geometry || feature.geometry.type !== 'Point')
        return;
      const source = map.getSource('airports-clustered') as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      const zoom = await source.getClusterExpansionZoom(clusterId);
      const [lon, lat] = feature.geometry.coordinates as [number, number];
      map.flyTo({
        center: [lon, lat],
        zoom: Math.min(11, zoom + 0.5),
        duration: resolveReducedMotion(useThemeStore.getState().reduceMotion) ? 0 : 480,
        easing: criticallyDampedEase,
      });
    };

    map.on('click', 'layer-airports-priority', handleAirportClick);
    map.on('click', 'layer-airports-unclustered', handleAirportClick);
    map.on('click', 'layer-airport-clusters', handleClusterClick);
    map.on('click', 'layer-routes-healthy', handleRouteClick);
    map.on('click', 'layer-routes-loss', handleRouteClick);

    const pointerLayers = [
      'layer-airports-priority',
      'layer-airports-unclustered',
      'layer-airport-clusters',
      'layer-routes-healthy',
      'layer-routes-loss',
    ];
    for (const layerId of pointerLayers) {
      map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
      });
    }

    return () => {
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Populate overlays when world data loads
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    syncOverlays.current(map, currentThemeRef.current);
  }, [world]);

  // Update airport priority home ring if home hub changes (New Game)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const { priority, clustered } = buildAirportGeoJson(
      world.airports,
      world.metrosById,
      homeAirportId,
    );
    (map.getSource('airports-priority') as maplibregl.GeoJSONSource | undefined)?.setData(priority);
    (map.getSource('airports-clustered') as maplibregl.GeoJSONSource | undefined)?.setData(
      clustered,
    );
  }, [homeAirportId, world]);

  const routeAircraftFilter = useMapStore((s) => s.routeAircraftFilter);
  const playerFleet = useGameStore(
    (s) => s.game?.airlines.find((a) => a.isPlayer)?.fleet ?? EMPTY_FLEET,
  );
  // Update live simulated routes dynamically (with optional aircraft family filter)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const src = map.getSource('live-routes') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      const visibleRoutes = routeAircraftFilter
        ? playerRoutes.filter((r) => {
            const ac = playerFleet.find((f) => f.id === r.aircraftId);
            const t = ac ? world.aircraft.find((x) => x.id === ac.typeId) : undefined;
            return t?.family === routeAircraftFilter;
          })
        : playerRoutes;
      src.setData(buildLiveRoutesGeoJson(visibleRoutes, world.airportsByIata));
    }
  }, [playerRoutes, playerFleet, routeAircraftFilter, world]);

  // Update live AI rival ghost routes dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const src = map.getSource('rival-routes') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(buildLiveRivalRoutesGeoJson(allAirlines, world.airportsByIata, focusedRivalId));
    }
  }, [allAirlines, focusedRivalId, world]);

  // Update live map disruptions & meteorological zone polygons dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const src = map.getSource('map-disruptions') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(buildDisruptionsGeoJson(disruptions));
    }
    const zoneSrc = map.getSource('disruption-zones') as maplibregl.GeoJSONSource | undefined;
    if (zoneSrc) {
      zoneSrc.setData(buildDisruptionZonesGeoJson(disruptions));
    }
  }, [disruptions]);

  // Update seasonal solar terminator when week advances
  const currentWeek = useGameStore((s) => s.game?.week ?? 1);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const src = map.getSource('terminator') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(buildSolarTerminatorGeoJson(currentWeek));
    }
  }, [currentWeek]);

  // Highlight selected aircraft's routes when inspecting in FleetInspector
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const src = map.getSource('aircraft-highlight-routes') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (!selectedAircraftId) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    const matching = playerRoutes.filter((r) => r.aircraftId === selectedAircraftId);
    src.setData(buildLiveRoutesGeoJson(matching, world.airportsByIata));
  }, [selectedAircraftId, playerRoutes, world]);

  // Update Route Planner live ghost arc dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const src = map.getSource('ghost-route') as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(
        buildGhostArcGeoJson(
          routePlanner.open ? routePlanner.origin : null,
          routePlanner.open ? routePlanner.destination : null,
          world.airportsByIata,
        ),
      );
    }
  }, [routePlanner.open, routePlanner.origin, routePlanner.destination, world]);

  // Continuous ambient live aircraft animation along active routes (respects Reduce Motion)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !world || !styleReadyRef.current) return;
    const src = map.getSource('live-flights') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (playerRoutes.length === 0) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    if (reducedMotion) {
      const progress = isAdvancingWeek ? weekAnimProgress : 0.35;
      src.setData(
        buildLiveFlightsGeoJson(playerRoutes, playerFleet, world.airportsByIata, progress),
      );
      return;
    }

    let rafId = 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      if (now - lastDraw >= 90) {
        lastDraw = now;
        const phase = isAdvancingWeek ? weekAnimProgress : (now / 26_000) % 1;
        src.setData(
          buildLiveFlightsGeoJson(playerRoutes, playerFleet, world.airportsByIata, phase),
        );
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playerRoutes, playerFleet, weekAnimProgress, isAdvancingWeek, reducedMotion, world]);

  // Swap basemap style when Light/Dark theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentThemeRef.current === mapTheme) return;
    currentThemeRef.current = mapTheme;
    styleReadyRef.current = false;
    map.setStyle(createMutedMapStyle(mapTheme));
  }, [mapTheme]);

  // Synchronize layer visibility toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;

    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      }
    };

    setVis('layer-terminator', worldLayers.dayNight);
    setVis('layer-demand-heat', worldLayers.demandHeat);
    setVis('layer-rival-routes', worldLayers.rivalRoutes || Boolean(focusedRivalId));
    setVis('layer-disruptions-zone', worldLayers.weatherDisruptions);
    setVis('layer-disruptions-ring', worldLayers.weatherDisruptions);
    setVis('layer-disruptions-label', worldLayers.weatherDisruptions);
    setVis('layer-routes-healthy', worldLayers.routes);
    setVis('layer-routes-loss', worldLayers.routes);
    setVis('layer-routes-labels', worldLayers.routes && worldLayers.frequencyLabels);
    setVis('layer-live-flights', worldLayers.routes);
    setVis('layer-live-flights-glow', worldLayers.routes);
    setVis('layer-airport-clusters', worldLayers.airportTiers);
    setVis('layer-airport-cluster-count', worldLayers.airportTiers);
    setVis('layer-airports-unclustered', worldLayers.airportTiers);
    setVis('layer-airports-unclustered-label', worldLayers.airportTiers);
    setVis('layer-airports-priority', worldLayers.airportTiers);
    setVis('layer-airports-priority-label', worldLayers.airportTiers);
    setVis('place-country', worldLayers.placeLabels);
    setVis('place-city', worldLayers.placeLabels);

    if (map.getLayer('layer-routes-healthy')) {
      const isDark = mapTheme === 'dark';
      const accent = isDark ? '#0091FF' : '#0088FF';
      const profitColor = isDark ? '#30D158' : '#24A148';
      const warnColor = isDark ? '#FF9230' : '#E07010';
      map.setPaintProperty(
        'layer-routes-healthy',
        'line-color',
        worldLayers.profitColoring
          ? ['case', ['==', ['get', 'status'], 'profit'], profitColor, warnColor]
          : accent,
      );
    }
  }, [worldLayers, mapTheme, focusedRivalId]);

  // Highlight selected airport on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || !world) return;
    const source = map.getSource('airport-selection') as maplibregl.GeoJSONSource | undefined;
    if (!source) return;

    const ap = selectedAirportId ? world.airportsByIata.get(selectedAirportId) : undefined;
    source.setData(
      ap
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: { iata: ap.iata },
                geometry: { type: 'Point', coordinates: [ap.lon, ap.lat] },
              },
            ],
          }
        : { type: 'FeatureCollection', features: [] },
    );
  }, [selectedAirportId, world]);

  // Execute smooth interruptible camera requests (once per request ID - never re-fire on Settings toggles)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraRequest) return;
    if (lastCameraIdRef.current === cameraRequest.id) return;
    lastCameraIdRef.current = cameraRequest.id;

    const currentInspectorSide = useMapStore.getState().inspectorSide;
    const isReducedMotion = resolveReducedMotion(useThemeStore.getState().reduceMotion);
    const isDesktop = window.innerWidth >= 1024;
    const padOffset = cameraRequest.withInspectorOffset && isDesktop ? 400 : 0;
    const padding =
      padOffset > 0
        ? currentInspectorSide === 'trailing'
          ? { top: 72, bottom: 102, left: 200, right: padOffset }
          : { top: 72, bottom: 102, left: padOffset, right: 200 }
        : { top: 72, bottom: 102, left: 24, right: 24 };

    map.flyTo({
      center: [cameraRequest.lon, cameraRequest.lat],
      zoom: cameraRequest.zoom,
      bearing: cameraRequest.bearing ?? map.getBearing(),
      pitch: cameraRequest.pitch ?? map.getPitch(),
      padding,
      duration: isReducedMotion ? 0 : 520,
      easing: criticallyDampedEase,
      essential: true,
    });
  }, [cameraRequest]);

  // Global keyboard map navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      const map = mapRef.current;
      if (!map) return;

      if (e.key === ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        const home = world?.airportsByIata.get(homeAirportId);
        if (home) {
          useMapStore.getState().requestCamera({
            lon: home.lon,
            lat: home.lat,
            zoom: 4.5,
            bearing: 0,
            pitch: 0,
          });
        }
      } else if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const home = world?.airportsByIata.get(homeAirportId);
        map.flyTo({
          center: home ? [home.lon, home.lat] : [16.5697, 48.1103],
          zoom: 2.6,
          bearing: 0,
          pitch: 0,
          padding: { top: 0, bottom: 0, left: 0, right: 0 },
          duration: reducedMotion ? 0 : 480,
          easing: criticallyDampedEase,
        });
      } else if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        map.zoomIn({ duration: reducedMotion ? 0 : 220 });
      } else if ((e.metaKey || e.ctrlKey) && e.key === '-') {
        e.preventDefault();
        map.zoomOut({ duration: reducedMotion ? 0 : 220 });
      } else if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        !target?.closest('[role="radiogroup"]') &&
        !target?.closest('[role="dialog"]') &&
        !target?.closest('aside')
      ) {
        e.preventDefault();
        const step = 120;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        map.panBy([dx, dy], { duration: reducedMotion ? 0 : 180 });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [world, homeAirportId, reducedMotion]);

  // Optional Performance HUD FPS counter
  useEffect(() => {
    if (!interfaceLayers.perfHud) return;
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [interfaceLayers.perfHud]);

  useEffect(() => {
    if (!inspectorOpen && selectedAirportId) {
      selectAirport(null);
    }
  }, [inspectorOpen, selectedAirportId, selectAirport]);

  const showTicker = !uiHidden && interfaceLayers.ticker;

  return (
    <>
      <div
        ref={containerRef}
        className="map-shell-canvas"
        role="application"
        aria-label="Interactive world aviation map. Use arrow keys to pan, Space to center home hub, or press slash to search airports."
      />

      {interfaceLayers.perfHud && !uiHidden && (
        <Glass elevation="chrome" radius="capsule" className="map-perf-hud" aria-live="off">
          {fps} FPS · {playerRoutes.length} routes ·{' '}
          {world ? `${world.airports.length.toLocaleString()} airports` : 'Loading…'}
        </Glass>
      )}

      <div
        className={['map-attribution', !showTicker ? 'map-attribution--no-ticker' : '']
          .filter(Boolean)
          .join(' ')}
      >
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
        {' · '}
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>
      </div>
    </>
  );
}

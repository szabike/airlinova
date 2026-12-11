import { START } from '@/data/balance';
import type { InspectorSide } from '@/ui';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

export type LensId = 'network' | 'demand' | 'operations' | 'competition' | 'market' | 'advisor';

export type LayerPreset = 'clean' | 'analyst' | 'cinematic';

export type DistanceUnit = 'km' | 'mi';

export interface WorldLayers {
  routes: boolean;
  profitColoring: boolean;
  loadFactorColoring: boolean;
  frequencyLabels: boolean;
  rivalRoutes: boolean;
  demandHeat: boolean;
  airportTiers: boolean;
  dayNight: boolean;
  weatherDisruptions: boolean;
  placeLabels: boolean;
}

export interface InterfaceLayers {
  topBar: boolean;
  ticker: boolean;
  dock: boolean;
  inspector: boolean;
  perfHud: boolean;
}

export interface CameraRequest {
  id: number;
  lon: number;
  lat: number;
  zoom: number;
  bearing?: number;
  pitch?: number;
  withInspectorOffset?: boolean;
}

export interface MapUIState {
  activeLens: LensId;
  selectedAirportId: string | null;
  homeAirportId: string;
  inspectorOpen: boolean;
  inspectorSide: InspectorSide;
  layersOpen: boolean;
  uiHidden: boolean;
  commandPaletteOpen: boolean;
  overviewOpen: boolean;
  settingsOpen: boolean;
  distanceUnit: DistanceUnit;
  worldLayers: WorldLayers;
  interfaceLayers: InterfaceLayers;
  recentSearchIds: string[];
  cameraRequest: CameraRequest | null;
  cameraSeq: number;
  /** Optional aircraft family filter for player routes on the map (null = all). */
  routeAircraftFilter: string | null;
  /** Preview notification banner / toast message (non-blocking) */
  toastMessage: string | null;

  setLens: (lens: LensId) => void;
  selectAirport: (iata: string | null, fly?: { lon: number; lat: number; zoom?: number }) => void;
  setInspectorOpen: (open: boolean) => void;
  setInspectorSide: (side: InspectorSide) => void;
  toggleLayersOpen: () => void;
  setUiHidden: (hidden: boolean) => void;
  toggleUiHidden: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setOverviewOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setDistanceUnit: (unit: DistanceUnit) => void;
  toggleWorldLayer: (key: keyof WorldLayers) => void;
  toggleInterfaceLayer: (key: keyof InterfaceLayers) => void;
  applyLayerPreset: (preset: LayerPreset) => void;
  addRecentSearch: (iata: string) => void;
  requestCamera: (req: Omit<CameraRequest, 'id'>) => void;
  setRouteAircraftFilter: (family: string | null) => void;
  showToast: (msg: string | null) => void;
}

const DEFAULT_WORLD_LAYERS: WorldLayers = {
  routes: true,
  profitColoring: true,
  loadFactorColoring: false,
  frequencyLabels: false,
  rivalRoutes: false,
  demandHeat: false,
  airportTiers: true,
  dayNight: true,
  weatherDisruptions: false,
  placeLabels: true,
};

const DEFAULT_INTERFACE_LAYERS: InterfaceLayers = {
  topBar: true,
  ticker: true,
  dock: true,
  inspector: true,
  perfHud: false,
};

export const useMapStore = create<MapUIState>()(
  immer((set) => ({
    activeLens: 'network',
    selectedAirportId: null,
    homeAirportId: START.defaultHomeAirportIata,
    inspectorOpen: false,
    inspectorSide: 'trailing',
    layersOpen: false,
    uiHidden: false,
    commandPaletteOpen: false,
    overviewOpen: false,
    settingsOpen: false,
    distanceUnit: 'km',
    worldLayers: { ...DEFAULT_WORLD_LAYERS },
    interfaceLayers: { ...DEFAULT_INTERFACE_LAYERS },
    recentSearchIds: ['VIE', 'LHR', 'JFK', 'HND', 'SIN'],
    cameraRequest: null,
    cameraSeq: 0,
    routeAircraftFilter: null,
    toastMessage: null,

    setLens: (lens) =>
      set((draft) => {
        draft.activeLens = lens;
        // Lens-aware layer defaults (Section 4.3)
        draft.worldLayers.demandHeat = lens === 'demand';
        draft.worldLayers.rivalRoutes = lens === 'competition';
        draft.worldLayers.weatherDisruptions = lens === 'operations';
      }),

    selectAirport: (iata, fly) =>
      set((draft) => {
        draft.selectedAirportId = iata;
        draft.inspectorOpen = iata !== null;
        if (iata && fly) {
          draft.cameraSeq += 1;
          draft.cameraRequest = {
            id: draft.cameraSeq,
            lon: fly.lon,
            lat: fly.lat,
            zoom: fly.zoom ?? 6.2,
            withInspectorOffset: true,
          };
        }
      }),

    setInspectorOpen: (open) =>
      set((draft) => {
        draft.inspectorOpen = open;
        if (!open) draft.selectedAirportId = null;
      }),

    setInspectorSide: (side) =>
      set((draft) => {
        draft.inspectorSide = side;
      }),

    toggleLayersOpen: () =>
      set((draft) => {
        draft.layersOpen = !draft.layersOpen;
      }),

    setUiHidden: (hidden) =>
      set((draft) => {
        draft.uiHidden = hidden;
      }),

    toggleUiHidden: () =>
      set((draft) => {
        draft.uiHidden = !draft.uiHidden;
      }),

    setCommandPaletteOpen: (open) =>
      set((draft) => {
        draft.commandPaletteOpen = open;
      }),

    setOverviewOpen: (open) =>
      set((draft) => {
        draft.overviewOpen = open;
      }),

    setSettingsOpen: (open) =>
      set((draft) => {
        draft.settingsOpen = open;
      }),

    setDistanceUnit: (unit) =>
      set((draft) => {
        draft.distanceUnit = unit;
      }),

    toggleWorldLayer: (key) =>
      set((draft) => {
        draft.worldLayers[key] = !draft.worldLayers[key];
      }),

    toggleInterfaceLayer: (key) =>
      set((draft) => {
        draft.interfaceLayers[key] = !draft.interfaceLayers[key];
      }),

    applyLayerPreset: (preset) =>
      set((draft) => {
        if (preset === 'clean') {
          draft.worldLayers = {
            ...DEFAULT_WORLD_LAYERS,
            airportTiers: true,
            dayNight: true,
            placeLabels: true,
          };
          draft.interfaceLayers = { ...DEFAULT_INTERFACE_LAYERS };
        } else if (preset === 'analyst') {
          draft.worldLayers = {
            routes: true,
            profitColoring: true,
            loadFactorColoring: true,
            frequencyLabels: true,
            rivalRoutes: true,
            demandHeat: true,
            airportTiers: true,
            dayNight: false,
            weatherDisruptions: true,
            placeLabels: true,
          };
          draft.interfaceLayers = {
            topBar: true,
            ticker: true,
            dock: true,
            inspector: true,
            perfHud: true,
          };
        } else {
          // cinematic
          draft.worldLayers = {
            routes: true,
            profitColoring: false,
            loadFactorColoring: false,
            frequencyLabels: false,
            rivalRoutes: false,
            demandHeat: false,
            airportTiers: false,
            dayNight: true,
            weatherDisruptions: false,
            placeLabels: false,
          };
          draft.interfaceLayers = {
            topBar: true,
            ticker: false,
            dock: false,
            inspector: false,
            perfHud: false,
          };
        }
      }),

    addRecentSearch: (iata) =>
      set((draft) => {
        draft.recentSearchIds = [iata, ...draft.recentSearchIds.filter((x) => x !== iata)].slice(
          0,
          6,
        );
      }),

    requestCamera: (req) =>
      set((draft) => {
        draft.cameraSeq += 1;
        draft.cameraRequest = { ...req, id: draft.cameraSeq };
      }),

    setRouteAircraftFilter: (family) =>
      set((draft) => {
        draft.routeAircraftFilter = family;
      }),

    showToast: (msg) =>
      set((draft) => {
        draft.toastMessage = msg;
      }),
  })),
);

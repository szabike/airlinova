import { createInitialBoardState } from '@/sim/board';
import type {
  AdvisorTip,
  GameState,
  LaunchRouteOrder,
  NewGameConfig,
  RoutePreviewInput,
  RoutePreviewResult,
  RouteRecommendation,
  SimOrder,
  WeeklyReport,
} from '@/sim/types';
import { getSimWorker } from '@/sim/workerClient';
import { playCabinChime, playWeekTick } from '@/ui/sound';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { loadGameState, persistGameState } from './saveDb';
import { resolveReducedMotion, useThemeStore } from './themeStore';

export interface RoutePlannerDraft {
  open: boolean;
  origin: string;
  destination: string | null;
  pickingOnMap: boolean;
}

export type CompetitionTab = 'rivals' | 'alliances' | 'liquidation';

function normalizeState(raw: GameState): GameState {
  const s = structuredClone(raw);
  if (!s.era) s.era = 'classic';
  if (!s.startYear) s.startYear = 2026;
  if (s.endYear === undefined) s.endYear = s.era === 'historical' ? 2050 : null;
  if (typeof s.eraCompleted !== 'boolean') s.eraCompleted = false;
  if (!s.alliances) s.alliances = [];
  if (!s.liquidationOffers) s.liquidationOffers = [];
  if (!s.rivalDecisions) s.rivalDecisions = [];
  if (!s.disruptions) s.disruptions = [];
  if (!s.board) s.board = createInitialBoardState();
  for (const a of s.airlines) {
    if (!a.codeshares) a.codeshares = [];
    if (typeof a.valuationUsd !== 'number') a.valuationUsd = Math.max(0, a.cash);
    if (typeof a.prevValuationUsd !== 'number') a.prevValuationUsd = a.valuationUsd;
  }
  return s;
}

export interface GameStoreState {
  game: GameState | null;
  advisorTips: AdvisorTip[];
  booted: boolean;
  isAdvancingWeek: boolean;
  /** 0..1 cosmetic live-week progress driving aircraft movement & cash counter roll. */
  weekAnimProgress: number;
  /** Cash before the latest week tick (for smooth rolling tabular display). */
  prevCashForAnim: number;
  autoAdvance: boolean;
  liveWeekDurationMs: number;

  newGameOpen: boolean;
  pickingHomeOnMap: boolean;
  weeklyReportOpen: boolean;
  saveLoadOpen: boolean;
  marketOpen: boolean;
  operationsOpen: boolean;
  financeOpen: boolean;
  marketingOpen: boolean;
  fleetInspectorOpen: boolean;
  competitionInspectorOpen: boolean;
  competitionTab: CompetitionTab;
  focusedRivalId: string | null;
  advisorInspectorOpen: boolean;
  demandInspectorOpen: boolean;
  handbookOpen: boolean;
  tutorialPromptOpen: boolean;
  onboardingActive: boolean;
  onboardingStep: number;
  eraModalDismissed: boolean;
  selectedAircraftId: string | null;
  selectedRouteId: string | null;
  routePlanner: RoutePlannerDraft;

  /** Boot from IndexedDB autosave or open New Game sheet with a ready starter world. */
  bootGame: () => Promise<void>;
  startNewGame: (config: NewGameConfig) => Promise<GameState>;
  loadFromSlot: (slotId: string) => Promise<boolean>;
  saveToSlot: (slotId: string) => Promise<void>;
  importState: (state: GameState) => Promise<void>;

  openRoutePlanner: (origin: string, destination?: string | null) => void;
  setRoutePlannerDestination: (dest: string | null) => void;
  setPickingOnMap: (picking: boolean) => void;
  closeRoutePlanner: () => void;

  previewRoute: (input: RoutePreviewInput) => Promise<RoutePreviewResult>;
  recommendAircraft: (a: string, b: string) => Promise<RouteRecommendation[]>;
  launchRoute: (order: LaunchRouteOrder) => Promise<{ ok: boolean; error?: string }>;
  applyOrder: (order: SimOrder) => Promise<{ ok: boolean; error?: string }>;

  advanceWeek: () => Promise<WeeklyReport | null>;
  setAutoAdvance: (auto: boolean) => void;
  setLiveWeekDurationMs: (ms: number) => void;

  setNewGameOpen: (open: boolean) => void;
  setPickingHomeOnMap: (picking: boolean) => void;
  setWeeklyReportOpen: (open: boolean) => void;
  setSaveLoadOpen: (open: boolean) => void;
  setMarketOpen: (open: boolean) => void;
  setOperationsOpen: (open: boolean) => void;
  setFinanceOpen: (open: boolean) => void;
  setMarketingOpen: (open: boolean) => void;
  setFleetInspectorOpen: (open: boolean) => void;
  setCompetitionInspectorOpen: (open: boolean, tab?: CompetitionTab) => void;
  setCompetitionTab: (tab: CompetitionTab) => void;
  setFocusedRivalId: (rivalId: string | null) => void;
  setAdvisorInspectorOpen: (open: boolean) => void;
  setDemandInspectorOpen: (open: boolean) => void;
  setHandbookOpen: (open: boolean) => void;
  setTutorialPromptOpen: (open: boolean) => void;
  setOnboardingActive: (active: boolean, resetStep?: boolean) => void;
  setOnboardingStep: (step: number) => void;
  dismissEraModal: () => void;
  refreshAdvisorTips: () => Promise<void>;
  setSelectedAircraftId: (aircraftId: string | null) => void;
  setSelectedRouteId: (routeId: string | null) => void;
}

const DEFAULT_CONFIG: NewGameConfig = {
  airlineName: 'Airlinova',
  livery: '#0071E3',
  homeAirportId: 'VIE',
  difficulty: 'standard',
  seed: 202601,
  sandbox: false,
};

export const useGameStore = create<GameStoreState>()(
  immer((set, get) => ({
    game: null,
    advisorTips: [],
    booted: false,
    isAdvancingWeek: false,
    weekAnimProgress: 1,
    prevCashForAnim: 10_000_000,
    autoAdvance: false,
    liveWeekDurationMs: 2800,

    newGameOpen: false,
    pickingHomeOnMap: false,
    weeklyReportOpen: false,
    saveLoadOpen: false,
    marketOpen: false,
    operationsOpen: false,
    financeOpen: false,
    marketingOpen: false,
    fleetInspectorOpen: false,
    competitionInspectorOpen: false,
    competitionTab: 'rivals',
    focusedRivalId: null,
    advisorInspectorOpen: false,
    demandInspectorOpen: false,
    handbookOpen: false,
    tutorialPromptOpen: false,
    onboardingActive: false,
    onboardingStep: 0,
    eraModalDismissed: false,
    selectedAircraftId: null,
    selectedRouteId: null,
    routePlanner: {
      open: false,
      origin: 'VIE',
      destination: null,
      pickingOnMap: false,
    },

    bootGame: async () => {
      if (get().booted) return;
      try {
        const saved = await loadGameState('autosave');
        if (saved) {
          const hydrated = normalizeState(saved);
          const player = hydrated.airlines.find((a) => a.isPlayer);
          set((d) => {
            d.game = hydrated;
            d.prevCashForAnim = player?.cash ?? 10_000_000;
            d.booted = true;
            d.newGameOpen = false;
          });
          void get().refreshAdvisorTips();
          return;
        }
      } catch {
        // IndexedDB unavailable in restricted mode; fall through to fresh game
      }

      const worker = getSimWorker();
      const fresh = await worker.createNewGame(DEFAULT_CONFIG);
      const player = fresh.airlines.find((a) => a.isPlayer);
      set((d) => {
        d.game = fresh;
        d.prevCashForAnim = player?.cash ?? 10_000_000;
        d.booted = true;
        d.newGameOpen = false;
      });
      void get().refreshAdvisorTips();
    },

    startNewGame: async (config) => {
      const worker = getSimWorker();
      const fresh = await worker.createNewGame(config);
      const player = fresh.airlines.find((a) => a.isPlayer);
      set((d) => {
        d.game = fresh;
        d.prevCashForAnim = player?.cash ?? 10_000_000;
        d.newGameOpen = false;
        d.pickingHomeOnMap = false;
        d.selectedRouteId = null;
        d.focusedRivalId = null;
        d.tutorialPromptOpen = true;
        d.onboardingActive = false;
        d.onboardingStep = 0;
        d.routePlanner = {
          open: false,
          origin: config.homeAirportId,
          destination: null,
          pickingOnMap: false,
        };
      });
      void get().refreshAdvisorTips();
      await persistGameState('autosave', fresh).catch(() => {});
      return fresh;
    },

    loadFromSlot: async (slotId) => {
      const raw = await loadGameState(slotId);
      if (!raw) return false;
      const loaded = normalizeState(raw);
      const player = loaded.airlines.find((a) => a.isPlayer);
      set((d) => {
        d.game = loaded;
        d.prevCashForAnim = player?.cash ?? 10_000_000;
        d.saveLoadOpen = false;
        d.newGameOpen = false;
        d.selectedRouteId = null;
      });
      void get().refreshAdvisorTips();
      await persistGameState('autosave', loaded).catch(() => {});
      return true;
    },

    saveToSlot: async (slotId) => {
      const game = get().game;
      if (!game) return;
      await persistGameState(slotId, game);
    },

    importState: async (rawState) => {
      const state = normalizeState(rawState);
      const player = state.airlines.find((a) => a.isPlayer);
      set((d) => {
        d.game = state;
        d.prevCashForAnim = player?.cash ?? 10_000_000;
        d.saveLoadOpen = false;
      });
      void get().refreshAdvisorTips();
      await persistGameState('autosave', state).catch(() => {});
    },

    openRoutePlanner: (origin, destination = null) =>
      set((d) => {
        d.selectedRouteId = null;
        d.routePlanner = {
          open: true,
          origin,
          destination,
          pickingOnMap: destination === null,
        };
      }),

    setRoutePlannerDestination: (dest) =>
      set((d) => {
        d.routePlanner.destination = dest;
        if (dest) d.routePlanner.pickingOnMap = false;
      }),

    setPickingOnMap: (picking) =>
      set((d) => {
        d.routePlanner.pickingOnMap = picking;
      }),

    closeRoutePlanner: () =>
      set((d) => {
        d.routePlanner.open = false;
        d.routePlanner.pickingOnMap = false;
      }),

    previewRoute: async (input) => {
      const game = get().game;
      if (!game) throw new Error('Simulation not initialized');
      return getSimWorker().previewRoute(game, input);
    },

    recommendAircraft: async (a, b) => {
      const game = get().game;
      if (!game) return [];
      return getSimWorker().recommendAircraft(game, a, b);
    },

    launchRoute: async (order) => {
      const res = await get().applyOrder(order);
      if (res.ok) {
        playCabinChime();
        set((d) => {
          d.routePlanner.open = false;
          d.routePlanner.destination = null;
          d.routePlanner.pickingOnMap = false;
        });
      }
      return res;
    },

    applyOrder: async (order) => {
      const game = get().game;
      if (!game) return { ok: false, error: 'Game not ready.' };
      const res = await getSimWorker().applyOrder(game, order);
      if (res.error) return { ok: false, error: res.error };
      const player = res.state.airlines.find((a) => a.isPlayer);
      set((d) => {
        d.game = res.state;
        d.prevCashForAnim = player?.cash ?? d.prevCashForAnim;
      });
      void get().refreshAdvisorTips();
      await persistGameState('autosave', res.state).catch(() => {});
      return { ok: true };
    },

    advanceWeek: async () => {
      const { game, isAdvancingWeek, liveWeekDurationMs } = get();
      if (!game || isAdvancingWeek) return null;

      const playerBefore = game.airlines.find((a) => a.isPlayer);
      const prevCash = playerBefore?.cash ?? 0;
      playWeekTick();

      set((d) => {
        d.isAdvancingWeek = true;
        d.prevCashForAnim = prevCash;
        d.weekAnimProgress = 0;
      });

      const worker = getSimWorker();
      const { state: nextState, report } = await worker.step(game, []);

      // Cosmetic live-week flight animation (skipped immediately under Reduce Motion)
      const reducedMotion = resolveReducedMotion(useThemeStore.getState().reduceMotion);
      const hasRoutes = (nextState.airlines[0]?.routes.length ?? 0) > 0;
      const animMs = reducedMotion || !hasRoutes ? 0 : liveWeekDurationMs;

      if (animMs > 0) {
        await new Promise<void>((resolve) => {
          const start = performance.now();
          const frame = (now: number) => {
            const p = Math.min(1, (now - start) / animMs);
            set((d) => {
              d.weekAnimProgress = p;
            });
            if (p < 1) {
              requestAnimationFrame(frame);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(frame);
        });
      }

      set((d) => {
        d.game = nextState;
        d.isAdvancingWeek = false;
        d.weekAnimProgress = 1;
      });

      void get().refreshAdvisorTips();
      await persistGameState('autosave', nextState).catch(() => {});
      return report;
    },

    setAutoAdvance: (auto) =>
      set((d) => {
        d.autoAdvance = auto;
      }),

    setLiveWeekDurationMs: (ms) =>
      set((d) => {
        d.liveWeekDurationMs = Math.max(0, Math.min(10_000, ms));
      }),

    setNewGameOpen: (open) =>
      set((d) => {
        d.newGameOpen = open;
        if (!open) d.pickingHomeOnMap = false;
      }),

    setPickingHomeOnMap: (picking) =>
      set((d) => {
        d.pickingHomeOnMap = picking;
      }),

    setWeeklyReportOpen: (open) =>
      set((d) => {
        d.weeklyReportOpen = open;
      }),

    setSaveLoadOpen: (open) =>
      set((d) => {
        d.saveLoadOpen = open;
      }),

    setMarketOpen: (open) =>
      set((d) => {
        d.marketOpen = open;
      }),

    setOperationsOpen: (open) =>
      set((d) => {
        d.operationsOpen = open;
      }),

    setFinanceOpen: (open) =>
      set((d) => {
        d.financeOpen = open;
      }),

    setMarketingOpen: (open) =>
      set((d) => {
        d.marketingOpen = open;
      }),

    setFleetInspectorOpen: (open) =>
      set((d) => {
        d.fleetInspectorOpen = open;
        if (!open) d.selectedAircraftId = null;
      }),

    setCompetitionInspectorOpen: (open, tab) =>
      set((d) => {
        d.competitionInspectorOpen = open;
        if (tab) d.competitionTab = tab;
        if (!open) d.focusedRivalId = null;
      }),

    setCompetitionTab: (tab) =>
      set((d) => {
        d.competitionTab = tab;
      }),

    setFocusedRivalId: (rivalId) =>
      set((d) => {
        d.focusedRivalId = rivalId;
      }),

    setAdvisorInspectorOpen: (open) =>
      set((d) => {
        d.advisorInspectorOpen = open;
      }),

    setDemandInspectorOpen: (open) =>
      set((d) => {
        d.demandInspectorOpen = open;
      }),

    setHandbookOpen: (open) =>
      set((d) => {
        d.handbookOpen = open;
      }),

    setTutorialPromptOpen: (open) =>
      set((d) => {
        d.tutorialPromptOpen = open;
      }),

    setOnboardingActive: (active, resetStep) =>
      set((d) => {
        d.onboardingActive = active;
        if (resetStep) d.onboardingStep = 0;
      }),

    setOnboardingStep: (step) =>
      set((d) => {
        d.onboardingStep = Math.max(0, Math.min(6, step));
      }),

    dismissEraModal: () =>
      set((d) => {
        d.eraModalDismissed = true;
      }),

    refreshAdvisorTips: async () => {
      const current = get().game;
      if (!current) return;
      try {
        const tips = await getSimWorker().getAdvisorTips(current);
        set((d) => {
          d.advisorTips = tips;
        });
      } catch {
        // Ignore transient worker cancellation
      }
    },

    setSelectedAircraftId: (aircraftId) =>
      set((d) => {
        d.selectedAircraftId = aircraftId;
      }),

    setSelectedRouteId: (routeId) =>
      set((d) => {
        d.selectedRouteId = routeId;
      }),
  })),
);

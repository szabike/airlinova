import { MapObjectsList } from '@/a11y/MapObjectsList';
import { loadWorldDataset } from '@/data/worldLoader';
import type { WorldDataset } from '@/data/worldLoader';
import { AdvisorInspector } from '@/features/advisor/AdvisorInspector';
import { AirportInspector } from '@/features/airports/AirportInspector';
import { ActionDock } from '@/features/chrome/ActionDock';
import { MobileTabBar } from '@/features/chrome/MobileTabBar';
import { ModeSidebar } from '@/features/chrome/ModeSidebar';
import { Ticker } from '@/features/chrome/Ticker';
import { TopBar } from '@/features/chrome/TopBar';
import { CompetitionInspector } from '@/features/competition/CompetitionInspector';
import { DemandInspector } from '@/features/demand/DemandInspector';
import { EraCompleteModal } from '@/features/era/EraCompleteModal';
import { BankruptcyModal } from '@/features/finance/BankruptcyModal';
import { FinanceSheet } from '@/features/finance/FinanceSheet';
import { FleetInspector } from '@/features/fleet/FleetInspector';
import { HandbookSheet } from '@/features/handbook/HandbookSheet';
import { MarketSheet } from '@/features/market/MarketSheet';
import { MarketingSheet } from '@/features/marketing/MarketingSheet';
import { NewGameSheet } from '@/features/newGame/NewGameSheet';
import { OnboardingGuide } from '@/features/onboarding/OnboardingGuide';
import { OperationsSheet } from '@/features/operations/OperationsSheet';
import { OverviewSheet } from '@/features/overview/OverviewSheet';
import { WeeklyReportSheet } from '@/features/reports/WeeklyReportSheet';
import { RoutePlannerInspector } from '@/features/routePlanner/RoutePlannerInspector';
import { RouteInspector } from '@/features/routes/RouteInspector';
import { SaveLoadSheet } from '@/features/saves/SaveLoadSheet';
import { CommandPalette } from '@/features/search/CommandPalette';
import { SettingsSheet } from '@/features/settings/SettingsSheet';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import type { LensId } from '@/state/mapStore';
import { Button, Glass } from '@/ui';
import { Eye, X } from 'lucide-react';
import { Suspense, lazy, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import './MapShellPage.css';

const MapView = lazy(() => import('@/map/MapView').then((m) => ({ default: m.MapView })));

interface MapShellPageProps {
  onNavigateStyleGuide: () => void;
  onNavigateNewGame: () => void;
  onNavigateHome: () => void;
}

const LENS_KEYS: Record<string, LensId> = {
  '1': 'network',
  '2': 'demand',
  '3': 'operations',
  '4': 'competition',
  '5': 'market',
  '6': 'advisor',
};

export function MapShellPage({
  onNavigateStyleGuide,
  onNavigateNewGame,
  onNavigateHome,
}: MapShellPageProps) {
  const [world, setWorld] = useState<WorldDataset | null>(null);

  const uiHidden = useMapStore((s) => s.uiHidden);
  const interfaceLayers = useMapStore((s) => s.interfaceLayers);
  const toastMessage = useMapStore((s) => s.toastMessage);
  const showToast = useMapStore((s) => s.showToast);
  const setUiHidden = useMapStore((s) => s.setUiHidden);

  const bootGame = useGameStore((s) => s.bootGame);
  const game = useGameStore((s) => s.game);
  const setWeeklyReportOpen = useGameStore((s) => s.setWeeklyReportOpen);
  const inspectorOpen = useMapStore((s) => s.inspectorOpen);
  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const routePlannerOpen = useGameStore((s) => s.routePlanner.open);
  const fleetInspectorOpen = useGameStore((s) => s.fleetInspectorOpen);
  const competitionInspectorOpen = useGameStore((s) => s.competitionInspectorOpen);
  const advisorInspectorOpen = useGameStore((s) => s.advisorInspectorOpen);
  const demandInspectorOpen = useGameStore((s) => s.demandInspectorOpen);
  const selectedRouteId = useGameStore((s) => s.selectedRouteId);
  const anyInspectorOpen =
    inspectorOpen ||
    routePlannerOpen ||
    fleetInspectorOpen ||
    competitionInspectorOpen ||
    advisorInspectorOpen ||
    demandInspectorOpen ||
    Boolean(selectedRouteId);
  const anyTrailingInspector = anyInspectorOpen && inspectorSide === 'trailing';
  const anyLeadingInspector = anyInspectorOpen && inspectorSide === 'leading';

  // Exact bottom clearance so side rails and floating inspectors never overlap the ActionDock or Ticker
  const chromeBottomClearance = interfaceLayers.dock
    ? interfaceLayers.ticker
      ? '102px'
      : '78px'
    : interfaceLayers.ticker
      ? '40px'
      : '12px';

  // Lazy-load world dataset + boot deterministic sim worker & IndexedDB autosave
  useEffect(() => {
    let active = true;
    loadWorldDataset().then((dataset) => {
      if (active) setWorld(dataset);
    });
    void bootGame();
    return () => {
      active = false;
    };
  }, [bootGame]);

  // Keep mapStore homeAirportId synced with loaded game's home hub
  useEffect(() => {
    const home = game?.airlines.find((a) => a.isPlayer)?.homeAirportId;
    if (home && useMapStore.getState().homeAirportId !== home) {
      useMapStore.setState({ homeAirportId: home });
    }
  }, [game]);

  // Auto-dismiss non-blocking toast after 5s
  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => showToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toastMessage, showToast]);

  // Global keyboard shortcuts (Section 5.8)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useMapStore.getState().setCommandPaletteOpen(!useMapStore.getState().commandPaletteOpen);
        return;
      }

      if (inInput) return;

      const mState = useMapStore.getState();
      const gState = useGameStore.getState();

      if (e.key === '/' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        mState.setCommandPaletteOpen(true);
      } else if ((e.key === 'h' || e.key === 'H') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        mState.toggleUiHidden();
      } else if ((e.key === 'o' || e.key === 'O') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        mState.setOverviewOpen(!mState.overviewOpen);
      } else if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        void gState.advanceWeek();
      } else if (e.key in LENS_KEYS && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const lens = LENS_KEYS[e.key];
        if (lens) {
          e.preventDefault();
          mState.setLens(lens);
          if (lens === 'demand') {
            mState.setInspectorOpen(false);
            gState.closeRoutePlanner();
            gState.setSelectedRouteId(null);
            gState.setFleetInspectorOpen(false);
            gState.setCompetitionInspectorOpen(false);
            gState.setAdvisorInspectorOpen(false);
            gState.setDemandInspectorOpen(true);
          } else if (lens === 'competition') {
            mState.setInspectorOpen(false);
            gState.closeRoutePlanner();
            gState.setSelectedRouteId(null);
            gState.setFleetInspectorOpen(false);
            gState.setAdvisorInspectorOpen(false);
            gState.setDemandInspectorOpen(false);
            gState.setCompetitionInspectorOpen(true);
          } else if (lens === 'advisor') {
            mState.setInspectorOpen(false);
            gState.closeRoutePlanner();
            gState.setSelectedRouteId(null);
            gState.setFleetInspectorOpen(false);
            gState.setCompetitionInspectorOpen(false);
            gState.setDemandInspectorOpen(false);
            gState.setAdvisorInspectorOpen(true);
          }
        }
      } else if (e.key === 'Escape') {
        // Close innermost surface first (Section 5.8)
        if (mState.commandPaletteOpen) {
          mState.setCommandPaletteOpen(false);
        } else if (gState.handbookOpen) {
          gState.setHandbookOpen(false);
        } else if (gState.marketOpen) {
          gState.setMarketOpen(false);
        } else if (gState.operationsOpen) {
          gState.setOperationsOpen(false);
        } else if (gState.financeOpen) {
          gState.setFinanceOpen(false);
        } else if (gState.marketingOpen) {
          gState.setMarketingOpen(false);
        } else if (gState.newGameOpen) {
          gState.setNewGameOpen(false);
        } else if (gState.saveLoadOpen) {
          gState.setSaveLoadOpen(false);
        } else if (gState.weeklyReportOpen) {
          gState.setWeeklyReportOpen(false);
        } else if (mState.settingsOpen) {
          mState.setSettingsOpen(false);
        } else if (mState.overviewOpen) {
          mState.setOverviewOpen(false);
        } else if (gState.routePlanner.open) {
          gState.closeRoutePlanner();
        } else if (gState.fleetInspectorOpen) {
          gState.setFleetInspectorOpen(false);
        } else if (gState.competitionInspectorOpen) {
          gState.setCompetitionInspectorOpen(false);
        } else if (gState.advisorInspectorOpen) {
          gState.setAdvisorInspectorOpen(false);
        } else if (gState.demandInspectorOpen) {
          gState.setDemandInspectorOpen(false);
        } else if (gState.selectedRouteId) {
          gState.setSelectedRouteId(null);
        } else if (mState.inspectorOpen) {
          mState.setInspectorOpen(false);
        } else if (mState.uiHidden) {
          mState.setUiHidden(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main aria-label="Airlinova airline map interface">
      <MapObjectsList world={world} />

      {/* Content Layer: Full-bleed WebGL Globe -> Mercator Map */}
      <Suspense fallback={<div className="map-shell-canvas" aria-hidden="true" />}>
        <MapView world={world} />
      </Suspense>

      {/* Functional Layer: Floating Liquid Glass Chrome */}
      <div
        className={['map-chrome-layer', uiHidden ? 'map-chrome-layer--hidden' : '']
          .filter(Boolean)
          .join(' ')}
        style={{ '--chrome-bottom-clearance': chromeBottomClearance } as CSSProperties}
      >
        {interfaceLayers.topBar && (
          <TopBar
            world={world}
            onNavigateStyleGuide={onNavigateStyleGuide}
            onNavigateNewGame={onNavigateNewGame}
            onNavigateHome={onNavigateHome}
          />
        )}
        <ModeSidebar world={world} />
        {interfaceLayers.inspector && (
          <>
            <AirportInspector world={world} />
            <RoutePlannerInspector world={world} />
            <RouteInspector world={world} />
            <FleetInspector world={world} />
            <CompetitionInspector world={world} />
            <AdvisorInspector world={world} />
            <DemandInspector world={world} />
          </>
        )}
        <OnboardingGuide />
        {interfaceLayers.dock && <ActionDock />}
        {interfaceLayers.ticker && <Ticker />}
        <MobileTabBar />
      </div>

      {/* Restore UI Pill when chrome is hidden */}
      {uiHidden && (
        <div className="restore-ui-pill">
          <Glass elevation="chrome" radius="capsule" style={{ padding: 4 }}>
            <Button
              size="sm"
              roleVariant="plain"
              shape="capsule"
              leadingIcon={<Eye size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => setUiHidden(false)}
            >
              Show UI (H)
            </Button>
          </Glass>
        </div>
      )}

      {/* Non-blocking status toast (aria-live polite) */}
      <div aria-live="polite" aria-atomic="true">
        {toastMessage && (
          <Glass
            elevation="popover"
            radius="card"
            className={[
              'map-toast',
              anyTrailingInspector ? 'map-toast--shifted' : '',
              anyLeadingInspector ? 'map-toast--shifted-leading' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <span className="t-callout">{toastMessage}</span>
            {game?.lastReport && (
              <Button
                roleVariant="plain"
                size="sm"
                onClick={() => {
                  showToast(null);
                  setWeeklyReportOpen(true);
                }}
              >
                Report
              </Button>
            )}
            <Button
              roleVariant="plain"
              size="sm"
              iconOnly
              shape="capsule"
              aria-label="Dismiss notification"
              onClick={() => showToast(null)}
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </Glass>
        )}
      </div>

      {/* Modal Overlays */}
      <CommandPalette world={world} onNavigateStyleGuide={onNavigateStyleGuide} />
      <MarketSheet world={world} />
      <OperationsSheet world={world} />
      <FinanceSheet world={world} />
      <MarketingSheet />
      <NewGameSheet world={world} />
      <WeeklyReportSheet />
      <SaveLoadSheet />
      <SettingsSheet />
      <OverviewSheet />
      <HandbookSheet />
      <EraCompleteModal />
      <BankruptcyModal />
    </main>
  );
}

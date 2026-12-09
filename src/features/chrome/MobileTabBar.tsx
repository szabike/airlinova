import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Glass } from '@/ui';
import { Globe, Landmark, Map as MapIcon, MoreHorizontal, Plane } from 'lucide-react';
import './MobileTabBar.css';

export function MobileTabBar() {
  const activeLens = useMapStore((s) => s.activeLens);
  const setLens = useMapStore((s) => s.setLens);
  const setSettingsOpen = useMapStore((s) => s.setSettingsOpen);
  const setInspectorOpen = useMapStore((s) => s.setInspectorOpen);
  const setFleetInspectorOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const setDemandInspectorOpen = useGameStore((s) => s.setDemandInspectorOpen);
  const setFinanceOpen = useGameStore((s) => s.setFinanceOpen);

  return (
    <nav className="mobile-tabbar-wrap" aria-label="Primary navigation">
      <Glass elevation="chrome" radius="inspector" className="mobile-tabbar">
        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={activeLens === 'network' ? 'page' : undefined}
          onClick={() => {
            setLens('network');
            setInspectorOpen(false);
          }}
        >
          <MapIcon size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>Map</span>
        </button>

        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={activeLens === 'demand' ? 'page' : undefined}
          onClick={() => {
            setLens('demand');
            setInspectorOpen(false);
            setFleetInspectorOpen(false);
            setDemandInspectorOpen(true);
          }}
        >
          <Globe size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>Demand</span>
        </button>

        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={activeLens === 'operations' ? 'page' : undefined}
          onClick={() => {
            setLens('operations');
            setInspectorOpen(false);
            setFleetInspectorOpen(true);
          }}
        >
          <Plane size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>Fleet</span>
        </button>

        <button type="button" className="mobile-tabbar__btn" onClick={() => setFinanceOpen(true)}>
          <Landmark size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>Finance</span>
        </button>

        <button type="button" className="mobile-tabbar__btn" onClick={() => setSettingsOpen(true)}>
          <MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>More</span>
        </button>
      </Glass>
    </nav>
  );
}

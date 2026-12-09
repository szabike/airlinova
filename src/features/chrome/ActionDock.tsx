import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Glass } from '@/ui';
import { Building2, Landmark, Megaphone, PlaneTakeoff, Route, Users } from 'lucide-react';
import './ActionDock.css';

interface DockAction {
  id: string;
  label: string;
  icon: typeof Route;
  emphasized?: boolean;
  onTrigger: () => void;
}

export function ActionDock() {
  const setInspectorOpen = useMapStore((s) => s.setInspectorOpen);
  const selectAirport = useMapStore((s) => s.selectAirport);
  const setLens = useMapStore((s) => s.setLens);
  const interfaceLayers = useMapStore((s) => s.interfaceLayers);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const setOperationsOpen = useGameStore((s) => s.setOperationsOpen);
  const setFinanceOpen = useGameStore((s) => s.setFinanceOpen);
  const setMarketingOpen = useGameStore((s) => s.setMarketingOpen);
  const setFleetInspectorOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const setCompetitionInspectorOpen = useGameStore((s) => s.setCompetitionInspectorOpen);
  const setAdvisorInspectorOpen = useGameStore((s) => s.setAdvisorInspectorOpen);

  const actions: DockAction[] = [
    {
      id: 'open-route',
      label: 'Open route',
      icon: Route,
      emphasized: true,
      onTrigger: () => {
        setInspectorOpen(false);
        setFleetInspectorOpen(false);
        setCompetitionInspectorOpen(false);
        setAdvisorInspectorOpen(false);
        openRoutePlanner(homeAirportId, null);
      },
    },
    {
      id: 'order-aircraft',
      label: 'Order aircraft',
      icon: PlaneTakeoff,
      onTrigger: () => {
        setLens('market');
        setMarketOpen(true);
      },
    },
    {
      id: 'hire-train',
      label: 'Hire & train',
      icon: Users,
      onTrigger: () => {
        setLens('operations');
        setOperationsOpen(true);
      },
    },
    {
      id: 'hubs-gates',
      label: 'Hubs & gates',
      icon: Building2,
      onTrigger: () => {
        setFleetInspectorOpen(false);
        setCompetitionInspectorOpen(false);
        setAdvisorInspectorOpen(false);
        selectAirport(homeAirportId);
      },
    },
    {
      id: 'marketing',
      label: 'Marketing',
      icon: Megaphone,
      onTrigger: () => setMarketingOpen(true),
    },
    {
      id: 'finance',
      label: 'Finance',
      icon: Landmark,
      onTrigger: () => setFinanceOpen(true),
    },
  ];

  return (
    <div
      className={['action-dock-wrap', !interfaceLayers.ticker ? 'action-dock-wrap--no-ticker' : '']
        .filter(Boolean)
        .join(' ')}
    >
      <Glass
        elevation="chrome"
        radius="capsule"
        className="action-dock"
        role="toolbar"
        aria-label="Quick actions"
      >
        {actions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              className={['action-dock__btn', act.emphasized ? 'action-dock__btn--primary' : '']
                .filter(Boolean)
                .join(' ')}
              title={act.label}
              aria-label={act.label}
              onClick={act.onTrigger}
            >
              <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
              <span className="action-dock__label">{act.label}</span>
            </button>
          );
        })}
      </Glass>
    </div>
  );
}

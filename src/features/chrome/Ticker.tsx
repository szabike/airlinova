import { useGameStore } from '@/state/gameStore';
import { formatMoneyCompact } from '@/ui/format';
import { useMemo } from 'react';
import './Ticker.css';

interface TickerEntry {
  id: string;
  label: string;
  value?: string;
  delta?: string;
  direction?: 'up' | 'down' | 'neutral';
}

export function Ticker() {
  const game = useGameStore((s) => s.game);

  const items = useMemo<TickerEntry[]>(() => {
    if (!game) {
      return [
        {
          id: 'boot',
          label: 'Airlinova Market Feed',
          value: 'Initializing global carriers…',
          direction: 'neutral',
        },
      ];
    }

    const topAirlines = [...game.airlines]
      .filter((a) => !a.liquidated)
      .sort((a, b) => b.valuationUsd - a.valuationUsd)
      .slice(0, 6);

    const airlineEntries: TickerEntry[] = topAirlines.map((a) => {
      const pct =
        a.prevValuationUsd > 0
          ? ((a.valuationUsd - a.prevValuationUsd) / a.prevValuationUsd) * 100
          : 0;
      const up = pct >= 0;
      return {
        id: a.id,
        label: a.isPlayer ? `${a.name} (You)` : a.name,
        value: formatMoneyCompact(a.valuationUsd),
        delta: `${up ? '▲ +' : '▼ −'}${Math.abs(pct).toFixed(1)}%`,
        direction: up ? 'up' : 'down',
      };
    });

    const fuelEntry: TickerEntry = {
      id: 'fuel',
      label: 'Jet-A Fuel',
      value: `${game.fuel.index.toFixed(2)}× ($${game.fuel.pricePerLiterUsd.toFixed(2)}/L)`,
      direction: game.fuel.index > 1.15 ? 'down' : game.fuel.index < 0.9 ? 'up' : 'neutral',
    };

    const latestEvent = game.recentEvents[0];
    const headlineEntry: TickerEntry = {
      id: 'headline',
      label: latestEvent
        ? `${latestEvent.title} · ${latestEvent.detail}`
        : `Global Economy: ${game.economy.phase} · Press 4 for Competition or ⌘K to search`,
      direction: 'neutral',
    };

    return [...airlineEntries, fuelEntry, headlineEntry];
  }, [game]);

  const renderItems = (prefix: string) =>
    items.map((item) => (
      <span key={`${prefix}-${item.id}`} className="ticker-item">
        <span style={{ fontWeight: 600 }}>{item.label}</span>
        {item.value && <span className="ticker-item__muted">{item.value}</span>}
        {item.delta && (
          <span
            className={
              item.direction === 'up'
                ? 'ticker-item__up'
                : item.direction === 'down'
                  ? 'ticker-item__down'
                  : 'ticker-item__muted'
            }
          >
            {item.delta}
          </span>
        )}
      </span>
    ));

  return (
    <aside className="ticker-bar" aria-label="Market ticker">
      <div className="ticker-track">
        {renderItems('a')}
        <span aria-hidden="true" style={{ display: 'inline-flex', gap: 24 }}>
          {renderItems('b')}
        </span>
      </div>
    </aside>
  );
}

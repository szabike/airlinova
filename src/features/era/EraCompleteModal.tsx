import { useGameStore } from '@/state/gameStore';
import { Button, Sheet } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { Trophy } from 'lucide-react';

export function EraCompleteModal() {
  const game = useGameStore((s) => s.game);
  const dismissed = useGameStore((s) => s.eraModalDismissed);
  const dismissEraModal = useGameStore((s) => s.dismissEraModal);
  const setNewGameOpen = useGameStore((s) => s.setNewGameOpen);

  if (!game || !game.eraCompleted || dismissed) return null;

  const ranked = [...game.airlines]
    .filter((a) => !a.liquidated)
    .sort((a, b) => b.valuationUsd - a.valuationUsd);
  const player = game.airlines.find((a) => a.isPlayer);
  const playerRank = ranked.findIndex((a) => a.isPlayer) + 1;

  return (
    <Sheet
      open={true}
      onClose={dismissEraModal}
      title={`Historical Era Complete (${game.startYear}–${game.endYear ?? 2050})`}
      subtitle="Final global ranking by Market Capitalization"
      detent="medium"
      footer={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button roleVariant="normal" onClick={dismissEraModal}>
            Continue Open-Ended
          </Button>
          <Button
            roleVariant="primary"
            onClick={() => {
              dismissEraModal();
              setNewGameOpen(true);
            }}
          >
            Start New Airline
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          className="content-card"
          style={{
            padding: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: 'var(--tint-soft)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Trophy
              size={28}
              strokeWidth={1.75}
              style={{ color: 'var(--tint-text)' }}
              aria-hidden="true"
            />
            <div>
              <div className="t-title-2">
                Finished #{playerRank} of {ranked.length} Airlines
              </div>
              <div className="t-caption">
                {player?.name} · {player?.fleet.length ?? 0} aircraft · {player?.routes.length ?? 0}{' '}
                routes
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="t-caption">Final Market Cap</div>
            <div className="t-title-1 tabular" style={{ color: 'var(--tint-text)' }}>
              {formatMoneyCompact(player?.valuationUsd ?? 0)}
            </div>
          </div>
        </div>

        <div className="content-card" style={{ padding: 14 }}>
          <div className="t-headline" style={{ marginBottom: 8 }}>
            Top 5 Global Airlines (2050)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {ranked.slice(0, 5).map((a, idx) => (
              <div
                key={a.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 0',
                  borderBottom: '0.5px solid var(--separator)',
                }}
              >
                <span className="t-callout" style={{ fontWeight: a.isPlayer ? 700 : 500 }}>
                  #{idx + 1} {a.name} {a.isPlayer ? '(You)' : ''}
                </span>
                <span className="t-headline tabular">{formatMoneyCompact(a.valuationUsd)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

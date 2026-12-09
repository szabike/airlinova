import { formatGameWeek } from '@/sim/engine';
import { useGameStore } from '@/state/gameStore';
import { Button, Sheet } from '@/ui';
import { SparklineChart } from '@/ui/charts/SparklineChart';
import { formatMoneyCompact } from '@/ui/format';
import { AlertTriangle, FolderOpen, PlusCircle } from 'lucide-react';

export function BankruptcyModal() {
  const game = useGameStore((s) => s.game);
  const setNewGameOpen = useGameStore((s) => s.setNewGameOpen);
  const setSaveLoadOpen = useGameStore((s) => s.setSaveLoadOpen);

  const player = game?.airlines.find((a) => a.isPlayer);
  const isBankrupt = Boolean(player?.bankrupt);

  const causeText =
    player?.bankruptcyReason === 'missed_loans'
      ? 'Creditors seized operating certificates after 3 missed loan payments.'
      : 'Liquidity exhausted after 6 consecutive weeks of negative cash balance.';

  return (
    <Sheet
      open={isBankrupt}
      onClose={() => setNewGameOpen(true)}
      title="Bankruptcy Post-Mortem"
      subtitle={
        game ? `${player?.name} ceased operations on ${formatGameWeek(game.week)}` : undefined
      }
      detent="medium"
      cancelLabel="Load Save"
      doneLabel="Start New Airline"
      onDone={() => setNewGameOpen(true)}
    >
      {game && player && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderRadius: 'var(--radius-control-lg)',
              background: 'var(--loss-soft)',
              color: 'var(--loss-text)',
            }}
            role="alert"
          >
            <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" />
            <span className="t-callout">{causeText}</span>
          </div>

          <div className="content-card" style={{ padding: 14 }}>
            <div className="t-headline" style={{ marginBottom: 6 }}>
              Cash Timeline — What Went Wrong
            </div>
            <SparklineChart
              values={game.history.map((h) => h.cash)}
              label="Bankruptcy cash timeline"
              color="var(--loss)"
              height={72}
              showZeroLine
            />
          </div>

          <div className="content-card" style={{ padding: 14 }}>
            <div className="rp-row">
              <span className="t-caption">Final cash</span>
              <span className="t-callout t-num" style={{ color: 'var(--loss-text)' }}>
                {formatMoneyCompact(player.cash)}
              </span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Outstanding debt</span>
              <span className="t-callout t-num">{formatMoneyCompact(player.debt)}</span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Weeks survived</span>
              <span className="t-callout t-num">{game.week} weeks</span>
            </div>
            <div className="rp-row">
              <span className="t-caption">Peak fleet / routes</span>
              <span className="t-callout t-num">
                {player.fleet.length} aircraft · {player.routes.length} routes
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button
              roleVariant="normal"
              leadingIcon={<FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => setSaveLoadOpen(true)}
            >
              Load Saved Slot
            </Button>
            <Button
              roleVariant="primary"
              leadingIcon={<PlusCircle size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => setNewGameOpen(true)}
            >
              Start New Airline
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

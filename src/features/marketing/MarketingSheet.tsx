import { BRAND } from '@/data/balance';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Sheet } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { Megaphone } from 'lucide-react';
import { useEffect, useState } from 'react';

export function MarketingSheet() {
  const open = useGameStore((s) => s.marketingOpen);
  const setOpen = useGameStore((s) => s.setMarketingOpen);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const showToast = useMapStore((s) => s.showToast);

  const player = game?.airlines.find((a) => a.isPlayer);
  const [pct, setPct] = useState(() => Math.round((player?.brandSpendPct ?? 0.02) * 100));

  useEffect(() => {
    if (open && player) {
      setPct(Math.round((player.brandSpendPct ?? 0.02) * 100));
    }
  }, [open, player]);

  if (!game || !player) return null;

  const weeklyRev =
    game.lastReport?.kpis.revenue ?? player.routes.reduce((s, r) => s + r.stats.revenue, 0);
  const estWeeklySpend = Math.round(weeklyRev * (pct / 100));
  const demandLiftPct = (pct * BRAND.demandBoostPerPct * 100).toFixed(1);

  const handleApply = async () => {
    const res = await applyOrder({ type: 'SET_BRAND_SPEND', brandSpendPct: pct / 100 });
    if (res.ok) {
      showToast(`Brand marketing set to ${pct}% of revenue`);
      setOpen(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Marketing & Brand"
      subtitle={`Reputation ${player.reputation.toFixed(1)} / 100 · OTP ${player.otp}%`}
      detent="medium"
      footer={
        <>
          <Button roleVariant="cancel" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            roleVariant="primary"
            leadingIcon={<Megaphone size={14} strokeWidth={1.75} aria-hidden="true" />}
            onClick={() => void handleApply()}
          >
            Save budget
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="solid-card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <label htmlFor="brand-spend-slider" className="t-headline">
              Weekly Brand Spend
            </label>
            <span className="t-title-2 tabular" style={{ color: 'var(--tint-text)' }}>
              {pct}% of revenue
            </span>
          </div>
          <input
            id="brand-spend-slider"
            type="range"
            min={0}
            max={Math.round(BRAND.maxSpendPct * 100)}
            step={1}
            value={pct}
            onChange={(e) => setPct(Number(e.target.value))}
            style={{ width: '100%', marginTop: 10 }}
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: 6,
            }}
            className="t-caption"
          >
            <span>0% (No spend)</span>
            <span>2% (Standard)</span>
            <span>8% (Flagship campaign)</span>
          </div>
        </div>

        <div
          className="solid-card"
          style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="t-callout" style={{ color: 'var(--label-2)' }}>
              Estimated weekly cost
            </span>
            <span className="t-headline tabular">{formatMoneyCompact(estWeeklySpend)}/wk</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="t-callout" style={{ color: 'var(--label-2)' }}>
              Network passenger demand lift
            </span>
            <span className="t-headline tabular" style={{ color: 'var(--profit-text)' }}>
              +{demandLiftPct}%
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="t-callout" style={{ color: 'var(--label-2)' }}>
              Weekly reputation growth boost
            </span>
            <span className="t-headline tabular">+{(pct * 0.06).toFixed(2)} pts/wk</span>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

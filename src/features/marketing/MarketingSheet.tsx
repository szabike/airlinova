import { BRAND } from '@/data/balance';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Sheet } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { Megaphone, Palette } from 'lucide-react';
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

  const handleApplyBrand = async () => {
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
            onClick={() => void handleApplyBrand()}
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
            <span>5% (Balanced)</span>
            <span>{Math.round(BRAND.maxSpendPct * 100)}% (Max push)</span>
          </div>
        </div>

        <div className="solid-card" style={{ padding: 14 }}>
          <div className="t-headline" style={{ marginBottom: 8 }}>
            Projected Impact
          </div>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}
            className="t-callout"
          >
            <span style={{ color: 'var(--label-2)' }}>Estimated weekly cost</span>
            <span className="tabular">{formatMoneyCompact(estWeeklySpend)}/wk</span>
          </div>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}
            className="t-callout"
          >
            <span style={{ color: 'var(--label-2)' }}>Route demand lift</span>
            <span className="tabular" style={{ color: 'var(--profit-text)' }}>
              +{demandLiftPct}%
            </span>
          </div>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}
            className="t-callout"
          >
            <span style={{ color: 'var(--label-2)' }}>Reputation momentum</span>
            <span className="tabular">
              {pct >= 4 ? '+Strong' : pct >= 2 ? '+Steady' : 'Neutral'}
            </span>
          </div>
        </div>

        <div
          className="solid-card"
          style={{
            padding: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            opacity: 0.72,
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Palette size={15} strokeWidth={1.75} aria-hidden="true" />
            <div>
              <div className="t-callout">Livery Studio</div>
              <div className="t-micro">Custom aircraft paintwork is currently under development.</div>
            </div>
          </div>
          <span className="t-micro" style={{ fontWeight: 600, color: 'var(--label-2)' }}>
            Coming soon
          </span>
        </div>
      </div>
    </Sheet>
  );
}

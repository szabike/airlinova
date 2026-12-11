import { BRAND } from '@/data/balance';
import type { LiveryDesign } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import {
  Button,
  LIVERY_SWATCHES,
  LIVERY_TEMPLATES,
  LiveryAircraftSvg,
  SegmentedControl,
  Sheet,
  TailBadge,
  defaultLiveryDesign,
} from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import { Megaphone, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';

type MarketingTab = 'brand' | 'livery';

const MARKETING_TABS = [
  { value: 'brand' as const, label: 'Brand & Budget' },
  { value: 'livery' as const, label: 'Livery Studio' },
];

export function MarketingSheet() {
  const open = useGameStore((s) => s.marketingOpen);
  const setOpen = useGameStore((s) => s.setMarketingOpen);
  const game = useGameStore((s) => s.game);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const showToast = useMapStore((s) => s.showToast);

  const player = game?.airlines.find((a) => a.isPlayer);
  const [tab, setTab] = useState<MarketingTab>('brand');
  const [pct, setPct] = useState(() => Math.round((player?.brandSpendPct ?? 0.02) * 100));
  const [design, setDesign] = useState<LiveryDesign>(() =>
    player?.liveryDesign
      ? { ...player.liveryDesign }
      : defaultLiveryDesign(player?.livery ?? '#0071E3'),
  );

  useEffect(() => {
    if (open && player) {
      setPct(Math.round((player.brandSpendPct ?? 0.02) * 100));
      setDesign(
        player.liveryDesign
          ? { ...player.liveryDesign }
          : defaultLiveryDesign(player.livery ?? '#0071E3'),
      );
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

  const handleApplyLivery = async () => {
    const res = await applyOrder({ type: 'SET_LIVERY_DESIGN', design });
    if (res.ok) {
      showToast(`Applied "${design.template}" livery across your fleet.`);
      setOpen(false);
    }
  };

  const colorFields: { key: keyof Omit<LiveryDesign, 'template'>; label: string }[] = [
    { key: 'primary', label: 'Primary / Tail' },
    { key: 'secondary', label: 'Secondary / Title' },
    { key: 'accent', label: 'Accent Trim' },
    { key: 'engineColor', label: 'Engine Nacelles' },
    { key: 'wingletColor', label: 'Winglets' },
  ];

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Marketing & Livery Studio"
      subtitle={`Reputation ${player.reputation.toFixed(1)} / 100 · OTP ${player.otp}%`}
      detent="large"
      footer={
        <>
          <Button roleVariant="cancel" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          {tab === 'brand' ? (
            <Button
              roleVariant="primary"
              leadingIcon={<Megaphone size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => void handleApplyBrand()}
            >
              Save budget
            </Button>
          ) : (
            <Button
              roleVariant="primary"
              leadingIcon={<Palette size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => void handleApplyLivery()}
            >
              Apply livery to fleet
            </Button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <SegmentedControl<MarketingTab>
          label="Marketing & Livery section"
          options={MARKETING_TABS}
          value={tab}
          onChange={setTab}
          fullWidth
        />

        {tab === 'brand' ? (
          <>
            <div className="solid-card" style={{ padding: 14 }}>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}
              >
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
          </>
        ) : (
          <>
            {/* Live Aircraft Side-Profile + Tail Badge Preview */}
            <div
              className="solid-card"
              style={{
                padding: '16px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <TailBadge design={design} size={26} />
                  <div>
                    <div className="t-headline">{player.name}</div>
                    <div className="t-caption">
                      Live side-profile · Tail badge renders on fleet &amp; routes
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  onClick={() => setDesign(defaultLiveryDesign('#0071E3'))}
                >
                  Reset default
                </Button>
              </div>
              <LiveryAircraftSvg design={design} airlineName={player.name} width={540} />
            </div>

            {/* Livery Template Picker */}
            <div className="solid-card" style={{ padding: 14 }}>
              <div className="t-headline" style={{ marginBottom: 8 }}>
                Fuselage &amp; Tail Template
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {LIVERY_TEMPLATES.map((tpl) => (
                  <Button
                    key={tpl.id}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={design.template === tpl.id}
                    onClick={() => setDesign((d) => ({ ...d, template: tpl.id }))}
                  >
                    {tpl.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Independent Color Layers (Primary, Secondary, Accent, Engines, Winglets) */}
            <div className="solid-card" style={{ padding: 14 }}>
              <div className="t-headline" style={{ marginBottom: 10 }}>
                Color Layers (Fuselage, Tail, Engines &amp; Winglets)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                }}
              >
                {colorFields.map(({ key, label }) => (
                  <div
                    key={key}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span className="t-callout">{label}</span>
                      <input
                        type="color"
                        aria-label={`${label} color`}
                        value={design[key]}
                        onChange={(e) => setDesign((d) => ({ ...d, [key]: e.target.value }))}
                        style={{
                          width: 28,
                          height: 24,
                          border: '0.5px solid var(--separator)',
                          borderRadius: 6,
                          padding: 0,
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {LIVERY_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Set ${label} to ${hex}`}
                          onClick={() => setDesign((d) => ({ ...d, [key]: hex }))}
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 99,
                            background: hex,
                            border:
                              design[key].toLowerCase() === hex.toLowerCase()
                                ? '2px solid var(--label)'
                                : '1px solid var(--separator)',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

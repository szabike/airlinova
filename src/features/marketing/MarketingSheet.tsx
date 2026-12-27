import { BRAND } from '@/data/balance';
import type { AircraftClass } from '@/data/types';
import type { LiveryDesign } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import {
  LIVERY_EMBLEMS,
  LIVERY_FINISHES,
  LIVERY_SWATCHES,
  LIVERY_TEMPLATES,
  LiveryAircraftSvg,
  defaultLiveryDesign,
} from '@/ui/LiveryPreview';
import { formatInt, formatMoneyCompact } from '@/ui/format';
import { Award, Briefcase, Megaphone, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';

type MarketingTab = 'brand' | 'livery' | 'loyalty';

const MKT_TABS = [
  { value: 'brand' as const, label: 'Brand Spend' },
  { value: 'livery' as const, label: 'Livery Studio' },
  { value: 'loyalty' as const, label: 'FFP & Corporate' },
];

const PREVIEW_CLASSES: { id: AircraftClass; label: string }[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'wide', label: 'Wide' },
  { id: 'flagship', label: 'Double-Deck' },
  { id: 'turboprop', label: 'Turboprop' },
  { id: 'freighter', label: 'Freighter' },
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
  const [liveryDraft, setLiveryDraft] = useState<LiveryDesign>(() =>
    player?.liveryDesign ?? defaultLiveryDesign(player?.livery),
  );
  const [previewClass, setPreviewClass] = useState<AircraftClass>('narrow');
  const [ffpName, setFfpName] = useState(() => player?.ffp?.name ?? `${player?.name ?? 'Airlinova'} Miles`);

  useEffect(() => {
    if (open && player) {
      setPct(Math.round((player.brandSpendPct ?? 0.02) * 100));
      setLiveryDraft(player.liveryDesign ?? defaultLiveryDesign(player.livery));
      setFfpName(player.ffp?.name ?? `${player.name} Miles`);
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

  const handleSaveLivery = async () => {
    const res = await applyOrder({ type: 'SET_LIVERY_DESIGN', design: liveryDraft });
    if (res.ok) {
      showToast('Updated fleet livery across all aircraft!');
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="Marketing, Livery & Loyalty"
      subtitle={`Reputation ${player.reputation.toFixed(1)} / 100 · OTP ${player.otp}%`}
      detent="large"
      footer={
        <>
          <Button roleVariant="cancel" onClick={() => setOpen(false)}>
            Close
          </Button>
          {tab === 'brand' && (
            <Button
              roleVariant="primary"
              leadingIcon={<Megaphone size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => void handleApplyBrand()}
            >
              Save budget
            </Button>
          )}
          {tab === 'livery' && (
            <Button
              roleVariant="primary"
              leadingIcon={<Palette size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => void handleSaveLivery()}
            >
              Apply Livery to Fleet
            </Button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <SegmentedControl<MarketingTab>
          label="Marketing & brand section"
          options={MKT_TABS}
          value={tab}
          onChange={setTab}
        />

        {tab === 'brand' && (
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
                style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}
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
        )}

        {tab === 'livery' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="solid-card" style={{ padding: 14 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <span className="t-headline">Livery Studio 2.0</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {PREVIEW_CLASSES.map((c) => (
                    <Button
                      key={c.id}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={previewClass === c.id}
                      onClick={() => setPreviewClass(c.id)}
                    >
                      {c.label}
                    </Button>
                  ))}
                </div>
              </div>
              <LiveryAircraftSvg
                design={liveryDraft}
                airlineName={player.name}
                aircraftClass={previewClass}
                width={540}
              />
            </div>

            <div className="solid-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div className="t-caption" style={{ marginBottom: 6 }}>
                  Fuselage Template
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {LIVERY_TEMPLATES.map((t) => (
                    <Button
                      key={t.id}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={liveryDraft.template === t.id}
                      onClick={() => setLiveryDraft((d) => ({ ...d, template: t.id }))}
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <div className="t-caption" style={{ marginBottom: 6 }}>
                  Tail Emblem &amp; Finish
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {LIVERY_EMBLEMS.map((em) => (
                    <Button
                      key={em.id}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={(liveryDraft.emblem ?? 'wings') === em.id}
                      onClick={() => setLiveryDraft((d) => ({ ...d, emblem: em.id }))}
                    >
                      {em.label}
                    </Button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {LIVERY_FINISHES.map((fin) => (
                    <Button
                      key={fin.id}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={(liveryDraft.finish ?? 'gloss') === fin.id}
                      onClick={() => setLiveryDraft((d) => ({ ...d, finish: fin.id }))}
                    >
                      {fin.label}
                    </Button>
                  ))}
                </div>
              </div>

              {(
                [
                  ['primary', 'Primary Brand'],
                  ['secondary', 'Secondary'],
                  ['accent', 'Accent Stripe'],
                  ['engineColor', 'Engines'],
                  ['wingletColor', 'Winglets'],
                ] as const
              ).map(([field, label]) => (
                <div
                  key={field}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span className="t-caption">{label}</span>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {LIVERY_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set ${label} to ${hex}`}
                        onClick={() => setLiveryDraft((d) => ({ ...d, [field]: hex }))}
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 99,
                          background: hex,
                          border:
                            liveryDraft[field] === hex
                              ? '2.5px solid var(--tint)'
                              : '1px solid var(--separator-strong)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'loyalty' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Frequent Flyer Program */}
            <div className="solid-card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Award size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Frequent Flyer Program (FFP)</span>
              </div>
              {player.ffp?.active ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="rp-row">
                    <span className="t-callout">{player.ffp.name}</span>
                    <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
                      {formatInt(player.ffp.members)} members · +6% loyalty demand
                    </span>
                  </div>
                  <div className="t-micro">
                    Active Flagship Lounges:{' '}
                    {Object.entries(player.ffp.lounges)
                      .filter(([, v]) => v)
                      .map(([k]) => k)
                      .join(', ') || 'None yet (build lounges in Airport Inspector)'}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <p className="t-caption" style={{ margin: 0 }}>
                    Launch a branded mileage program ($1.2M setup) to grow repeat loyalty across
                    every flight and unlock Flagship Airport Lounges.
                  </p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      className="rp-dest-input"
                      aria-label="Frequent flyer program name"
                      value={ffpName}
                      onChange={(e) => setFfpName(e.target.value)}
                    />
                    <Button
                      size="sm"
                      roleVariant="primary"
                      onClick={async () => {
                        const res = await applyOrder({ type: 'TOGGLE_FFP', name: ffpName });
                        if (res.ok) showToast(`Launched ${ffpName}!`);
                        else if (res.error) showToast(res.error);
                      }}
                    >
                      Launch ($1.2M)
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Corporate Travel Contracts */}
            <div className="solid-card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <Briefcase size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="t-headline">Corporate Travel Contracts</span>
              </div>
              <p className="t-caption" style={{ margin: '0 0 10px' }}>
                Sign exclusive business travel agreements with multinational corporations to lock in
                guaranteed weekly revenue.
              </p>
              {(player.corporateContracts ?? []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                  {(player.corporateContracts ?? []).map((cc) => (
                    <div key={cc.id} className="rp-card" style={{ padding: '8px 10px' }}>
                      <div className="rp-row">
                        <span className="t-callout" style={{ fontWeight: 600 }}>
                          {cc.companyName}
                        </span>
                        <span className="t-callout t-num" style={{ color: 'var(--profit-text)' }}>
                          +{formatMoneyCompact(cc.weeklyRevenueBonusUsd)}/wk · {cc.weeksLeft}w
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(game.availableCorpContracts ?? []).map((cc) => (
                  <div key={cc.id} className="rp-row" style={{ alignItems: 'center' }}>
                    <div>
                      <div className="t-callout">{cc.companyName}</div>
                      <div className="t-micro">
                        +{formatMoneyCompact(cc.weeklyRevenueBonusUsd)}/wk · Min Rep{' '}
                        {cc.minReputation} · {cc.weeksLeft}w term
                      </div>
                    </div>
                    <Button
                      size="sm"
                      roleVariant="primary"
                      disabled={player.reputation < cc.minReputation}
                      onClick={async () => {
                        const res = await applyOrder({
                          type: 'SIGN_CORP_CONTRACT',
                          contractId: cc.id,
                        });
                        if (res.ok) showToast(`Signed corporate deal with ${cc.companyName}!`);
                        else if (res.error) showToast(res.error);
                      }}
                    >
                      Sign Deal
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

import type { WorldDataset } from '@/data/worldLoader';
import { formatGameWeek } from '@/sim/engine';
import type { AdvisorTip } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Inspector } from '@/ui';
import { formatMoneyCompact } from '@/ui/format';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Lightbulb,
} from 'lucide-react';

interface AdvisorInspectorProps {
  world: WorldDataset | null;
}

export function AdvisorInspector({ world }: AdvisorInspectorProps) {
  const open = useGameStore((s) => s.advisorInspectorOpen);
  const setOpen = useGameStore((s) => s.setAdvisorInspectorOpen);
  const tips = useGameStore((s) => s.advisorTips);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);
  const setSelectedRouteId = useGameStore((s) => s.setSelectedRouteId);
  const setFleetInspectorOpen = useGameStore((s) => s.setFleetInspectorOpen);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const setSelectedAircraftId = useGameStore((s) => s.setSelectedAircraftId);
  const setFinanceOpen = useGameStore((s) => s.setFinanceOpen);
  const setOperationsOpen = useGameStore((s) => s.setOperationsOpen);
  const setCompetitionInspectorOpen = useGameStore((s) => s.setCompetitionInspectorOpen);
  const game = useGameStore((s) => s.game);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const selectAirport = useMapStore((s) => s.selectAirport);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const setLens = useMapStore((s) => s.setLens);
  const showToast = useMapStore((s) => s.showToast);

  const player = game?.airlines.find((a) => a.isPlayer);

  const buildBriefingMarkdown = () => {
    if (!game || !player) return '';
    const lines = [
      `# ${player.name} - Airline Briefing (${formatGameWeek(game.week, game.era === 'historical' ? game.startYear : undefined)})`,
      '',
      '## Key Figures',
      `- **Home Hub:** ${player.homeAirportId}`,
      `- **Cash:** ${formatMoneyCompact(player.cash)}`,
      `- **Debt:** ${formatMoneyCompact(player.debt)}`,
      `- **Fleet:** ${player.fleet.length} aircraft | **Routes:** ${player.routes.length}`,
      `- **OTP:** ${player.otp}% | **Reputation:** ${player.reputation}/100`,
      `- **Jet-A Fuel:** ${game.fuel.index.toFixed(2)}× ($${game.fuel.pricePerLiterUsd.toFixed(2)}/L) | **Economy:** ${game.economy.phase}`,
      '',
      '## Active Routes',
      ...(player.routes.length === 0
        ? ['- No routes launched yet.']
        : player.routes.map(
            (r) =>
              `- **${r.a} → ${r.b}** (${r.freqPerWeek}×/wk, $${r.fareUsd}): ${(r.stats.loadFactor * 100).toFixed(1)}% load, ${formatMoneyCompact(r.stats.fullyLoadedProfit, true)}/wk`,
          )),
      '',
      '## Advisor Recommendations',
      ...(tips.length === 0
        ? ['- No urgent issues detected this week.']
        : tips.map(
            (t) => `- **[${t.severity.toUpperCase()} · ${t.category}] ${t.title}:** ${t.why}`,
          )),
    ];
    return lines.join('\n');
  };

  const handleCopyBriefing = async () => {
    const md = buildBriefingMarkdown();
    try {
      await navigator.clipboard.writeText(md);
      showToast('Copied airline briefing to clipboard.');
    } catch {
      showToast('Clipboard unavailable - use Download .md instead.');
    }
  };

  const handleDownloadBriefing = () => {
    const md = buildBriefingMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(player?.name ?? 'airlinova').toLowerCase().replace(/\s+/g, '-')}-week-${game?.week ?? 1}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded airline briefing (.md).');
  };

  const handleFix = (tip: AdvisorTip) => {
    setOpen(false);
    const act = tip.fixAction;
    if (act.kind === 'open_route') {
      openRoutePlanner(act.origin ?? player?.homeAirportId ?? 'VIE', null);
    } else if (act.kind === 'select_route') {
      setSelectedRouteId(act.routeId);
    } else if (act.kind === 'open_fleet') {
      setFleetInspectorOpen(true);
      if (act.aircraftId) setSelectedAircraftId(act.aircraftId);
    } else if (act.kind === 'open_market') {
      setMarketOpen(true);
    } else if (act.kind === 'open_finance') {
      setFinanceOpen(true);
    } else if (act.kind === 'open_operations') {
      setOperationsOpen(true);
    } else if (act.kind === 'open_competition') {
      setLens('competition');
      setCompetitionInspectorOpen(true, act.tab ?? 'rivals');
    } else if (act.kind === 'open_airport') {
      selectAirport(act.iata);
      const ap = world?.airportsByIata.get(act.iata);
      if (ap) {
        requestCamera({ lon: ap.lon, lat: ap.lat, zoom: 5, withInspectorOffset: true });
      }
    }
  };

  return (
    <Inspector
      open={open}
      onClose={() => setOpen(false)}
      side={inspectorSide}
      floating
      defaultWidth={390}
      title="Advisor"
      subtitle={`${tips.length} ranked recommendation${tips.length === 1 ? '' : 's'} · Mature routes (16w+)`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Export / Copy Airline Briefing (page 11) */}
        <div
          className="solid-card"
          style={{
            padding: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <span className="t-caption">Export airline snapshot</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <Button
              size="sm"
              roleVariant="normal"
              leadingIcon={<Copy size={12} aria-hidden="true" />}
              onClick={() => void handleCopyBriefing()}
            >
              Copy briefing
            </Button>
            <Button
              size="sm"
              roleVariant="plain"
              leadingIcon={<Download size={12} aria-hidden="true" />}
              onClick={handleDownloadBriefing}
            >
              .md
            </Button>
          </div>
        </div>

        {tips.length === 0 ? (
          <div className="solid-card" style={{ padding: 16, textAlign: 'center' }}>
            <CheckCircle2
              size={24}
              strokeWidth={1.75}
              style={{ color: 'var(--profit-text)', margin: '0 auto 8px' }}
              aria-hidden="true"
            />
            <div className="t-headline">Operations look sharp</div>
            <p className="t-caption" style={{ marginTop: 4 }}>
              No urgent cash, maintenance, crew, or mature-route issues detected this week. Routes
              younger than 16 weeks are automatically excluded while demand ramps.
            </p>
          </div>
        ) : (
          tips.map((tip) => {
            const isCrit = tip.severity === 'critical';
            const isImp = tip.severity === 'important';
            return (
              <div
                key={tip.id}
                className="solid-card"
                style={{
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  borderLeft: `3px solid ${
                    isCrit ? 'var(--loss)' : isImp ? 'var(--warn)' : 'var(--tint)'
                  }`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                  }}
                >
                  <span
                    className="t-caption"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontWeight: 600,
                      color: isCrit
                        ? 'var(--loss-text)'
                        : isImp
                          ? 'var(--warn-text)'
                          : 'var(--tint-text)',
                    }}
                  >
                    {isCrit ? (
                      <AlertTriangle size={12} aria-hidden="true" />
                    ) : isImp ? (
                      <Lightbulb size={12} aria-hidden="true" />
                    ) : (
                      <Info size={12} aria-hidden="true" />
                    )}
                    {tip.category} · {tip.severity}
                  </span>
                </div>
                <div className="t-headline">{tip.title}</div>
                <p className="t-caption">{tip.why}</p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                  <Button
                    size="sm"
                    roleVariant={isCrit ? 'primary' : 'normal'}
                    trailingIcon={<ArrowRight size={13} aria-hidden="true" />}
                    onClick={() => handleFix(tip)}
                  >
                    {tip.fixLabel}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Inspector>
  );
}

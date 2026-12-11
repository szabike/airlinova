import type { WorldDataset } from '@/data/worldLoader';
import type { MarketDossierEntry, WorldRegion } from '@/sim/types';
import { computeEffectiveRangeKm } from '@/sim/fleet';
import { getSimWorker } from '@/sim/workerClient';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, Inspector, SegmentedControl } from '@/ui';
import { formatDistance, formatInt, formatMoneyCompact } from '@/ui/format';
import { Flame, Route } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

interface DemandInspectorProps {
  world: WorldDataset | null;
}

type DossierFilter = 'unserved' | 'all' | 'short' | 'long';
type SortMode = 'market' | 'profit' | 'fare' | 'competitors' | 'shortest' | 'longest';

const FILTER_OPTIONS: { value: DossierFilter; label: string }[] = [
  { value: 'unserved', label: 'Unserved' },
  { value: 'all', label: 'All' },
  { value: 'short', label: 'Short' },
  { value: 'long', label: 'Long-haul' },
];

const REGIONS: ('All' | WorldRegion)[] = [
  'All',
  'Europe',
  'North America',
  'Middle East',
  'Asia',
  'South America',
  'Africa',
  'Oceania',
];

export function DemandInspector({ world }: DemandInspectorProps) {
  const open = useGameStore((s) => s.demandInspectorOpen);
  const setOpen = useGameStore((s) => s.setDemandInspectorOpen);
  const game = useGameStore((s) => s.game);
  const openRoutePlanner = useGameStore((s) => s.openRoutePlanner);

  const inspectorSide = useMapStore((s) => s.inspectorSide);
  const distanceUnit = useMapStore((s) => s.distanceUnit);
  const requestCamera = useMapStore((s) => s.requestCamera);

  const player = game?.airlines.find((a) => a.isPlayer);
  const hubOptions = useMemo(() => {
    if (!player) return [];
    const set = new Set<string>([player.homeAirportId, ...Object.keys(player.gates)]);
    return Array.from(set);
  }, [player]);

  const maxFleetRangeKm = useMemo(() => {
    if (!player || !world) return 6_000;
    let max = 0;
    for (const ac of player.fleet) {
      if (ac.status === 'delivery') continue;
      const t = world.aircraft.find((x) => x.id === ac.typeId);
      if (t) {
        const eff = computeEffectiveRangeKm(t, ac.cabinConfig);
        if (eff > max) max = eff;
      }
    }
    return max || 6_000;
  }, [player, world]);

  const [originIata, setOriginIata] = useState<string>(player?.homeAirportId ?? 'VIE');
  const [filter, setFilter] = useState<DossierFilter>('unserved');
  const [region, setRegion] = useState<'All' | WorldRegion>('All');
  const [sortBy, setSortBy] = useState<SortMode>('profit');
  const [noCompetitorsOnly, setNoCompetitorsOnly] = useState(false);
  const [inFleetRangeOnly, setInFleetRangeOnly] = useState(true);
  const [entries, setEntries] = useState<MarketDossierEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (player && !hubOptions.includes(originIata)) {
      setOriginIata(player.homeAirportId);
    }
  }, [player, hubOptions, originIata]);

  useEffect(() => {
    if (!open || !game || !originIata) return;
    let cancelled = false;
    setLoading(true);
    getSimWorker()
      .getMarketDossier(game, originIata)
      .then((res) => {
        if (!cancelled) {
          setEntries(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, game, originIata]);

  const filtered = useMemo(() => {
    const list = entries.filter((e) => {
      if (filter === 'unserved' && e.alreadyServed) return false;
      if (filter === 'short' && e.distanceKm > 1_800) return false;
      if (filter === 'long' && e.distanceKm < 3_200) return false;
      if (region !== 'All' && e.region !== region) return false;
      if (noCompetitorsOnly && e.competitorCount > 0) return false;
      if (inFleetRangeOnly && e.distanceKm > maxFleetRangeKm) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'market':
          return b.weeklyDemand - a.weeklyDemand;
        case 'profit':
          return b.estProfitWeek - a.estProfitWeek;
        case 'fare':
          return b.refFareUsd - a.refFareUsd;
        case 'competitors':
          return a.competitorCount - b.competitorCount || b.weeklyDemand - a.weeklyDemand;
        case 'shortest':
          return a.distanceKm - b.distanceKm;
        case 'longest':
          return b.distanceKm - a.distanceKm;
      }
    });
  }, [entries, filter, region, sortBy, noCompetitorsOnly, inFleetRangeOnly, maxFleetRangeKm]);

  if (!game || !player) return null;

  return (
    <Inspector
      open={open}
      onClose={() => setOpen(false)}
      side={inspectorSide}
      floating
      defaultWidth={410}
      eyebrow={
        <span className="t-mono" style={{ color: 'var(--warn-text)' }}>
          DEMAND LENS · ROUTE FINDER
        </span>
      }
      title={`Markets from ${originIata}`}
      subtitle="Deduplicated by city · Ranked by demand, yield & open airspace"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {hubOptions.length > 1 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {hubOptions.slice(0, 6).map((iata) => (
              <Button
                key={iata}
                size="sm"
                roleVariant={originIata === iata ? 'primary' : 'normal'}
                onClick={() => setOriginIata(iata)}
              >
                {iata}
              </Button>
            ))}
          </div>
        )}

        <SegmentedControl
          label="Market dossier filter"
          options={FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
          fullWidth
        />

        {/* Region + Sort By selectors */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span className="t-micro">Region</span>
            <select
              className="rp-dest-input"
              aria-label="Filter by region"
              value={region}
              onChange={(e) => setRegion(e.target.value as 'All' | WorldRegion)}
              style={{ padding: '6px 8px', fontSize: '0.78rem' }}
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r === 'All' ? 'Any region' : r}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <span className="t-micro">Sort by</span>
            <select
              className="rp-dest-input"
              aria-label="Sort markets by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              style={{ padding: '6px 8px', fontSize: '0.78rem' }}
            >
              <option value="profit">Best est. profit</option>
              <option value="market">Biggest market</option>
              <option value="fare">Highest fare</option>
              <option value="competitors">Fewest competitors</option>
              <option value="shortest">Shortest distance</option>
              <option value="longest">Longest distance</option>
            </select>
          </label>
        </div>

        {/* Quick toggles */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <Button
            size="sm"
            roleVariant="normal"
            aria-pressed={inFleetRangeOnly}
            onClick={() => setInFleetRangeOnly((v) => !v)}
          >
            In fleet range ({formatDistance(maxFleetRangeKm, distanceUnit)})
          </Button>
          <Button
            size="sm"
            roleVariant="normal"
            aria-pressed={noCompetitorsOnly}
            onClick={() => setNoCompetitorsOnly((v) => !v)}
          >
            No rivals only
          </Button>
        </div>

        {loading ? (
          <div className="solid-card" style={{ padding: 16, textAlign: 'center' }}>
            <span className="t-caption">Analyzing global O&amp;D demand pairs…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="solid-card" style={{ padding: 16, textAlign: 'center' }}>
            <span className="t-caption">
              No destinations match these filters from {originIata}. Try turning off fleet range or
              region limits.
            </span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filtered.slice(0, 20).map((row) => (
              <div
                key={`${row.originIata}-${row.destIata}`}
                className="solid-card"
                style={{
                  padding: 11,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      className="t-headline"
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                        {row.destIata}
                      </span>
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {row.destCity}
                      </span>
                      {row.alreadyServed && (
                        <span
                          className="t-micro"
                          style={{ color: 'var(--profit-text)', fontWeight: 600 }}
                        >
                          Served
                        </span>
                      )}
                    </div>
                    <div className="t-caption tabular">
                      {row.region} · {formatDistance(row.distanceKm, distanceUnit)} · Ref $
                      {row.refFareUsd} · {Math.round(row.businessShare * 100)}% biz
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div
                      className="t-headline tabular"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Flame size={13} style={{ color: 'var(--warn-text)' }} aria-hidden="true" />
                      {formatInt(row.weeklyDemand)}/wk
                    </div>
                    <div
                      className="t-micro tabular"
                      style={{
                        color: row.estProfitWeek >= 0 ? 'var(--profit-text)' : 'var(--loss-text)',
                      }}
                    >
                      Est. {formatMoneyCompact(row.estProfitWeek, true)}/wk ·{' '}
                      {row.competitorCount === 0
                        ? 'Open'
                        : `${row.competitorCount} rival${row.competitorCount === 1 ? '' : 's'}`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <Button
                    size="sm"
                    roleVariant="plain"
                    onClick={() => {
                      const ap = world?.airportsByIata.get(row.destIata);
                      if (ap) {
                        requestCamera({
                          lon: ap.lon,
                          lat: ap.lat,
                          zoom: 4.8,
                          withInspectorOffset: true,
                        });
                      }
                    }}
                  >
                    Locate
                  </Button>
                  <Button
                    size="sm"
                    roleVariant="primary"
                    leadingIcon={<Route size={13} aria-hidden="true" />}
                    onClick={() => {
                      setOpen(false);
                      openRoutePlanner(row.originIata, row.destIata);
                    }}
                  >
                    Plan route
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Inspector>
  );
}

import aircraftRaw from '@/data/aircraft.json';
import type { AircraftClass, AircraftType } from '@/data/types';
import { AircraftGlyph, Button } from '@/ui';
import { formatInt, formatMoneyCompact } from '@/ui/format';
import { ChevronDown, ChevronUp, Play, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface AircraftGuidePageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

type SortKey = 'capacity' | 'range' | 'lease' | 'price' | 'efficiency' | 'intro';

const ALL_AIRCRAFT = aircraftRaw as AircraftType[];

const CATEGORIES: readonly {
  id: AircraftClass;
  label: string;
  summary: string;
}[] = [
  {
    id: 'narrow',
    label: 'Narrowbody',
    summary: 'Single-aisle short- and medium-haul workhorses built for high-frequency city pairs.',
  },
  {
    id: 'wide',
    label: 'Widebody',
    summary: 'Twin-aisle intercontinental jets built for dense trunk hubs and long-haul yields.',
  },
  {
    id: 'regional',
    label: 'Regional & Bizjets',
    summary: 'Hub feeders, thin-route regional jets, and high-yield long-range business jets.',
  },
  {
    id: 'turboprop',
    label: 'Turboprops',
    summary: 'Low-burn short-field commuters and island hoppers for thin regional sectors.',
  },
  {
    id: 'freighter',
    label: 'Freighters',
    summary: 'Dedicated cargo aircraft flying General, Express, and Cold Chain airfreight networks.',
  },
  {
    id: 'flagship',
    label: 'Flagships',
    summary: 'Double-deckers, ultra-long-haul giants, and supersonic icons.',
  },
];

function unitEfficiency(ac: AircraftType): number {
  if (ac.class === 'freighter') {
    return ac.burnLPer100Km / Math.max(1, ac.cargoKg / 1000);
  }
  return ac.burnLPer100Km / Math.max(1, ac.seatsMax);
}

function unitLease(ac: AircraftType): number {
  if (ac.class === 'freighter') {
    return Math.round(ac.leaseWeekUsd / Math.max(1, ac.cargoKg / 1000));
  }
  return Math.round(ac.leaseWeekUsd / Math.max(1, ac.seatsMax));
}

export function AircraftGuidePage({ onNavigate, hasSavedGame }: AircraftGuidePageProps) {
  const [category, setCategory] = useState<AircraftClass>('narrow');
  const [brand, setBrand] = useState<string>('all');
  const [brandsOpen, setBrandsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('capacity');
  const [sortAsc, setSortAsc] = useState(false);

  const countsByClass = useMemo(() => {
    const counts: Record<AircraftClass, number> = {
      narrow: 0,
      wide: 0,
      regional: 0,
      turboprop: 0,
      freighter: 0,
      flagship: 0,
    };
    for (const ac of ALL_AIRCRAFT) counts[ac.class] += 1;
    return counts;
  }, []);

  const classAircraft = useMemo(
    () => ALL_AIRCRAFT.filter((ac) => ac.class === category),
    [category],
  );

  const brandOptions = useMemo(() => {
    const map = new Map<string, number>();
    for (const ac of classAircraft) {
      map.set(ac.manufacturer, (map.get(ac.manufacturer) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [classAircraft]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = classAircraft.filter((ac) => {
      if (brand !== 'all' && ac.manufacturer !== brand) return false;
      if (q) {
        const hay = `${ac.manufacturer} ${ac.model} ${ac.family}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let va = 0;
      let vb = 0;
      if (sortKey === 'capacity') {
        va = a.class === 'freighter' ? a.cargoKg : a.seatsMax;
        vb = b.class === 'freighter' ? b.cargoKg : b.seatsMax;
      } else if (sortKey === 'range') {
        va = a.rangeKm;
        vb = b.rangeKm;
      } else if (sortKey === 'lease') {
        va = a.leaseWeekUsd;
        vb = b.leaseWeekUsd;
      } else if (sortKey === 'price') {
        va = a.priceUsd;
        vb = b.priceUsd;
      } else if (sortKey === 'efficiency') {
        va = unitEfficiency(a);
        vb = unitEfficiency(b);
      } else {
        va = a.intro;
        vb = b.intro;
      }
      return (va - vb) * dir;
    });
  }, [classAircraft, brand, query, sortKey, sortAsc]);

  const activeCategory = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];
  const isFreighter = category === 'freighter';

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(key === 'efficiency' || key === 'lease' || key === 'price');
    }
  };

  return (
    <div className="site-page">
      <SiteHeader currentRoute="aircraft" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        <div
          className="page-head"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>
            <h1 className="page-head__title">Aircraft Catalog ({ALL_AIRCRAFT.length} Models)</h1>
            <p className="page-head__sub">
              Browse all 6 aircraft categories across passenger jets, turboprops, business jets,
              flagships, and dedicated cargo freighters.
            </p>
          </div>
          <Button
            size="sm"
            roleVariant="primary"
            leadingIcon={<Play size={14} aria-hidden="true" />}
            onClick={() => onNavigate(hasSavedGame ? 'play' : 'create')}
          >
            {hasSavedGame ? 'Continue Airline' : 'Build Your Fleet'}
          </Button>
        </div>

        {/* 6 Category Menus */}
        <section
          aria-label="Aircraft categories"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 10,
            marginBottom: 18,
          }}
        >
          {CATEGORIES.map((cat) => {
            const active = cat.id === category;
            return (
              <button
                key={cat.id}
                type="button"
                className="content-card"
                aria-pressed={active}
                onClick={() => {
                  setCategory(cat.id);
                  setBrand('all');
                  setBrandsOpen(false);
                }}
                style={{
                  padding: '12px 14px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: active ? 'var(--tint)' : undefined,
                  background: active ? 'var(--tint-fill)' : undefined,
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
                  <span className="t-headline" style={{ color: active ? 'var(--tint-text)' : undefined }}>
                    {cat.label}
                  </span>
                  <AircraftGlyph
                    sizeClass={cat.id}
                    size={18}
                    bearingDeg={45}
                    style={{ color: active ? 'var(--tint-text)' : 'var(--label-3)' }}
                  />
                </div>
                <div className="t-micro t-num" style={{ color: 'var(--label-2)' }}>
                  {countsByClass[cat.id]} aircraft
                </div>
              </button>
            );
          })}
        </section>

        {/* Active category header + Search + Collapsible Brands */}
        <div
          className="content-card"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div className="t-title-2">{activeCategory?.label}</div>
              <p className="t-caption" style={{ margin: '2px 0 0' }}>
                {activeCategory?.summary}
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <div style={{ position: 'relative', minWidth: 210 }}>
                <Search
                  size={14}
                  strokeWidth={1.75}
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--label-3)',
                    pointerEvents: 'none',
                  }}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  className="rp-dest-input"
                  aria-label="Search aircraft in category"
                  placeholder="Search model or brand…"
                  style={{ paddingLeft: 32, paddingRight: query ? 30 : 12 }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setQuery('')}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--label-2)',
                      display: 'inline-flex',
                    }}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>

              <Button
                size="sm"
                roleVariant="normal"
                aria-expanded={brandsOpen}
                aria-controls="guide-brand-menu"
                trailingIcon={
                  brandsOpen ? (
                    <ChevronUp size={13} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={13} aria-hidden="true" />
                  )
                }
                onClick={() => setBrandsOpen((v) => !v)}
              >
                {brand === 'all' ? `All Brands (${brandOptions.length})` : `Brand: ${brand}`}
              </Button>
            </div>
          </div>

          {brandsOpen && (
            <div
              id="guide-brand-menu"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                padding: 8,
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Button
                size="sm"
                roleVariant="normal"
                aria-pressed={brand === 'all'}
                onClick={() => {
                  setBrand('all');
                  setBrandsOpen(false);
                }}
              >
                All Brands
              </Button>
              {brandOptions.map((b) => (
                <Button
                  key={b.name}
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={brand === b.name}
                  onClick={() => {
                    setBrand(b.name);
                    setBrandsOpen(false);
                  }}
                >
                  {b.name} ({b.count})
                </Button>
              ))}
            </div>
          )}

          {/* Responsive Stat Table */}
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 13,
                minWidth: 760,
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    color: 'var(--label-2)',
                    textAlign: 'left',
                  }}
                >
                  <th style={{ padding: '8px 10px' }}>Aircraft</th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('capacity')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      {isFreighter ? 'Payload' : 'Max Seats'}{' '}
                      {sortKey === 'capacity' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('range')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      Range {sortKey === 'range' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th style={{ padding: '8px 10px' }}>Cruise</th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('lease')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      Lease / wk {sortKey === 'lease' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('price')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      Price {sortKey === 'price' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('efficiency')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      {isFreighter ? 'L / 100 t-km' : 'L / 100 seat-km'}{' '}
                      {sortKey === 'efficiency' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                  <th style={{ padding: '8px 10px' }}>
                    {isFreighter ? 'Lease / t' : 'Lease / seat'}
                  </th>
                  <th style={{ padding: '8px 10px' }}>Runway</th>
                  <th style={{ padding: '8px 10px' }}>
                    <button
                      type="button"
                      onClick={() => handleSort('intro')}
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      Intro {sortKey === 'intro' ? (sortAsc ? '↑' : '↓') : ''}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((ac) => (
                  <tr
                    key={ac.id}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <td style={{ padding: '10px' }}>
                      <div className="t-callout" style={{ fontWeight: 600 }}>
                        {ac.manufacturer} {ac.model}
                      </div>
                      <div className="t-micro" style={{ color: 'var(--label-3)' }}>
                        Family: {ac.family}
                        {ac.retire ? ` · Retired ${ac.retire}` : ' · Active production'}
                      </div>
                    </td>
                    <td className="t-num" style={{ padding: '10px', fontWeight: 600 }}>
                      {isFreighter ? `${(ac.cargoKg / 1000).toFixed(1)} t` : formatInt(ac.seatsMax)}
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      {formatInt(ac.rangeKm)} km
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      {formatInt(ac.cruiseKmh)} km/h
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      {formatMoneyCompact(ac.leaseWeekUsd)}
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      {formatMoneyCompact(ac.priceUsd)}
                    </td>
                    <td className="t-num" style={{ padding: '10px', color: 'var(--tint-text)' }}>
                      {unitEfficiency(ac).toFixed(2)} L
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      ${formatInt(unitLease(ac))}
                    </td>
                    <td className="t-num" style={{ padding: '10px' }}>
                      {formatInt(ac.runwayNeedM)} m
                    </td>
                    <td className="t-num" style={{ padding: '10px', color: 'var(--label-2)' }}>
                      {ac.intro}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}

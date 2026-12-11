import { START, TIME } from '@/data/balance';
import { loadWorldDataset } from '@/data/worldLoader';
import type { WorldDataset } from '@/data/worldLoader';
import type { Difficulty, GameEra, LiveryDesign } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import {
  Button,
  LIVERY_SWATCHES,
  LIVERY_TEMPLATES,
  LiveryAircraftSvg,
  SegmentedControl,
  TailBadge,
  defaultLiveryDesign,
} from '@/ui';
import { formatInt, formatMoneyCompact } from '@/ui/format';
import { ArrowLeft, Dices, MapPin, PlaneTakeoff, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SiteFooter, SiteHeader } from './SiteHeader';
import type { AppRoute } from './SiteHeader';

interface AirlineCreatorPageProps {
  onNavigate: (route: AppRoute) => void;
  hasSavedGame: boolean;
}

const FEATURED_HUBS = ['VIE', 'BUD', 'LHR', 'FRA', 'JFK', 'DXB', 'SIN', 'HND'] as const;

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'relaxed', label: 'Relaxed ($20M)' },
  { id: 'standard', label: 'Standard ($10M)' },
  { id: 'hard', label: 'Hard ($7M)' },
  { id: 'brutal', label: 'Brutal ($5M)' },
];

const RIVAL_COUNTS = [5, 15, 25, 40, 60] as const;

const ERA_OPTIONS = [
  { value: 'classic' as const, label: 'Classic (2026)' },
  { value: 'historical' as const, label: 'Historical (1950–2050)' },
];

export function AirlineCreatorPage({ onNavigate, hasSavedGame }: AirlineCreatorPageProps) {
  const startNewGame = useGameStore((s) => s.startNewGame);
  const applyOrder = useGameStore((s) => s.applyOrder);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const showToast = useMapStore((s) => s.showToast);

  const [world, setWorld] = useState<WorldDataset | null>(null);
  const [airlineName, setAirlineName] = useState('Airlinova');
  const [homeHub, setHomeHub] = useState('VIE');
  const [hubQuery, setHubQuery] = useState('');
  const [era, setEra] = useState<GameEra>('classic');
  const [startYear, setStartYear] = useState(1970);
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [rivalsCount, setRivalsCount] = useState<number>(25);
  const [seed, setSeed] = useState(() => Math.floor(100_000 + Math.random() * 899_999));
  const [sandbox, setSandbox] = useState(false);
  const [design, setDesign] = useState<LiveryDesign>(() => defaultLiveryDesign('#0071E3'));
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    let active = true;
    loadWorldDataset().then((ds) => {
      if (active) setWorld(ds);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedAirport = world?.airportsByIata.get(homeHub);
  const selectedCountry = selectedAirport
    ? world?.countriesById.get(selectedAirport.countryId)
    : undefined;

  const hubChoices = useMemo(() => {
    if (!world) return [];
    const q = hubQuery.trim().toLowerCase();
    if (!q) {
      return FEATURED_HUBS.map((code) => world.airportsByIata.get(code)).filter(
        (ap): ap is NonNullable<typeof ap> => Boolean(ap),
      );
    }
    const matches = [];
    for (const ap of world.airports) {
      const country = world.countriesById.get(ap.countryId)?.name ?? '';
      if (
        ap.iata.toLowerCase().includes(q) ||
        ap.icao.toLowerCase().includes(q) ||
        ap.city.toLowerCase().includes(q) ||
        ap.name.toLowerCase().includes(q) ||
        country.toLowerCase().includes(q)
      ) {
        matches.push(ap);
        if (matches.length >= 12) break;
      }
    }
    return matches;
  }, [world, hubQuery]);

  const handleLaunch = async () => {
    setLaunching(true);
    try {
      const cleanName = airlineName.trim() || 'Airlinova';
      await startNewGame({
        airlineName: cleanName,
        livery: design.primary,
        homeAirportId: homeHub,
        difficulty,
        seed,
        sandbox,
        rivalsCount,
        era,
        startYear: era === 'historical' ? startYear : 2026,
      });
      await applyOrder({ type: 'SET_LIVERY_DESIGN', design });
      if (selectedAirport) {
        requestCamera({
          lon: selectedAirport.lon,
          lat: selectedAirport.lat,
          zoom: 3.4,
          withInspectorOffset: false,
        });
      }
      showToast(`${cleanName} cleared for operations at ${homeHub}.`);
      onNavigate('play');
    } finally {
      setLaunching(false);
    }
  };

  const colorFields: { key: keyof Omit<LiveryDesign, 'template'>; label: string }[] = [
    { key: 'primary', label: 'Primary / Tail' },
    { key: 'secondary', label: 'Secondary' },
    { key: 'accent', label: 'Accent' },
    { key: 'engineColor', label: 'Engines' },
    { key: 'wingletColor', label: 'Winglets' },
  ];

  return (
    <div className="site-page">
      <SiteHeader currentRoute="create" onNavigate={onNavigate} hasSavedGame={hasSavedGame} />

      <main className="site-container">
        <div
          className="page-head"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div>
            <h1 className="page-head__title">Airline Creator</h1>
            <p className="page-head__sub">
              Name your carrier, pick your global Home Hub from 4,009 real airports, paint your
              custom livery, and choose your era.
            </p>
          </div>
          {hasSavedGame && (
            <Button
              size="sm"
              roleVariant="normal"
              leadingIcon={<ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => onNavigate('play')}
            >
              Back to Current Game
            </Button>
          )}
        </div>

        <div className="creator-grid">
          {/* Left Column: Full Configuration */}
          <div className="creator-stack">
            {/* 1. Identity */}
            <section className="creator-card" aria-labelledby="creator-identity">
              <h2 id="creator-identity" className="t-title-2" style={{ margin: 0 }}>
                1. Airline Identity
              </h2>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="t-caption">Airline Name</span>
                <input
                  type="text"
                  className="creator-input"
                  maxLength={32}
                  value={airlineName}
                  onChange={(e) => setAirlineName(e.target.value)}
                  placeholder="Enter airline name…"
                />
              </label>
            </section>

            {/* 2. Home Hub Picker (inside Airline Creator) */}
            <section className="creator-card" aria-labelledby="creator-hub">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <h2 id="creator-hub" className="t-title-2" style={{ margin: 0 }}>
                  2. Home Hub
                </h2>
                <span className="t-caption t-num">
                  Selected:{' '}
                  <strong style={{ color: 'var(--tint-text)' }}>
                    {selectedAirport
                      ? `${selectedAirport.iata} · ${selectedAirport.city}`
                      : homeHub}
                  </strong>
                </span>
              </div>

              <div style={{ position: 'relative' }}>
                <Search
                  size={15}
                  strokeWidth={1.75}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--label-2)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="search"
                  className="creator-input"
                  style={{ paddingLeft: 36 }}
                  aria-label="Search home hub airport"
                  placeholder="Search 4,009 airports by IATA, city, or country (e.g. BUD, VIE, JFK, Tokyo)…"
                  value={hubQuery}
                  onChange={(e) => setHubQuery(e.target.value)}
                />
              </div>

              <div className="creator-hub-results" role="group" aria-label="Home hub choices">
                {hubChoices.map((ap) => {
                  const country = world?.countriesById.get(ap.countryId)?.name ?? ap.countryId;
                  return (
                    <button
                      key={ap.iata}
                      type="button"
                      className="creator-hub-btn"
                      aria-pressed={homeHub === ap.iata}
                      onClick={() => setHomeHub(ap.iata)}
                    >
                      <div
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <span className="t-headline">
                          <span className="t-mono" style={{ color: 'var(--tint-text)' }}>
                            {ap.iata}
                          </span>{' '}
                          {ap.city}
                        </span>
                        <span className="t-micro" style={{ textTransform: 'uppercase' }}>
                          {ap.tier}
                        </span>
                      </div>
                      <span className="t-micro">
                        {country} · Runway {formatInt(ap.runwayM)} m
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Livery & Tail Designer */}
            <section className="creator-card" aria-labelledby="creator-livery">
              <h2 id="creator-livery" className="t-title-2" style={{ margin: 0 }}>
                3. Fleet Livery &amp; Tail
              </h2>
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
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
                  gap: 10,
                }}
              >
                {colorFields.map(({ key, label }) => (
                  <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span className="t-caption">{label}</span>
                      <input
                        type="color"
                        aria-label={`${label} color`}
                        value={design[key]}
                        onChange={(e) => setDesign((d) => ({ ...d, [key]: e.target.value }))}
                        style={{
                          width: 24,
                          height: 22,
                          border: '0.5px solid var(--separator)',
                          borderRadius: 6,
                          padding: 0,
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {LIVERY_SWATCHES.slice(0, 7).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Set ${label} to ${hex}`}
                          onClick={() => setDesign((d) => ({ ...d, [key]: hex }))}
                          style={{
                            width: 16,
                            height: 16,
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
            </section>

            {/* 4. Era, Difficulty & Competition */}
            <section className="creator-card" aria-labelledby="creator-rules">
              <h2 id="creator-rules" className="t-title-2" style={{ margin: 0 }}>
                4. Era, Difficulty &amp; Competition
              </h2>

              <SegmentedControl<GameEra>
                label="Campaign era"
                options={ERA_OPTIONS}
                value={era}
                onChange={setEra}
                fullWidth
              />

              {era === 'historical' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: 4,
                    }}
                  >
                    <span className="t-caption">
                      Starting Year (runs to {TIME.historicalEndYear})
                    </span>
                    <strong className="t-callout t-num" style={{ color: 'var(--tint-text)' }}>
                      {startYear}
                    </strong>
                  </div>
                  <input
                    type="range"
                    aria-label="Historical starting year"
                    min={TIME.historicalMinYear}
                    max={TIME.historicalMaxYear}
                    step={5}
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>
              )}

              <div>
                <div className="t-caption" style={{ marginBottom: 6 }}>
                  Starting Capital &amp; Difficulty
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {DIFFICULTIES.map((d) => (
                    <Button
                      key={d.id}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={difficulty === d.id}
                      onClick={() => setDifficulty(d.id)}
                    >
                      {d.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <div className="t-caption" style={{ marginBottom: 6 }}>
                  AI Rival Airlines
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {RIVAL_COUNTS.map((n) => (
                    <Button
                      key={n}
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={rivalsCount === n}
                      onClick={() => setRivalsCount(n)}
                    >
                      {n} rivals
                    </Button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span className="t-caption">World Seed</span>
                  <input
                    type="number"
                    aria-label="World seed"
                    className="creator-input t-num"
                    style={{ width: 112, minHeight: 32 }}
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 202601)}
                  />
                  <Button
                    size="sm"
                    roleVariant="normal"
                    iconOnly
                    aria-label="Randomize world seed"
                    onClick={() => setSeed(Math.floor(100_000 + Math.random() * 899_999))}
                  >
                    <Dices size={14} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>

                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={sandbox}
                  onClick={() => setSandbox((v) => !v)}
                >
                  Sandbox Mode: {sandbox ? 'On' : 'Off'}
                </Button>
              </div>
            </section>
          </div>

          {/* Right Column: Live Airline Dossier Preview */}
          <aside className="creator-card creator-sticky" aria-label="Live airline dossier">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <TailBadge design={design} size={30} />
              <div>
                <div className="t-title-2">{airlineName.trim() || 'Airlinova'}</div>
                <div className="t-caption">
                  {selectedAirport
                    ? `${selectedAirport.city} (${selectedAirport.iata}) · ${selectedCountry?.name ?? selectedAirport.countryId}`
                    : `Home Hub: ${homeHub}`}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '10px 8px',
                borderRadius: 12,
                background: 'var(--surface-2)',
                border: '0.5px solid var(--separator)',
              }}
            >
              <LiveryAircraftSvg
                design={design}
                airlineName={airlineName.trim() || 'Airlinova'}
                width={420}
              />
            </div>

            <div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Home Hub</span>
                <span className="t-num" style={{ fontWeight: 600 }}>
                  <MapPin
                    size={12}
                    style={{ verticalAlign: '-1px', marginRight: 3 }}
                    aria-hidden="true"
                  />
                  {selectedAirport ? `${selectedAirport.iata} · ${selectedAirport.name}` : homeHub}
                </span>
              </div>
              {selectedAirport && (
                <div className="creator-summary-row">
                  <span style={{ color: 'var(--label-2)' }}>Runway · Airport Tier</span>
                  <span className="t-num" style={{ textTransform: 'capitalize' }}>
                    {formatInt(selectedAirport.runwayM)} m · {selectedAirport.tier}
                  </span>
                </div>
              )}
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Starting Capital</span>
                <span className="t-num" style={{ fontWeight: 600, color: 'var(--profit-text)' }}>
                  {formatMoneyCompact(START.startingCashUsd * START.difficultyCashScale[difficulty])}
                </span>
              </div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Era &amp; Timeline</span>
                <span className="t-num">
                  {era === 'historical'
                    ? `Historical (${startYear}–${TIME.historicalEndYear})`
                    : 'Classic (2026)'}
                </span>
              </div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Global Competition</span>
                <span className="t-num">{rivalsCount} AI airlines</span>
              </div>
            </div>

            <Button
              size="lg"
              roleVariant="primary"
              shape="capsule"
              disabled={launching}
              leadingIcon={<PlaneTakeoff size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => void handleLaunch()}
            >
              {launching ? 'Launching Airline…' : 'Launch Airline'}
            </Button>
          </aside>
        </div>
      </main>

      <SiteFooter onNavigate={onNavigate} />
    </div>
  );
}

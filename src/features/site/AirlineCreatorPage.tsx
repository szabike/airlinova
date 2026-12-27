import { START } from '@/data/balance';
import type { AircraftClass } from '@/data/types';
import { loadWorldDataset } from '@/data/worldLoader';
import type { WorldDataset } from '@/data/worldLoader';
import { SCENARIOS, computeWeeklyChallengeSeed } from '@/sim/era';
import type { Difficulty, GameEra, LiveryDesign, ScenarioId } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, ColorPickerPopover } from '@/ui';
import {
  LIVERY_EMBLEMS,
  LIVERY_FINISHES,
  LIVERY_TEMPLATES,
  LiveryAircraftSvg,
  defaultLiveryDesign,
} from '@/ui/LiveryPreview';
import { formatInt, formatMoneyCompact } from '@/ui/format';
import { ArrowLeft, Calendar, MapPin, PlaneTakeoff, Search, Trophy } from 'lucide-react';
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

const ERA_START_YEARS = [1950, 1960, 1970, 1978, 1990, 2005, 2015] as const;

const LIVERY_COLORS = [
  { name: 'Cobalt', hex: '#0071E3' },
  { name: 'Crimson', hex: '#D41F27' },
  { name: 'Emerald', hex: '#0D7C3E' },
  { name: 'Amber', hex: '#D97706' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Obsidian', hex: '#1C1C1E' },
] as const;

const PREVIEW_CLASSES: { id: AircraftClass; label: string }[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'wide', label: 'Wide' },
  { id: 'flagship', label: 'Double-Deck' },
  { id: 'turboprop', label: 'Turboprop' },
  { id: 'freighter', label: 'Freighter' },
];

export function AirlineCreatorPage({ onNavigate, hasSavedGame }: AirlineCreatorPageProps) {
  const startNewGame = useGameStore((s) => s.startNewGame);
  const setOnboardingActive = useGameStore((s) => s.setOnboardingActive);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const showToast = useMapStore((s) => s.showToast);

  const [world, setWorld] = useState<WorldDataset | null>(null);
  const [scenarioId, setScenarioId] = useState<ScenarioId>('freeplay');
  // Airline Name always starts empty so the player names their own carrier
  const [airlineName, setAirlineName] = useState('');
  const [livery, setLivery] = useState<string>('#0071E3');
  const [liveryDesign, setLiveryDesign] = useState<LiveryDesign>(() =>
    defaultLiveryDesign('#0071E3'),
  );
  const [previewClass, setPreviewClass] = useState<AircraftClass>('narrow');
  const [homeHub, setHomeHub] = useState('VIE');
  const [hubQuery, setHubQuery] = useState('');
  const [era, setEra] = useState<GameEra>('classic');
  const [startYear, setStartYear] = useState<number>(1970);
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [rivalsCount, setRivalsCount] = useState<number>(25);
  const [sandbox, setSandbox] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [customPickerOpen, setCustomPickerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    loadWorldDataset().then((ds) => {
      if (active) setWorld(ds);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectScenario = (id: ScenarioId) => {
    setScenarioId(id);
    const spec = SCENARIOS.find((s) => s.id === id);
    if (!spec) return;
    setHomeHub(spec.homeAirportId);
    setDifficulty(spec.difficulty);
    setEra(spec.era);
    if (spec.era === 'historical') setStartYear(spec.startYear);
    setRivalsCount(spec.rivalsCount);
    setSandbox(false);
    if (id === 'freight_king') setPreviewClass('freighter');
    else if (id === 'island_hopper') setPreviewClass('turboprop');
  };

  const handleBrandColorChange = (hex: string) => {
    setLivery(hex);
    setLiveryDesign((prev) => ({
      ...prev,
      primary: hex,
      engineColor: hex,
      wingletColor: hex,
    }));
  };

  const selectedAirport = world?.airportsByIata.get(homeHub);
  const selectedCountry = selectedAirport
    ? world?.countriesById.get(selectedAirport.countryId)
    : undefined;
  const activeScenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const isCustomColor = !LIVERY_COLORS.some((c) => c.hex.toLowerCase() === livery.toLowerCase());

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

  const trimmedName = airlineName.trim();

  const handleLaunch = async () => {
    if (!trimmedName) return;
    setLaunching(true);
    try {
      const seed =
        scenarioId === 'weekly_seed'
          ? computeWeeklyChallengeSeed()
          : Math.floor(100_000 + Math.random() * 899_999);
      await startNewGame({
        airlineName: trimmedName,
        livery,
        liveryDesign,
        homeAirportId: homeHub,
        difficulty,
        seed,
        sandbox,
        rivalsCount,
        era,
        startYear: era === 'historical' ? startYear : 2026,
        scenarioId,
      });
      setOnboardingActive(true, true);
      if (selectedAirport) {
        requestCamera({
          lon: selectedAirport.lon,
          lat: selectedAirport.lat,
          zoom: 3.4,
          withInspectorOffset: false,
        });
      }
      showToast(`${trimmedName} cleared for operations at ${homeHub}.`);
      onNavigate('play');
    } finally {
      setLaunching(false);
    }
  };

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
              Choose a career scenario or freeplay, name your carrier, pick any of 4,009 Home Hubs,
              design your livery, and pick Classic (2026) or Historical Era (1950-2050).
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
            {/* 0. Scenarios & Weekly Challenge */}
            <section className="creator-card" aria-labelledby="creator-scenarios">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={16} strokeWidth={1.75} aria-hidden="true" />
                <h2 id="creator-scenarios" className="t-title-2" style={{ margin: 0 }}>
                  1. Career Mode &amp; Scenarios
                </h2>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 8,
                }}
              >
                {SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    className="creator-hub-btn"
                    aria-pressed={scenarioId === sc.id}
                    onClick={() => handleSelectScenario(sc.id)}
                  >
                    <div
                      style={{
                        width: '100%',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <span className="t-callout" style={{ fontWeight: 700 }}>
                        {sc.title}
                      </span>
                    </div>
                    <span className="t-micro" style={{ color: 'var(--tint-text)', fontWeight: 600 }}>
                      {sc.badge}
                    </span>
                    <span className="t-micro">{sc.summary}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* 2. Identity */}
            <section className="creator-card" aria-labelledby="creator-identity">
              <h2 id="creator-identity" className="t-title-2" style={{ margin: 0 }}>
                2. Airline Identity
              </h2>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="t-caption">Airline Name</span>
                <input
                  type="text"
                  className="creator-input"
                  maxLength={32}
                  value={airlineName}
                  onChange={(e) => setAirlineName(e.target.value)}
                  placeholder="Enter your airline name (e.g. EuroSky, Pacific Wings)…"
                />
              </label>
            </section>

            {/* 3. Home Hub Picker */}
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
                  3. Home Hub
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

            {/* 4. Brand Color & Livery Studio 2.0 */}
            <section className="creator-card" aria-labelledby="creator-livery">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <h2 id="creator-livery" className="t-title-2" style={{ margin: 0 }}>
                  4. Brand Color &amp; Livery Studio 2.0
                </h2>
                <span className="t-micro" style={{ color: 'var(--tint-text)', fontWeight: 600 }}>
                  Live Multi-Airframe Preview
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                {LIVERY_COLORS.map((c) => (
                  <Button
                    key={c.hex}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={livery.toLowerCase() === c.hex.toLowerCase()}
                    style={{ padding: '0 9px' }}
                    onClick={() => handleBrandColorChange(c.hex)}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 99,
                        background: c.hex,
                        display: 'inline-block',
                      }}
                    />
                    {c.name}
                  </Button>
                ))}

                <ColorPickerPopover
                  open={customPickerOpen}
                  onOpenChange={setCustomPickerOpen}
                  value={livery}
                  onChange={handleBrandColorChange}
                  ariaLabel="Custom brand color picker"
                  trigger={
                    <Button
                      size="sm"
                      roleVariant="normal"
                      aria-pressed={isCustomColor || customPickerOpen}
                      aria-expanded={customPickerOpen}
                      style={{ padding: '0 9px' }}
                      onClick={() => setCustomPickerOpen((v) => !v)}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 99,
                          background: isCustomColor
                            ? livery
                            : 'conic-gradient(#ff383c, #ff8d28, #ffcc00, #34c759, #0088ff, #6366f1, #ff383c)',
                          display: 'inline-block',
                        }}
                      />
                      Custom
                    </Button>
                  }
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {LIVERY_TEMPLATES.map((t) => (
                  <Button
                    key={t.id}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={liveryDesign.template === t.id}
                    onClick={() => setLiveryDesign((d) => ({ ...d, template: t.id }))}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {LIVERY_EMBLEMS.map((em) => (
                  <Button
                    key={em.id}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={(liveryDesign.emblem ?? 'wings') === em.id}
                    onClick={() => setLiveryDesign((d) => ({ ...d, emblem: em.id }))}
                  >
                    {em.label}
                  </Button>
                ))}
                {LIVERY_FINISHES.map((fin) => (
                  <Button
                    key={fin.id}
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={(liveryDesign.finish ?? 'gloss') === fin.id}
                    onClick={() => setLiveryDesign((d) => ({ ...d, finish: fin.id }))}
                  >
                    {fin.label}
                  </Button>
                ))}
              </div>
            </section>

            {/* 5. Era, Difficulty & Competition */}
            <section className="creator-card" aria-labelledby="creator-rules">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <h2 id="creator-rules" className="t-title-2" style={{ margin: 0 }}>
                  5. Era, Difficulty &amp; Competition
                </h2>
                <span className="t-micro" style={{ color: 'var(--label-2)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={12} aria-hidden="true" />
                  {era === 'historical' ? `Historical (${startYear}-2050)` : 'Classic (2026)'}
                </span>
              </div>

              <div>
                <div className="t-caption" style={{ marginBottom: 6 }}>
                  Timeline Era
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={era === 'classic'}
                    onClick={() => setEra('classic')}
                  >
                    Classic Era (2026)
                  </Button>
                  <Button
                    size="sm"
                    roleVariant="normal"
                    aria-pressed={era === 'historical'}
                    onClick={() => setEra('historical')}
                  >
                    Historical Era (1950-2050)
                  </Button>
                </div>
                {era === 'historical' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                    {ERA_START_YEARS.map((yr) => (
                      <Button
                        key={yr}
                        size="sm"
                        roleVariant="normal"
                        aria-pressed={startYear === yr}
                        onClick={() => setStartYear(yr)}
                      >
                        {yr}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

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
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  paddingTop: 12,
                  borderTop: '0.5px solid var(--separator)',
                }}
              >
                <div>
                  <div className="t-callout">Sandbox Mode</div>
                  <div className="t-micro">
                    Unlimited capital, no bankruptcy, and free aircraft orders for experimentation.
                  </div>
                </div>
                <Button
                  size="sm"
                  roleVariant="normal"
                  aria-pressed={sandbox}
                  onClick={() => setSandbox((v) => !v)}
                >
                  {sandbox ? 'Enabled' : 'Off'}
                </Button>
              </div>
            </section>
          </div>

          {/* Right Column: Live Airline Dossier + Livery 2.0 Preview */}
          <aside className="creator-card creator-sticky" aria-label="Live airline dossier">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                aria-hidden="true"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  background: livery,
                  display: 'inline-block',
                  flexShrink: 0,
                  border: '0.5px solid var(--separator-strong)',
                }}
              />
              <div>
                <div
                  className="t-title-2"
                  style={{ color: trimmedName ? undefined : 'var(--label-3)' }}
                >
                  {trimmedName || 'Unnamed Airline'}
                </div>
                <div className="t-caption">
                  {selectedAirport
                    ? `${selectedAirport.city} (${selectedAirport.iata}) · ${selectedCountry?.name ?? selectedAirport.countryId}`
                    : `Home Hub: ${homeHub}`}
                </div>
              </div>
            </div>

            <div
              style={{
                padding: '10px 8px 6px',
                borderRadius: 14,
                background: 'var(--surface-2)',
                border: '0.5px solid var(--separator)',
              }}
            >
              <LiveryAircraftSvg
                design={liveryDesign}
                airlineName={trimmedName || 'Airlinova'}
                aircraftClass={previewClass}
                width={340}
              />
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 4,
                  marginTop: 4,
                }}
              >
                {PREVIEW_CLASSES.map((c) => (
                  <Button
                    key={c.id}
                    size="sm"
                    roleVariant="plain"
                    aria-pressed={previewClass === c.id}
                    style={{ fontSize: 11, height: 24, padding: '0 7px' }}
                    onClick={() => setPreviewClass(c.id)}
                  >
                    {c.label}
                  </Button>
                ))}
              </div>
            </div>

            <div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Scenario</span>
                <span style={{ fontWeight: 600 }}>{activeScenario?.title}</span>
              </div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Era</span>
                <span className="t-num">
                  {era === 'historical' ? `${startYear} - 2050` : 'Classic 2026'}
                </span>
              </div>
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
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Starting Capital</span>
                <span className="t-num" style={{ fontWeight: 600, color: 'var(--profit-text)' }}>
                  {sandbox
                    ? 'Unlimited ($500M)'
                    : formatMoneyCompact(
                        START.startingCashUsd * START.difficultyCashScale[difficulty],
                      )}
                </span>
              </div>
              <div className="creator-summary-row">
                <span style={{ color: 'var(--label-2)' }}>Global Competition</span>
                <span className="t-num">{rivalsCount} AI airlines</span>
              </div>
            </div>

            {!trimmedName && (
              <p className="t-micro" style={{ margin: 0, color: 'var(--warn-text)' }}>
                Enter an airline name on the left to launch.
              </p>
            )}

            <Button
              size="lg"
              roleVariant="primary"
              shape="capsule"
              disabled={launching || !trimmedName}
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

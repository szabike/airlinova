import { TIME } from '@/data/balance';
import type { WorldDataset } from '@/data/worldLoader';
import type { Difficulty, GameEra } from '@/sim/types';
import { useGameStore } from '@/state/gameStore';
import { useMapStore } from '@/state/mapStore';
import { Button, SegmentedControl, Sheet } from '@/ui';
import { Dices, Globe } from 'lucide-react';
import { useMemo, useState } from 'react';

interface NewGameSheetProps {
  world: WorldDataset | null;
}

const LIVERY_SWATCHES = [
  { name: 'Cobalt', hex: '#0071E3' },
  { name: 'Crimson', hex: '#D41F27' },
  { name: 'Emerald', hex: '#147A32' },
  { name: 'Amber', hex: '#C55300' },
  { name: 'Indigo', hex: '#4F46E5' },
  { name: 'Obsidian', hex: '#1E293B' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'relaxed' as const, label: 'Relaxed ($20M)' },
  { value: 'standard' as const, label: 'Standard ($10M)' },
  { value: 'hard' as const, label: 'Hard ($7M)' },
  { value: 'brutal' as const, label: 'Brutal ($5M)' },
];

const ERA_OPTIONS = [
  { value: 'classic' as const, label: 'Classic (2026)' },
  { value: 'historical' as const, label: 'Historical (1950–2050)' },
];

const RIVAL_COUNT_OPTIONS = [
  { value: '5' as const, label: '5' },
  { value: '15' as const, label: '15' },
  { value: '25' as const, label: '25' },
  { value: '40' as const, label: '40' },
  { value: '60' as const, label: '60' },
];

export function NewGameSheet({ world }: NewGameSheetProps) {
  const open = useGameStore((s) => s.newGameOpen);
  const setOpen = useGameStore((s) => s.setNewGameOpen);
  const setPickingHomeOnMap = useGameStore((s) => s.setPickingHomeOnMap);
  const startNewGame = useGameStore((s) => s.startNewGame);
  const homeAirportId = useMapStore((s) => s.homeAirportId);
  const requestCamera = useMapStore((s) => s.requestCamera);
  const showToast = useMapStore((s) => s.showToast);

  const [name, setName] = useState('Airlinova');
  const [livery, setLivery] = useState('#0071E3');
  const [homeIata, setHomeIata] = useState(homeAirportId);
  const [homeQuery, setHomeQuery] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [era, setEra] = useState<GameEra>('classic');
  const [startYear, setStartYear] = useState<number>(1970);
  const [rivalsCount, setRivalsCount] = useState<'5' | '15' | '25' | '40' | '60'>('25');
  const [seed, setSeed] = useState(202601);
  const [sandbox, setSandbox] = useState(false);

  const selectedHome =
    world?.airportsByIata.get(homeIata) ?? world?.airportsByIata.get(homeAirportId);

  const matchingAirports = useMemo(() => {
    if (!world || !homeQuery.trim()) return [];
    const q = homeQuery.trim().toLowerCase();
    return world.airports
      .filter(
        (a) =>
          a.iata.toLowerCase().includes(q) ||
          a.city.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [world, homeQuery]);

  const handleStart = async () => {
    const chosenHome = selectedHome?.iata ?? 'VIE';
    await startNewGame({
      airlineName: name.trim() || 'Airlinova',
      livery,
      homeAirportId: chosenHome,
      difficulty,
      era,
      startYear: era === 'historical' ? startYear : TIME.classicStartYear,
      rivalsCount: Number(rivalsCount),
      seed,
      sandbox,
    });
    const ap = world?.airportsByIata.get(chosenHome);
    if (ap) {
      useMapStore.setState({ homeAirportId: ap.iata });
      requestCamera({ lon: ap.lon, lat: ap.lat, zoom: 3.4, bearing: 0, pitch: 0 });
    }
    showToast(
      `${name.trim() || 'Airlinova'} launched at ${chosenHome} — click Open route to begin.`,
    );
  };

  return (
    <Sheet
      open={open}
      onClose={() => setOpen(false)}
      title="New Airline"
      subtitle={
        era === 'historical'
          ? `Historical Era (${startYear}–${TIME.historicalEndYear}) · Deterministic seeded simulation`
          : 'Classic Era (2026) · Deterministic seeded simulation'
      }
      detent="medium"
      cancelLabel="Cancel"
      doneLabel="Start Airline"
      onDone={handleStart}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Airline Name */}
        <div>
          <label
            htmlFor="ng-name"
            className="t-headline"
            style={{ display: 'block', marginBottom: 6 }}
          >
            Airline Name
          </label>
          <input
            id="ng-name"
            type="text"
            maxLength={64}
            className="rp-dest-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* Livery Color */}
        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            Livery Color
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {LIVERY_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                aria-label={`${sw.name} livery`}
                aria-pressed={livery === sw.hex}
                onClick={() => setLivery(sw.hex)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  borderRadius: 'var(--radius-capsule)',
                  background: livery === sw.hex ? 'var(--tint-soft)' : 'var(--fill-4)',
                  border:
                    livery === sw.hex ? '1.5px solid var(--tint)' : '0.5px solid var(--separator)',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                }}
              >
                <span
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    background: sw.hex,
                  }}
                  aria-hidden="true"
                />
                {sw.name}
              </button>
            ))}
          </div>
        </div>

        {/* Home Hub */}
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 6,
            }}
          >
            <label htmlFor="ng-home" className="t-headline">
              Home Hub ({selectedHome ? `${selectedHome.city} · ${selectedHome.iata}` : homeIata})
            </label>
            <Button
              size="sm"
              roleVariant="plain"
              leadingIcon={<Globe size={13} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => {
                setOpen(false);
                setPickingHomeOnMap(true);
                showToast('Click any airport on the globe to choose your home hub.');
              }}
            >
              Pick on globe
            </Button>
          </div>
          <input
            id="ng-home"
            type="text"
            className="rp-dest-input"
            placeholder="Search home airport (e.g. VIE, ZRH, DEN, SIN)…"
            value={homeQuery}
            onChange={(e) => setHomeQuery(e.target.value)}
          />
          {matchingAirports.length > 0 && (
            <div className="rp-dest-list" style={{ marginTop: 6 }}>
              {matchingAirports.map((ap) => (
                <button
                  key={ap.iata}
                  type="button"
                  className="rp-dest-option"
                  onClick={() => {
                    setHomeIata(ap.iata);
                    setHomeQuery('');
                  }}
                >
                  <span className="t-callout">
                    <span className="t-mono" style={{ marginRight: 6, color: 'var(--tint-text)' }}>
                      {ap.iata}
                    </span>
                    {ap.city} — {ap.name}
                  </span>
                  <span className="t-caption">{ap.tier}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Era Selector */}
        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            Era &amp; Timeline
          </div>
          <SegmentedControl<GameEra>
            label="Game era"
            options={ERA_OPTIONS}
            value={era}
            onChange={setEra}
            fullWidth
          />
          {era === 'historical' && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <label htmlFor="ng-start-year" className="t-caption">
                  Starting Year (ends 2050 ranked by Market Cap)
                </label>
                <span className="t-headline tabular" style={{ color: 'var(--tint-text)' }}>
                  {startYear}
                </span>
              </div>
              <input
                id="ng-start-year"
                type="range"
                min={TIME.historicalMinYear}
                max={TIME.historicalMaxYear}
                step={1}
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          )}
        </div>

        {/* Difficulty */}
        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            Difficulty
          </div>
          <SegmentedControl<Difficulty>
            label="Difficulty preset"
            options={DIFFICULTY_OPTIONS}
            value={difficulty}
            onChange={setDifficulty}
            fullWidth
          />
        </div>

        {/* AI Competitors */}
        <div>
          <div className="t-headline" style={{ marginBottom: 6 }}>
            AI Competitors
          </div>
          <SegmentedControl
            label="AI competitors count"
            options={RIVAL_COUNT_OPTIONS}
            value={rivalsCount}
            onChange={setRivalsCount}
            fullWidth
          />
        </div>

        {/* Seed & Sandbox */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="ng-seed" className="t-callout">
              World Seed
            </label>
            <input
              id="ng-seed"
              type="number"
              className="rp-dest-input t-mono"
              style={{ width: 120 }}
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1)}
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
            Sandbox Mode: {sandbox ? 'On ($500M)' : 'Off'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

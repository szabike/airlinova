import type { AircraftClass, AircraftType } from './types';

const MOD_STORAGE_KEY = 'airlinova-custom-aircraft-mods';

const VALID_CLASSES = new Set<AircraftClass>([
  'turboprop',
  'regional',
  'narrow',
  'wide',
  'freighter',
  'flagship',
]);

export function getCustomAircraftMods(): AircraftType[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MOD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AircraftType[]) : [];
  } catch {
    return [];
  }
}

export function clearCustomAircraftMods(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MOD_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Validates and installs a user-supplied JSON array of custom AircraftType entries
 * (e.g. concept jets, supersonic packs, or community mods) into browser-local storage.
 */
export function importCustomAircraftPack(jsonText: string): { added: number; total: number } {
  const parsed = JSON.parse(jsonText) as unknown;
  const arr = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { aircraft?: unknown }).aircraft)
      ? (parsed as { aircraft: unknown[] }).aircraft
      : null;

  if (!arr || arr.length === 0) {
    throw new Error('Mod pack must be a JSON array of aircraft (or { "aircraft": [...] }).');
  }

  const valid: AircraftType[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<AircraftType>;
    if (
      typeof rec.id !== 'string' ||
      typeof rec.manufacturer !== 'string' ||
      typeof rec.model !== 'string' ||
      !rec.class ||
      !VALID_CLASSES.has(rec.class) ||
      typeof rec.rangeKm !== 'number' ||
      rec.rangeKm <= 0 ||
      typeof rec.priceUsd !== 'number' ||
      rec.priceUsd <= 0
    ) {
      throw new Error(`Invalid aircraft mod entry: ${String(rec.id ?? rec.model ?? 'unknown')}`);
    }
    valid.push({
      id: rec.id,
      manufacturer: rec.manufacturer,
      model: rec.model,
      family: rec.family ?? rec.model,
      class: rec.class,
      seatsMax: rec.class === 'freighter' ? 0 : Math.max(1, Math.round(rec.seatsMax ?? 150)),
      seatsTypical:
        rec.class === 'freighter' ? 0 : Math.max(1, Math.round(rec.seatsTypical ?? rec.seatsMax ?? 130)),
      rangeKm: Math.round(rec.rangeKm),
      cruiseKmh: Math.round(rec.cruiseKmh ?? 840),
      burnLPer100Km: Math.round(rec.burnLPer100Km ?? 340),
      runwayNeedM: Math.round(rec.runwayNeedM ?? 2200),
      priceUsd: Math.round(rec.priceUsd),
      leaseWeekUsd: Math.round(rec.leaseWeekUsd ?? rec.priceUsd * 0.0022),
      maintBaseWeekUsd: Math.round(rec.maintBaseWeekUsd ?? 16_000),
      intro: Math.round(rec.intro ?? 2026),
      retire: rec.retire ? Math.round(rec.retire) : undefined,
      cargoKg: Math.round(rec.cargoKg ?? (rec.class === 'freighter' ? 40_000 : 12_000)),
      deliveryWeeks: Math.max(1, Math.round(rec.deliveryWeeks ?? 8)),
      minLeaseWeeks: Math.max(26, Math.round(rec.minLeaseWeeks ?? 104)),
    });
  }

  const existing = getCustomAircraftMods();
  const byId = new Map(existing.map((a) => [a.id, a]));
  for (const v of valid) byId.set(v.id, v);
  const merged = Array.from(byId.values());

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(MOD_STORAGE_KEY, JSON.stringify(merged));
  }
  return { added: valid.length, total: merged.length };
}

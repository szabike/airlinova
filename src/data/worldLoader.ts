import { getCustomAircraftMods } from './mods';
import type { AircraftType, Airport, Country, Metro } from './types';

export interface WorldDataset {
  airports: Airport[];
  airportsByIata: Map<string, Airport>;
  metros: Metro[];
  metrosById: Map<string, Metro>;
  countries: Country[];
  countriesById: Map<string, Country>;
  aircraft: AircraftType[];
}

let cachedPromise: Promise<WorldDataset> | null = null;

/**
 * Lazy-loads the generated world JSON files into separate async chunks so the
 * initial JS bundle stays well under the 350 KB gz budget.
 */
export function loadWorldDataset(): Promise<WorldDataset> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = Promise.all([
    import('./airports.json'),
    import('./metros.json'),
    import('./countries.json'),
    import('./aircraft.json'),
  ]).then(([airportsMod, metrosMod, countriesMod, aircraftMod]) => {
    const airports = airportsMod.default as Airport[];
    const metros = metrosMod.default as Metro[];
    const countries = countriesMod.default as Country[];
    const baseAircraft = aircraftMod.default as AircraftType[];
    const customMods = getCustomAircraftMods();
    const mergedMap = new Map(baseAircraft.map((a) => [a.id, a]));
    for (const modAc of customMods) mergedMap.set(modAc.id, modAc);
    const aircraft = Array.from(mergedMap.values());

    return {
      airports,
      airportsByIata: new Map(airports.map((a) => [a.iata, a])),
      metros,
      metrosById: new Map(metros.map((m) => [m.id, m])),
      countries,
      countriesById: new Map(countries.map((c) => [c.id, c])),
      aircraft,
    };
  });

  return cachedPromise;
}

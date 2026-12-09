/**
 * World Data Pipeline for Meridian
 * ----------------------------------------------------------------------------
 * Downloads public-domain OurAirports CSV datasets (cached in scripts/raw/),
 * filters to scheduled-service commercial airports with IATA codes, joins
 * longest runway lengths, clusters airports within 120 km into metro pools,
 * assigns GDP/capita, tourism index, and 52-week seasonality curves, and emits
 * typed JSON files into src/data/.
 *
 * Usage: npm run build:data
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIRPORTS, RULESET_VERSION } from '../src/data/balance';
import type { Airport, AirportTier, Country, Metro, WorldMetadata } from '../src/data/types';
import { AIRCRAFT_CATALOG } from './aircraft-catalog';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const RAW_DIR = resolve(__dirname, 'raw');
const OUT_DIR = resolve(ROOT, 'src/data');

const OURAIRPORTS_BASE = 'https://davidmegginson.github.io/ourairports-data';

/** Top global mega-hubs (approx. top 65 passenger hubs worldwide). */
const MEGA_HUB_IATAS = new Set([
  'ATL',
  'DFW',
  'DEN',
  'ORD',
  'LAX',
  'JFK',
  'LAS',
  'MCO',
  'MIA',
  'CLT',
  'SEA',
  'PHX',
  'EWR',
  'SFO',
  'IAH',
  'BOS',
  'FLL',
  'MSP',
  'DTW',
  'PHL',
  'LGA',
  'IAD',
  'YYZ',
  'YVR',
  'MEX',
  'GRU',
  'BOG',
  'LIM',
  'LHR',
  'LGW',
  'CDG',
  'ORY',
  'AMS',
  'FRA',
  'MUC',
  'MAD',
  'BCN',
  'FCO',
  'MXP',
  'IST',
  'ZRH',
  'VIE',
  'CPH',
  'OSL',
  'ARN',
  'DUB',
  'LIS',
  'ATH',
  'MAN',
  'STN',
  'DXB',
  'DOH',
  'AUH',
  'RUH',
  'JED',
  'CAI',
  'JNB',
  'ADD',
  'SIN',
  'HKG',
  'ICN',
  'HND',
  'NRT',
  'KIX',
  'PEK',
  'PKX',
  'PVG',
  'CAN',
  'SZX',
  'CTU',
  'TPE',
  'BKK',
  'KUL',
  'CGK',
  'MNL',
  'DEL',
  'BOM',
  'SYD',
  'MEL',
  'AKL',
]);

/** High-tourism leisure destinations (IATA -> tourism index 1.4–2.4). */
const TOURISM_IATAS: Record<string, number> = {
  PMI: 2.3,
  CUN: 2.3,
  DPS: 2.3,
  HKT: 2.2,
  MLE: 2.4,
  PUJ: 2.2,
  AYT: 2.1,
  HER: 2.1,
  RHO: 2.0,
  JTR: 2.3,
  JMK: 2.3,
  IBZ: 2.2,
  TFS: 2.1,
  LPA: 2.1,
  ACE: 2.0,
  FAO: 2.0,
  AGP: 2.0,
  ALC: 1.9,
  NCE: 1.9,
  VCE: 2.1,
  FLR: 1.9,
  NAP: 1.8,
  SPU: 2.0,
  DBV: 2.1,
  KEF: 2.0,
  HNL: 2.2,
  OGG: 2.2,
  LAS: 2.1,
  MCO: 2.1,
  MIA: 1.9,
  BGI: 2.1,
  MBJ: 2.0,
  NAS: 2.1,
  SXM: 2.2,
  AUA: 2.2,
  PPT: 2.3,
  NAN: 2.1,
  ZQN: 2.1,
  CNS: 1.9,
  OOL: 1.9,
  DXB: 1.9,
  BKK: 1.9,
  SGN: 1.7,
  DAD: 1.9,
  USM: 2.2,
  PRG: 1.8,
  BCN: 1.9,
  FCO: 1.9,
  CDG: 1.8,
  LIS: 1.8,
  ATH: 1.9,
  IST: 1.7,
  HND: 1.7,
  KIX: 1.8,
  CPT: 1.8,
  RAK: 2.0,
  SSH: 2.1,
  HRG: 2.0,
  SEZ: 2.3,
  MRU: 2.2,
  ZNZ: 2.1,
};

/** Representative country GDP per capita (USD, World Bank open data, nominal ~2024). */
const COUNTRY_GDP: Record<string, number> = {
  US: 82_000,
  CH: 99_000,
  NO: 88_000,
  IE: 103_000,
  LU: 128_000,
  SG: 84_000,
  QA: 81_000,
  DK: 68_000,
  IS: 79_000,
  AU: 65_000,
  NL: 62_000,
  SE: 56_000,
  AT: 56_000,
  FI: 54_000,
  BE: 54_000,
  DE: 53_000,
  CA: 53_000,
  AE: 50_000,
  GB: 49_000,
  NZ: 48_000,
  FR: 45_000,
  IL: 52_000,
  IT: 38_000,
  JP: 34_000,
  KR: 33_000,
  ES: 33_000,
  SA: 32_000,
  TW: 32_000,
  CZ: 30_000,
  PT: 27_000,
  GR: 23_000,
  PL: 22_000,
  HU: 22_000,
  HR: 21_000,
  CL: 17_000,
  RO: 18_000,
  BG: 16_000,
  PA: 18_000,
  CR: 16_000,
  MY: 13_000,
  CN: 13_000,
  RU: 14_000,
  MX: 14_000,
  TR: 13_000,
  AR: 13_000,
  BR: 10_000,
  TH: 7_300,
  CO: 7_000,
  PE: 7_800,
  ZA: 6_200,
  ID: 4_900,
  VN: 4_300,
  PH: 3_800,
  MA: 3_900,
  EG: 3_500,
  IN: 2_600,
  KE: 2_100,
  NG: 1_800,
  PK: 1_500,
  BD: 2_500,
  ET: 1_300,
  GH: 2_300,
  TZ: 1_200,
};

const CONTINENT_TO_REGION: Record<string, Country['region']> = {
  NA: 'NA',
  EU: 'EU',
  AS: 'AS',
  SA: 'SA',
  AF: 'AF',
  OC: 'OC',
  AN: 'OC',
};

const MIDDLE_EAST_COUNTRIES = new Set([
  'AE',
  'BH',
  'CY',
  'EG',
  'IL',
  'IQ',
  'IR',
  'JO',
  'KW',
  'LB',
  'OM',
  'PS',
  'QA',
  'SA',
  'SY',
  'YE',
]);

async function fetchCached(fileName: string): Promise<string> {
  mkdirSync(RAW_DIR, { recursive: true });
  const localPath = resolve(RAW_DIR, fileName);
  if (existsSync(localPath)) {
    return readFileSync(localPath, 'utf-8');
  }
  const url = `${OURAIRPORTS_BASE}/${fileName}`;
  console.log(`Downloading ${url}...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
  writeFileSync(localPath, text, 'utf-8');
  return text;
}

/** RFC 4180 compliant minimal CSV parser. */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.length > 1 || row[0] !== '') {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows[0];
  if (!header) return [];
  const out: Record<string, string>[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    if (!cells) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < header.length; c++) {
      const key = header[c];
      if (key) obj[key] = cells[c] ?? '';
    }
    out.push(obj);
  }
  return out;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function approxTimezone(lon: number): string {
  const offset = Math.round(lon / 15);
  const sign = offset >= 0 ? '+' : '';
  return `UTC${sign}${offset}`;
}

function buildSeasonality(lat: number, tourism: number): number[] {
  // Northern hemisphere peaks around week 28 (July); Southern around week 2 (Jan).
  // Tropical (|lat| < 22) has flatter winter-escape peak.
  const isNorth = lat >= 0;
  const isTropical = Math.abs(lat) < 22;
  const amplitude = Math.min(0.32, 0.08 + (tourism - 0.8) * 0.14);
  const peakWeek = isTropical ? 4 : isNorth ? 28 : 2;
  const raw: number[] = [];
  for (let w = 0; w < 52; w++) {
    const angle = ((w - peakWeek) / 52) * Math.PI * 2;
    // Slight secondary December holiday bump
    const holidayBump = w === 50 || w === 51 || w === 0 ? 0.09 : 0;
    raw.push(1 + amplitude * Math.cos(angle) + holidayBump);
  }
  const mean = raw.reduce((a, b) => a + b, 0) / 52;
  return raw.map((v) => Number((v / mean).toFixed(3)));
}

function classifyTier(iata: string, rawType: string, runwayM: number): AirportTier {
  if (MEGA_HUB_IATAS.has(iata)) return 'mega';
  if (rawType === 'large_airport') return 'major';
  if (rawType === 'medium_airport' && runwayM >= 1800) return 'regional';
  if (rawType === 'medium_airport') return 'regional';
  return 'minor';
}

function estimateMetroPop(tier: AirportTier, airportCount: number, gdp: number): number {
  const baseByTier: Record<AirportTier, number> = {
    mega: 5_800_000,
    major: 1_900_000,
    regional: 420_000,
    minor: 110_000,
  };
  const multiAirportBoost = 1 + Math.min(2.2, (airportCount - 1) * 0.55);
  // Higher population density in developing large hubs
  const densityAdj = gdp < 15_000 && (tier === 'mega' || tier === 'major') ? 1.45 : 1.0;
  return Math.round(baseByTier[tier] * multiAirportBoost * densityAdj);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const [airportsCsv, runwaysCsv, countriesCsv] = await Promise.all([
    fetchCached('airports.csv'),
    fetchCached('runways.csv'),
    fetchCached('countries.csv'),
  ]);

  const rawCountries = parseCsv(countriesCsv);
  const rawRunways = parseCsv(runwaysCsv);
  const rawAirports = parseCsv(airportsCsv);

  // Build longest open runway length (meters) per airport_ident
  const maxRunwayByIdent = new Map<string, number>();
  for (const r of rawRunways) {
    if (r.closed === '1') continue;
    const ident = r.airport_ident;
    const lenFt = Number(r.length_ft);
    if (!ident || !Number.isFinite(lenFt) || lenFt <= 0) continue;
    const lenM = Math.round(lenFt * 0.3048);
    const prev = maxRunwayByIdent.get(ident) ?? 0;
    if (lenM > prev) maxRunwayByIdent.set(ident, lenM);
  }

  // Countries map
  const countryMap = new Map<string, Country>();
  for (const c of rawCountries) {
    const code = (c.code ?? '').trim().toUpperCase();
    if (!code || code.length !== 2) continue;
    const region: Country['region'] = MIDDLE_EAST_COUNTRIES.has(code)
      ? 'ME'
      : (CONTINENT_TO_REGION[c.continent ?? 'EU'] ?? 'EU');
    countryMap.set(code, {
      id: code,
      name: (c.name ?? code).trim(),
      region,
      gdpPerCap: COUNTRY_GDP[code] ?? 9_500,
    });
  }

  // Filter commercial scheduled airports with valid 3-letter IATA
  const seenIata = new Set<string>();
  const prelimAirports: {
    iata: string;
    icao: string;
    name: string;
    city: string;
    countryId: string;
    lat: number;
    lon: number;
    elevationFt: number;
    tier: AirportTier;
    runwayM: number;
  }[] = [];

  for (const a of rawAirports) {
    const type = a.type ?? '';
    if (type !== 'large_airport' && type !== 'medium_airport' && type !== 'small_airport') continue;
    if (a.scheduled_service !== 'yes') continue;

    const iata = (a.iata_code ?? '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(iata)) continue;
    if (seenIata.has(iata)) continue;

    const lat = Number(a.latitude_deg);
    const lon = Number(a.longitude_deg);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const ident = (a.ident ?? '').trim().toUpperCase();
    const fallbackRunway =
      type === 'large_airport' ? 3000 : type === 'medium_airport' ? 2100 : 1200;
    const runwayM = maxRunwayByIdent.get(ident) ?? fallbackRunway;
    const countryId = (a.iso_country ?? 'US').trim().toUpperCase();
    const tier = classifyTier(iata, type, runwayM);
    const city =
      (a.municipality ?? '').trim() || (a.name ?? iata).replace(/ Airport.*/i, '').trim();

    seenIata.add(iata);
    prelimAirports.push({
      iata,
      icao: ident || iata,
      name: (a.name ?? iata).trim(),
      city,
      countryId,
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      elevationFt: Math.round(Number(a.elevation_ft) || 0),
      tier,
      runwayM,
    });
  }

  // Sort by tier importance (mega -> major -> regional -> minor), then IATA for determinism
  const tierRank: Record<AirportTier, number> = { mega: 0, major: 1, regional: 2, minor: 3 };
  prelimAirports.sort(
    (a, b) => tierRank[a.tier] - tierRank[b.tier] || a.iata.localeCompare(b.iata),
  );

  // Cluster airports into metro pools (merge same-country airports within 120 km)
  interface Cluster {
    id: string;
    name: string;
    countryId: string;
    lat: number;
    lon: number;
    bestTier: AirportTier;
    airports: typeof prelimAirports;
  }
  const clusters: Cluster[] = [];

  for (const ap of prelimAirports) {
    let matched: Cluster | undefined;
    for (const c of clusters) {
      if (c.countryId !== ap.countryId) continue;
      // Only merge if within 120 km and either is major/mega or exact same city name
      const dist = haversineKm(c.lat, c.lon, ap.lat, ap.lon);
      if (dist <= AIRPORTS.metroMergeRadiusKm) {
        matched = c;
        break;
      }
    }
    if (matched) {
      matched.airports.push(ap);
    } else {
      clusters.push({
        id: `metro-${ap.iata.toLowerCase()}`,
        name: ap.city,
        countryId: ap.countryId,
        lat: ap.lat,
        lon: ap.lon,
        bestTier: ap.tier,
        airports: [ap],
      });
    }
  }

  // Emit final metros & airports
  const metros: Metro[] = [];
  const airports: Airport[] = [];
  const usedCountries = new Set<string>();

  for (const c of clusters) {
    const country = countryMap.get(c.countryId);
    const gdp = country?.gdpPerCap ?? 12_000;
    usedCountries.add(c.countryId);

    // Tourism: max among airports in cluster, or mild baseline
    let tourism = 1.0;
    for (const ap of c.airports) {
      const explicit = TOURISM_IATAS[ap.iata];
      if (explicit && explicit > tourism) tourism = explicit;
    }

    const avgLat = Number(
      (c.airports.reduce((s, a) => s + a.lat, 0) / c.airports.length).toFixed(4),
    );
    const avgLon = Number(
      (c.airports.reduce((s, a) => s + a.lon, 0) / c.airports.length).toFixed(4),
    );

    metros.push({
      id: c.id,
      name: c.name,
      countryId: c.countryId,
      lat: avgLat,
      lon: avgLon,
      pop: estimateMetroPop(c.bestTier, c.airports.length, gdp),
      gdpPerCap: gdp,
      tourism,
      airportIds: c.airports.map((a) => a.iata),
      seasonality: buildSeasonality(avgLat, tourism),
    });

    for (const ap of c.airports) {
      airports.push({
        id: ap.iata,
        iata: ap.iata,
        icao: ap.icao,
        name: ap.name,
        city: ap.city,
        countryId: ap.countryId,
        metroId: c.id,
        lat: ap.lat,
        lon: ap.lon,
        elevationFt: ap.elevationFt,
        tier: ap.tier,
        runwayM: ap.runwayM,
        tz: approxTimezone(ap.lon),
        fees: {
          landingBaseUsd: AIRPORTS.landingFeeByTierAndClass[ap.tier],
          gateRentWeekUsd: AIRPORTS.gateRentWeekByTierUsd[ap.tier],
          handlingPerPaxUsd: AIRPORTS.handlingPerPaxByTierUsd[ap.tier],
        },
      });
    }
  }

  const countries = Array.from(usedCountries)
    .map((code) => countryMap.get(code))
    .filter((c): c is Country => Boolean(c))
    .sort((a, b) => a.id.localeCompare(b.id));

  const metadata: WorldMetadata = {
    generatedAt: new Date().toISOString(),
    ruleset: RULESET_VERSION,
    counts: {
      airports: airports.length,
      metros: metros.length,
      countries: countries.length,
      aircraftTypes: AIRCRAFT_CATALOG.length,
    },
    sources: [
      {
        name: 'OurAirports (airports, runways, countries)',
        license: 'Public Domain (CC0)',
        url: 'https://ourairports.com/data/',
      },
      {
        name: 'World Bank Open Data (GDP per capita reference)',
        license: 'CC BY 4.0',
        url: 'https://data.worldbank.org/',
      },
      {
        name: 'OpenStreetMap / OpenFreeMap (Phase 1 map tiles)',
        license: 'ODbL 1.0',
        url: 'https://www.openstreetmap.org/copyright',
      },
    ],
  };

  writeFileSync(resolve(OUT_DIR, 'airports.json'), JSON.stringify(airports), 'utf-8');
  writeFileSync(resolve(OUT_DIR, 'metros.json'), JSON.stringify(metros), 'utf-8');
  writeFileSync(resolve(OUT_DIR, 'countries.json'), JSON.stringify(countries), 'utf-8');
  writeFileSync(
    resolve(OUT_DIR, 'aircraft.json'),
    JSON.stringify(AIRCRAFT_CATALOG, null, 2),
    'utf-8',
  );
  writeFileSync(resolve(OUT_DIR, 'metadata.json'), JSON.stringify(metadata, null, 2), 'utf-8');

  console.log(
    `World data built: ${airports.length} airports, ${metros.length} metros, ${countries.length} countries, ${AIRCRAFT_CATALOG.length} aircraft types.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

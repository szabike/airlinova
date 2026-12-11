import type { Airport, Metro } from '@/data/types';
import type { Airline, MapDisruption, Route } from '@/sim/types';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';

export interface AirportFeatureProps {
  iata: string;
  icao: string;
  name: string;
  city: string;
  tier: Airport['tier'];
  isHome: boolean;
  demandWeight: number;
  tierRank: number;
}

export interface PreviewRouteProps {
  id: string;
  from: string;
  to: string;
  status: 'profit' | 'marginal' | 'loss';
  freq: number;
  label: string;
}

const TIER_RANK: Record<Airport['tier'], number> = {
  mega: 4,
  major: 3,
  regional: 2,
  minor: 1,
};

export function buildAirportGeoJson(
  airports: Airport[],
  metrosById: Map<string, Metro>,
  homeIata: string,
): {
  priority: FeatureCollection<Point, AirportFeatureProps>;
  clustered: FeatureCollection<Point, AirportFeatureProps>;
} {
  const priorityFeatures: Feature<Point, AirportFeatureProps>[] = [];
  const clusteredFeatures: Feature<Point, AirportFeatureProps>[] = [];

  for (const ap of airports) {
    const metro = metrosById.get(ap.metroId);
    const popNorm = Math.min(1, Math.log10(Math.max(50_000, metro?.pop ?? 200_000)) / 7.2);
    const demandWeight = Number((popNorm * (metro?.tourism ?? 1)).toFixed(3));
    const isHome = ap.iata === homeIata;

    const feature: Feature<Point, AirportFeatureProps> = {
      type: 'Feature',
      id: ap.iata,
      properties: {
        iata: ap.iata,
        icao: ap.icao,
        name: ap.name,
        city: ap.city,
        tier: ap.tier,
        isHome,
        demandWeight,
        tierRank: isHome ? 5 : TIER_RANK[ap.tier],
      },
      geometry: {
        type: 'Point',
        coordinates: [ap.lon, ap.lat],
      },
    };

    if (isHome || ap.tier === 'mega') {
      priorityFeatures.push(feature);
    } else {
      clusteredFeatures.push(feature);
    }
  }

  return {
    priority: { type: 'FeatureCollection', features: priorityFeatures },
    clustered: { type: 'FeatureCollection', features: clusteredFeatures },
  };
}

/**
 * Generates great-circle interpolated coordinates between two lon/lat points.
 */
export function greatCircleArc(
  from: [number, number],
  to: [number, number],
  steps = 48,
): [number, number][] {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;

  const lon1 = toRad(from[0]);
  const lat1 = toRad(from[1]);
  const lon2 = toRad(to[0]);
  const lat2 = toRad(to[1]);

  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((lat2 - lat1) / 2) ** 2 +
          Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2,
      ),
    );

  if (d < 1e-6) return [from, to];

  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    const y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    const z = A * Math.sin(lat1) + B * Math.sin(lat2);
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y));
    const lon = Math.atan2(y, x);
    points.push([toDeg(lon), toDeg(lat)]);
  }
  return points;
}

/** Static preview routes (retained for Phase 1 unit tests & fallback). */
export function buildPreviewRoutesGeoJson(
  airportsByIata: Map<string, Airport>,
  homeIata: string,
): FeatureCollection<LineString, PreviewRouteProps> {
  const home = airportsByIata.get(homeIata);
  if (!home) return { type: 'FeatureCollection', features: [] };

  const specs: { to: string; status: PreviewRouteProps['status']; freq: number }[] = [
    { to: 'LHR', status: 'profit', freq: 14 },
    { to: 'CDG', status: 'profit', freq: 14 },
    { to: 'IST', status: 'marginal', freq: 10 },
    { to: 'MAD', status: 'loss', freq: 7 },
    { to: 'JFK', status: 'profit', freq: 7 },
  ];

  const features: Feature<LineString, PreviewRouteProps>[] = [];
  for (const s of specs) {
    const dest = airportsByIata.get(s.to);
    if (!dest) continue;
    features.push({
      type: 'Feature',
      properties: {
        id: `${homeIata}-${s.to}`,
        from: homeIata,
        to: s.to,
        status: s.status,
        freq: s.freq,
        label: `${s.freq}/wk ${s.status === 'profit' ? '▲' : s.status === 'loss' ? '▼' : '•'}`,
      },
      geometry: {
        type: 'LineString',
        coordinates: greatCircleArc([home.lon, home.lat], [dest.lon, dest.lat]),
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/** Builds live AI competitor ghost arcs colored by rival livery. */
export function buildLiveRivalRoutesGeoJson(
  airlines: readonly Airline[],
  airportsByIata: Map<string, Airport>,
  focusedRivalId?: string | null,
): FeatureCollection<LineString, { id: string; rival: string; livery: string; focused: number }> {
  const features: Feature<
    LineString,
    { id: string; rival: string; livery: string; focused: number }
  >[] = [];

  for (const airline of airlines) {
    if (airline.isPlayer || airline.bankrupt || airline.liquidated) continue;
    if (focusedRivalId && airline.id !== focusedRivalId) continue;

    for (const r of airline.routes) {
      const apA = airportsByIata.get(r.a);
      const apB = airportsByIata.get(r.b);
      if (!apA || !apB) continue;
      features.push({
        type: 'Feature',
        properties: {
          id: `${airline.id}-${r.id}`,
          rival: airline.name,
          livery: airline.livery,
          focused: focusedRivalId === airline.id ? 1 : 0,
        },
        geometry: {
          type: 'LineString',
          coordinates: greatCircleArc([apA.lon, apA.lat], [apB.lon, apB.lat], 28),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

/** Builds live map disruption markers (weather, strikes, volcanic ash, tourism booms). */
export function buildDisruptionsGeoJson(
  disruptions: readonly MapDisruption[],
): FeatureCollection<
  Point,
  { id: string; airportId: string; kind: string; severity: string; label: string }
> {
  return {
    type: 'FeatureCollection',
    features: disruptions.map((d) => ({
      type: 'Feature',
      properties: {
        id: d.id,
        airportId: d.airportId,
        kind: d.kind,
        severity: d.severity,
        label: `${d.airportId} · ${d.kind === 'boom' ? '+24%' : d.kind.toUpperCase()} (${d.weeksLeft}w)`,
      },
      geometry: {
        type: 'Point',
        coordinates: [d.lon, d.lat],
      },
    })),
  };
}

/** Static preview rival ghost arcs (retained for backwards compatibility with Phase 1 tests). */
export function buildPreviewRivalRoutesGeoJson(
  airportsByIata: Map<string, Airport>,
): FeatureCollection<LineString, { id: string; rival: string }> {
  const pairs: [string, string, string][] = [
    ['FRA', 'LHR', 'Aurelia Air'],
    ['FRA', 'JFK', 'Aurelia Air'],
    ['AMS', 'CDG', 'NorthJet'],
    ['LHR', 'DXB', 'Solis Airways'],
    ['IST', 'SIN', 'Pacifica'],
  ];
  const features: Feature<LineString, { id: string; rival: string }>[] = [];
  for (const [a, b, rival] of pairs) {
    const apA = airportsByIata.get(a);
    const apB = airportsByIata.get(b);
    if (!apA || !apB) continue;
    features.push({
      type: 'Feature',
      properties: { id: `${a}-${b}`, rival },
      geometry: {
        type: 'LineString',
        coordinates: greatCircleArc([apA.lon, apA.lat], [apB.lon, apB.lat]),
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Converts live simulated player routes into great-circle GeoJSON lines. */
export function buildLiveRoutesGeoJson(
  routes: readonly Route[],
  airportsByIata: Map<string, Airport>,
): FeatureCollection<LineString, PreviewRouteProps> {
  const features: Feature<LineString, PreviewRouteProps>[] = [];
  for (const r of routes) {
    const a = airportsByIata.get(r.a);
    const b = airportsByIata.get(r.b);
    if (!a || !b) continue;
    const via = r.viaAirportId ? airportsByIata.get(r.viaAirportId) : undefined;
    const coordinates = via
      ? [
          ...greatCircleArc([a.lon, a.lat], [via.lon, via.lat], 28),
          ...greatCircleArc([via.lon, via.lat], [b.lon, b.lat], 28).slice(1),
        ]
      : greatCircleArc([a.lon, a.lat], [b.lon, b.lat]);
    const profit = r.stats.fullyLoadedProfit;
    const status: PreviewRouteProps['status'] =
      profit > 15_000 ? 'profit' : profit >= 0 ? 'marginal' : 'loss';
    features.push({
      type: 'Feature',
      properties: {
        id: r.id,
        from: r.a,
        to: r.b,
        status,
        freq: r.freqPerWeek,
        label: `${r.freqPerWeek}×/wk ${via ? `via ${via.iata} ` : ''}${status === 'profit' ? '▲' : status === 'loss' ? '▼' : '•'}`,
      },
      geometry: {
        type: 'LineString',
        coordinates,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Builds a single dashed ghost arc for the Route Planner preview. */
export function buildGhostArcGeoJson(
  originIata: string | null,
  destIata: string | null,
  airportsByIata: Map<string, Airport>,
): FeatureCollection<LineString> {
  if (!originIata || !destIata || originIata === destIata) {
    return { type: 'FeatureCollection', features: [] };
  }
  const a = airportsByIata.get(originIata);
  const b = airportsByIata.get(destIata);
  if (!a || !b) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { from: originIata, to: destIata },
        geometry: {
          type: 'LineString',
          coordinates: greatCircleArc([a.lon, a.lat], [b.lon, b.lat], 64),
        },
      },
    ],
  };
}

/** Computes animated aircraft positions along active route arcs for cosmetic live-week motion. */
export function buildFlightPositionsGeoJson(
  routes: readonly Route[],
  airportsByIata: Map<string, Airport>,
  progress: number,
): FeatureCollection<Point, { routeId: string; bearing: number }> {
  const features: Feature<Point, { routeId: string; bearing: number }>[] = [];
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    if (!r) continue;
    const a = airportsByIata.get(r.a);
    const b = airportsByIata.get(r.b);
    if (!a || !b) continue;
    const arc = greatCircleArc([a.lon, a.lat], [b.lon, b.lat], 48);
    const offsets = [0, 0.5];
    for (let k = 0; k < offsets.length; k++) {
      const phase = (progress * 1.4 + i * 0.17 + (offsets[k] ?? 0)) % 1;
      const forward = k === 0;
      const t = forward ? phase : 1 - phase;
      const idx = Math.min(arc.length - 2, Math.max(0, Math.floor(t * (arc.length - 1))));
      const p1 = arc[idx];
      const p2 = arc[forward ? idx + 1 : Math.max(0, idx - 1)];
      if (!p1 || !p2) continue;
      const bearing = (Math.atan2(p2[0] - p1[0], p2[1] - p1[1]) * 180) / Math.PI;
      features.push({
        type: 'Feature',
        properties: { routeId: r.id, bearing },
        geometry: {
          type: 'Point',
          coordinates: p1,
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

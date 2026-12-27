import type { Airport } from '@/data/types';
import type { Aircraft, MapDisruption, Route } from '@/sim/types';

/**
 * Computes a clean GeoJSON night-side solar terminator polygon for the 3D globe
 * using solar declination derived from the simulated week of year (1..52).
 */
export function buildSolarTerminatorGeoJson(
  week: number,
  utcHour = 14,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const dayOfYear = ((week - 1) % 52) * 7 + 1;
  // Approximate solar declination in radians (-23.44° winter solstice .. +23.44° summer solstice)
  const declRad = (-23.44 * Math.PI / 180) * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
  // Subsolar longitude in degrees
  const subsolarLon = (12 - utcHour) * 15;

  const coords: [number, number][] = [];
  const tanDecl = Math.tan(declRad);
  const safeTan = Math.abs(tanDecl) < 0.005 ? (tanDecl >= 0 ? 0.005 : -0.005) : tanDecl;

  for (let lon = -180; lon <= 180; lon += 6) {
    const haRad = ((lon - subsolarLon) * Math.PI) / 180;
    const latRad = Math.atan(-Math.cos(haRad) / safeTan);
    const latDeg = Math.max(-85, Math.min(85, (latRad * 180) / Math.PI));
    coords.push([lon, Number(latDeg.toFixed(2))]);
  }

  // Close night hemisphere polygon over the dark pole
  const nightPoleLat = declRad >= 0 ? -85 : 85;
  coords.push([180, nightPoleLat]);
  coords.push([-180, nightPoleLat]);
  coords.push(coords[0] ?? [-180, 0]);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { kind: 'night' },
        geometry: {
          type: 'Polygon',
          coordinates: [coords],
        },
      },
    ],
  };
}

/**
 * Generates semi-transparent meteorological / ash / disruption zone polygons
 * around active map disruptions so players see storm fronts & volcanic plumes on the globe.
 */
export function buildDisruptionZonesGeoJson(
  disruptions: readonly MapDisruption[],
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = [];

  for (const d of disruptions) {
    const radiusDeg = d.kind === 'ash' ? 5.2 : d.kind === 'storm' ? 4.4 : d.kind === 'boom' ? 3.2 : 2.6;
    const ring: [number, number][] = [];
    const cosLat = Math.max(0.25, Math.cos((d.lat * Math.PI) / 180));
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      // Subtle organic wobble for storm/ash fronts
      const wobble =
        d.kind === 'storm' || d.kind === 'ash' ? 1 + 0.14 * Math.sin(ang * 3 + d.lat) : 1;
      const lon = d.lon + ((Math.cos(ang) * radiusDeg * wobble) / cosLat);
      const lat = Math.max(-84, Math.min(84, d.lat + Math.sin(ang) * radiusDeg * 0.72 * wobble));
      ring.push([Number(lon.toFixed(3)), Number(lat.toFixed(3))]);
    }
    features.push({
      type: 'Feature',
      properties: {
        id: d.id,
        kind: d.kind,
        severity: d.severity,
        title: d.title,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [ring],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Interpolates live animated aircraft positions along active player routes
 * for smooth real-time traffic visualization on the 3D globe.
 */
export function buildLiveFlightsGeoJson(
  routes: readonly Route[],
  fleet: readonly Aircraft[],
  airportsByIata: Map<string, Airport>,
  phase01: number,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  const fleetMap = new Map(fleet.map((f) => [f.id, f]));

  // Cap live moving icons to 120 to guarantee locked 60fps even with massive networks
  const activeRoutes = routes.slice(0, 60);

  for (let idx = 0; idx < activeRoutes.length; idx++) {
    const r = activeRoutes[idx];
    if (!r) continue;
    const apA = airportsByIata.get(r.a);
    const apB = airportsByIata.get(r.b);
    if (!apA || !apB) continue;
    const ac = fleetMap.get(r.aircraftId);
    if (!ac || ac.status === 'maintenance' || ac.status === 'delivery') continue;

    const flightsOnRoute = r.freqPerWeek >= 14 ? 2 : 1;
    const isFreighter = ac.seatsEconomy === 0;

    for (let k = 0; k < flightsOnRoute; k++) {
      // Stagger each route's aircraft deterministically and ping-pong outbound / return
      const raw = (phase01 + idx * 0.137 + k * 0.5) % 1;
      const outbound = raw < 0.5;
      const t = outbound ? raw * 2 : (raw - 0.5) * 2;
      const from = outbound ? apA : apB;
      const to = outbound ? apB : apA;

      const lon = from.lon + (to.lon - from.lon) * t;
      const lat = from.lat + (to.lat - from.lat) * t;
      const bearing =
        (Math.atan2(to.lon - from.lon, to.lat - from.lat) * 180) / Math.PI;

      features.push({
        type: 'Feature',
        properties: {
          routeId: r.id,
          reg: ac.reg,
          label: `${from.iata}→${to.iata}`,
          isFreighter: isFreighter ? 1 : 0,
          bearing: Math.round(bearing),
        },
        geometry: {
          type: 'Point',
          coordinates: [Number(lon.toFixed(3)), Number(lat.toFixed(3))],
        },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

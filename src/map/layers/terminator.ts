import type { FeatureCollection, Polygon } from 'geojson';

/**
 * Generates a subtle night-side GeoJSON polygon for the solar terminator.
 * Pure math (no external deps), computed from UTC hour angle & solar declination.
 */
export function buildTerminatorGeoJson(utcDate: Date = new Date()): FeatureCollection<Polygon> {
  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;

  const startOfYear = Date.UTC(utcDate.getUTCFullYear(), 0, 0);
  const dayOfYear = (utcDate.getTime() - startOfYear) / 86_400_000;

  // Approximate solar declination in degrees
  const declination = -23.44 * Math.cos((360 / 365) * (dayOfYear + 10) * rad);
  const declRad = declination * rad;

  // Subsolar longitude in degrees (-180..180)
  const utcHours =
    utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60 + utcDate.getUTCSeconds() / 3600;
  const sunLon = (12 - utcHours) * 15;

  const coords: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 4) {
    const hourAngle = (lon - sunLon) * rad;
    const lat = Math.atan(-Math.cos(hourAngle) / Math.tan(declRad || 0.0001)) * deg;
    coords.push([lon, Math.max(-85, Math.min(85, lat))]);
  }

  // Close polygon over the dark pole (south pole if northern summer, north pole if northern winter)
  const darkPoleLat = declination >= 0 ? -89.5 : 89.5;
  coords.push([180, darkPoleLat]);
  coords.push([-180, darkPoleLat]);
  const first = coords[0];
  if (first) coords.push(first);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [coords],
        },
      },
    ],
  };
}

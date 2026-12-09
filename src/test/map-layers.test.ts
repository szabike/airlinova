import airportsRaw from '@/data/airports.json';
import metrosRaw from '@/data/metros.json';
import type { Airport, Metro } from '@/data/types';
import {
  buildAirportGeoJson,
  buildPreviewRoutesGeoJson,
  greatCircleArc,
} from '@/map/layers/airportsGeoJson';
import { buildTerminatorGeoJson } from '@/map/layers/terminator';
import { describe, expect, it } from 'vitest';

const airports = airportsRaw as Airport[];
const metros = metrosRaw as Metro[];

describe('Phase 1 Map Layers & Geometry', () => {
  it('splits airports into priority mega/home hubs and clustered regional/minor sets', () => {
    const metrosById = new Map(metros.map((m) => [m.id, m]));
    const { priority, clustered } = buildAirportGeoJson(airports, metrosById, 'VIE');

    expect(priority.features.length + clustered.features.length).toBe(airports.length);
    const home = priority.features.find((f) => f.properties.iata === 'VIE');
    expect(home).toBeDefined();
    expect(home?.properties.isHome).toBe(true);
    expect(priority.features.length).toBeGreaterThanOrEqual(60);
    expect(clustered.features.length).toBeGreaterThan(3000);
  });

  it('builds valid great-circle arcs and preview routes from home hub', () => {
    const arc = greatCircleArc([16.5697, 48.1103], [-73.7781, 40.6413], 32);
    expect(arc).toHaveLength(33);
    // Midpoint of VIE -> JFK should curve north above 55 deg latitude
    const mid = arc[16];
    expect(mid?.[1]).toBeGreaterThan(54);

    const byIata = new Map(airports.map((a) => [a.iata, a]));
    const routes = buildPreviewRoutesGeoJson(byIata, 'VIE');
    expect(routes.features.length).toBeGreaterThanOrEqual(4);
  });

  it('generates a closed valid solar terminator polygon', () => {
    const fc = buildTerminatorGeoJson(new Date('2026-06-21T12:00:00Z'));
    expect(fc.features).toHaveLength(1);
    const ring = fc.features[0]?.geometry.coordinates[0];
    expect(ring).toBeDefined();
    if (!ring) return;
    expect(ring.length).toBeGreaterThan(80);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });
});

import type { StyleSpecification } from 'maplibre-gl';

export type MapTheme = 'light' | 'dark';

const OPENFREEMAP_TILES = 'https://tiles.openfreemap.org/planet';
const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

interface Palette {
  background: string;
  land: string;
  water: string;
  waterway: string;
  ice: string;
  borderCountry: string;
  borderDisputed: string;
  borderAdmin: string;
  roadMajor: string;
  labelCountry: string;
  labelCity: string;
  labelHalo: string;
  skyColor: string;
  horizonColor: string;
  fogColor: string;
}

const LIGHT_PALETTE: Palette = {
  background: '#D9E4EF',
  land: '#F1F3F6',
  water: '#D3E1EE',
  waterway: '#C7D8E8',
  ice: '#F7F9FB',
  borderCountry: '#B8C2CE',
  borderDisputed: '#A5B1C0',
  borderAdmin: '#D3DAE3',
  roadMajor: '#E2E6EC',
  labelCountry: '#5A6574',
  labelCity: '#3D4754',
  labelHalo: 'rgba(241, 243, 246, 0.92)',
  skyColor: '#DDE7F2',
  horizonColor: '#EEF3F9',
  fogColor: '#E4ECF5',
};

const DARK_PALETTE: Palette = {
  background: '#090F1A',
  land: '#171E29',
  water: '#0C1422',
  waterway: '#101B2D',
  ice: '#1E2735',
  borderCountry: '#2D394B',
  borderDisputed: '#3C4B62',
  borderAdmin: '#222B3A',
  roadMajor: '#212A38',
  labelCountry: '#8A97AB',
  labelCity: '#AEB9CA',
  labelHalo: 'rgba(15, 22, 34, 0.9)',
  skyColor: '#050811',
  horizonColor: '#121D30',
  fogColor: '#0A1220',
};

/**
 * Custom muted Apple-HIG cartographic style over OpenFreeMap OpenMapTiles vector tiles.
 * Discipline: no saturated land-use fills, no roads below zoom 7, hairline borders,
 * subtle dashed disputed boundaries, quiet palette so routes & airports lead visually.
 */
export function createMutedMapStyle(theme: MapTheme): StyleSpecification {
  const p = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

  return {
    version: 8,
    name: `Meridian Muted ${theme === 'dark' ? 'Dark' : 'Light'}`,
    projection: { type: 'globe' },
    glyphs: OPENFREEMAP_GLYPHS,
    sky: {
      'sky-color': p.skyColor,
      'sky-horizon-blend': 0.55,
      'horizon-color': p.horizonColor,
      'horizon-fog-blend': 0.6,
      'fog-color': p.fogColor,
      'fog-ground-blend': 0.35,
    },
    sources: {
      openmaptiles: {
        type: 'vector',
        url: OPENFREEMAP_TILES,
        attribution: '© OpenStreetMap contributors · OpenFreeMap',
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': p.land },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['!=', ['get', 'intermittent'], 1],
        paint: { 'fill-color': p.water },
      },
      {
        id: 'landcover-ice',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'ice'],
        paint: { 'fill-color': p.ice, 'fill-opacity': 0.7 },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        minzoom: 6,
        paint: {
          'line-color': p.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 1.4],
        },
      },
      {
        id: 'roads-major',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 8,
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
        paint: {
          'line-color': p.roadMajor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.4, 13, 1.6],
          'line-opacity': 0.65,
        },
      },
      {
        id: 'boundary-admin-4',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': p.borderAdmin,
          'line-width': 0.6,
          'line-dasharray': [3, 2],
        },
      },
      {
        id: 'boundary-country',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: [
          'all',
          ['==', ['get', 'admin_level'], 2],
          ['!=', ['get', 'maritime'], 1],
          ['!=', ['get', 'disputed'], 1],
        ],
        paint: {
          'line-color': p.borderCountry,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 0.9, 10, 1.2],
        },
      },
      {
        id: 'boundary-country-disputed',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['==', ['get', 'disputed'], 1]],
        paint: {
          'line-color': p.borderDisputed,
          'line-width': 0.9,
          'line-dasharray': [2, 2],
        },
      },
      {
        id: 'place-country',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 1.5,
        maxzoom: 6.5,
        filter: ['==', ['get', 'class'], 'country'],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 2, 10.5, 5, 12.5],
          'text-transform': 'uppercase',
          'text-letter-spacing': 0.12,
          'text-max-width': 8,
        },
        paint: {
          'text-color': p.labelCountry,
          'text-halo-color': p.labelHalo,
          'text-halo-width': 1.2,
          'text-opacity': 0.82,
        },
      },
      {
        id: 'place-city',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 4.5,
        filter: [
          'all',
          ['==', ['get', 'class'], 'city'],
          ['<=', ['coalesce', ['get', 'rank'], 10], 6],
        ],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4.5, 11.5, 9, 13],
          'text-max-width': 8,
        },
        paint: {
          'text-color': p.labelCity,
          'text-halo-color': p.labelHalo,
          'text-halo-width': 1.4,
        },
      },
    ],
  };
}

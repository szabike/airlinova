import aircraftJson from '@/data/aircraft.json';
import airportsJson from '@/data/airports.json';
import metrosJson from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import { previewRoutePlan, recommendAircraftForPair } from '@/sim/economics';
import type { SimWorldLookup } from '@/sim/economics';
import { applyPlayerOrder, createInitialGameState } from '@/sim/engine';
import { buildCabinPreset, computeEffectiveRangeKm } from '@/sim/fleet';
import { describe, expect, it } from 'vitest';
import { addTestLeasedB738 } from './testHelpers';

const world: SimWorldLookup & {
  aircraftList: AircraftType[];
  airportsList: Airport[];
  metrosList: Metro[];
} = {
  airportsByIata: new Map((airportsJson as Airport[]).map((a) => [a.iata, a])),
  metrosById: new Map((metrosJson as Metro[]).map((m) => [m.id, m])),
  aircraftById: new Map((aircraftJson as AircraftType[]).map((a) => [a.id, a])),
  aircraftList: aircraftJson as AircraftType[],
  airportsList: airportsJson as Airport[],
  metrosList: metrosJson as Metro[],
};

describe('4-Step Expansion Features (Payload Range, Livery, Multi-Ac/1-Stop, Freighters)', () => {
  it('Step 1: dynamic payload-to-range extends premium cabins and Fully Scheduled hides aircraft', () => {
    const state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        seed: 202601,
        sandbox: false,
      },
      world,
    );
    const player = state.airlines.find((a) => a.isPlayer);
    expect(player?.fleet).toHaveLength(0);
    const ac = addTestLeasedB738(state, world);
    const acType = world.aircraftById.get(ac.typeId);
    if (!player || !acType) throw new Error('Expected player and aircraft type');

    const denseCfg = buildCabinPreset(acType.seatsMax, 'dense');
    const premiumCfg = buildCabinPreset(acType.seatsMax, 'premium');
    expect(computeEffectiveRangeKm(acType, premiumCfg)).toBeGreaterThan(acType.rangeKm);
    expect(computeEffectiveRangeKm(acType, denseCfg)).toBeLessThanOrEqual(acType.rangeKm);

    const toggled = applyPlayerOrder(
      state,
      { type: 'TOGGLE_FULLY_SCHEDULED', aircraftId: ac.id },
      world,
    );
    expect(toggled.error).toBeUndefined();
    const lockedPlayer = toggled.state.airlines.find((a) => a.isPlayer);
    if (!lockedPlayer) throw new Error('Expected player after toggle');
    expect(lockedPlayer.fleet[0]?.fullyScheduled).toBe(true);

    const recs = recommendAircraftForPair(
      lockedPlayer,
      toggled.state.fuel.pricePerLiterUsd,
      toggled.state.week,
      toggled.state.economy.demandMultiplier,
      world,
      'VIE',
      'LHR',
    );
    expect(recs.some((r) => r.aircraftId === ac.id)).toBe(false);
  });

  it('Step 2: SET_LIVERY_DESIGN stores full livery layers and syncs primary color', () => {
    const state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        seed: 202601,
        sandbox: false,
      },
      world,
    );
    const res = applyPlayerOrder(
      state,
      {
        type: 'SET_LIVERY_DESIGN',
        design: {
          template: 'slash',
          primary: '#D41F27',
          secondary: '#0B1F3A',
          accent: '#F59E0B',
          engineColor: '#D41F27',
          wingletColor: '#F59E0B',
        },
      },
      world,
    );
    expect(res.error).toBeUndefined();
    const p = res.state.airlines.find((a) => a.isPlayer);
    if (!p) throw new Error('Expected player');
    expect(p.livery).toBe('#D41F27');
    expect(p.liveryDesign?.template).toBe('slash');
    expect(p.liveryDesign?.wingletColor).toBe('#F59E0B');
  });

  it('Step 3: 1-stop stopover unlocks long-range routing and multi-aircraft assignment scales trunk capacity', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        seed: 202601,
        sandbox: false,
      },
      world,
    );
    const p0 = state.airlines.find((a) => a.isPlayer);
    const starter = addTestLeasedB738(state, world);
    if (!p0) throw new Error('Expected player');

    const nonstop = previewRoutePlan(p0, state.fuel.pricePerLiterUsd, state.week, 1, world, {
      a: 'VIE',
      b: 'SIN',
      aircraftTypeId: starter.typeId,
      aircraftId: starter.id,
      freqPerWeek: 3,
      assumeMature: true,
    });
    expect(nonstop.feasible).toBe(false);

    const oneStop = previewRoutePlan(p0, state.fuel.pricePerLiterUsd, state.week, 1, world, {
      a: 'VIE',
      b: 'DXB',
      viaAirportId: 'IST',
      aircraftTypeId: starter.typeId,
      aircraftId: starter.id,
      freqPerWeek: 5,
      assumeMature: true,
    });
    expect(oneStop.feasible).toBe(true);

    const launched = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'LHR',
        aircraftId: starter.id,
        freqPerWeek: 14,
        fareUsd: 195,
        seasonalFares: false,
      },
      world,
    );
    expect(launched.error).toBeUndefined();
    state = launched.state;
    const p1 = state.airlines.find((a) => a.isPlayer);
    const route = p1?.routes[0];
    const baseAc = p1?.fleet[0];
    if (!p1 || !route || !baseAc) throw new Error('Expected launched route');

    p1.fleet.push({
      ...baseAc,
      id: 'ac-extra-2',
      reg: 'OE-ABB',
      status: 'idle',
      routeIds: [],
    });

    const assigned = applyPlayerOrder(
      state,
      { type: 'ASSIGN_ROUTE_AIRCRAFT', routeId: route.id, aircraftId: 'ac-extra-2', mode: 'add' },
      world,
    );
    expect(assigned.error).toBeUndefined();
    const p2 = assigned.state.airlines.find((a) => a.isPlayer);
    expect(p2?.routes[0]?.additionalAircraftIds).toContain('ac-extra-2');
  });

  it('Step 4: dedicated freighter cargo operations compute cargo revenue with zero pax and cargo class tiers', () => {
    const state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        seed: 202601,
        sandbox: false,
      },
      world,
    );
    const p = state.airlines.find((a) => a.isPlayer);
    if (!p) throw new Error('Expected player');
    const general = previewRoutePlan(p, state.fuel.pricePerLiterUsd, state.week, 1, world, {
      a: 'VIE',
      b: 'JFK',
      aircraftTypeId: 'b777f',
      cargoClass: 'general',
      freqPerWeek: 5,
      assumeMature: true,
    });
    const coldchain = previewRoutePlan(p, state.fuel.pricePerLiterUsd, state.week, 1, world, {
      a: 'VIE',
      b: 'JFK',
      aircraftTypeId: 'b777f',
      cargoClass: 'coldchain',
      freqPerWeek: 5,
      assumeMature: true,
    });

    expect(general.feasible).toBe(true);
    expect(general.stats.pax).toBe(0);
    expect(general.stats.ticketRevenue).toBe(0);
    expect(general.stats.cargoRevenue).toBeGreaterThan(100_000);
    expect(coldchain.stats.cargoRevenue).toBeGreaterThan(general.stats.cargoRevenue);
  });
});

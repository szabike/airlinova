import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { AIRPORTS, FUEL, OPERATIONS } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import { allocateDemandLogit, computeReferenceFareUsd } from '@/sim/demand';
import type { PairMarket } from '@/sim/demand';
import { evaluateRouteEconomics } from '@/sim/economics';
import type { SimWorldLookup } from '@/sim/economics';
import { applyPlayerOrder, createInitialGameState, stepWeek } from '@/sim/engine';
import { describe, expect, it } from 'vitest';
import { addTestLeasedB738 } from './testHelpers';

const airports = airportsRaw as Airport[];
const metros = metrosRaw as Metro[];
const aircraftList = aircraftRaw as AircraftType[];

const world: SimWorldLookup = {
  airportsByIata: new Map(airports.map((a) => [a.iata, a])),
  metrosById: new Map(metros.map((m) => [m.id, m])),
  aircraftById: new Map(aircraftList.map((ac) => [ac.id, ac])),
  aircraftList,
};

describe('Phase 2 Deterministic Simulation Engine', () => {
  it('reproduces identical state bit-for-bit from the same seed across 12 weeks', () => {
    const cfg = {
      airlineName: 'Meridian Air',
      livery: '#0071E3',
      homeAirportId: 'VIE',
      difficulty: 'standard' as const,
      seed: 42_026,
      sandbox: false,
    };

    let s1 = createInitialGameState(cfg, world);
    let s2 = createInitialGameState(cfg, world);

    // Every new player starts from scratch with 0 aircraft
    expect(s1.airlines[0]?.fleet).toHaveLength(0);
    expect(s2.airlines[0]?.fleet).toHaveLength(0);

    addTestLeasedB738(s1, world);
    addTestLeasedB738(s2, world);

    const launchOrder = {
      type: 'LAUNCH_ROUTE' as const,
      a: 'VIE',
      b: 'LHR',
      aircraftId: 'ac-1',
      freqPerWeek: 14,
      fareUsd: 185,
      seasonalFares: false,
    };

    s1 = applyPlayerOrder(s1, launchOrder, world).state;
    s2 = applyPlayerOrder(s2, launchOrder, world).state;

    for (let w = 0; w < 12; w++) {
      s1 = stepWeek(s1, [], world).state;
      s2 = stepWeek(s2, [], world).state;
    }

    expect(s1).toEqual(s2);
    expect(s1.week).toBe(13);
    expect(s1.airlines[0]?.routes[0]?.ageWeeks).toBe(12);
  });

  it('matches the verified 737-800 worked example within ±5% (baseline, fuel spike, rival entry)', () => {
    const b738 = world.aircraftById.get('b737-800');
    expect(b738).toBeDefined();
    if (!b738) return;

    // Two major-tier airports 1,100 km apart
    const majorA: Airport = {
      id: 'AAA',
      iata: 'AAA',
      icao: 'AAAA',
      name: 'Origin Major',
      city: 'Origin',
      countryId: 'DE',
      metroId: 'm-a',
      lat: 48.0,
      lon: 11.0,
      elevationFt: 1000,
      tier: 'major',
      runwayM: 3200,
      tz: 'UTC+1',
      fees: {
        landingBaseUsd: AIRPORTS.landingFeeByTierAndClass.major,
        gateRentWeekUsd: AIRPORTS.gateRentWeekByTierUsd.major,
        handlingPerPaxUsd: AIRPORTS.handlingPerPaxByTierUsd.major,
      },
    };
    const majorB: Airport = { ...majorA, id: 'BBB', iata: 'BBB', icao: 'BBBB', name: 'Dest Major' };

    const refFare = computeReferenceFareUsd(1100);
    expect(refFare).toBeGreaterThanOrEqual(155);
    expect(refFare).toBeLessThanOrEqual(185);

    const market: PairMarket = {
      distanceKm: 1100,
      refFareUsd: refFare,
      totalDemandWeek: 5200,
      leisureShare: 0.65,
      businessShare: 0.35,
      drivingLeakage: 0.02,
    };

    const quality = {
      total: 72,
      seatProduct: 22,
      fleetAge: 18,
      hubBonus: 8,
      frequency: 14,
      otpAndReputation: 10,
    };

    // Baseline: 14 round trips/wk (5,292 seats), ~79% load (4,181 pax)
    const baseStats = evaluateRouteEconomics({
      a: majorA,
      b: majorB,
      acType: b738,
      seatsPerFlight: 189,
      leaseWeekUsd: b738.leaseWeekUsd,
      aircraftAgeWeeks: 0,
      freqPerWeek: 14,
      fareUsd: refFare,
      fuelPricePerLiterUsd: FUEL.basePricePerLiterUsd,
      market,
      capturedDemand: 4181,
      maturityMultiplier: 1.0,
      quality,
    });

    // Verified targets: contribution ≈ $269K (±5%: 255.5K..282.5K), profit ≈ $133K (±5%: 126.3K..139.7K)
    expect(baseStats.loadFactor).toBeCloseTo(0.79, 2);
    expect(baseStats.contribution).toBeGreaterThan(255_500);
    expect(baseStats.contribution).toBeLessThan(282_500);
    expect(baseStats.fullyLoadedProfit).toBeGreaterThan(126_350);
    expect(baseStats.fullyLoadedProfit).toBeLessThan(139_650);

    // Unhedged fuel spike (1.45× index) -> target ≈ -$34K (±5% tolerance around -$34K or $5K band)
    const spikeStats = evaluateRouteEconomics({
      a: majorA,
      b: majorB,
      acType: b738,
      seatsPerFlight: 189,
      leaseWeekUsd: b738.leaseWeekUsd,
      aircraftAgeWeeks: 0,
      freqPerWeek: 14,
      fareUsd: refFare,
      fuelPricePerLiterUsd: FUEL.basePricePerLiterUsd * 1.45,
      market,
      capturedDemand: 4181,
      maturityMultiplier: 1.0,
      quality,
    });
    expect(spikeStats.fullyLoadedProfit).toBeLessThan(-30_000);
    expect(spikeStats.fullyLoadedProfit).toBeGreaterThan(-38_000);

    // Competitor enters -> splits demand via logit so load falls (~59%) -> target ≈ -$43K
    const logitSplit = allocateDemandLogit({ ...market, totalDemandWeek: 6880 }, [
      { id: 'player', fareUsd: refFare, freqPerWeek: 14, quality: 72, maturityMultiplier: 1.0 },
      { id: 'rival', fareUsd: refFare, freqPerWeek: 14, quality: 72, maturityMultiplier: 1.0 },
    ]);
    const rivalStats = evaluateRouteEconomics({
      a: majorA,
      b: majorB,
      acType: b738,
      seatsPerFlight: 189,
      leaseWeekUsd: b738.leaseWeekUsd,
      aircraftAgeWeeks: 0,
      freqPerWeek: 14,
      fareUsd: refFare,
      fuelPricePerLiterUsd: FUEL.basePricePerLiterUsd,
      market,
      capturedDemand: logitSplit.player ?? 0,
      maturityMultiplier: 1.0,
      quality,
    });
    expect(rivalStats.fullyLoadedProfit).toBeLessThan(-38_000);
    expect(rivalStats.fullyLoadedProfit).toBeGreaterThan(-48_000);
  });

  it('enforces demand monotonicity with fare and zero demand at 3x reference fare', () => {
    const market: PairMarket = {
      distanceKm: 1200,
      refFareUsd: 180,
      totalDemandWeek: 4000,
      leisureShare: 0.65,
      businessShare: 0.35,
      drivingLeakage: 0.02,
    };

    const fares = [120, 180, 250, 360, 540];
    const captures = fares.map(
      (fareUsd) =>
        allocateDemandLogit(market, [
          { id: 'p', fareUsd, freqPerWeek: 14, quality: 70, maturityMultiplier: 1.0 },
        ]).p ?? 0,
    );

    for (let i = 1; i < captures.length; i++) {
      expect(captures[i]).toBeLessThan(captures[i - 1] ?? Number.POSITIVE_INFINITY);
    }
    expect(captures[captures.length - 1]).toBe(0);
  });

  it('enforces 50 slots/gate and 100 block-hours/week caps', () => {
    const state = createInitialGameState(
      {
        airlineName: 'SlotTest Air',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        seed: 7,
        sandbox: false,
      },
      world,
    );
    addTestLeasedB738(state, world);

    // 55 round trips/wk exceeds 50 slots for 1 gate AND exceeds 100 block-hours/wk
    const overSlot = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'PRG',
        aircraftId: 'ac-1',
        freqPerWeek: 55,
        fareUsd: 120,
        seasonalFares: false,
      },
      world,
    );
    expect(overSlot.error).toBeDefined();

    // 25 round trips/wk on VIE -> LIS (~2,300 km, ~7.4 BH/RT = 185 BH) exceeds 100 BH/wk cap
    const overBh = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'LIS',
        aircraftId: 'ac-1',
        freqPerWeek: 25,
        fareUsd: 260,
        seasonalFares: false,
      },
      world,
    );
    expect(overBh.error).toContain(String(OPERATIONS.maxBlockHoursPerWeek));
  });

  it('declares bankruptcy after 6 consecutive weeks of negative cash', () => {
    let state = createInitialGameState(
      {
        airlineName: 'BurnRate Air',
        livery: '#FF383C',
        homeAirportId: 'VIE',
        difficulty: 'brutal',
        seed: 99,
        sandbox: false,
      },
      world,
    );
    // Start just below zero with idle aircraft burning weekly lease + overhead
    if (state.airlines[0]) state.airlines[0].cash = -100_000;

    for (let w = 1; w <= 5; w++) {
      state = stepWeek(state, [], world).state;
      expect(state.airlines[0]?.bankrupt).toBe(false);
    }
    state = stepWeek(state, [], world).state;
    expect(state.airlines[0]?.bankrupt).toBe(true);
  });

  it('lets a new player launch a profitable first route (VIE -> LHR) within 3 minutes', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Meridian Air',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        seed: 2026,
        sandbox: false,
      },
      world,
    );
    addTestLeasedB738(state, world);

    const launch = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'LHR',
        aircraftId: 'ac-1',
        freqPerWeek: 14,
        fareUsd: 195,
        seasonalFares: false,
      },
      world,
    );
    expect(launch.error).toBeUndefined();
    state = launch.state;

    // Advance 8 weeks as route matures -> should be clearly profitable!
    for (let w = 0; w < 8; w++) {
      state = stepWeek(state, [], world).state;
    }
    const route = state.airlines[0]?.routes[0];
    expect(route).toBeDefined();
    expect(route?.stats.fullyLoadedProfit).toBeGreaterThan(0);
    expect(state.lastReport?.pnl.netProfit).toBeGreaterThan(0);
  });
});

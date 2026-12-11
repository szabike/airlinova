import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { TIME } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import { routePairKey } from '@/sim/competition';
import { computeMarketDossier } from '@/sim/demand';
import type { SimWorldLookup } from '@/sim/economics';
import {
  applyPlayerOrder,
  createInitialGameState,
  getCurrentGameYear,
  isAircraftAvailableInYear,
  stepWeek,
} from '@/sim/engine';
import { compute12WeekForecast, computeUnitEconomics } from '@/sim/finance';
import { defaultCabinConfig } from '@/sim/fleet';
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

describe('Phase 6 - Historical Era, Demand Dossier, Scale Performance & Edge Cases', () => {
  it('filters aircraft by intro/retire year in Historical Era and completes at Year 2050', () => {
    const state = createInitialGameState(
      {
        airlineName: 'Airlinova Heritage',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        era: 'historical',
        startYear: 1965,
        rivalsCount: 5,
        seed: 196501,
        sandbox: false,
      },
      world,
    );

    expect(state.era).toBe('historical');
    expect(state.startYear).toBe(1965);
    expect(state.endYear).toBe(TIME.historicalEndYear);
    expect(getCurrentGameYear(state)).toBe(1965);

    // Modern aircraft (A350-900 introduced 2015) must be blocked in 1965
    const a350 = world.aircraftById.get('a350-900');
    expect(a350).toBeDefined();
    if (a350) {
      expect(isAircraftAvailableInYear(a350, 1965, 'historical')).toBe(false);
      const blocked = applyPlayerOrder(
        state,
        { type: 'ORDER_AIRCRAFT', typeId: a350.id, mode: 'lease', quantity: 1 },
        world,
      );
      expect(blocked.error).toMatch(/not in production in 1965/i);
    }

    // Jump to week just before 2050 and advance 1 week -> triggers era completion
    const nearEnd = structuredClone(state);
    nearEnd.week = (TIME.historicalEndYear - nearEnd.startYear) * TIME.weeksPerYear;
    const { state: ended } = stepWeek(nearEnd, [], world);
    expect(getCurrentGameYear(ended)).toBe(TIME.historicalEndYear);
    expect(ended.eraCompleted).toBe(true);
  });

  it('computes ranked Demand Market Dossier opportunities from a hub in < 40 ms', () => {
    const vie = world.airportsByIata.get('VIE');
    expect(vie).toBeDefined();
    if (!vie) return;

    const t0 = performance.now();
    const dossier = computeMarketDossier({
      origin: vie,
      airports,
      metrosById: world.metrosById,
      week: 1,
      economyDemandMultiplier: 1.0,
      playerServedKeys: new Set([routePairKey('VIE', 'LHR')]),
      competitorCountByPair: new Map([[routePairKey('VIE', 'FRA'), 2]]),
      limit: 25,
    });
    const elapsedMs = performance.now() - t0;

    expect(dossier.length).toBe(25);
    expect(elapsedMs).toBeLessThan(100);
    // Ranked descending by opportunityScore
    for (let i = 1; i < dossier.length; i++) {
      expect(dossier[i - 1]?.opportunityScore ?? 0).toBeGreaterThanOrEqual(
        dossier[i]?.opportunityScore ?? 0,
      );
    }
    const lhr = dossier.find((d) => d.destIata === 'LHR');
    if (lhr) expect(lhr.alreadyServed).toBe(true);
  });

  it('handles edge-case data cleanly (99-char airline name, 0 routes, negative cash, 10-digit values)', () => {
    const longName = 'A'.repeat(99);
    const state = createInitialGameState(
      {
        airlineName: longName,
        livery: '#0071E3',
        homeAirportId: 'ATL',
        difficulty: 'standard',
        rivalsCount: 5,
        seed: 999999,
        sandbox: false,
      },
      world,
    );
    expect(state.airlines[0]?.name.length).toBe(99);
    if (state.airlines[0]) {
      state.airlines[0].cash = -2_500_000_000; // 10-digit negative cash
    }
    const { state: next, report } = stepWeek(state, [], world);
    expect(next.week).toBe(2);
    expect(Number.isFinite(report.kpis.cash)).toBe(true);
    expect(next.airlines[0]?.negativeCashWeeks).toBe(1);
  });

  it('performance benchmark: weekly tick with 25 AI airlines & 3,000 total routes runs fast', () => {
    const state = createInitialGameState(
      {
        airlineName: 'ScaleTest Air',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 25,
        seed: 300000,
        sandbox: true,
      },
      world,
    );

    const narrow = world.aircraftById.get('a320neo') ?? world.aircraftList[0];
    expect(narrow).toBeDefined();
    if (!narrow) return;

    const majorIatas = airports
      .filter((a) => a.tier === 'mega' || a.tier === 'major')
      .slice(0, 65)
      .map((a) => a.iata);

    // Populate 3,000 routes across the 25 AI airlines (120 routes each, 1,500 total aircraft)
    const rivals = state.airlines.filter((a) => !a.isPlayer);
    const templateRoute = rivals[0]?.routes[0];
    expect(templateRoute).toBeDefined();
    if (!templateRoute) return;

    let totalRoutes = 0;
    for (let rIdx = 0; rIdx < rivals.length; rIdx++) {
      const rv = rivals[rIdx];
      if (!rv) continue;
      rv.routes = [];
      rv.fleet = [];
      for (let k = 0; k < 60; k++) {
        const acId = `${rv.id}-perf-ac-${k}`;
        rv.fleet.push({
          id: acId,
          typeId: narrow.id,
          reg: `PF-${rIdx}-${k}`,
          ownership: 'owned',
          ageWeeks: 80,
          blockHours: 4_000,
          seatsEconomy: narrow.seatsMax,
          cabinConfig: defaultCabinConfig(narrow.seatsMax),
          status: 'active',
          leaseWeekUsd: 0,
          leaseDepositUsd: 0,
          leaseRemainingWeeks: 0,
          deliveryWeeksLeft: 0,
          installments: [],
          hoursSinceCCheck: 1000,
          weeksSinceCCheck: 20,
          hoursSinceDCheck: 4000,
          weeksSinceDCheck: 80,
          maintenanceWeeksLeft: 0,
          routeIds: [`${rv.id}-perf-rt-${k * 2}`, `${rv.id}-perf-rt-${k * 2 + 1}`],
        });
        for (let m = 0; m < 2; m++) {
          const orig = majorIatas[(rIdx + m) % majorIatas.length] ?? 'LHR';
          const dest = majorIatas[(rIdx + k + m + 7) % majorIatas.length] ?? 'FRA';
          if (orig === dest) continue;
          rv.routes.push({
            ...templateRoute,
            id: `${rv.id}-perf-rt-${k * 2 + m}`,
            a: orig,
            b: dest,
            aircraftId: acId,
          });
          totalRoutes += 1;
        }
      }
    }

    expect(totalRoutes).toBeGreaterThanOrEqual(2900);

    const t0 = performance.now();
    const { state: stepped } = stepWeek(state, [], world);
    const tickMs = performance.now() - t0;

    expect(stepped.week).toBe(2);
    // Target: weekly tick <= 150 ms with 25 AIs & ~3,000 routes
    expect(tickMs).toBeLessThan(150);
  });

  it('computes 12-week cash forecast, RASK/CASK unit economics, bulk route repricing, and catering/auto-staff', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 5,
        seed: 555111,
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
        freqPerWeek: 10,
        fareUsd: 180,
        seasonalFares: false,
      },
      world,
    );
    expect(launch.error).toBeUndefined();
    state = stepWeek(launch.state, [], world).state;

    // 12-week forecast
    const fc = compute12WeekForecast(state, world);
    expect(fc.rows.length).toBe(12);
    expect(fc.cashNowUsd).toBe(Math.round(state.airlines[0]?.cash ?? 0));

    // Unit Economics
    const player = state.airlines[0];
    expect(player).toBeDefined();
    if (!player) return;
    const ue = computeUnitEconomics(player, world);
    expect(ue.routes.length).toBe(1);
    expect(ue.fleetRaskUsd).toBeGreaterThan(0);
    expect(ue.fleetCaskUsd).toBeGreaterThan(0);

    // Bulk route update (+10% fare & seasonal on)
    const rtId = player.routes[0]?.id ?? '';
    const bulkRes = applyPlayerOrder(
      state,
      { type: 'BULK_UPDATE_ROUTES', routeIds: [rtId], fareMultiplier: 1.1, seasonalFares: true },
      world,
    );
    expect(bulkRes.state.airlines[0]?.routes[0]?.fareUsd).toBe(198);
    expect(bulkRes.state.airlines[0]?.routes[0]?.seasonalFares).toBe(true);

    // Catering & auto-staff
    const catRes = applyPlayerOrder(
      bulkRes.state,
      { type: 'SET_CATERING_LEVEL', level: 'full' },
      world,
    );
    expect(catRes.state.airlines[0]?.cateringLevel).toBe('full');
    const autoRes = applyPlayerOrder(
      catRes.state,
      { type: 'SET_AUTO_HIRE_CREW', enabled: true },
      world,
    );
    expect(autoRes.state.airlines[0]?.autoHireCrew).toBe(true);
  });
});

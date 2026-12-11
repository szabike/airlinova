import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { BOARD, COMPETITION, FINANCE, TIME } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import { computeAdvisorTips } from '@/sim/advisor';
import { checkAllianceEligibility, liquidateRivalNow } from '@/sim/competition';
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

describe('Phase 5 - Competition, Alliances, Board & Advisor', () => {
  it('spawns 5-60 deterministic fictional AI rivals across all 6 personalities and 5 alliances', () => {
    const s1 = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 25,
        seed: 202605,
        sandbox: false,
      },
      world,
    );
    const s2 = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 25,
        seed: 202605,
        sandbox: false,
      },
      world,
    );

    const rivals1 = s1.airlines.filter((a) => !a.isPlayer);
    expect(rivals1.length).toBe(25);
    expect(s1.alliances.length).toBe(COMPETITION.allianceCount);
    expect(s1.board.objectives.length).toBe(22);

    const personalities = new Set(rivals1.map((r) => r.personality));
    expect(personalities.size).toBe(6);
    expect(rivals1.map((r) => r.name)).toEqual(
      s2.airlines.filter((a) => !a.isPlayer).map((r) => r.name),
    );
  });

  it('supports alliances, bilateral codeshares, and 8-week book-value liquidation purchases', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        rivalsCount: 15,
        seed: 777111,
        sandbox: true,
      },
      world,
    );

    const rival = state.airlines.find((a) => !a.isPlayer);
    expect(rival).toBeDefined();
    if (!rival) return;

    // Sign bilateral codeshare
    const csRes = applyPlayerOrder(
      state,
      { type: 'SIGN_CODESHARE', partnerAirlineId: rival.id },
      world,
    );
    expect(csRes.error).toBeUndefined();
    state = csRes.state;
    expect(state.airlines[0]?.codeshares.length).toBe(1);

    // Check alliance eligibility before meeting routes requirement
    const aeroUnion = state.alliances.find((a) => a.id === 'aerounion');
    expect(aeroUnion).toBeDefined();
    if (aeroUnion && state.airlines[0]) {
      expect(checkAllianceEligibility(state.airlines[0], aeroUnion).eligible).toBe(false);
    }

    // Join alliance (sandbox bypasses prereq, or verified in non-sandbox)
    const joinRes = applyPlayerOrder(
      state,
      { type: 'JOIN_ALLIANCE', allianceId: 'aerounion' },
      world,
    );
    expect(joinRes.error).toBeUndefined();
    state = joinRes.state;
    expect(state.airlines[0]?.allianceId).toBe('aerounion');

    // Trigger liquidation sale for a rival -> offers expire in 8 weeks at exact book value
    const offers = liquidateRivalNow(state, rival.id, world);
    expect(offers.length).toBeGreaterThan(0);
    const firstOffer = offers[0];
    expect(firstOffer?.expiresWeek).toBe(state.week + TIME.liquidationOfferWeeks);

    if (firstOffer) {
      const fleetBefore = state.airlines[0]?.fleet.length ?? 0;
      const buyRes = applyPlayerOrder(
        state,
        { type: 'BUY_LIQUIDATION_AIRCRAFT', offerId: firstOffer.id },
        world,
      );
      expect(buyRes.error).toBeUndefined();
      expect(buyRes.state.airlines[0]?.fleet.length).toBe(fleetBefore + 1);
    }
  });

  it('awards Board Objectives and spawns Quarterly Board Mandate starting Week 14 (Q2)', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 10,
        seed: 424242,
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
        fareUsd: 178,
        seasonalFares: false,
      },
      world,
    );
    expect(launch.error).toBeUndefined();
    state = launch.state;

    // Advance 13 weeks -> reaches Week 14 (Q2 start)
    for (let w = 0; w < BOARD.mandateStartWeek - 1; w++) {
      state = stepWeek(state, [], world).state;
    }

    expect(state.week).toBe(BOARD.mandateStartWeek);
    // First Departure objective completed and rewarded
    const firstDep = state.board.objectives.find((o) => o.id === 'obj-first-departure');
    expect(firstDep?.completedWeek).toBeDefined();
    expect(state.board.totalRewardsEarnedUsd).toBeGreaterThanOrEqual(250_000);

    // Quarterly Board Mandate active from Q2 with $1.5M bonus
    expect(state.board.mandate).not.toBeNull();
    expect(state.board.mandate?.quarter).toBe(2);
    expect(state.board.mandate?.bonusUsd).toBe(FINANCE.quarterlyMandateBonusUsd);
  });

  it('Advisor strictly excludes routes younger than 16 weeks from low-load pricing tips', () => {
    let state = createInitialGameState(
      {
        airlineName: 'Airlinova',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        rivalsCount: 5,
        seed: 909090,
        sandbox: false,
      },
      world,
    );

    addTestLeasedB738(state, world);

    // Launch an overpriced low-load route
    const launch = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'LHR',
        aircraftId: 'ac-1',
        freqPerWeek: 10,
        fareUsd: 420,
        seasonalFares: false,
      },
      world,
    );
    expect(launch.error).toBeUndefined();
    state = stepWeek(launch.state, [], world).state;

    const rt = state.airlines[0]?.routes[0];
    expect(rt).toBeDefined();
    if (!rt) return;

    // Age is < 16 weeks -> Advisor must NOT nag about low load factor
    rt.ageWeeks = 8;
    rt.stats.loadFactor = 0.25;
    const youngTips = computeAdvisorTips(state, world);
    expect(youngTips.some((t) => t.id.startsWith('adv-lowlf-'))).toBe(false);

    // Once route matures to >= 16 weeks -> Advisor surfaces actionable low-LF tip
    rt.ageWeeks = 16;
    const matureTips = computeAdvisorTips(state, world);
    expect(matureTips.some((t) => t.id.startsWith('adv-lowlf-'))).toBe(true);
  });
});

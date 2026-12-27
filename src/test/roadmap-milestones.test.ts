import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { FLEET, SAVE_SCHEMA_VERSION } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import {
  buildDisruptionZonesGeoJson,
  buildLiveFlightsGeoJson,
  buildSolarTerminatorGeoJson,
} from '@/map/globeEffects';
import { computeFourClassCabinLoads, getP2FTargetType } from '@/sim/deepEcon';
import type { SimWorldLookup } from '@/sim/economics';
import { applyPlayerOrder, createInitialGameState, stepWeek } from '@/sim/engine';
import { computeWeeklyChallengeSeed, getHistoricalMacroMultipliers } from '@/sim/era';
import { computeCrewRequirements } from '@/sim/fleet';
import {
  buildAircraftWeeklyTimetable,
  computeHotAndHighRangeFactor,
  computeHubTransferFlows,
  isCurfewAirport,
} from '@/sim/network';
import { migrateGameState } from '@/state/saveDb';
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

describe('Roadmap Milestones v0.6 - v1.0 Full Verification', () => {
  it('v0.6: supports instant ACMI Wet-Lease with zero crew requirement and migrates v1 saves cleanly', () => {
    const state = createInitialGameState(
      {
        airlineName: 'NovaJet',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'standard',
        seed: 6001,
        sandbox: false,
      },
      world,
    );

    const wl = applyPlayerOrder(
      state,
      { type: 'ORDER_AIRCRAFT', typeId: 'b737-800', mode: 'wetlease', quantity: 1 },
      world,
    );
    expect(wl.error).toBeUndefined();
    const player = wl.state.airlines[0];
    expect(player?.fleet).toHaveLength(1);
    expect(player?.fleet[0]?.isWetLease).toBe(true);
    expect(player?.fleet[0]?.deliveryWeeksLeft).toBe(0);
    expect(player?.fleet[0]?.status).toBe('idle');

    // ACMI Wet-Lease includes crew, so player crew requirement stays 0
    if (player) {
      const req = computeCrewRequirements(player, world);
      expect(req.pilots).toBe(0);
    }

    // Save migration v1 -> v2 populates safe defaults cleanly
    const legacyV1 = structuredClone(state);
    legacyV1.schema = 1;
    legacyV1.availableCargoContracts = undefined;
    if (legacyV1.airlines[0]) legacyV1.airlines[0].ffp = undefined;
    const migrated = migrateGameState(legacyV1);
    expect(migrated.schema).toBe(SAVE_SCHEMA_VERSION);
    expect(migrated.availableCargoContracts).toEqual([]);
    expect(migrated.airlines[0]?.ffp?.name).toContain('NovaJet');
  });

  it('v0.7: generates Hub-and-Spoke 1-stop connecting passengers, timetable Gantt blocks, curfew & Hot-and-High physics', () => {
    let state = createInitialGameState(
      {
        airlineName: 'HubWing',
        livery: '#0071E3',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        seed: 7001,
        sandbox: false,
      },
      world,
    );
    addTestLeasedB738(state, world, 'ac-1');
    addTestLeasedB738(state, world, 'ac-2');

    // Launch two spokes through VIE: VIE <-> BUD (east) and VIE <-> LHR (west)
    const r1 = applyPlayerOrder(
      state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'BUD',
        aircraftId: 'ac-1',
        freqPerWeek: 14,
        fareUsd: 110,
        seasonalFares: false,
      },
      world,
    );
    expect(r1.error).toBeUndefined();
    const r2 = applyPlayerOrder(
      r1.state,
      {
        type: 'LAUNCH_ROUTE',
        a: 'VIE',
        b: 'LHR',
        aircraftId: 'ac-2',
        freqPerWeek: 14,
        fareUsd: 195,
        seasonalFares: false,
      },
      world,
    );
    expect(r2.error).toBeUndefined();

    // Align both to the Morning wave bank
    const rt1Id = r2.state.airlines[0]?.routes[0]?.id ?? '';
    const rt2Id = r2.state.airlines[0]?.routes[1]?.id ?? '';
    state = applyPlayerOrder(
      r2.state,
      { type: 'SET_ROUTE_SCHEDULE', routeId: rt1Id, waveBank: 'morning', departureHour: 7 },
      world,
    ).state;
    state = applyPlayerOrder(
      state,
      { type: 'SET_ROUTE_SCHEDULE', routeId: rt2Id, waveBank: 'morning', departureHour: 7 },
      world,
    ).state;

    // Step a week so route stats and Hub Connecting Transfers compute
    state = stepWeek(state, [], world).state;
    const player = state.airlines[0];
    expect(player).toBeDefined();
    if (!player) return;

    const transfers = computeHubTransferFlows(player, state.week, 1.0, world);
    expect((transfers.byHub.VIE ?? 0) >= 0).toBe(true);
    const totalConn = player.routes.reduce((s, r) => s + (r.stats.connectingPax ?? 0), 0);
    expect(totalConn).toBeGreaterThan(0);

    // 7-day timetable blocks generated cleanly for ac-2
    const ac2 = player.fleet.find((f) => f.id === 'ac-2');
    expect(ac2).toBeDefined();
    if (ac2) {
      const blocks = buildAircraftWeeklyTimetable(ac2, player.routes);
      expect(blocks.length).toBeGreaterThanOrEqual(7);
    }

    // Curfew & Hot-and-High elevation physics
    expect(isCurfewAirport('LHR')).toBe(true);
    expect(isCurfewAirport('VIE')).toBe(false);
    expect(computeHotAndHighRangeFactor(world.airportsByIata.get('VIE'))).toBe(1);
    expect(computeHotAndHighRangeFactor(world.airportsByIata.get('MEX'))).toBeLessThan(1);
  });

  it('v0.8: supports 4-class cabin fares, P2F freighter conversion, MRO hangars, cargo tenders, and slot auctions', () => {
    let state = createInitialGameState(
      {
        airlineName: 'CargoPro',
        livery: '#D97706',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        seed: 8001,
        sandbox: true,
      },
      world,
    );

    // 4-class cabin demand split
    const four = computeFourClassCabinLoads({
      cabinConfig: { economy: 120, premium: 20, business: 16, first: 4 },
      flightsPerWeek: 14,
      baseCapturedPax: 1800,
      baseFareUsd: 220,
      businessShare: 0.42,
    });
    expect(four.breakdown.economy.pax).toBeGreaterThan(0);
    expect(four.breakdown.business.pax).toBeGreaterThan(0);
    expect(four.totalTicketRevenue).toBeGreaterThan(0);

    // Owned 737-800 undergoes P2F conversion to 737-800BCF and logs retired museum entry
    const ac = addTestLeasedB738(state, world, 'ac-owned');
    ac.ownership = 'owned';
    expect(getP2FTargetType(ac, world)?.id).toBe('b737-800bcf');
    const p2f = applyPlayerOrder(state, { type: 'CONVERT_P2F', aircraftId: 'ac-owned' }, world);
    expect(p2f.error).toBeUndefined();
    expect(p2f.state.airlines[0]?.fleet[0]?.typeId).toBe('b737-800bcf');
    expect(p2f.state.airlines[0]?.fleet[0]?.convertedToFreighter).toBe(true);
    expect(p2f.state.airlines[0]?.retiredFleet?.[0]?.disposition).toBe('converted_p2f');
    state = p2f.state;

    // Build MRO hangar at VIE
    const mro = applyPlayerOrder(state, { type: 'BUILD_MRO_HANGAR', iata: 'VIE' }, world);
    expect(mro.error).toBeUndefined();
    expect(mro.state.airlines[0]?.mroHangars?.VIE).toBe(true);
    state = mro.state;

    // Accept Cargo Tender & Win Slot Auction
    const tenderId = state.availableCargoContracts?.[0]?.id;
    expect(tenderId).toBeDefined();
    if (tenderId) {
      const acc = applyPlayerOrder(
        state,
        { type: 'ACCEPT_CARGO_CONTRACT', contractId: tenderId },
        world,
      );
      expect(acc.error).toBeUndefined();
      expect(acc.state.airlines[0]?.cargoContracts?.length).toBe(1);
      state = acc.state;
    }

    const auc = state.slotAuctions?.[0];
    expect(auc).toBeDefined();
    if (auc) {
      const won = applyPlayerOrder(
        state,
        { type: 'BID_SLOT_AUCTION', auctionId: auc.id, bidUsd: auc.minBidUsd },
        world,
      );
      expect(won.error).toBeUndefined();
      expect((won.state.airlines[0]?.gates[auc.iata] ?? 0)).toBeGreaterThanOrEqual(1);
    }
  });

  it('v0.9 & v1.0: Historical macro curves, globe effects, FFP/Lounges, ULCC ancillary service, and weekly seed', () => {
    const oilShock = getHistoricalMacroMultipliers('historical', 1973, 'oil_shock_1973');
    expect(oilShock.fuelFloorMult).toBeGreaterThan(1.4);
    expect(oilShock.demandMult).toBeLessThan(0.8);

    const term = buildSolarTerminatorGeoJson(26);
    expect(term.features).toHaveLength(1);
    const zones = buildDisruptionZonesGeoJson([
      {
        id: 'd1',
        kind: 'storm',
        title: 'Storm',
        detail: 'Heavy wind',
        airportId: 'VIE',
        lat: 48.11,
        lon: 16.56,
        severity: 'important',
        weeksLeft: 2,
        demandMult: 0.85,
        otpPenalty: 8,
      },
    ]);
    expect(zones.features).toHaveLength(1);

    let state = createInitialGameState(
      {
        airlineName: 'AeroElite',
        livery: '#6366F1',
        homeAirportId: 'VIE',
        difficulty: 'relaxed',
        seed: computeWeeklyChallengeSeed(new Date('2026-12-27T12:00:00Z')),
        sandbox: false,
        scenarioId: 'weekly_seed',
      },
      world,
    );
    const ffpRes = applyPlayerOrder(state, { type: 'TOGGLE_FFP', name: 'Elite Miles' }, world);
    expect(ffpRes.error).toBeUndefined();
    expect(ffpRes.state.airlines[0]?.ffp?.active).toBe(true);

    const loungeRes = applyPlayerOrder(ffpRes.state, { type: 'BUILD_LOUNGE', iata: 'VIE' }, world);
    expect(loungeRes.error).toBeUndefined();
    expect(loungeRes.state.airlines[0]?.ffp?.lounges.VIE).toBe(true);

    const svcRes = applyPlayerOrder(
      loungeRes.state,
      {
        type: 'SET_SERVICE_PROFILE',
        profile: { wifiTier: 'free', ifeTier: 'seatback', baggageFeeUsd: 35, seatPitchInches: 33 },
      },
      world,
    );
    expect(svcRes.error).toBeUndefined();
    state = svcRes.state;

    const flights = buildLiveFlightsGeoJson(
      state.airlines[0]?.routes ?? [],
      state.airlines[0]?.fleet ?? [],
      world.airportsByIata,
      0.5,
    );
    expect(Array.isArray(flights.features)).toBe(true);
    expect(FLEET.wetLeaseDepositWeeks).toBe(4);
  });
});

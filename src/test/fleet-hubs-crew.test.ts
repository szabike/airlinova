import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { FLEET, OPERATIONS, TIME } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import type { SimWorldLookup } from '@/sim/economics';
import { applyPlayerOrder, createInitialGameState, stepWeek } from '@/sim/engine';
import {
  computeBookValue,
  computeBulkDiscount,
  computeCabinYieldMultiplier,
  computeLeaseBuyoutCost,
  computeLeaseEarlyReturnPenalty,
  computeOtpBreakdown,
} from '@/sim/fleet';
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

function makeState(sandbox = true) {
  return createInitialGameState(
    {
      airlineName: 'Airlinova',
      livery: '#0071E3',
      homeAirportId: 'VIE',
      difficulty: 'standard',
      seed: 20263,
      sandbox,
    },
    world,
  );
}

describe('Phase 3 Fleet, Market, Maintenance, Gates, Hubs & Crew', () => {
  it('applies bulk purchase discounts, staged installments, and delivery queue countdown', () => {
    expect(computeBulkDiscount(1)).toBe(0);
    expect(computeBulkDiscount(3)).toBe(0.03);
    expect(computeBulkDiscount(100)).toBe(0.2);

    let state = makeState(false);
    // Give enough cash for 3x Q400 deposit (3 * 22M * 0.97 * 0.2 = $12.804M)
    if (state.airlines[0]) state.airlines[0].cash = 80_000_000;

    const res = applyPlayerOrder(
      state,
      { type: 'ORDER_AIRCRAFT', typeId: 'dh8-q400', mode: 'buy', quantity: 3 },
      world,
    );
    expect(res.error).toBeUndefined();
    state = res.state;

    const ordered = state.airlines[0]?.fleet.filter((f) => f.status === 'delivery') ?? [];
    expect(ordered).toHaveLength(3);
    expect(ordered[0]?.deliveryWeeksLeft).toBe(2);

    // Advance 2 weeks -> first Q400 arrives as owned + idle
    state = stepWeek(state, [], world).state;
    state = stepWeek(state, [], world).state;
    const delivered = state.airlines[0]?.fleet.find((f) => f.id === ordered[0]?.id);
    expect(delivered?.status).toBe('idle');
    expect(delivered?.ownership).toBe('owned');
  });

  it('computes lease early-return penalty and buyout math accurately', () => {
    const state = makeState(false);
    const ac = addTestLeasedB738(state, world);
    const b738 = world.aircraftById.get('b737-800');
    expect(ac).toBeDefined();
    expect(b738).toBeDefined();
    if (!b738) return;

    // Early return = 50% of remaining rent
    const expectedPenalty = Math.round(
      ac.leaseRemainingWeeks * ac.leaseWeekUsd * FLEET.leaseEarlyReturnRemainingFraction,
    );
    expect(computeLeaseEarlyReturnPenalty(ac)).toBe(expectedPenalty);

    // Buyout = bookValue * 1.10 - deposit
    const expectedBuyout = Math.round(
      computeBookValue(b738, ac.ageWeeks) * 1.1 - ac.leaseDepositUsd,
    );
    expect(computeLeaseBuyoutCost(ac, b738)).toBe(expectedBuyout);

    // Execute buyout -> converts to owned with $0 lease rent
    if (state.airlines[0]) state.airlines[0].cash = 40_000_000;
    const bought = applyPlayerOrder(
      state,
      { type: 'BUYOUT_LEASED_AIRCRAFT', aircraftId: ac.id },
      world,
    );
    expect(bought.error).toBeUndefined();
    const updatedAc = bought.state.airlines[0]?.fleet[0];
    expect(updatedAc?.ownership).toBe('owned');
    expect(updatedAc?.leaseWeekUsd).toBe(0);
  });

  it('validates cabin floor area limits and boosts blended yield for premium cabins', () => {
    const state = makeState(true);
    const ac = state.airlines[0]?.fleet[0];
    if (!ac) return;

    // Over-capacity cabin (180 econ + 20 business = 224 floor units > 189 max) must fail
    const bad = applyPlayerOrder(
      state,
      {
        type: 'CONFIGURE_CABIN',
        aircraftId: ac.id,
        cabinConfig: { economy: 180, premium: 0, business: 20, first: 0 },
      },
      world,
    );
    expect(bad.error).toBeDefined();

    // Valid mixed cabin (120 econ + 20 prem + 16 biz = 182.2 <= 189)
    const goodCfg = { economy: 120, premium: 20, business: 16, first: 0 };
    const good = applyPlayerOrder(
      state,
      { type: 'CONFIGURE_CABIN', aircraftId: ac.id, cabinConfig: goodCfg },
      world,
    );
    expect(good.error).toBeUndefined();
    expect(computeCabinYieldMultiplier(goodCfg)).toBeGreaterThan(1.18);
  });

  it('books C-check maintenance for 2 weeks and resets check timers on completion', () => {
    let state = makeState(true);
    const ac = state.airlines[0]?.fleet[0];
    if (!ac) return;
    ac.hoursSinceCCheck = 4_600;

    const booked = applyPlayerOrder(
      state,
      { type: 'BOOK_MAINTENANCE', aircraftId: ac.id, checkType: 'C' },
      world,
    );
    expect(booked.error).toBeUndefined();
    state = booked.state;
    expect(state.airlines[0]?.fleet[0]?.status).toBe('maintenance');

    state = stepWeek(state, [], world).state;
    expect(state.airlines[0]?.fleet[0]?.status).toBe('maintenance');

    state = stepWeek(state, [], world).state;
    expect(state.airlines[0]?.fleet[0]?.status).toBe('idle');
    expect(state.airlines[0]?.fleet[0]?.hoursSinceCCheck).toBe(0);
  });

  it('enforces gate slot constraints and Focus City hub upgrade requirements', () => {
    let state = makeState(true);

    // Fails before 5 gates at VIE
    const tooEarly = applyPlayerOrder(state, { type: 'UPGRADE_HUB', iata: 'VIE' }, world);
    expect(tooEarly.error).toBeDefined();

    // Lease 4 more gates (1 starter + 4 = 5 gates)
    const leased = applyPlayerOrder(state, { type: 'LEASE_GATE', iata: 'VIE', delta: 4 }, world);
    expect(leased.error).toBeUndefined();
    state = leased.state;
    expect(state.airlines[0]?.gates.VIE).toBe(5);

    // Upgrade to Focus City succeeds
    const upgraded = applyPlayerOrder(state, { type: 'UPGRADE_HUB', iata: 'VIE' }, world);
    expect(upgraded.error).toBeUndefined();
    expect(upgraded.state.airlines[0]?.hubs.VIE).toBe('focus');
  });

  it('trains newly hired pilots over 10 weeks and enforces the 35% OTP floor', () => {
    let state = makeState(true);
    const initialPilots = state.airlines[0]?.crew.pilots ?? 0;

    const hired = applyPlayerOrder(state, { type: 'HIRE_CREW', role: 'pilots', count: 6 }, world);
    expect(hired.error).toBeUndefined();
    state = hired.state;
    expect(state.airlines[0]?.crew.pilots).toBe(initialPilots);
    expect(state.airlines[0]?.crew.pilotsInTraining[0]?.weeksLeft).toBe(TIME.pilotTrainingWeeks);

    for (let w = 0; w < TIME.pilotTrainingWeeks; w++) {
      state = stepWeek(state, [], world).state;
    }
    expect(state.airlines[0]?.crew.pilots).toBe(initialPilots + 6);

    // Extreme crew shortage + awful morale must still respect the 35% OTP floor
    const player = state.airlines[0];
    if (player) {
      player.crew.pilots = 0;
      player.crew.cabin = 0;
      player.crew.ground = 0;
      player.crew.morale = { pilots: 10, ground: 10, cabin: 10 };
      const otp = computeOtpBreakdown(player, world);
      expect(otp.total).toBeGreaterThanOrEqual(OPERATIONS.otpFloor);
    }
  });
});

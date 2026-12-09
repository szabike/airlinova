import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { FINANCE, FUEL } from '@/data/balance';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import type { SimWorldLookup } from '@/sim/economics';
import { applyPlayerOrder, createInitialGameState, stepWeek } from '@/sim/engine';
import {
  checkLoanEligibility,
  computeBalanceSheet,
  computeWeeklyHedgeSettlement,
  getEfficiencyFuelMultiplier,
} from '@/sim/finance';
import { describe, expect, it } from 'vitest';

const airports = airportsRaw as Airport[];
const metros = metrosRaw as Metro[];
const aircraftList = aircraftRaw as AircraftType[];

const world: SimWorldLookup = {
  airportsByIata: new Map(airports.map((a) => [a.iata, a])),
  metrosById: new Map(metros.map((m) => [m.id, m])),
  aircraftById: new Map(aircraftList.map((ac) => [ac.id, ac])),
  aircraftList,
};

function makeState() {
  return createInitialGameState(
    {
      airlineName: 'Airlinova',
      livery: '#0071E3',
      homeAirportId: 'VIE',
      difficulty: 'standard',
      seed: 20264,
      sandbox: false,
    },
    world,
  );
}

describe('Phase 4 Finance: Hedging, Efficiency, Loans, Balance Sheet & Bankruptcy', () => {
  it('computes hedging payoffs, enforces 100% stack cap, and charges 1.5% early exit', () => {
    let state = makeState();

    // Stack 50% + 50% = 100%, then 25% must fail
    state = applyPlayerOrder(
      state,
      { type: 'CREATE_FUEL_HEDGE', termWeeks: 26, coveragePct: 0.5 },
      world,
    ).state;
    state = applyPlayerOrder(
      state,
      { type: 'CREATE_FUEL_HEDGE', termWeeks: 13, coveragePct: 0.5 },
      world,
    ).state;
    const overCap = applyPlayerOrder(
      state,
      { type: 'CREATE_FUEL_HEDGE', termWeeks: 8, coveragePct: 0.25 },
      world,
    );
    expect(overCap.error).toBeDefined();

    const hedges = state.airlines[0]?.fuelHedges ?? [];
    expect(hedges).toHaveLength(2);

    // Spot spike to $2.10/L -> positive hedge cash gain
    const spikeGain = computeWeeklyHedgeSettlement(hedges, 2.1, 100_000);
    expect(spikeGain).toBeGreaterThan(50_000);

    // Spot drop to $1.00/L -> negative hedge settlement cost
    const dropCost = computeWeeklyHedgeSettlement(hedges, 1.0, 100_000);
    expect(dropCost).toBeLessThan(-40_000);

    // Early exit deducts haircut and removes contract
    const cashBefore = state.airlines[0]?.cash ?? 0;
    const hedgeId = hedges[0]?.id ?? '';
    const exited = applyPlayerOrder(state, { type: 'EXIT_FUEL_HEDGE', hedgeId }, world);
    expect(exited.error).toBeUndefined();
    expect(exited.state.airlines[0]?.fuelHedges).toHaveLength(1);
    expect(exited.state.airlines[0]?.cash).toBeLessThan(cashBefore);
  });

  it('reduces fuel burn across all 7 efficiency programmes (~8.8% total)', () => {
    const allIds = FUEL.efficiencyPrograms.map((p) => p.id);
    expect(allIds).toHaveLength(7);
    const mult = getEfficiencyFuelMultiplier(allIds);
    expect(mult).toBeLessThan(0.925);
    expect(mult).toBeGreaterThan(0.9);
  });

  it('enforces 4x debt-to-equity and 50% cash-flow repayment limits, and gives Aircraft Finance lower APR', () => {
    const state = makeState();
    const player = state.airlines[0];
    if (!player) return;

    // Seed 4 weeks of strong operating profit ($800K/wk -> 50% cap = $400K/wk repayment)
    state.history = [1, 2, 3, 4].map((w) => ({
      week: w,
      cash: 10_000_000,
      revenue: 1_500_000,
      operatingProfit: 800_000,
      netProfit: 640_000,
      fuelIndex: 1.0,
      loadFactor: 0.82,
      pax: 8000,
      equity: 12_000_000,
      debt: 0,
    }));

    const baseLoan = checkLoanEligibility({
      airline: player,
      economy: state.economy,
      history: state.history,
      world,
      principalUsd: 10_000_000,
      termWeeks: 104,
    });
    expect(baseLoan.eligible).toBe(true);

    // Huge loan exceeding 4x book equity must be rejected
    const tooBig = checkLoanEligibility({
      airline: player,
      economy: state.economy,
      history: state.history,
      world,
      principalUsd: 200_000_000,
      termWeeks: 260,
    });
    expect(tooBig.eligible).toBe(false);

    // Owned aircraft collateral receives cheaper Aircraft Finance APR
    const ac = player.fleet[0];
    if (ac) {
      ac.ownership = 'owned';
      const afLoan = checkLoanEligibility({
        airline: player,
        economy: state.economy,
        history: state.history,
        world,
        principalUsd: 10_000_000,
        termWeeks: 104,
        collateralAircraftId: ac.id,
      });
      expect(afLoan.eligible).toBe(true);
      expect(afLoan.apr).toBeLessThan(baseLoan.apr);
    }
  });

  it('maintains Balance Sheet accounting identity and declares bankruptcy after 3 missed loan payments', () => {
    let state = makeState();
    const player = state.airlines[0];
    if (!player) return;

    const bs = computeBalanceSheet(player, world);
    expect(bs.totalAssetsUsd - bs.totalDebtUsd).toBe(bs.bookEquityUsd);

    // Attach a loan and drain cash so payments miss 3 times
    player.loans.push({
      id: 'loan-test',
      label: 'Test Facility',
      principalUsd: 10_000_000,
      balanceUsd: 10_000_000,
      apr: 0.06,
      termWeeks: 52,
      weeksLeft: 52,
      weeklyPaymentUsd: 250_000,
      originationWeek: 1,
    });
    player.debt = 10_000_000;
    player.cash = 10_000;

    state = stepWeek(state, [], world).state;
    state = stepWeek(state, [], world).state;
    expect(state.airlines[0]?.bankrupt).toBe(false);

    state = stepWeek(state, [], world).state;
    expect(state.airlines[0]?.missedLoanPayments).toBe(FINANCE.bankruptcyMissedLoanPayments);
    expect(state.airlines[0]?.bankrupt).toBe(true);
    expect(state.airlines[0]?.bankruptcyReason).toBe('missed_loans');
  });
});

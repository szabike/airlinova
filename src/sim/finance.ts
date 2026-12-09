import { FINANCE, FLEET, FUEL } from '@/data/balance';
import type { EconomyPhase } from '@/data/types';
import type { SimWorldLookup } from './economics';
import { computeBookValue } from './fleet';
import type {
  Airline,
  AirportFinancialRow,
  BalanceSheet,
  EconomyState,
  FleetUnitEconomics,
  ForecastWeekRow,
  FuelHedgeContract,
  GameState,
  Loan,
  LoanEligibility,
  RouteUnitEconomicsRow,
  TwelveWeekForecast,
} from './types';

export function getActiveHedgeCoverage(hedges: readonly FuelHedgeContract[]): number {
  const sum = hedges.reduce((acc, h) => acc + h.coveragePct, 0);
  return Math.min(1.0, Number(sum.toFixed(4)));
}

export function getEfficiencyFuelMultiplier(ownedProgramIds: readonly string[]): number {
  let reduction = 0;
  for (const prog of FUEL.efficiencyPrograms) {
    if (ownedProgramIds.includes(prog.id)) {
      reduction += prog.reductionPct;
    }
  }
  return Math.max(0.85, Number((1 - reduction).toFixed(4)));
}

/**
 * Computes weekly net fuel settlement across all active hedge contracts.
 * Positive = hedge cash gain (spot > strike); Negative = hedge settlement cost (spot < strike).
 */
export function computeWeeklyHedgeSettlement(
  hedges: readonly FuelHedgeContract[],
  spotPricePerLiterUsd: number,
  weeklyFuelLiters: number,
): number {
  if (weeklyFuelLiters <= 0 || hedges.length === 0) return 0;
  let total = 0;
  for (const h of hedges) {
    total += (spotPricePerLiterUsd - h.strikePricePerLiterUsd) * h.coveragePct * weeklyFuelLiters;
  }
  return Math.round(total);
}

/** Early exit fee: 1.5% haircut on estimated remaining contract notional. */
export function computeHedgeEarlyExitCost(
  hedge: FuelHedgeContract,
  estimatedWeeklyFuelLiters: number,
): number {
  const liters = Math.max(40_000, estimatedWeeklyFuelLiters);
  const remainingNotional =
    liters * hedge.coveragePct * hedge.strikePricePerLiterUsd * hedge.weeksLeft;
  return Math.round(remainingNotional * FUEL.hedgeEarlyExitHaircut);
}

export function computeBalanceSheet(
  airline: Airline,
  world: SimWorldLookup,
  trailingAnnualOperatingProfit = 0,
): BalanceSheet {
  let ownedAircraftBookUsd = 0;
  let leaseDepositsUsd = 0;
  let remainingLeaseCommitmentsUsd = 0;

  for (const ac of airline.fleet) {
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) continue;
    if (ac.ownership === 'owned') {
      ownedAircraftBookUsd += computeBookValue(acType, ac.ageWeeks);
    } else if (ac.ownership === 'ordered') {
      const paidInstallments = ac.installments
        .filter((i) => i.paid)
        .reduce((s, i) => s + i.amountUsd, 0);
      ownedAircraftBookUsd +=
        Math.round(acType.priceUsd * FLEET.purchaseDepositPct) + paidInstallments;
    } else if (ac.ownership === 'leased') {
      leaseDepositsUsd += ac.leaseDepositUsd;
      remainingLeaseCommitmentsUsd += ac.leaseRemainingWeeks * ac.leaseWeekUsd;
    }
  }

  let gateDepositsUsd = 0;
  for (const [iata, count] of Object.entries(airline.gates)) {
    const ap = world.airportsByIata.get(iata);
    if (ap && count > 0) {
      gateDepositsUsd += ap.fees.gateRentWeekUsd * 4 * count;
    }
  }

  const totalAssetsUsd =
    Math.round(airline.cash) + ownedAircraftBookUsd + leaseDepositsUsd + gateDepositsUsd;
  const totalDebtUsd = Math.round(airline.loans.reduce((sum, l) => sum + l.balanceUsd, 0));
  const bookEquityUsd = totalAssetsUsd - totalDebtUsd;

  const operatingMultipleValue = Math.max(
    0,
    Math.round(trailingAnnualOperatingProfit * FINANCE.marketCapOperatingProfitMultiple),
  );
  const marketCapUsd = Math.max(Math.max(0, bookEquityUsd), bookEquityUsd + operatingMultipleValue);

  return {
    cashUsd: Math.round(airline.cash),
    ownedAircraftBookUsd,
    leaseDepositsUsd,
    gateDepositsUsd,
    totalAssetsUsd,
    totalDebtUsd,
    remainingLeaseCommitmentsUsd,
    bookEquityUsd,
    marketCapUsd,
    debtToEquity: bookEquityUsd > 0 ? Number((totalDebtUsd / bookEquityUsd).toFixed(2)) : 99,
  };
}

export function computeLoanApr(
  economyPhase: EconomyPhase,
  debtToEquityAfter: number,
  isAircraftFinance: boolean,
): number {
  const baseByPhase: Record<EconomyPhase, number> = {
    expanding: 0.055,
    slowing: 0.062,
    contracting: 0.044,
    recovering: 0.049,
  };
  const base = baseByPhase[economyPhase];
  const creditSpread = Math.min(0.048, Math.max(0, debtToEquityAfter * 0.012));
  const collateralDiscount = isAircraftFinance ? FINANCE.aircraftFinanceSpreadDiscount : 0;
  const raw = base + creditSpread - collateralDiscount;
  return Number(Math.max(FINANCE.minLoanRateApr, Math.min(FINANCE.maxLoanRateApr, raw)).toFixed(4));
}

/** Standard level-payment weekly amortization. */
export function computeWeeklyLoanPayment(
  principalUsd: number,
  apr: number,
  termWeeks: number,
): number {
  const n = Math.max(1, Math.round(termWeeks));
  const r = apr / 52;
  if (r <= 1e-7) return Math.round(principalUsd / n);
  const pmt = (principalUsd * r) / (1 - (1 + r) ** -n);
  return Math.round(pmt);
}

/**
 * Checks both verified loan limits:
 * 1) Total debt <= 4x book equity
 * 2) Total weekly repayments <= 50% of 4-week average operating cash flow
 */
export function checkLoanEligibility(params: {
  airline: Airline;
  economy: EconomyState;
  history: GameState['history'];
  world: SimWorldLookup;
  principalUsd: number;
  termWeeks: number;
  collateralAircraftId?: string;
}): LoanEligibility {
  const { airline, economy, history, world, principalUsd, termWeeks, collateralAircraftId } =
    params;
  const bs = computeBalanceSheet(airline, world);
  const maxDebtAllowed = Math.max(0, bs.bookEquityUsd * FINANCE.maxDebtToEquity);
  const projectedDebt = bs.totalDebtUsd + principalUsd;
  const projectedDte = bs.bookEquityUsd > 0 ? projectedDebt / bs.bookEquityUsd : 99;

  const isAircraftFinance = Boolean(collateralAircraftId);
  const apr = computeLoanApr(economy.phase, projectedDte, isAircraftFinance);
  const newWeeklyPmt = computeWeeklyLoanPayment(principalUsd, apr, termWeeks);
  const existingWeeklyPmt = airline.loans.reduce((s, l) => s + l.weeklyPaymentUsd, 0);
  const totalWeeklyPmt = existingWeeklyPmt + newWeeklyPmt;

  // 4-week average operating cash flow (operatingProfit + non-cash depreciation proxy)
  const recent4 = history.slice(-4);
  const avg4WkOpCashflow =
    recent4.length > 0
      ? recent4.reduce((s, h) => s + h.operatingProfit, 0) / recent4.length
      : airline.routes.reduce((s, r) => s + r.stats.contribution, 0);

  const maxWeeklyRepayment = Math.max(
    0,
    Math.round(avg4WkOpCashflow * FINANCE.maxRepaymentToCashflow),
  );

  if (collateralAircraftId) {
    const ac = airline.fleet.find((f) => f.id === collateralAircraftId);
    const acType = ac ? world.aircraftById.get(ac.typeId) : undefined;
    const alreadyPledged = airline.loans.some(
      (l) => l.collateralAircraftId === collateralAircraftId,
    );
    if (!ac || ac.ownership !== 'owned' || !acType) {
      return {
        eligible: false,
        reason: 'Only owned aircraft can be pledged for Aircraft Finance.',
        apr,
        weeklyPaymentUsd: newWeeklyPmt,
        maxDebtAllowedUsd: maxDebtAllowed,
        maxWeeklyRepaymentUsd: maxWeeklyRepayment,
      };
    }
    if (alreadyPledged) {
      return {
        eligible: false,
        reason: `Aircraft ${ac.reg} is already pledged to an active loan.`,
        apr,
        weeklyPaymentUsd: newWeeklyPmt,
        maxDebtAllowedUsd: maxDebtAllowed,
        maxWeeklyRepaymentUsd: maxWeeklyRepayment,
      };
    }
    const maxCollateralLoan = Math.round(computeBookValue(acType, ac.ageWeeks) * 0.75);
    if (principalUsd > maxCollateralLoan) {
      return {
        eligible: false,
        reason: `Collateral cap for ${ac.reg} is $${maxCollateralLoan.toLocaleString('en-US')} (75% book value).`,
        apr,
        weeklyPaymentUsd: newWeeklyPmt,
        maxDebtAllowedUsd: maxDebtAllowed,
        maxWeeklyRepaymentUsd: maxWeeklyRepayment,
      };
    }
  }

  if (projectedDebt > maxDebtAllowed) {
    return {
      eligible: false,
      reason: `Total debt ($${projectedDebt.toLocaleString('en-US')}) exceeds 4× book equity cap ($${maxDebtAllowed.toLocaleString('en-US')}).`,
      apr,
      weeklyPaymentUsd: newWeeklyPmt,
      maxDebtAllowedUsd: maxDebtAllowed,
      maxWeeklyRepaymentUsd: maxWeeklyRepayment,
    };
  }

  if (totalWeeklyPmt > maxWeeklyRepayment) {
    return {
      eligible: false,
      reason: `Weekly repayments ($${totalWeeklyPmt.toLocaleString('en-US')}) exceed 50% of 4-week avg operating cash flow ($${maxWeeklyRepayment.toLocaleString('en-US')}).`,
      apr,
      weeklyPaymentUsd: newWeeklyPmt,
      maxDebtAllowedUsd: maxDebtAllowed,
      maxWeeklyRepaymentUsd: maxWeeklyRepayment,
    };
  }

  return {
    eligible: true,
    apr,
    weeklyPaymentUsd: newWeeklyPmt,
    maxDebtAllowedUsd: maxDebtAllowed,
    maxWeeklyRepaymentUsd: maxWeeklyRepayment,
  };
}

/**
 * Computes by-airport financial breakdown across all leased stations and routes.
 */
export function computeByAirportFinancials(
  airline: Airline,
  world: SimWorldLookup,
): AirportFinancialRow[] {
  const iatas = new Set<string>(Object.keys(airline.gates));
  for (const r of airline.routes) {
    iatas.add(r.a);
    iatas.add(r.b);
  }

  const rows: AirportFinancialRow[] = [];
  for (const iata of iatas) {
    const ap = world.airportsByIata.get(iata);
    if (!ap) continue;
    const gates = airline.gates[iata] ?? 0;
    const gateRentUsd = ap.fees.gateRentWeekUsd * gates;
    const stationCostUsd = airline.selfHandledStations[iata]
      ? FLEET.selfHandledStationWeekByTierUsd[ap.tier]
      : 0;

    let routeCount = 0;
    let slotsUsed = 0;
    let allocatedRevenueUsd = 0;
    let allocatedRouteProfitUsd = 0;
    let landingFeesUsd = 0;

    for (const r of airline.routes) {
      if (r.a === iata || r.b === iata) {
        routeCount += 1;
        slotsUsed += r.freqPerWeek;
        allocatedRevenueUsd += Math.round(r.stats.revenue * 0.5);
        allocatedRouteProfitUsd += Math.round(r.stats.fullyLoadedProfit * 0.5);
        landingFeesUsd += Math.round(r.stats.costs.landing * 0.5);
      }
    }

    const netContributionUsd = allocatedRouteProfitUsd - gateRentUsd - stationCostUsd;
    rows.push({
      iata,
      city: ap.city,
      tier: ap.tier,
      gates,
      slotsUsed,
      routeCount,
      allocatedRevenueUsd,
      landingFeesUsd,
      gateAndStationCostUsd: gateRentUsd + stationCostUsd,
      netContributionUsd,
    });
  }

  return rows.sort((a, b) => b.netContributionUsd - a.netContributionUsd);
}

/**
 * Applies one weekly payment to a loan and returns interest paid, principal repaid, and updated loan.
 */
export function amortizeLoanWeek(loan: Loan): {
  interestUsd: number;
  principalUsd: number;
  totalDueUsd: number;
  nextLoan: Loan | null;
} {
  const interestUsd = Math.round((loan.balanceUsd * loan.apr) / 52);
  const totalDueUsd = Math.min(loan.balanceUsd + interestUsd, loan.weeklyPaymentUsd);
  const principalUsd = Math.max(0, totalDueUsd - interestUsd);
  const nextBalance = Math.max(0, loan.balanceUsd - principalUsd);
  const nextWeeks = Math.max(0, loan.weeksLeft - 1);

  if (nextBalance <= 0 || nextWeeks <= 0) {
    return {
      interestUsd,
      principalUsd: loan.balanceUsd,
      totalDueUsd: loan.balanceUsd + interestUsd,
      nextLoan: null,
    };
  }

  return {
    interestUsd,
    principalUsd,
    totalDueUsd,
    nextLoan: {
      ...loan,
      balanceUsd: nextBalance,
      weeksLeft: nextWeeks,
    },
  };
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * 12-week cash-flow & seasonality forecast including scheduled aircraft purchase installments.
 */
export function compute12WeekForecast(state: GameState, world: SimWorldLookup): TwelveWeekForecast {
  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) {
    return {
      cashNowUsd: 0,
      projectedWeek12CashUsd: 0,
      peakRevenueUsd: 0,
      peakMonth: 'Jan',
      troughRevenueUsd: 0,
      troughMonth: 'Jan',
      staysPositive: true,
      rows: [],
    };
  }

  const baseRev =
    state.lastReport?.pnl.revenue ?? player.routes.reduce((s, r) => s + r.stats.revenue, 0);
  const baseOpCosts = state.lastReport
    ? state.lastReport.pnl.revenue - state.lastReport.pnl.operatingProfit
    : player.routes.reduce((s, r) => s + r.stats.variableCosts + r.stats.allocatedFixedCosts, 0) +
      25_000;
  const weeklyLoanPmt = player.loans.reduce((s, l) => s + l.weeklyPaymentUsd, 0);

  const servedMetros = Array.from(
    new Set(
      player.routes
        .flatMap((r) => [r.a, r.b])
        .map((iata) => world.airportsByIata.get(iata)?.metroId)
        .filter((m): m is string => Boolean(m)),
    ),
  )
    .map((id) => world.metrosById.get(id))
    .filter((m) => Boolean(m));

  const currentWIdx = ((state.week % 52) + 52) % 52;
  const currentSeasonBase =
    servedMetros.length > 0
      ? servedMetros.reduce((s, m) => s + (m?.seasonality[currentWIdx] ?? 1), 0) /
        servedMetros.length
      : 1;

  let runningCash = Math.round(player.cash);
  let staysPositive = runningCash >= 0;
  let firstNegativeOffsetWeek: number | undefined;
  let peakRevenueUsd = -1;
  let peakMonth = 'Jan';
  let troughRevenueUsd = Number.POSITIVE_INFINITY;
  let troughMonth = 'Jan';

  const rows: ForecastWeekRow[] = [];

  for (let offset = 1; offset <= 12; offset++) {
    const targetWeek = state.week + offset;
    const wIdx = ((targetWeek % 52) + 52) % 52;
    const monthLabel = SHORT_MONTHS[Math.min(11, Math.floor((wIdx / 52) * 12))] ?? 'Jan';

    const seasonNow =
      servedMetros.length > 0
        ? servedMetros.reduce((s, m) => s + (m?.seasonality[wIdx] ?? 1), 0) / servedMetros.length
        : 1;
    const relSeason = currentSeasonBase > 0 ? seasonNow / currentSeasonBase : 1;
    const seasonalityDeltaPct = Number(((seasonNow - 1) * 100).toFixed(1));

    const revenueUsd = Math.round(baseRev * relSeason);
    const opCostsUsd = Math.round(baseOpCosts * (0.55 + 0.45 * relSeason) + weeklyLoanPmt);

    let aircraftInstallmentsUsd = 0;
    for (const ac of player.fleet) {
      for (const inst of ac.installments) {
        if (!inst.paid && inst.dueWeek === targetWeek) {
          aircraftInstallmentsUsd += inst.amountUsd;
        }
      }
    }

    const preTax = revenueUsd - opCostsUsd;
    const taxUsd = preTax > 0 ? Math.round(preTax * FINANCE.corporateTaxRate) : 0;
    const netCashDeltaUsd = preTax - taxUsd - aircraftInstallmentsUsd;
    runningCash += netCashDeltaUsd;

    if (runningCash < 0 && staysPositive) {
      staysPositive = false;
      firstNegativeOffsetWeek = offset;
    }
    if (revenueUsd > peakRevenueUsd) {
      peakRevenueUsd = revenueUsd;
      peakMonth = monthLabel;
    }
    if (revenueUsd < troughRevenueUsd) {
      troughRevenueUsd = revenueUsd;
      troughMonth = monthLabel;
    }

    rows.push({
      offsetWeek: offset,
      week: targetWeek,
      monthLabel,
      seasonalityDeltaPct,
      revenueUsd,
      opCostsUsd,
      aircraftInstallmentsUsd,
      taxUsd,
      netCashDeltaUsd,
      endingCashUsd: runningCash,
    });
  }

  return {
    cashNowUsd: Math.round(player.cash),
    projectedWeek12CashUsd: runningCash,
    peakRevenueUsd: Math.max(0, peakRevenueUsd),
    peakMonth,
    troughRevenueUsd: Number.isFinite(troughRevenueUsd) ? troughRevenueUsd : 0,
    troughMonth,
    staysPositive,
    firstNegativeOffsetWeek,
    rows,
  };
}

/**
 * Computes fleet-wide and per-route Unit Economics: ASK, RASK, CASK, Spread, BEP, and Grade (A-D).
 */
export function computeUnitEconomics(airline: Airline, world: SimWorldLookup): FleetUnitEconomics {
  let totalAsk = 0;
  let totalRpk = 0;
  let totalRev = 0;
  let totalCost = 0;
  let totalPax = 0;
  let totalSeats = 0;

  const routes: RouteUnitEconomicsRow[] = [];

  for (const r of airline.routes) {
    const ac = airline.fleet.find((f) => f.id === r.aircraftId);
    const acType = ac ? world.aircraftById.get(ac.typeId) : undefined;
    const askPerWeek = Math.max(1, r.stats.seatsPerWeek * r.stats.distanceKm);
    const rpkPerWeek = r.stats.pax * r.stats.distanceKm;
    const routeTotalCost = r.stats.variableCosts + r.stats.allocatedFixedCosts;

    const raskUsd = r.stats.revenue / askPerWeek;
    const caskUsd = routeTotalCost / askPerWeek;
    const spreadUsd = raskUsd - caskUsd;
    const grade: RouteUnitEconomicsRow['grade'] =
      spreadUsd >= 0.02 ? 'A' : spreadUsd >= 0.01 ? 'B' : spreadUsd >= 0 ? 'C' : 'D';

    totalAsk += askPerWeek;
    totalRpk += rpkPerWeek;
    totalRev += r.stats.revenue;
    totalCost += routeTotalCost;
    totalPax += r.stats.pax;
    totalSeats += r.stats.seatsPerWeek;

    routes.push({
      routeId: r.id,
      pairLabel: `${r.a} → ${r.b}`,
      aircraftModel: acType ? `${acType.manufacturer} ${acType.model}` : 'Aircraft',
      freqPerWeek: r.freqPerWeek,
      distanceKm: r.stats.distanceKm,
      askPerWeek,
      raskUsd: Number(raskUsd.toFixed(4)),
      caskUsd: Number(caskUsd.toFixed(4)),
      spreadUsd: Number(spreadUsd.toFixed(4)),
      loadFactor: r.stats.loadFactor,
      bepLoadFactor: r.stats.breakEvenLoadFactor,
      aboveBep: r.stats.loadFactor >= r.stats.breakEvenLoadFactor && spreadUsd >= 0,
      grade,
    });
  }

  routes.sort((a, b) => b.spreadUsd - a.spreadUsd);

  const fleetRaskUsd = totalAsk > 0 ? totalRev / totalAsk : 0;
  const fleetCaskUsd = totalAsk > 0 ? totalCost / totalAsk : 0;
  const spreadUsd = fleetRaskUsd - fleetCaskUsd;
  const yieldPerPkmUsd = totalRpk > 0 ? totalRev / totalRpk : 0;
  const systemLoadPct = totalSeats > 0 ? (totalPax / totalSeats) * 100 : 0;
  const operatingRatioPct = totalRev > 0 ? (totalCost / totalRev) * 100 : 0;

  return {
    fleetRaskUsd: Number(fleetRaskUsd.toFixed(4)),
    fleetCaskUsd: Number(fleetCaskUsd.toFixed(4)),
    spreadUsd: Number(spreadUsd.toFixed(4)),
    yieldPerPkmUsd: Number(yieldPerPkmUsd.toFixed(4)),
    systemLoadPct: Number(systemLoadPct.toFixed(1)),
    operatingRatioPct: Number(operatingRatioPct.toFixed(1)),
    routes,
  };
}

import {
  AIRPORTS,
  BRAND,
  CATERING,
  COMPETITION,
  FINANCE,
  FLEET,
  FUEL,
  OPERATIONS,
  RULESET_VERSION,
  SAVE_SCHEMA_VERSION,
  START,
  TIME,
} from '@/data/balance';
import { formatCountryRegistration } from '@/data/registrationPrefixes';
import type { AircraftType, EconomyPhase } from '@/data/types';
import { createInitialBoardState, stepBoardWeekly } from './board';
import {
  checkAllianceEligibility,
  generateRivals,
  getAllianceAndCodeshareDemandBoost,
  getCompetitorsOnPair,
  stepRivalsWeekly,
} from './competition';
import {
  allocateDemandLogit,
  computePairMarket,
  computeRouteMaturity,
  haversineKm,
} from './demand';
import {
  computeBlockHoursPerRoundTrip,
  computeQualityBreakdown,
  computeRouteOpeningCost,
  evaluateRouteEconomics,
  getAircraftBlockHoursUsed,
  getUsedSlotsAtAirport,
} from './economics';
import type { SimWorldLookup } from './economics';
import { getPairDisruptionImpact, stepWorldDisruptions } from './events';
import {
  amortizeLoanWeek,
  checkLoanEligibility,
  computeBalanceSheet,
  computeHedgeEarlyExitCost,
  computeWeeklyHedgeSettlement,
  getActiveHedgeCoverage,
  getEfficiencyFuelMultiplier,
} from './finance';
import {
  computeP2FConversionCost,
  getP2FTargetType,
  refreshCargoContracts,
  refreshCorporateContracts,
  refreshSlotAuctions,
} from './deepEcon';
import { HISTORICAL_MILESTONES, getHistoricalMacroMultipliers } from './era';
import {
  computeAircraftResaleValue,
  computeBulkDiscount,
  computeCabinFloorUsed,
  computeCabinTotalSeats,
  computeEffectiveRangeKm,
  computeFleetFamilyStats,
  computeHubUpgradeEligibility,
  computeLeaseBuyoutCost,
  computeLeaseEarlyReturnPenalty,
  computeOtpBreakdown,
  defaultCabinConfig,
  generateUsedMarket,
  isCCheckDue,
  isDCheckDue,
} from './fleet';
import { computeHubTransferFlows } from './network';
import { nextFloat, nextNormal, normalizeSeed } from './rng';
import type {
  Aircraft,
  Airline,
  CabinConfig,
  EconomyState,
  FuelState,
  GameState,
  NewGameConfig,
  PurchaseInstallment,
  Route,
  RouteMover,
  SimEvent,
  SimOrder,
  WeeklyReport,
} from './types';

function makeRegistration(countryId: string, index: number): string {
  return formatCountryRegistration(countryId, index);
}

function makeAircraftInstance(params: {
  id: string;
  acType: AircraftType;
  reg: string;
  ownership: Aircraft['ownership'];
  ageWeeks: number;
  blockHours: number;
  status: Aircraft['status'];
  leaseWeekUsd: number;
  leaseDepositUsd: number;
  leaseRemainingWeeks: number;
  deliveryWeeksLeft: number;
  installments?: PurchaseInstallment[];
  cabinConfig?: CabinConfig;
  isWetLease?: boolean;
  deliveredWeek?: number;
}): Aircraft {
  const candidate = params.cabinConfig;
  const cfg =
    candidate &&
    params.acType.seatsMax > 0 &&
    candidate.economy >= 0 &&
    candidate.premium >= 0 &&
    candidate.business >= 0 &&
    candidate.first >= 0 &&
    computeCabinTotalSeats(candidate) > 0 &&
    computeCabinFloorUsed(candidate) <= params.acType.seatsMax + 0.05
      ? {
          economy: Math.round(candidate.economy),
          premium: Math.round(candidate.premium),
          business: Math.round(candidate.business),
          first: Math.round(candidate.first),
        }
      : defaultCabinConfig(params.acType.seatsMax);
  return {
    id: params.id,
    typeId: params.acType.id,
    reg: params.reg,
    ownership: params.ownership,
    ageWeeks: params.ageWeeks,
    blockHours: params.blockHours,
    seatsEconomy: computeCabinTotalSeats(cfg) || params.acType.seatsMax,
    cabinConfig: cfg,
    status: params.status,
    leaseWeekUsd: params.leaseWeekUsd,
    leaseDepositUsd: params.leaseDepositUsd,
    leaseRemainingWeeks: params.leaseRemainingWeeks,
    deliveryWeeksLeft: params.deliveryWeeksLeft,
    installments: params.installments ?? [],
    hoursSinceCCheck: params.blockHours % FLEET.cCheckBlockHours,
    weeksSinceCCheck: params.ageWeeks % FLEET.cCheckWeeksInterval,
    hoursSinceDCheck: params.blockHours % FLEET.dCheckBlockHours,
    weeksSinceDCheck: params.ageWeeks % FLEET.dCheckWeeksInterval,
    maintenanceWeeksLeft: 0,
    isWetLease: params.isWetLease,
    deliveredWeek: params.deliveredWeek ?? 1,
    lifetimePax: 0,
    lifetimeCargoKg: 0,
    lifetimeRevenueUsd: 0,
    routeIds: [],
  };
}

export function getCurrentGameYear(state: Pick<GameState, 'week' | 'startYear'>): number {
  return (
    (state.startYear || TIME.classicStartYear) +
    Math.floor(Math.max(0, state.week - 1) / TIME.weeksPerYear)
  );
}

export function isAircraftAvailableInYear(
  acType: AircraftType,
  year: number,
  era: GameState['era'],
): boolean {
  if (era !== 'historical') return true;
  if (acType.intro > year) return false;
  if (acType.retire && acType.retire < year) return false;
  return true;
}

/**
 * Creates a fresh deterministic GameState with starting cash, 1 starter gate at home hub,
 * starter crew covering 2 narrowbodies, and an empty fleet (0 aircraft) so players start from scratch.
 */
export function createInitialGameState(config: NewGameConfig, world: SimWorldLookup): GameState {
  const home = world.airportsByIata.get(config.homeAirportId) ?? world.airportsByIata.get('VIE');
  if (!home) throw new Error(`Unknown home airport: ${config.homeAirportId}`);

  const era = config.era ?? 'classic';
  const startYear =
    era === 'historical'
      ? Math.max(
          TIME.historicalMinYear,
          Math.min(TIME.historicalMaxYear, Math.round(config.startYear ?? 1970)),
        )
      : TIME.classicStartYear;
  const endYear = era === 'historical' ? TIME.historicalEndYear : null;

  const cashScale = START.difficultyCashScale[config.difficulty];
  const startingCash = config.sandbox ? 500_000_000 : Math.round(START.startingCashUsd * cashScale);

  // Starter crew comfortably covers the first 2 narrowbody aircraft (Section 1.1)
  const narrowReq = FLEET.crewRequiredByClass.narrow;
  const player: Airline = {
    id: 'player',
    name: config.airlineName.trim() || 'Airlinova',
    livery: config.livery || '#0071E3',
    isPlayer: true,
    homeAirportId: home.iata,
    cash: startingCash,
    debt: 0,
    lossCarryForward: 0,
    reputation: 68,
    otp: 91,
    otpBreakdown: {
      total: 91,
      base: 88,
      moraleEffect: 3,
      utilizationPenalty: 0,
      crewShortfallPenalty: 0,
      maintenancePenalty: 0,
      selfHandledBonus: 0,
    },
    negativeCashWeeks: 0,
    missedLoanPayments: 0,
    bankrupt: false,
    valuationUsd: startingCash,
    prevValuationUsd: startingCash,
    codeshares: [],
    fleet: [],
    routes: [],
    gates: { [home.iata]: START.starterGatesAtHome },
    hubs: { [home.iata]: 'none' },
    selfHandledStations: {},
    crew: {
      pilots: narrowReq.pilots * START.starterCrewAircraftCovered,
      cabin: narrowReq.cabin * START.starterCrewAircraftCovered,
      ground: narrowReq.ground * START.starterCrewAircraftCovered,
      pilotsInTraining: [],
      salaryMultiplier: 1.0,
      morale: { pilots: 82, ground: 80, cabin: 82 },
    },
    loans: [],
    fuelHedges: [],
    efficiencyPrograms: [],
    brandSpendPct: 0.02,
    liveryDesign: config.liveryDesign,
    mroHangars: {},
    retiredFleet: [],
    ffp: { active: false, name: `${config.airlineName.trim() || 'Airlinova'} Miles`, members: 0, lounges: {} },
    serviceProfile: {
      wifiTier: 'paid',
      ifeTier: 'byod',
      baggageFeeUsd: 0,
      seatPitchInches: 31,
    },
    corporateContracts: [],
    cargoContracts: [],
  };
  player.otpBreakdown = computeOtpBreakdown(player, world);
  player.otp = player.otpBreakdown.total;

  const seed = normalizeSeed(config.seed);
  const economy: EconomyState = {
    phase: 'expanding',
    momentum: 0.35,
    demandMultiplier: 1.02,
    leaseRateMultiplier: 1.0,
    phaseWeeksElapsed: 0,
  };
  const usedGen = generateUsedMarket(1, seed, economy, world);
  const rivalCount = config.rivalsCount ?? COMPETITION.defaultRivalCount;
  const rivalGen = generateRivals(usedGen.rngState, rivalCount, home.iata, world);

  const initState: GameState = {
    id: `save-${seed}`,
    seed,
    ruleset: RULESET_VERSION,
    schema: SAVE_SCHEMA_VERSION,
    era,
    startYear,
    endYear,
    eraCompleted: false,
    scenarioId: config.scenarioId ?? 'freeplay',
    difficulty: config.difficulty,
    sandbox: config.sandbox,
    week: 1,
    rngState: rivalGen.rngState,
    airlines: [player, ...rivalGen.rivals],
    alliances: rivalGen.alliances,
    liquidationOffers: [],
    rivalDecisions: [],
    disruptions: [],
    availableCargoContracts: [],
    slotAuctions: [],
    availableCorpContracts: [],
    eraMilestonesShown: [],
    board: createInitialBoardState(),
    fuel: {
      index: 1.0,
      pricePerLiterUsd: FUEL.basePricePerLiterUsd,
      spikeWeeksLeft: 0,
      spikeDelta: 0,
      history: [1.0],
    },
    economy,
    usedMarket: usedGen.listings,
    history: [
      {
        week: 1,
        cash: startingCash,
        revenue: 0,
        operatingProfit: 0,
        netProfit: 0,
        fuelIndex: 1.0,
        loadFactor: 0,
        pax: 0,
        equity: computeBalanceSheet(player, world).bookEquityUsd,
        debt: 0,
      },
    ],
    lastReport: null,
    recentEvents: [
      {
        id: 'evt-init',
        week: 1,
        severity: 'info',
        title: `${player.name} cleared for operations`,
        detail: `Base established at ${home.city} (${home.iata}) with 1 gate (50 slots/wk) and starter crew for 2 aircraft. Visit the Aircraft Market to order your first plane.`,
        airportId: home.iata,
      },
    ],
  };

  const cargoInit = refreshCargoContracts(initState, world);
  initState.availableCargoContracts = cargoInit.contracts;
  const slotInit = refreshSlotAuctions(initState, world);
  initState.slotAuctions = slotInit.auctions;
  initState.availableCorpContracts = refreshCorporateContracts(initState);

  return initState;
}

function advanceFuel(
  fuel: FuelState,
  rngState: number,
  week: number,
): { fuel: FuelState; rngState: number; event?: SimEvent } {
  let state = rngState;
  const drawN = nextNormal(state);
  state = drawN.nextState;

  let baseIndex =
    fuel.index -
    fuel.spikeDelta +
    FUEL.meanReversionRate * (1.0 - (fuel.index - fuel.spikeDelta)) +
    FUEL.weeklyVolatility * drawN.value;
  baseIndex = Math.max(FUEL.minIndex, Math.min(FUEL.maxIndex, baseIndex));

  let spikeWeeksLeft = Math.max(0, fuel.spikeWeeksLeft - 1);
  let spikeDelta = spikeWeeksLeft > 0 ? fuel.spikeDelta : 0;
  let event: SimEvent | undefined;

  if (spikeWeeksLeft === 0) {
    const drawSpike = nextFloat(state);
    state = drawSpike.nextState;
    if (drawSpike.value < FUEL.spikeChancePerWeek) {
      const drawMag = nextFloat(state);
      state = drawMag.nextState;
      spikeDelta = FUEL.spikeMinPct + drawMag.value * (FUEL.spikeMaxPct - FUEL.spikeMinPct);
      spikeWeeksLeft = 5;
      event = {
        id: `evt-fuel-${week}`,
        week,
        severity: 'important',
        title: 'Jet fuel price spike',
        detail: `Global refinery disruption pushed Jet-A fuel +${Math.round(spikeDelta * 100)}% above trend.`,
      };
    }
  }

  const nextIndex = Number(
    Math.max(FUEL.minIndex, Math.min(FUEL.maxIndex, baseIndex + spikeDelta)).toFixed(3),
  );
  const pricePerLiterUsd = Number((FUEL.basePricePerLiterUsd * nextIndex).toFixed(3));
  const history = [...fuel.history.slice(-51), nextIndex];

  return {
    fuel: {
      index: nextIndex,
      pricePerLiterUsd,
      spikeWeeksLeft,
      spikeDelta,
      history,
    },
    rngState: state,
    event,
  };
}

const PHASE_ORDER: readonly EconomyPhase[] = ['expanding', 'slowing', 'contracting', 'recovering'];

function advanceEconomy(
  econ: EconomyState,
  rngState: number,
): { economy: EconomyState; rngState: number } {
  const draw = nextFloat(rngState);
  const nextWeeks = econ.phaseWeeksElapsed + 1;
  let phase = econ.phase;
  let phaseWeeksElapsed = nextWeeks;
  if (nextWeeks > 32 && draw.value < 0.06) {
    const idx = PHASE_ORDER.indexOf(econ.phase);
    phase = PHASE_ORDER[(idx + 1) % PHASE_ORDER.length] ?? 'expanding';
    phaseWeeksElapsed = 0;
  }

  const targets: Record<EconomyPhase, { demand: number; lease: number; momentum: number }> = {
    expanding: { demand: 1.05, lease: 1.06, momentum: 0.55 },
    slowing: { demand: 1.01, lease: 1.02, momentum: -0.15 },
    contracting: { demand: 0.93, lease: 0.91, momentum: -0.55 },
    recovering: { demand: 0.98, lease: 0.96, momentum: 0.35 },
  };
  const target = targets[phase];
  const demandMultiplier = Number(
    (econ.demandMultiplier + (target.demand - econ.demandMultiplier) * 0.12).toFixed(4),
  );
  const leaseRateMultiplier = Number(
    (econ.leaseRateMultiplier + (target.lease - econ.leaseRateMultiplier) * 0.12).toFixed(4),
  );

  return {
    economy: {
      phase,
      momentum: target.momentum,
      demandMultiplier,
      leaseRateMultiplier,
      phaseWeeksElapsed,
    },
    rngState: draw.nextState,
  };
}

function nextAircraftId(fleet: readonly Aircraft[]): string {
  let maxNum = 0;
  for (const ac of fleet) {
    const n = Number(ac.id.replace(/\D/g, ''));
    if (Number.isFinite(n) && n > maxNum) maxNum = n;
  }
  return `ac-${maxNum + 1}`;
}

function buildStagedInstallments(
  currentWeek: number,
  deliveryWeeks: number,
  remainingBalanceUsd: number,
): PurchaseInstallment[] {
  const deliveryWeek = currentWeek + deliveryWeeks;
  // Use standard -18 / -12 / -6 week milestones that fall in the future, else pay on delivery
  const activeOffsets = FLEET.purchaseScheduleWeeksBeforeDelivery.filter(
    (off) => deliveryWeek - off > currentWeek,
  );
  if (activeOffsets.length === 0) {
    return [{ dueWeek: deliveryWeek, amountUsd: remainingBalanceUsd, paid: false }];
  }
  const perStage = Math.floor(remainingBalanceUsd / activeOffsets.length);
  const installments: PurchaseInstallment[] = activeOffsets.map((off, idx) => ({
    dueWeek: deliveryWeek - off,
    amountUsd:
      idx === activeOffsets.length - 1
        ? remainingBalanceUsd - perStage * (activeOffsets.length - 1)
        : perStage,
    paid: false,
  }));
  return installments;
}

/**
 * Applies a player order immediately to a cloned GameState.
 */
export function applyPlayerOrder(
  prevState: GameState,
  order: SimOrder,
  world: SimWorldLookup,
): { state: GameState; error?: string; event?: SimEvent } {
  const state: GameState = structuredClone(prevState);
  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) return { state: prevState, error: 'Player airline not found.' };

  const homeAp = world.airportsByIata.get(player.homeAirportId);
  const homeCountry = homeAp?.countryId ?? 'AT';

  if (order.type === 'LAUNCH_ROUTE') {
    const a = world.airportsByIata.get(order.a);
    const b = world.airportsByIata.get(order.b);
    if (!a || !b || a.iata === b.iata) {
      return { state: prevState, error: 'Invalid airport pair.' };
    }
    const metroA = world.metrosById.get(a.metroId);
    const metroB = world.metrosById.get(b.metroId);
    if (!metroA || !metroB) return { state: prevState, error: 'Missing metro data.' };

    let aircraft = player.fleet.find((f) => f.id === order.aircraftId);
    let upfrontCost = 0;

    if (!aircraft && order.leaseTypeId) {
      const acType = world.aircraftById.get(order.leaseTypeId);
      if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };
      const leaseWeek = Math.round(acType.leaseWeekUsd * state.economy.leaseRateMultiplier);
      const deposit = leaseWeek * FLEET.leaseDepositWeeks;
      upfrontCost += deposit;
      aircraft = makeAircraftInstance({
        id: nextAircraftId(player.fleet),
        acType,
        reg: makeRegistration(a.countryId, player.fleet.length + 1),
        ownership: 'leased',
        ageWeeks: 0,
        blockHours: 0,
        status: 'active',
        leaseWeekUsd: leaseWeek,
        leaseDepositUsd: deposit,
        leaseRemainingWeeks: acType.minLeaseWeeks,
        deliveryWeeksLeft: 0,
      });
      player.fleet.push(aircraft);
    }

    if (!aircraft) return { state: prevState, error: 'Selected aircraft not found.' };
    if (aircraft.status === 'delivery' || aircraft.status === 'maintenance') {
      return {
        state: prevState,
        error: `Aircraft ${aircraft.reg} is currently in ${aircraft.status}.`,
      };
    }
    const acType = world.aircraftById.get(aircraft.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft specification.' };

    const via =
      order.viaAirportId && order.viaAirportId !== a.iata && order.viaAirportId !== b.iata
        ? world.airportsByIata.get(order.viaAirportId)
        : undefined;
    const baseMarket = computePairMarket(
      a,
      b,
      metroA,
      metroB,
      state.week,
      state.economy.demandMultiplier,
    );
    let longestLegKm = baseMarket.distanceKm;
    const market = via
      ? (() => {
          const leg1 = Math.round(haversineKm(a.lat, a.lon, via.lat, via.lon));
          const leg2 = Math.round(haversineKm(via.lat, via.lon, b.lat, b.lon));
          longestLegKm = Math.max(leg1, leg2);
          return {
            ...baseMarket,
            distanceKm: leg1 + leg2,
            totalDemandWeek: Math.round(baseMarket.totalDemandWeek * 1.14),
          };
        })()
      : baseMarket;
    const effectiveRangeKm = computeEffectiveRangeKm(acType, aircraft.cabinConfig);
    if (longestLegKm > effectiveRangeKm) {
      return {
        state: prevState,
        error: `Distance exceeds ${acType.model} effective range (${effectiveRangeKm.toLocaleString()} km).`,
      };
    }
    if (
      a.runwayM < acType.runwayNeedM ||
      b.runwayM < acType.runwayNeedM ||
      (via && via.runwayM < acType.runwayNeedM)
    ) {
      return { state: prevState, error: `Runway too short for ${acType.model}.` };
    }

    const usedBh = getAircraftBlockHoursUsed(player, aircraft.id);
    const neededBh = computeBlockHoursPerRoundTrip(market.distanceKm, acType) * order.freqPerWeek;
    if (usedBh + neededBh > OPERATIONS.maxBlockHoursPerWeek) {
      return { state: prevState, error: 'Exceeds 100 block-hours/week aircraft cap.' };
    }

    if ((player.gates[b.iata] ?? 0) === 0) {
      player.gates[b.iata] = 1;
      upfrontCost += b.fees.gateRentWeekUsd * 4;
    }

    const slotsAvailA =
      (player.gates[a.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek -
      getUsedSlotsAtAirport(player, a.iata);
    const slotsAvailB =
      (player.gates[b.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek -
      getUsedSlotsAtAirport(player, b.iata);
    if (order.freqPerWeek > slotsAvailA || order.freqPerWeek > slotsAvailB) {
      return { state: prevState, error: 'Insufficient departure slots at origin or destination.' };
    }

    const openingCost = computeRouteOpeningCost(market.distanceKm);
    upfrontCost += openingCost;

    if (!state.sandbox && player.cash < upfrontCost) {
      return {
        state: prevState,
        error: `Need $${upfrontCost.toLocaleString('en-US')} upfront (cash: $${player.cash.toLocaleString('en-US')}).`,
      };
    }

    if (!state.sandbox) player.cash -= upfrontCost;

    const quality = computeQualityBreakdown({
      aircraftAgeWeeks: aircraft.ageWeeks,
      hubTierA: player.hubs[a.iata] ?? 'none',
      hubTierB: player.hubs[b.iata] ?? 'none',
      freqPerWeek: order.freqPerWeek,
      otp: player.otp,
      reputation: player.reputation,
      cabinConfig: aircraft.cabinConfig,
      seatsMax: acType.seatsMax,
    });
    const maturity = computeRouteMaturity(1);
    const competitors = getCompetitorsOnPair(state, a.iata, b.iata, player.id);
    const captured = allocateDemandLogit(market, [
      {
        id: 'self',
        fareUsd: order.fareUsd,
        freqPerWeek: order.freqPerWeek,
        quality: quality.total,
        maturityMultiplier: maturity,
      },
      ...competitors,
    ]);

    const selfHandledScale =
      player.selfHandledStations[a.iata] || player.selfHandledStations[b.iata]
        ? 1 - FLEET.selfHandledHandlingDiscount
        : 1.0;

    const stats = evaluateRouteEconomics({
      a,
      b,
      acType,
      seatsPerFlight: computeCabinTotalSeats(aircraft.cabinConfig),
      leaseWeekUsd: aircraft.leaseWeekUsd,
      aircraftAgeWeeks: aircraft.ageWeeks,
      freqPerWeek: order.freqPerWeek,
      fareUsd: order.fareUsd,
      fuelPricePerLiterUsd: state.fuel.pricePerLiterUsd,
      market,
      capturedDemand: captured.self ?? 0,
      maturityMultiplier: maturity,
      quality,
      cabinConfig: aircraft.cabinConfig,
      cargoClass: order.cargoClass,
      selfHandledBonusFactor: selfHandledScale,
    });

    const routeId = `rt-${a.iata}-${b.iata}-${state.week}-${player.routes.length + 1}`;
    const route: Route = {
      id: routeId,
      a: a.iata,
      b: b.iata,
      ...(via ? { viaAirportId: via.iata } : {}),
      ...(order.cargoClass ? { cargoClass: order.cargoClass } : {}),
      aircraftId: aircraft.id,
      freqPerWeek: order.freqPerWeek,
      fareUsd: order.fareUsd,
      seasonalFares: order.seasonalFares,
      ageWeeks: 0,
      stats,
    };

    player.routes.push(route);
    aircraft.status = 'active';
    aircraft.routeIds.push(routeId);
    player.otpBreakdown = computeOtpBreakdown(player, world);
    player.otp = player.otpBreakdown.total;

    const event: SimEvent = {
      id: `evt-launch-${routeId}`,
      week: state.week,
      severity: 'info',
      title: `Launched ${a.iata} → ${b.iata}`,
      detail: `${order.freqPerWeek}×/wk with ${acType.model} (${aircraft.reg}) at $${order.fareUsd} fare.`,
      airportId: b.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'UPDATE_ROUTE') {
    const route = player.routes.find((r) => r.id === order.routeId);
    if (!route) return { state: prevState, error: 'Route not found.' };
    const a = world.airportsByIata.get(route.a);
    const b = world.airportsByIata.get(route.b);
    const ac = player.fleet.find((f) => f.id === route.aircraftId);
    const acType = ac ? world.aircraftById.get(ac.typeId) : undefined;
    if (!a || !b || !ac || !acType) return { state: prevState, error: 'Invalid route references.' };

    const assignedIds = [route.aircraftId, ...(route.additionalAircraftIds ?? [])];
    const neededBhPerAc =
      (computeBlockHoursPerRoundTrip(route.stats.distanceKm, acType) * order.freqPerWeek) /
      assignedIds.length;
    for (const acId of assignedIds) {
      const usedBhOther = getAircraftBlockHoursUsed(player, acId, route.id);
      if (usedBhOther + neededBhPerAc > OPERATIONS.maxBlockHoursPerWeek) {
        return { state: prevState, error: 'Exceeds 100 block-hours/week aircraft cap.' };
      }
    }

    const slotsA =
      (player.gates[a.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek -
      getUsedSlotsAtAirport(player, a.iata, route.id);
    const slotsB =
      (player.gates[b.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek -
      getUsedSlotsAtAirport(player, b.iata, route.id);
    if (order.freqPerWeek > slotsA || order.freqPerWeek > slotsB) {
      return { state: prevState, error: 'Insufficient departure slots.' };
    }

    route.freqPerWeek = order.freqPerWeek;
    route.fareUsd = order.fareUsd;
    route.seasonalFares = order.seasonalFares;
    return { state };
  }

  if (order.type === 'CLOSE_ROUTE') {
    const idx = player.routes.findIndex((r) => r.id === order.routeId);
    if (idx === -1) return { state: prevState, error: 'Route not found.' };
    const [removed] = player.routes.splice(idx, 1);
    if (removed) {
      const allAssigned = [removed.aircraftId, ...(removed.additionalAircraftIds ?? [])];
      for (const acId of allAssigned) {
        const ac = player.fleet.find((f) => f.id === acId);
        if (ac) {
          ac.routeIds = ac.routeIds.filter((id) => id !== removed.id);
          if (ac.routeIds.length === 0 && ac.status === 'active') ac.status = 'idle';
        }
      }
    }
    return { state };
  }

  if (order.type === 'ASSIGN_ROUTE_AIRCRAFT') {
    const route = player.routes.find((r) => r.id === order.routeId);
    if (!route) return { state: prevState, error: 'Route not found.' };
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac) return { state: prevState, error: 'Aircraft not found.' };
    const extras = route.additionalAircraftIds ?? [];
    if (order.mode === 'add') {
      if (ac.status === 'delivery' || ac.status === 'maintenance') {
        return { state: prevState, error: 'Aircraft is unavailable for assignment.' };
      }
      if (route.aircraftId === ac.id || extras.includes(ac.id)) {
        return { state: prevState, error: 'Aircraft already assigned to this route.' };
      }
      route.additionalAircraftIds = [...extras, ac.id];
      ac.status = 'active';
      if (!ac.routeIds.includes(route.id)) ac.routeIds.push(route.id);
    } else {
      if (!extras.includes(ac.id)) {
        return { state: prevState, error: 'Cannot remove primary route aircraft.' };
      }
      route.additionalAircraftIds = extras.filter((id) => id !== ac.id);
      ac.routeIds = ac.routeIds.filter((id) => id !== route.id);
      if (ac.routeIds.length === 0 && ac.status === 'active') ac.status = 'idle';
    }
    return { state };
  }

  if (order.type === 'ORDER_AIRCRAFT') {
    const acType = world.aircraftById.get(order.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };
    const currentYear = getCurrentGameYear(state);
    if (!isAircraftAvailableInYear(acType, currentYear, state.era)) {
      return {
        state: prevState,
        error: `${acType.model} is not in production in ${currentYear} (introduced ${acType.intro}).`,
      };
    }
    const qty = Math.max(1, Math.min(20, Math.round(order.quantity)));
    const discount = order.mode === 'buy' ? computeBulkDiscount(qty) : 0;
    const customRegClean = order.customReg?.trim().toUpperCase().slice(0, 10) ?? '';
    const formatReg = (index: number) => {
      if (!customRegClean) return makeRegistration(homeCountry, player.fleet.length + 1);
      return qty === 1 ? customRegClean : `${customRegClean}-${String(index + 1).padStart(2, '0')}`;
    };

    if (order.mode === 'wetlease') {
      const leaseWeek = Math.round(
        acType.leaseWeekUsd * FLEET.wetLeaseRateMultiplier * state.economy.leaseRateMultiplier,
      );
      const depositPer = leaseWeek * FLEET.wetLeaseDepositWeeks;
      const totalUpfront = depositPer * qty;
      if (!state.sandbox && player.cash < totalUpfront) {
        return {
          state: prevState,
          error: `Need $${totalUpfront.toLocaleString('en-US')} for 4-week ACMI wet-lease deposits.`,
        };
      }
      if (!state.sandbox) player.cash -= totalUpfront;

      for (let i = 0; i < qty; i++) {
        const id = nextAircraftId(player.fleet);
        player.fleet.push(
          makeAircraftInstance({
            id,
            acType,
            reg: formatReg(i),
            ownership: 'leased',
            ageWeeks: 26,
            blockHours: 900,
            status: 'idle',
            leaseWeekUsd: leaseWeek,
            leaseDepositUsd: depositPer,
            leaseRemainingWeeks: FLEET.wetLeaseMinWeeks,
            deliveryWeeksLeft: 0,
            cabinConfig: order.cabinConfig,
            isWetLease: true,
            deliveredWeek: state.week,
          }),
        );
      }

      const event: SimEvent = {
        id: `evt-wetlease-${state.week}-${player.fleet.length}`,
        week: state.week,
        severity: 'info',
        title: `Wet-leased ${qty}× ${acType.model} (ACMI)`,
        detail: `Instant delivery with crew included · Deposit $${totalUpfront.toLocaleString('en-US')} paid · 26-wk minimum.`,
      };
      state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
      return { state, event };
    }

    if (order.mode === 'lease') {
      const leaseWeek = Math.round(acType.leaseWeekUsd * state.economy.leaseRateMultiplier);
      const depositPer = leaseWeek * FLEET.leaseDepositWeeks;
      const totalUpfront = depositPer * qty;
      if (!state.sandbox && player.cash < totalUpfront) {
        return {
          state: prevState,
          error: `Need $${totalUpfront.toLocaleString('en-US')} for 12-week lease deposits.`,
        };
      }
      if (!state.sandbox) player.cash -= totalUpfront;

      for (let i = 0; i < qty; i++) {
        const deliveryWait = Math.max(1, Math.round(acType.deliveryWeeks * 0.5) + i);
        const id = nextAircraftId(player.fleet);
        player.fleet.push(
          makeAircraftInstance({
            id,
            acType,
            reg: formatReg(i),
            ownership: 'leased',
            ageWeeks: 0,
            blockHours: 0,
            status: 'delivery',
            leaseWeekUsd: leaseWeek,
            leaseDepositUsd: depositPer,
            leaseRemainingWeeks: acType.minLeaseWeeks,
            deliveryWeeksLeft: deliveryWait,
            cabinConfig: order.cabinConfig,
          }),
        );
      }

      const event: SimEvent = {
        id: `evt-lease-${state.week}-${player.fleet.length}`,
        week: state.week,
        severity: 'info',
        title: `Leased ${qty}× ${acType.model}`,
        detail: `Deposit $${totalUpfront.toLocaleString('en-US')} paid · first delivery in ${Math.max(1, Math.round(acType.deliveryWeeks * 0.5))} wks.`,
      };
      state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
      return { state, event };
    }

    // Buy new with bulk discount & staged payments (-18 / -12 / -6 wks)
    const unitPrice = Math.round(acType.priceUsd * (1 - discount));
    const depositPer = Math.round(unitPrice * FLEET.purchaseDepositPct);
    const totalDeposit = depositPer * qty;
    if (!state.sandbox && player.cash < totalDeposit) {
      return {
        state: prevState,
        error: `Need $${totalDeposit.toLocaleString('en-US')} for 20% purchase deposit.`,
      };
    }
    if (!state.sandbox) player.cash -= totalDeposit;

    for (let i = 0; i < qty; i++) {
      const deliveryWait = acType.deliveryWeeks + i * 2;
      const remaining = unitPrice - depositPer;
      const installments = buildStagedInstallments(state.week, deliveryWait, remaining);
      const id = nextAircraftId(player.fleet);
      player.fleet.push(
        makeAircraftInstance({
          id,
          acType,
          reg: formatReg(i),
          ownership: 'ordered',
          ageWeeks: 0,
          blockHours: 0,
          status: 'delivery',
          leaseWeekUsd: 0,
          leaseDepositUsd: 0,
          leaseRemainingWeeks: 0,
          deliveryWeeksLeft: deliveryWait,
          installments,
          cabinConfig: order.cabinConfig,
        }),
      );
    }

    const event: SimEvent = {
      id: `evt-buy-${state.week}-${player.fleet.length}`,
      week: state.week,
      severity: 'info',
      title: `Ordered ${qty}× ${acType.model}`,
      detail: `${discount > 0 ? `${Math.round(discount * 100)}% bulk discount · ` : ''}Deposit $${totalDeposit.toLocaleString('en-US')} paid · delivery in ${acType.deliveryWeeks} wks.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'BUY_USED_AIRCRAFT') {
    const idx = state.usedMarket.findIndex((u) => u.id === order.listingId);
    if (idx === -1) return { state: prevState, error: 'Used listing is no longer available.' };
    const listing = state.usedMarket[idx];
    if (!listing) return { state: prevState, error: 'Listing not found.' };
    const acType = world.aircraftById.get(listing.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };

    const upfront =
      order.mode === 'buy' ? listing.priceUsd : listing.leaseWeekUsd * FLEET.leaseDepositWeeks;
    if (!state.sandbox && player.cash < upfront) {
      return {
        state: prevState,
        error: `Need $${upfront.toLocaleString('en-US')} upfront.`,
      };
    }
    if (!state.sandbox) player.cash -= upfront;

    const id = nextAircraftId(player.fleet);
    const newAc = makeAircraftInstance({
      id,
      acType,
      reg: makeRegistration(homeCountry, player.fleet.length + 1),
      ownership: order.mode === 'buy' ? 'owned' : 'leased',
      ageWeeks: listing.ageYears * 52,
      blockHours: listing.blockHours,
      status: 'idle',
      leaseWeekUsd: order.mode === 'lease' ? listing.leaseWeekUsd : 0,
      leaseDepositUsd: order.mode === 'lease' ? upfront : 0,
      leaseRemainingWeeks:
        order.mode === 'lease' ? Math.max(26, Math.round(acType.minLeaseWeeks * 0.5)) : 0,
      deliveryWeeksLeft: 0,
    });
    player.fleet.push(newAc);
    state.usedMarket.splice(idx, 1);

    const event: SimEvent = {
      id: `evt-used-${id}`,
      week: state.week,
      severity: 'info',
      title: `Acquired used ${acType.model} (${newAc.reg})`,
      detail: `${listing.ageYears}y old frame delivered immediately (${order.mode === 'buy' ? 'owned' : 'leased'}).`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'RETURN_LEASED_AIRCRAFT') {
    const idx = player.fleet.findIndex((f) => f.id === order.aircraftId);
    if (idx === -1) return { state: prevState, error: 'Aircraft not found.' };
    const ac = player.fleet[idx];
    if (!ac || ac.ownership !== 'leased') {
      return { state: prevState, error: 'Only leased aircraft can be returned.' };
    }
    if (ac.routeIds.length > 0) {
      return {
        state: prevState,
        error: 'Close active routes on this aircraft before returning it.',
      };
    }
    const penalty = computeLeaseEarlyReturnPenalty(ac);
    const netSettlement = ac.leaseDepositUsd - penalty;
    if (!state.sandbox && player.cash + netSettlement < 0) {
      return { state: prevState, error: 'Insufficient cash for early return penalty.' };
    }
    if (!state.sandbox) player.cash += netSettlement;
    player.fleet.splice(idx, 1);
    const event: SimEvent = {
      id: `evt-return-${ac.id}`,
      week: state.week,
      severity: 'info',
      title: `Returned leased ${ac.reg}`,
      detail: `Early return penalty $${penalty.toLocaleString('en-US')}, deposit refunded $${ac.leaseDepositUsd.toLocaleString('en-US')}.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'BUYOUT_LEASED_AIRCRAFT') {
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac || ac.ownership !== 'leased') {
      return { state: prevState, error: 'Only leased aircraft can be bought out.' };
    }
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };
    const cost = computeLeaseBuyoutCost(ac, acType);
    if (!state.sandbox && player.cash < cost) {
      return { state: prevState, error: `Need $${cost.toLocaleString('en-US')} for lease buyout.` };
    }
    if (!state.sandbox) player.cash -= cost;
    ac.ownership = 'owned';
    ac.leaseWeekUsd = 0;
    ac.leaseDepositUsd = 0;
    ac.leaseRemainingWeeks = 0;
    const event: SimEvent = {
      id: `evt-buyout-${ac.id}`,
      week: state.week,
      severity: 'info',
      title: `Bought out ${ac.reg}`,
      detail: `Paid $${cost.toLocaleString('en-US')} (book + 10% − deposit). Weekly lease eliminated.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'SELL_AIRCRAFT') {
    const idx = player.fleet.findIndex((f) => f.id === order.aircraftId);
    if (idx === -1) return { state: prevState, error: 'Aircraft not found.' };
    const ac = player.fleet[idx];
    if (!ac || ac.ownership !== 'owned') {
      return { state: prevState, error: 'Only owned aircraft can be sold.' };
    }
    if (ac.routeIds.length > 0) {
      return { state: prevState, error: 'Close active routes on this aircraft before selling it.' };
    }
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };
    const proceeds = computeAircraftResaleValue(ac, acType);
    if (!state.sandbox) player.cash += proceeds;
    player.retiredFleet = [
      {
        id: ac.id,
        typeId: ac.typeId,
        model: `${acType.manufacturer} ${acType.model}`,
        reg: ac.reg,
        deliveredWeek: ac.deliveredWeek ?? 1,
        retiredWeek: state.week,
        ageYears: Number((ac.ageWeeks / 52).toFixed(1)),
        blockHours: ac.blockHours,
        lifetimePax: ac.lifetimePax ?? 0,
        lifetimeCargoKg: ac.lifetimeCargoKg ?? 0,
        lifetimeRevenueUsd: ac.lifetimeRevenueUsd ?? 0,
        disposition: 'sold' as const,
      },
      ...(player.retiredFleet ?? []),
    ].slice(0, 100);
    player.fleet.splice(idx, 1);
    const event: SimEvent = {
      id: `evt-sell-${ac.id}`,
      week: state.week,
      severity: 'info',
      title: `Sold ${ac.reg}`,
      detail: `Received $${proceeds.toLocaleString('en-US')} after remarketing haircut.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'BOOK_MAINTENANCE') {
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac) return { state: prevState, error: 'Aircraft not found.' };
    if (ac.status === 'delivery' || ac.status === 'maintenance') {
      return { state: prevState, error: `Aircraft ${ac.reg} is already in ${ac.status}.` };
    }
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };

    const hasMro = Object.values(player.mroHangars ?? {}).some(Boolean);
    const baseCost =
      order.checkType === 'C'
        ? FLEET.cCheckCostByClassUsd[acType.class]
        : FLEET.dCheckCostByClassUsd[acType.class];
    const cost = hasMro ? Math.round(baseCost * (1 - FLEET.mroHangarCheckDiscount)) : baseCost;
    const duration =
      order.checkType === 'C' ? FLEET.cCheckDurationWeeks : FLEET.dCheckDurationWeeks;

    if (!state.sandbox && player.cash < cost) {
      return {
        state: prevState,
        error: `Need $${cost.toLocaleString('en-US')} for ${order.checkType}-check.`,
      };
    }
    if (!state.sandbox) player.cash -= cost;
    ac.status = 'maintenance';
    ac.maintenanceType = order.checkType;
    ac.maintenanceWeeksLeft = duration;
    player.otpBreakdown = computeOtpBreakdown(player, world);
    player.otp = player.otpBreakdown.total;

    const event: SimEvent = {
      id: `evt-maint-${ac.id}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `${order.checkType}-Check booked for ${ac.reg}`,
      detail: `Cost $${cost.toLocaleString('en-US')} · out of service for ${duration} weeks.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'CONFIGURE_CABIN') {
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac) return { state: prevState, error: 'Aircraft not found.' };
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };

    const { economy, premium, business, first } = order.cabinConfig;
    if (economy < 0 || premium < 0 || business < 0 || first < 0) {
      return { state: prevState, error: 'Seat counts cannot be negative.' };
    }
    const floorUsed = computeCabinFloorUsed(order.cabinConfig);
    if (floorUsed > acType.seatsMax + 0.01) {
      return {
        state: prevState,
        error: `Cabin floor area (${floorUsed}) exceeds airframe limit (${acType.seatsMax}).`,
      };
    }
    const totalSeats = computeCabinTotalSeats(order.cabinConfig);
    if (totalSeats <= 0) {
      return { state: prevState, error: 'Aircraft must have at least 1 passenger seat.' };
    }

    ac.cabinConfig = { ...order.cabinConfig };
    ac.seatsEconomy = totalSeats;
    return { state };
  }

  if (order.type === 'TOGGLE_FULLY_SCHEDULED') {
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac) return { state: prevState, error: 'Aircraft not found.' };
    ac.fullyScheduled = !ac.fullyScheduled;
    return { state };
  }

  if (order.type === 'CLOSE_STATION') {
    const ap = world.airportsByIata.get(order.iata);
    if (!ap) return { state: prevState, error: 'Unknown airport.' };
    if (ap.iata === player.homeAirportId) {
      return { state: prevState, error: 'Cannot close your primary home base.' };
    }
    const usedSlots = getUsedSlotsAtAirport(player, ap.iata);
    if (usedSlots > 0) {
      return {
        state: prevState,
        error: `Cancel all routes using ${ap.iata} before closing the station.`,
      };
    }
    delete player.gates[ap.iata];
    delete player.hubs[ap.iata];
    delete player.selfHandledStations[ap.iata];
    return { state };
  }

  if (order.type === 'SET_LIVERY_DESIGN') {
    player.liveryDesign = { ...order.design };
    player.livery = order.design.primary;
    return { state };
  }

  if (order.type === 'LEASE_GATE') {
    const ap = world.airportsByIata.get(order.iata);
    if (!ap) return { state: prevState, error: 'Unknown airport.' };
    const current = player.gates[ap.iata] ?? 0;
    const nextCount = current + order.delta;
    if (nextCount < 0) return { state: prevState, error: 'No gates to release.' };

    if (order.delta > 0) {
      const setupCost = ap.fees.gateRentWeekUsd * 4 * order.delta;
      if (!state.sandbox && player.cash < setupCost) {
        return {
          state: prevState,
          error: `Need $${setupCost.toLocaleString('en-US')} for gate deposit.`,
        };
      }
      if (!state.sandbox) player.cash -= setupCost;
    } else {
      const usedSlots = getUsedSlotsAtAirport(player, ap.iata);
      const nextCap = nextCount * AIRPORTS.slotsPerGatePerWeek;
      if (usedSlots > nextCap) {
        return {
          state: prevState,
          error: `Cannot release gate: ${usedSlots} active weekly slots exceed ${nextCap} remaining capacity.`,
        };
      }
    }

    if (nextCount === 0) {
      delete player.gates[ap.iata];
    } else {
      player.gates[ap.iata] = nextCount;
    }
    return { state };
  }

  if (order.type === 'UPGRADE_HUB') {
    const status = computeHubUpgradeEligibility(player, order.iata, world);
    if (!status.nextTier)
      return { state: prevState, error: 'Already at International Gateway tier.' };
    if (!status.eligible) {
      return {
        state: prevState,
        error: `Requirements not met (${status.gatesHave}/${status.gatesNeed} gates, ${status.routesHave}/${status.routesNeed} routes, ${status.intlHave}/${status.intlNeed} intl).`,
      };
    }
    if (!state.sandbox && player.cash < status.upgradeCostUsd) {
      return {
        state: prevState,
        error: `Need $${status.upgradeCostUsd.toLocaleString('en-US')} to upgrade hub.`,
      };
    }
    if (!state.sandbox) player.cash -= status.upgradeCostUsd;
    player.hubs[order.iata] = status.nextTier;

    const event: SimEvent = {
      id: `evt-hub-${order.iata}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Upgraded ${order.iata} to ${status.nextTier.replace('_', ' ')}`,
      detail: `Routes touching ${order.iata} now receive +${status.nextQualityBonus} quality bonus.`,
      airportId: order.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'TOGGLE_SELF_HANDLED') {
    const ap = world.airportsByIata.get(order.iata);
    if (!ap) return { state: prevState, error: 'Unknown airport.' };
    if ((player.gates[ap.iata] ?? 0) === 0) {
      return { state: prevState, error: 'Lease at least 1 gate before enabling self-handling.' };
    }
    player.selfHandledStations[ap.iata] = !player.selfHandledStations[ap.iata];
    player.otpBreakdown = computeOtpBreakdown(player, world);
    player.otp = player.otpBreakdown.total;
    return { state };
  }

  if (order.type === 'HIRE_CREW') {
    const count = Math.max(1, Math.min(50, Math.round(order.count)));
    if (order.role === 'pilots') {
      const trainingCost = count * FLEET.pilotTrainingCostPerHireUsd;
      if (!state.sandbox && player.cash < trainingCost) {
        return {
          state: prevState,
          error: `Need $${trainingCost.toLocaleString('en-US')} for pilot type-rating training.`,
        };
      }
      if (!state.sandbox) player.cash -= trainingCost;
      player.crew.pilotsInTraining.push({ count, weeksLeft: TIME.pilotTrainingWeeks });
      const event: SimEvent = {
        id: `evt-hire-pilots-${state.week}-${player.crew.pilotsInTraining.length}`,
        week: state.week,
        severity: 'info',
        title: `${count} pilots entered training`,
        detail: `Type-rating completes in ${TIME.pilotTrainingWeeks} weeks.`,
      };
      state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
      return { state, event };
    }

    if (order.role === 'cabin') {
      player.crew.cabin += count;
    } else {
      player.crew.ground += count;
    }
    player.otpBreakdown = computeOtpBreakdown(player, world);
    player.otp = player.otpBreakdown.total;
    return { state };
  }

  if (order.type === 'SET_CREW_SALARY') {
    player.crew.salaryMultiplier = Number(
      Math.max(0.9, Math.min(1.25, order.multiplier)).toFixed(2),
    );
    return { state };
  }

  if (order.type === 'TAKE_LOAN') {
    const elig = checkLoanEligibility({
      airline: player,
      economy: state.economy,
      history: state.history,
      world,
      principalUsd: order.principalUsd,
      termWeeks: order.termWeeks,
      collateralAircraftId: order.collateralAircraftId,
    });
    if (!elig.eligible) {
      return { state: prevState, error: elig.reason ?? 'Loan not eligible.' };
    }
    const loanId = `loan-${state.week}-${player.loans.length + 1}`;
    const label = order.collateralAircraftId
      ? `Aircraft Finance (${player.fleet.find((f) => f.id === order.collateralAircraftId)?.reg ?? ''})`
      : `Credit Facility ($${(order.principalUsd / 1_000_000).toFixed(0)}M)`;
    player.loans.push({
      id: loanId,
      label,
      principalUsd: order.principalUsd,
      balanceUsd: order.principalUsd,
      apr: elig.apr,
      termWeeks: order.termWeeks,
      weeksLeft: order.termWeeks,
      weeklyPaymentUsd: elig.weeklyPaymentUsd,
      collateralAircraftId: order.collateralAircraftId,
      originationWeek: state.week,
    });
    player.cash += order.principalUsd;
    player.debt = player.loans.reduce((s, l) => s + l.balanceUsd, 0);
    const event: SimEvent = {
      id: `evt-loan-${loanId}`,
      week: state.week,
      severity: 'info',
      title: `Drew ${label}`,
      detail: `${(elig.apr * 100).toFixed(2)}% APR · $${elig.weeklyPaymentUsd.toLocaleString('en-US')}/wk for ${order.termWeeks} wks.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'PAYOFF_LOAN') {
    const idx = player.loans.findIndex((l) => l.id === order.loanId);
    if (idx === -1) return { state: prevState, error: 'Loan not found.' };
    const loan = player.loans[idx];
    if (!loan) return { state: prevState, error: 'Loan not found.' };
    if (!state.sandbox && player.cash < loan.balanceUsd) {
      return {
        state: prevState,
        error: `Need $${loan.balanceUsd.toLocaleString('en-US')} to pay off loan.`,
      };
    }
    if (!state.sandbox) player.cash -= loan.balanceUsd;
    player.loans.splice(idx, 1);
    player.debt = player.loans.reduce((s, l) => s + l.balanceUsd, 0);
    return { state };
  }

  if (order.type === 'CREATE_FUEL_HEDGE') {
    const existingCov = getActiveHedgeCoverage(player.fuelHedges);
    if (existingCov + order.coveragePct > 1.0001) {
      return {
        state: prevState,
        error: `Total hedge coverage cannot exceed 100% (currently ${Math.round(existingCov * 100)}%).`,
      };
    }
    const premium = FUEL.hedgePremiumByTerm[order.termWeeks];
    const strikePricePerLiterUsd = Number((state.fuel.pricePerLiterUsd * (1 + premium)).toFixed(3));
    const hedgeId = `hedge-${state.week}-${player.fuelHedges.length + 1}`;
    player.fuelHedges.push({
      id: hedgeId,
      coveragePct: order.coveragePct,
      strikePricePerLiterUsd,
      termWeeks: order.termWeeks,
      weeksLeft: order.termWeeks,
      createdWeek: state.week,
    });
    const event: SimEvent = {
      id: `evt-hedge-${hedgeId}`,
      week: state.week,
      severity: 'info',
      title: `Hedged ${Math.round(order.coveragePct * 100)}% of fuel`,
      detail: `${order.termWeeks}-week contract at $${strikePricePerLiterUsd.toFixed(2)}/L strike (+${(premium * 100).toFixed(1)}% premium).`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'EXIT_FUEL_HEDGE') {
    const idx = player.fuelHedges.findIndex((h) => h.id === order.hedgeId);
    if (idx === -1) return { state: prevState, error: 'Hedge contract not found.' };
    const hedge = player.fuelHedges[idx];
    if (!hedge) return { state: prevState, error: 'Hedge not found.' };
    const estLiters = Math.max(
      40_000,
      player.routes.reduce(
        (s, r) => s + r.stats.costs.fuel / Math.max(0.5, state.fuel.pricePerLiterUsd),
        0,
      ),
    );
    const fee = computeHedgeEarlyExitCost(hedge, estLiters);
    if (!state.sandbox && player.cash < fee) {
      return {
        state: prevState,
        error: `Need $${fee.toLocaleString('en-US')} for early exit fee.`,
      };
    }
    if (!state.sandbox) player.cash -= fee;
    player.fuelHedges.splice(idx, 1);
    return { state };
  }

  if (order.type === 'BUY_EFFICIENCY_PROGRAM') {
    const prog = FUEL.efficiencyPrograms.find((p) => p.id === order.programId);
    if (!prog) return { state: prevState, error: 'Unknown efficiency programme.' };
    if (player.efficiencyPrograms.includes(prog.id)) {
      return { state: prevState, error: 'Programme already active.' };
    }
    if (!state.sandbox && player.cash < prog.costUsd) {
      return {
        state: prevState,
        error: `Need $${prog.costUsd.toLocaleString('en-US')} for ${prog.name}.`,
      };
    }
    if (!state.sandbox) player.cash -= prog.costUsd;
    player.efficiencyPrograms.push(prog.id);
    const event: SimEvent = {
      id: `evt-eff-${prog.id}`,
      week: state.week,
      severity: 'info',
      title: `Activated ${prog.name}`,
      detail: `Permanent −${(prog.reductionPct * 100).toFixed(1)}% fuel burn across entire fleet.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'JOIN_ALLIANCE') {
    const alliance = state.alliances.find((a) => a.id === order.allianceId);
    if (!alliance) return { state: prevState, error: 'Alliance not found.' };
    const check = checkAllianceEligibility(player, alliance);
    if (!state.sandbox && !check.eligible) {
      return { state: prevState, error: check.reasons[0] ?? 'Not eligible for this alliance.' };
    }
    if (player.allianceId) {
      return { state: prevState, error: 'Leave your current alliance first.' };
    }
    if (!state.sandbox) player.cash -= alliance.initiationFeeUsd;
    player.allianceId = alliance.id;
    if (!alliance.memberAirlineIds.includes(player.id)) {
      alliance.memberAirlineIds.push(player.id);
    }
    const event: SimEvent = {
      id: `evt-alliance-join-${alliance.id}-${state.week}`,
      week: state.week,
      severity: 'important',
      title: `Joined ${alliance.name}`,
      detail: `+${Math.round(alliance.feedDemandBoost * 100)}% connecting feed demand across your network ($${alliance.weeklyDuesUsd.toLocaleString('en-US')}/wk dues).`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'LEAVE_ALLIANCE') {
    if (!player.allianceId) return { state: prevState, error: 'Not currently in an alliance.' };
    const prevId = player.allianceId;
    const al = state.alliances.find((a) => a.id === prevId);
    if (al) al.memberAirlineIds = al.memberAirlineIds.filter((id) => id !== player.id);
    player.allianceId = undefined;
    const event: SimEvent = {
      id: `evt-alliance-leave-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Left ${al?.name ?? 'alliance'}`,
      detail: 'Alliance dues stopped and connecting feed lifted.',
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'SIGN_CODESHARE') {
    if (player.codeshares.length >= COMPETITION.maxCodeshares) {
      return {
        state: prevState,
        error: `Maximum of ${COMPETITION.maxCodeshares} bilateral codeshares active.`,
      };
    }
    if (player.codeshares.some((c) => c.partnerAirlineId === order.partnerAirlineId)) {
      return { state: prevState, error: 'Codeshare with this airline is already active.' };
    }
    const partner = state.airlines.find(
      (a) => a.id === order.partnerAirlineId && !a.isPlayer && !a.bankrupt && !a.liquidated,
    );
    if (!partner) return { state: prevState, error: 'Partner airline not available.' };
    const cs = {
      id: `cs-${partner.id}-${state.week}`,
      partnerAirlineId: partner.id,
      partnerName: partner.name,
      hubIata: partner.homeAirportId,
      weeklyFeeUsd: COMPETITION.codeshareWeeklyFeeUsd,
      demandBoost: COMPETITION.codeshareDemandBoost,
      startedWeek: state.week,
    };
    player.codeshares.push(cs);
    const event: SimEvent = {
      id: `evt-cs-${cs.id}`,
      week: state.week,
      severity: 'info',
      title: `Codeshare signed with ${partner.name}`,
      detail: `+${Math.round(cs.demandBoost * 100)}% feed demand on routes touching ${partner.homeAirportId} ($${cs.weeklyFeeUsd.toLocaleString('en-US')}/wk).`,
      airportId: partner.homeAirportId,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'END_CODESHARE') {
    const idx = player.codeshares.findIndex((c) => c.id === order.codeshareId);
    if (idx === -1) return { state: prevState, error: 'Codeshare not found.' };
    player.codeshares.splice(idx, 1);
    return { state };
  }

  if (order.type === 'BUY_LIQUIDATION_AIRCRAFT') {
    const idx = state.liquidationOffers.findIndex((o) => o.id === order.offerId);
    if (idx === -1) return { state: prevState, error: 'Liquidation offer has expired.' };
    const offer = state.liquidationOffers[idx];
    if (!offer) return { state: prevState, error: 'Offer not found.' };
    const acType = world.aircraftById.get(offer.typeId);
    if (!acType) return { state: prevState, error: 'Unknown aircraft type.' };
    if (!state.sandbox && player.cash < offer.bookValueUsd) {
      return {
        state: prevState,
        error: `Need $${offer.bookValueUsd.toLocaleString('en-US')} to purchase at book value.`,
      };
    }
    if (!state.sandbox) player.cash -= offer.bookValueUsd;
    const id = nextAircraftId(player.fleet);
    const newAc = makeAircraftInstance({
      id,
      acType,
      reg: makeRegistration(homeCountry, player.fleet.length + 1),
      ownership: 'owned',
      ageWeeks: offer.ageYears * 52,
      blockHours: offer.blockHours,
      status: 'idle',
      leaseWeekUsd: 0,
      leaseDepositUsd: 0,
      leaseRemainingWeeks: 0,
      deliveryWeeksLeft: 0,
    });
    player.fleet.push(newAc);
    state.liquidationOffers.splice(idx, 1);
    const event: SimEvent = {
      id: `evt-liq-buy-${id}`,
      week: state.week,
      severity: 'info',
      title: `Acquired ${acType.model} (${newAc.reg}) from ${offer.sellerName}`,
      detail: `Purchased at book value ($${offer.bookValueUsd.toLocaleString('en-US')}) with immediate delivery.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'SET_BRAND_SPEND') {
    player.brandSpendPct = Number(
      Math.max(0, Math.min(BRAND.maxSpendPct, order.brandSpendPct)).toFixed(3),
    );
    return { state };
  }

  if (order.type === 'SET_CATERING_LEVEL') {
    player.cateringLevel = order.level;
    const spec = CATERING.levels.find((l) => l.id === order.level);
    const event: SimEvent = {
      id: `evt-catering-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Catering updated: ${spec?.name ?? order.level}`,
      detail: `Quality ${spec && spec.qualityDelta >= 0 ? `+${spec.qualityDelta}` : (spec?.qualityDelta ?? 0)} pts · Cost $${spec?.costPerPaxUsd.toFixed(2) ?? '0'}/pax.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 40);
    return { state, event };
  }

  if (order.type === 'SET_AUTO_HIRE_CREW') {
    player.autoHireCrew = order.enabled;
    return { state };
  }

  if (order.type === 'BULK_UPDATE_ROUTES') {
    const idSet = new Set(order.routeIds);
    for (const r of player.routes) {
      if (!idSet.has(r.id)) continue;
      if (order.resetToRefFare) {
        r.fareUsd = r.stats.refFareUsd;
      } else if (typeof order.fareMultiplier === 'number') {
        const minF = Math.round(r.stats.refFareUsd * 0.5);
        const maxF = Math.round(r.stats.refFareUsd * 3.0);
        r.fareUsd = Math.max(minF, Math.min(maxF, Math.round(r.fareUsd * order.fareMultiplier)));
      }
      if (typeof order.seasonalFares === 'boolean') {
        r.seasonalFares = order.seasonalFares;
      }
    }
    return { state };
  }

  if (order.type === 'SET_ROUTE_SCHEDULE') {
    const r = player.routes.find((rt) => rt.id === order.routeId);
    if (!r) return { state: prevState, error: 'Route not found.' };
    r.waveBank = order.waveBank;
    r.departureHour = Math.max(0, Math.min(23, Math.round(order.departureHour)));
    return { state };
  }

  if (order.type === 'SET_CABIN_FARES') {
    const r = player.routes.find((rt) => rt.id === order.routeId);
    if (!r) return { state: prevState, error: 'Route not found.' };
    r.cabinFares = order.cabinFares ? { ...order.cabinFares } : undefined;
    return { state };
  }

  if (order.type === 'CONVERT_P2F') {
    const ac = player.fleet.find((f) => f.id === order.aircraftId);
    if (!ac) return { state: prevState, error: 'Aircraft not found.' };
    if (ac.ownership !== 'owned') {
      return { state: prevState, error: 'Only owned aircraft can undergo P2F freighter conversion.' };
    }
    if (ac.routeIds.length > 0) {
      return { state: prevState, error: 'Unassign active routes before starting P2F conversion.' };
    }
    const curType = world.aircraftById.get(ac.typeId);
    const targetType = getP2FTargetType(ac, world);
    if (!curType || !targetType) {
      return { state: prevState, error: 'This aircraft type has no certified P2F conversion program.' };
    }
    const cost = computeP2FConversionCost(ac, curType);
    if (!state.sandbox && player.cash < cost) {
      return { state: prevState, error: `Need $${cost.toLocaleString('en-US')} for P2F conversion.` };
    }
    if (!state.sandbox) player.cash -= cost;
    player.retiredFleet = [
      {
        id: `${ac.id}-pax`,
        typeId: ac.typeId,
        model: `${curType.manufacturer} ${curType.model}`,
        reg: ac.reg,
        deliveredWeek: ac.deliveredWeek ?? 1,
        retiredWeek: state.week,
        ageYears: Number((ac.ageWeeks / 52).toFixed(1)),
        blockHours: ac.blockHours,
        lifetimePax: ac.lifetimePax ?? 0,
        lifetimeCargoKg: ac.lifetimeCargoKg ?? 0,
        lifetimeRevenueUsd: ac.lifetimeRevenueUsd ?? 0,
        disposition: 'converted_p2f' as const,
      },
      ...(player.retiredFleet ?? []),
    ].slice(0, 100);
    ac.typeId = targetType.id;
    ac.seatsEconomy = 0;
    ac.cabinConfig = { economy: 0, premium: 0, business: 0, first: 0 };
    ac.convertedToFreighter = true;
    ac.status = 'maintenance';
    ac.maintenanceType = 'C';
    ac.maintenanceWeeksLeft = FLEET.p2fConversionDurationWeeks;
    const event: SimEvent = {
      id: `evt-p2f-${ac.id}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `P2F Freighter Conversion: ${ac.reg}`,
      detail: `Converted ${curType.model} into ${targetType.model} for $${cost.toLocaleString('en-US')} (${FLEET.p2fConversionDurationWeeks} wks in MRO).`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'BUILD_MRO_HANGAR') {
    const ap = world.airportsByIata.get(order.iata);
    if (!ap) return { state: prevState, error: 'Airport not found.' };
    if ((player.gates[ap.iata] ?? 0) <= 0) {
      return { state: prevState, error: 'Lease at least 1 gate at this airport first.' };
    }
    if (player.mroHangars?.[ap.iata]) {
      return { state: prevState, error: 'MRO hangar already built at this airport.' };
    }
    const cost = FLEET.mroHangarBuildCostByTierUsd[ap.tier];
    if (!state.sandbox && player.cash < cost) {
      return { state: prevState, error: `Need $${cost.toLocaleString('en-US')} to build MRO hangar.` };
    }
    if (!state.sandbox) player.cash -= cost;
    player.mroHangars = { ...(player.mroHangars ?? {}), [ap.iata]: true };
    const event: SimEvent = {
      id: `evt-mro-${ap.iata}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `MRO Hangar opened at ${ap.iata}`,
      detail: 'Cuts fleet C/D-check fees by 30% and weekly maintenance by 18%.',
      airportId: ap.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'ACCEPT_CARGO_CONTRACT') {
    const list = state.availableCargoContracts ?? [];
    const idx = list.findIndex((c) => c.id === order.contractId);
    if (idx === -1) return { state: prevState, error: 'Cargo tender no longer available.' };
    const [contract] = list.splice(idx, 1);
    if (!contract) return { state: prevState, error: 'Cargo tender not found.' };
    contract.accepted = true;
    player.cargoContracts = [...(player.cargoContracts ?? []), contract];
    const event: SimEvent = {
      id: `evt-cargo-acc-${contract.id}`,
      week: state.week,
      severity: 'info',
      title: `Signed cargo tender: ${contract.shipper}`,
      detail: `Earn +$${contract.weeklyBonusUsd.toLocaleString('en-US')}/wk flying freighters on ${contract.origin} ↔ ${contract.destination} (${contract.weeksLeft} wks).`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'BID_SLOT_AUCTION') {
    const list = state.slotAuctions ?? [];
    const idx = list.findIndex((a) => a.id === order.auctionId);
    if (idx === -1) return { state: prevState, error: 'Slot auction has closed.' };
    const auction = list[idx];
    if (!auction) return { state: prevState, error: 'Auction not found.' };
    const bid = Math.max(auction.minBidUsd, Math.round(order.bidUsd));
    if (!state.sandbox && player.cash < bid) {
      return { state: prevState, error: `Need $${bid.toLocaleString('en-US')} for slot auction bid.` };
    }
    if (!state.sandbox) player.cash -= bid;
    player.gates[auction.iata] = (player.gates[auction.iata] ?? 0) + 1;
    list.splice(idx, 1);
    const event: SimEvent = {
      id: `evt-slot-win-${auction.iata}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Won slot auction at ${auction.iata}`,
      detail: `Acquired +1 scarce gate (+50 slots/wk) in ${auction.city} for $${bid.toLocaleString('en-US')}.`,
      airportId: auction.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'ACQUIRE_RIVAL_GATES') {
    const rival = state.airlines.find((a) => a.id === order.rivalAirlineId && !a.isPlayer);
    const ap = world.airportsByIata.get(order.iata);
    if (!rival || !ap) return { state: prevState, error: 'Rival or airport not found.' };
    const rivalGates = rival.gates[ap.iata] ?? 0;
    const buyQty = Math.min(Math.max(1, order.count), rivalGates);
    if (buyQty <= 0) return { state: prevState, error: `${rival.name} has no gates to sell at ${ap.iata}.` };
    const cost = Math.round(ap.fees.gateRentWeekUsd * 22 * buyQty);
    if (!state.sandbox && player.cash < cost) {
      return { state: prevState, error: `Need $${cost.toLocaleString('en-US')} to acquire rival gate.` };
    }
    if (!state.sandbox) player.cash -= cost;
    rival.cash += cost;
    rival.gates[ap.iata] = Math.max(0, rivalGates - buyQty);
    player.gates[ap.iata] = (player.gates[ap.iata] ?? 0) + buyQty;
    const event: SimEvent = {
      id: `evt-rival-gate-${ap.iata}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Acquired ${buyQty} gate from ${rival.name} at ${ap.iata}`,
      detail: `Paid $${cost.toLocaleString('en-US')} for immediate slot transfer (+${buyQty * 50} slots/wk).`,
      airportId: ap.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'TOGGLE_FFP') {
    const cur = player.ffp ?? {
      active: false,
      name: `${player.name} Miles`,
      members: 0,
      lounges: {},
    };
    if (!cur.active) {
      const setupCost = 1_200_000;
      if (!state.sandbox && player.cash < setupCost) {
        return { state: prevState, error: 'Need $1,200,000 to launch Frequent Flyer Program.' };
      }
      if (!state.sandbox) player.cash -= setupCost;
      player.ffp = {
        ...cur,
        active: true,
        name: order.name?.trim() || cur.name || `${player.name} Miles`,
        members: Math.max(cur.members, 2_500),
      };
      const event: SimEvent = {
        id: `evt-ffp-${state.week}`,
        week: state.week,
        severity: 'info',
        title: `Launched ${player.ffp.name}`,
        detail: 'Frequent flyer loyalty program now grows with every passenger flown (+6% repeat demand).',
      };
      state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
      return { state, event };
    }
    player.ffp = { ...cur, name: order.name?.trim() || cur.name };
    return { state };
  }

  if (order.type === 'BUILD_LOUNGE') {
    const ap = world.airportsByIata.get(order.iata);
    if (!ap) return { state: prevState, error: 'Airport not found.' };
    if ((player.gates[ap.iata] ?? 0) <= 0) {
      return { state: prevState, error: 'Lease a gate at this airport before opening a lounge.' };
    }
    const ffp = player.ffp ?? {
      active: true,
      name: `${player.name} Miles`,
      members: 1_000,
      lounges: {},
    };
    if (ffp.lounges[ap.iata]) {
      return { state: prevState, error: 'Lounge already open at this airport.' };
    }
    const cost = ap.tier === 'mega' ? 4_500_000 : ap.tier === 'major' ? 2_800_000 : 1_400_000;
    if (!state.sandbox && player.cash < cost) {
      return { state: prevState, error: `Need $${cost.toLocaleString('en-US')} to open flagship lounge.` };
    }
    if (!state.sandbox) player.cash -= cost;
    player.ffp = { ...ffp, active: true, lounges: { ...ffp.lounges, [ap.iata]: true } };
    const event: SimEvent = {
      id: `evt-lounge-${ap.iata}-${state.week}`,
      week: state.week,
      severity: 'info',
      title: `Flagship Lounge opened at ${ap.iata}`,
      detail: 'Boosts Business & First Class capture and reputation on all flights touching this airport.',
      airportId: ap.iata,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  if (order.type === 'SET_SERVICE_PROFILE') {
    player.serviceProfile = {
      wifiTier: order.profile.wifiTier,
      ifeTier: order.profile.ifeTier,
      baggageFeeUsd: Math.max(0, Math.min(60, Math.round(order.profile.baggageFeeUsd))),
      seatPitchInches: order.profile.seatPitchInches,
    };
    return { state };
  }

  if (order.type === 'SIGN_CORP_CONTRACT') {
    const list = state.availableCorpContracts ?? [];
    const idx = list.findIndex((c) => c.id === order.contractId);
    if (idx === -1) return { state: prevState, error: 'Corporate contract not available.' };
    const contract = list[idx];
    if (!contract) return { state: prevState, error: 'Corporate contract not found.' };
    if (player.reputation < contract.minReputation) {
      return {
        state: prevState,
        error: `Requires reputation >= ${contract.minReputation} (currently ${player.reputation}).`,
      };
    }
    list.splice(idx, 1);
    contract.active = true;
    player.corporateContracts = [...(player.corporateContracts ?? []), contract];
    const event: SimEvent = {
      id: `evt-corp-${contract.id}`,
      week: state.week,
      severity: 'info',
      title: `Corporate travel deal: ${contract.companyName}`,
      detail: `+$${contract.weeklyRevenueBonusUsd.toLocaleString('en-US')}/wk guaranteed business travel revenue for ${contract.weeksLeft} wks.`,
    };
    state.recentEvents = [event, ...state.recentEvents].slice(0, 30);
    return { state, event };
  }

  return { state: prevState };
}

/**
 * Pure deterministic weekly simulation tick: stepWeek(state, orders, world) -> { state, report, events }.
 */
export function stepWeek(
  prevState: GameState,
  orders: readonly SimOrder[],
  world: SimWorldLookup,
): { state: GameState; report: WeeklyReport; events: SimEvent[] } {
  let state: GameState = structuredClone(prevState);
  const weekEvents: SimEvent[] = [];

  for (const order of orders) {
    const res = applyPlayerOrder(state, order, world);
    state = res.state;
    if (res.event) weekEvents.push(res.event);
  }

  state.week += 1;

  // 1. Advance Fuel & World Economy & refresh Second-Hand Market every 4 weeks
  const fuelStep = advanceFuel(state.fuel, state.rngState, state.week);
  state.fuel = fuelStep.fuel;
  state.rngState = fuelStep.rngState;
  if (fuelStep.event) weekEvents.push(fuelStep.event);

  const econStep = advanceEconomy(state.economy, state.rngState);
  state.economy = econStep.economy;
  state.rngState = econStep.rngState;

  if (state.week % 4 === 0) {
    const usedGen = generateUsedMarket(state.week, state.rngState, state.economy, world);
    state.usedMarket = usedGen.listings;
    state.rngState = usedGen.rngState;
  }

  if (state.week % 8 === 0) {
    const cg = refreshCargoContracts(state, world);
    state.availableCargoContracts = cg.contracts;
    const sa = refreshSlotAuctions(state, world);
    state.slotAuctions = sa.auctions;
    state.availableCorpContracts = refreshCorporateContracts(state);
  }

  // Historical Era decade macro curves & tech milestone notifications
  const currentYear = getCurrentGameYear(state);
  const eraMacro = getHistoricalMacroMultipliers(state.era, currentYear, state.scenarioId);
  if (eraMacro.fuelFloorMult > 1 && state.fuel.index < eraMacro.fuelFloorMult) {
    state.fuel.index = Number(Math.min(FUEL.maxIndex, state.fuel.index + 0.12).toFixed(3));
    state.fuel.pricePerLiterUsd = Number((FUEL.basePricePerLiterUsd * state.fuel.index).toFixed(3));
  }
  if (state.era === 'historical') {
    const shown = new Set(state.eraMilestonesShown ?? []);
    for (const ms of HISTORICAL_MILESTONES) {
      if (currentYear >= ms.year && !shown.has(ms.id)) {
        shown.add(ms.id);
        weekEvents.push({
          id: `evt-${ms.id}`,
          week: state.week,
          severity: ms.year === 1973 ? 'critical' : 'info',
          title: ms.title,
          detail: ms.detail,
        });
      }
    }
    state.eraMilestonesShown = Array.from(shown);
  }

  // 1b. Advance Map Disruptions (weather, strikes, volcanic ash, tourism booms)
  const disStep = stepWorldDisruptions(state, world);
  weekEvents.push(...disStep.events);

  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) throw new Error('Missing player airline');

  const prevCash = player.cash;
  const prevRevenue = state.lastReport?.kpis.revenue ?? 0;

  // 2. Advance Pilot Training Queue, Auto-Staffing & Crew Morale
  if (player.autoHireCrew) {
    const activeCount = player.fleet.filter((f) => f.status !== 'delivery').length;
    const neededPilots = activeCount * 8;
    const neededCabin = activeCount * 5;
    const neededGround = activeCount * 12;
    const inTraining = player.crew.pilotsInTraining.reduce((s, b) => s + b.count, 0);
    const pilotGap = Math.max(0, neededPilots - (player.crew.pilots + inTraining));
    if (pilotGap > 0) {
      const cost = pilotGap * FLEET.pilotTrainingCostPerHireUsd;
      if (state.sandbox || player.cash >= cost) {
        if (!state.sandbox) player.cash -= cost;
        player.crew.pilotsInTraining.push({ count: pilotGap, weeksLeft: TIME.pilotTrainingWeeks });
      }
    }
    if (player.crew.cabin < neededCabin) player.crew.cabin = neededCabin;
    if (player.crew.ground < neededGround) player.crew.ground = neededGround;
  }

  const stillTraining: typeof player.crew.pilotsInTraining = [];
  for (const batch of player.crew.pilotsInTraining) {
    const rem = batch.weeksLeft - 1;
    if (rem <= 0) {
      player.crew.pilots += batch.count;
      weekEvents.push({
        id: `evt-pilots-grad-${state.week}-${batch.count}`,
        week: state.week,
        severity: 'info',
        title: `${batch.count} pilots graduated training`,
        detail: `Active pilot pool is now ${player.crew.pilots}.`,
      });
    } else {
      stillTraining.push({ count: batch.count, weeksLeft: rem });
    }
  }
  player.crew.pilotsInTraining = stillTraining;

  // Morale drifts gently toward target determined by salaryMultiplier (1.0 -> 80, 1.15 -> 92, 0.90 -> 64)
  const targetMorale = Math.max(45, Math.min(98, 80 + (player.crew.salaryMultiplier - 1.0) * 110));
  player.crew.morale.pilots = Number(
    (player.crew.morale.pilots + (targetMorale - player.crew.morale.pilots) * 0.15).toFixed(1),
  );
  player.crew.morale.ground = Number(
    (player.crew.morale.ground + (targetMorale - 2 - player.crew.morale.ground) * 0.15).toFixed(1),
  );
  player.crew.morale.cabin = Number(
    (player.crew.morale.cabin + (targetMorale - player.crew.morale.cabin) * 0.15).toFixed(1),
  );

  // 3. Advance Aircraft Deliveries, Staged Installments, & Heavy Checks
  let stagedPaymentsPaidThisWeek = 0;
  for (const ac of player.fleet) {
    const acType = world.aircraftById.get(ac.typeId);
    // Process due purchase installments
    for (const inst of ac.installments) {
      if (!inst.paid && inst.dueWeek <= state.week) {
        inst.paid = true;
        if (!state.sandbox) {
          player.cash -= inst.amountUsd;
          stagedPaymentsPaidThisWeek += inst.amountUsd;
        }
      }
    }

    if (ac.status === 'delivery') {
      ac.deliveryWeeksLeft = Math.max(0, ac.deliveryWeeksLeft - 1);
      if (ac.deliveryWeeksLeft === 0) {
        ac.status = 'idle';
        if (ac.ownership === 'ordered') ac.ownership = 'owned';
        weekEvents.push({
          id: `evt-deliv-${ac.id}`,
          week: state.week,
          severity: 'info',
          title: `Delivered ${acType?.model ?? ac.typeId} (${ac.reg})`,
          detail: 'Aircraft is now idle on the ramp and ready for route assignment.',
        });
      }
    } else if (ac.status === 'maintenance') {
      ac.maintenanceWeeksLeft = Math.max(0, ac.maintenanceWeeksLeft - 1);
      if (ac.maintenanceWeeksLeft === 0) {
        if (ac.maintenanceType === 'C') {
          ac.hoursSinceCCheck = 0;
          ac.weeksSinceCCheck = 0;
        } else if (ac.maintenanceType === 'D') {
          ac.hoursSinceDCheck = 0;
          ac.weeksSinceDCheck = 0;
          ac.hoursSinceCCheck = 0;
          ac.weeksSinceCCheck = 0;
        }
        ac.maintenanceType = undefined;
        ac.status = ac.routeIds.length > 0 ? 'active' : 'idle';
        weekEvents.push({
          id: `evt-maint-done-${ac.id}-${state.week}`,
          week: state.week,
          severity: 'info',
          title: `${ac.reg} returned from maintenance`,
          detail: 'Heavy check completed and airworthiness restored.',
        });
      }
    }
  }

  // Recompute OTP with updated crew & maintenance state
  player.otpBreakdown = computeOtpBreakdown(player, world);
  player.otp = player.otpBreakdown.total;

  // 4. Evaluate Active Routes (skip routes whose assigned aircraft is in maintenance)
  const bhByAircraft = new Map<string, number>();
  for (const r of player.routes) {
    const ac = player.fleet.find((f) => f.id === r.aircraftId);
    const acType = ac ? world.aircraftById.get(ac.typeId) : undefined;
    if (!ac || !acType || ac.status === 'maintenance' || ac.status === 'delivery') continue;
    const bh = computeBlockHoursPerRoundTrip(r.stats.distanceKm, acType) * r.freqPerWeek;
    bhByAircraft.set(ac.id, (bhByAircraft.get(ac.id) ?? 0) + bh);
  }

  let totalRevenue = 0;
  let totalFlyingCosts = 0;
  let totalFuelCosts = 0;
  let totalLandingFees = 0;
  let totalServiceAndBooking = 0;
  let totalRouteContribution = 0;
  let totalPax = 0;
  let totalSeats = 0;
  let totalPkm = 0;
  let totalTicketRev = 0;
  const movers: RouteMover[] = [];

  const effFuelMult = getEfficiencyFuelMultiplier(player.efficiencyPrograms);
  const effectiveFuelPriceUsd = state.fuel.pricePerLiterUsd * effFuelMult;

  for (const route of player.routes) {
    const a = world.airportsByIata.get(route.a);
    const b = world.airportsByIata.get(route.b);
    const ac = player.fleet.find((f) => f.id === route.aircraftId);
    const acType = ac ? world.aircraftById.get(ac.typeId) : undefined;
    if (!a || !b || !ac || !acType) continue;
    const metroA = world.metrosById.get(a.metroId);
    const metroB = world.metrosById.get(b.metroId);
    if (!metroA || !metroB) continue;

    const prevProfit = route.stats.fullyLoadedProfit;

    if (ac.status === 'maintenance' || ac.status === 'delivery') {
      // Grounded during maintenance - zero revenue and zero variable flying cost
      route.stats = {
        ...route.stats,
        pax: 0,
        loadFactor: 0,
        revenue: 0,
        ticketRevenue: 0,
        cargoRevenue: 0,
        variableCosts: 0,
        contribution: 0,
        fullyLoadedProfit: -route.stats.allocatedFixedCosts,
      };
      movers.push({
        routeId: route.id,
        label: `${route.a} → ${route.b} (Maint)`,
        profit: route.stats.fullyLoadedProfit,
        profitDelta: route.stats.fullyLoadedProfit - prevProfit,
        loadFactor: 0,
      });
      continue;
    }

    route.ageWeeks += 1;

    const disImpact = getPairDisruptionImpact(state.disruptions, a.iata, b.iata);
    const allianceBoost = getAllianceAndCodeshareDemandBoost(player, state.alliances, a, b);
    const brandDemandBoost = 1 + (player.brandSpendPct ?? 0) * 100 * BRAND.demandBoostPerPct;
    const ffpBoost = player.ffp?.active ? 1.06 : 1.0;
    const loungeBoost =
      player.ffp?.lounges[a.iata] || player.ffp?.lounges[b.iata] ? 1.05 : 1.0;
    const sp = player.serviceProfile;
    const serviceQualityDelta = sp
      ? (sp.wifiTier === 'free' ? 4 : sp.wifiTier === 'paid' ? 1 : -1) +
        (sp.ifeTier === 'seatback' ? 4 : sp.ifeTier === 'byod' ? 1 : -2) +
        (sp.seatPitchInches === 33 ? 4 : sp.seatPitchInches === 29 ? -3 : 0) -
        (sp.baggageFeeUsd > 20 ? 3 : 0)
      : 0;

    const market = computePairMarket(
      a,
      b,
      metroA,
      metroB,
      state.week,
      state.economy.demandMultiplier *
        eraMacro.demandMult *
        disImpact.demandMult *
        allianceBoost *
        brandDemandBoost *
        ffpBoost *
        loungeBoost,
    );
    const maturity = computeRouteMaturity(route.ageWeeks);
    const cateringSpec =
      CATERING.levels.find((l) => l.id === (player.cateringLevel ?? 'partial')) ??
      CATERING.levels[2];
    const quality = computeQualityBreakdown({
      aircraftAgeWeeks: ac.ageWeeks,
      hubTierA: player.hubs[a.iata] ?? 'none',
      hubTierB: player.hubs[b.iata] ?? 'none',
      freqPerWeek: route.freqPerWeek,
      otp: Math.max(OPERATIONS.otpFloor, player.otp - disImpact.otpPenalty),
      reputation: Math.max(
        10,
        Math.min(100, player.reputation + cateringSpec.qualityDelta * 0.6 + serviceQualityDelta),
      ),
      cabinConfig: ac.cabinConfig,
      seatsMax: acType.seatsMax,
    });

    const wIdx = ((state.week % 52) + 52) % 52;
    const seasonMult = route.seasonalFares
      ? Math.max(
          0.75,
          Math.min(1.25, ((metroA.seasonality[wIdx] ?? 1) + (metroB.seasonality[wIdx] ?? 1)) / 2),
        )
      : 1.0;
    const effectiveFare = Math.round(route.fareUsd * seasonMult);

    const routeCompetitors = getCompetitorsOnPair(state, route.a, route.b, player.id);
    const captured = allocateDemandLogit(market, [
      {
        id: route.id,
        fareUsd: effectiveFare,
        freqPerWeek: route.freqPerWeek,
        quality: quality.total,
        maturityMultiplier: maturity,
      },
      ...routeCompetitors,
    ]);

    const routeBh = computeBlockHoursPerRoundTrip(market.distanceKm, acType) * route.freqPerWeek;
    const totalAcBh = bhByAircraft.get(ac.id) ?? routeBh;
    const allocFrac = totalAcBh > 0 ? routeBh / totalAcBh : 1;
    const selfHandledScale =
      player.selfHandledStations[a.iata] || player.selfHandledStations[b.iata]
        ? 1 - FLEET.selfHandledHandlingDiscount
        : 1.0;

    route.stats = evaluateRouteEconomics({
      a,
      b,
      acType,
      seatsPerFlight: computeCabinTotalSeats(ac.cabinConfig),
      leaseWeekUsd: ac.leaseWeekUsd,
      aircraftAgeWeeks: ac.ageWeeks,
      freqPerWeek: route.freqPerWeek,
      fareUsd: effectiveFare,
      fuelPricePerLiterUsd: effectiveFuelPriceUsd,
      market,
      capturedDemand: captured[route.id] ?? 0,
      maturityMultiplier: maturity,
      quality,
      aircraftAllocationFraction: allocFrac,
      cabinConfig: ac.cabinConfig,
      cabinFares: route.cabinFares,
      cargoClass: route.cargoClass,
      selfHandledBonusFactor: selfHandledScale,
      baggageFeeUsd: player.serviceProfile?.baggageFeeUsd ?? 0,
    });

    totalRevenue += route.stats.revenue;
    totalFlyingCosts += route.stats.variableCosts;
    totalFuelCosts += route.stats.costs.fuel;
    totalLandingFees += route.stats.costs.landing;
    totalServiceAndBooking +=
      route.stats.costs.paxVariable + route.stats.costs.booking + route.stats.costs.crewHotels;
    totalRouteContribution += route.stats.contribution;
    totalPax += route.stats.pax;
    totalSeats += route.stats.seatsPerWeek;
    totalPkm += route.stats.pax * route.stats.distanceKm;
    totalTicketRev += route.stats.ticketRevenue;

    // Accumulate Aircraft Lifetime Logbook stats
    ac.lifetimePax = (ac.lifetimePax ?? 0) + route.stats.pax;
    ac.lifetimeCargoKg =
      (ac.lifetimeCargoKg ?? 0) +
      (acType.class === 'freighter' ? Math.round(acType.cargoKg * route.freqPerWeek * 2 * 0.78) : 0);
    ac.lifetimeRevenueUsd = (ac.lifetimeRevenueUsd ?? 0) + route.stats.revenue;

    movers.push({
      routeId: route.id,
      label: `${route.a} → ${route.b}`,
      profit: route.stats.fullyLoadedProfit,
      profitDelta: route.stats.fullyLoadedProfit - prevProfit,
      loadFactor: route.stats.loadFactor,
    });
  }

  // 4b. True Hub-and-Spoke Connecting Passenger Engine (Spoke X -> Hub -> Spoke Y)
  const hubTransfers = computeHubTransferFlows(
    player,
    state.week,
    state.economy.demandMultiplier,
    world,
  );
  for (const route of player.routes) {
    const flow = hubTransfers.byRoute.get(route.id);
    if (!flow || flow.connectingPax <= 0) continue;
    const incrementalVar = Math.round(
      flow.connectingPax * OPERATIONS.paxVariableCostUsd +
        flow.connectingRevenueUsd * OPERATIONS.bookingDistributionPct,
    );
    const netAdd = flow.connectingRevenueUsd - incrementalVar;
    route.stats.connectingPax = flow.connectingPax;
    route.stats.connectingRevenueUsd = flow.connectingRevenueUsd;
    route.stats.pax += flow.connectingPax;
    route.stats.loadFactor =
      route.stats.seatsPerWeek > 0
        ? Math.min(1, Number((route.stats.pax / route.stats.seatsPerWeek).toFixed(4)))
        : route.stats.loadFactor;
    route.stats.ticketRevenue += flow.connectingRevenueUsd;
    route.stats.revenue += flow.connectingRevenueUsd;
    route.stats.variableCosts += incrementalVar;
    route.stats.contribution += netAdd;
    route.stats.fullyLoadedProfit += netAdd;

    totalRevenue += flow.connectingRevenueUsd;
    totalTicketRev += flow.connectingRevenueUsd;
    totalFlyingCosts += incrementalVar;
    totalServiceAndBooking += incrementalVar;
    totalRouteContribution += netAdd;
    totalPax += flow.connectingPax;
    totalPkm += flow.connectingPax * route.stats.distanceKm;

    const ac = player.fleet.find((f) => f.id === route.aircraftId);
    if (ac) {
      ac.lifetimePax = (ac.lifetimePax ?? 0) + flow.connectingPax;
      ac.lifetimeRevenueUsd = (ac.lifetimeRevenueUsd ?? 0) + flow.connectingRevenueUsd;
    }
  }

  // 4c. Recurring Cargo Tenders, Corporate Travel Contracts & FFP Membership Growth
  let contractBonusRevenue = 0;
  if (player.cargoContracts && player.cargoContracts.length > 0) {
    const nextCargoContracts = [];
    for (const cc of player.cargoContracts) {
      const servesCorridor = player.routes.some((rt) => {
        const ac = player.fleet.find((f) => f.id === rt.aircraftId);
        const t = ac ? world.aircraftById.get(ac.typeId) : undefined;
        const matchPair =
          (rt.a === cc.origin && rt.b === cc.destination) ||
          (rt.b === cc.origin && rt.a === cc.destination);
        return Boolean(matchPair && t?.class === 'freighter');
      });
      if (servesCorridor) contractBonusRevenue += cc.weeklyBonusUsd;
      if (cc.weeksLeft > 1) nextCargoContracts.push({ ...cc, weeksLeft: cc.weeksLeft - 1 });
    }
    player.cargoContracts = nextCargoContracts;
  }
  if (player.corporateContracts && player.corporateContracts.length > 0) {
    const nextCorp = [];
    for (const corp of player.corporateContracts) {
      if (player.routes.length > 0) contractBonusRevenue += corp.weeklyRevenueBonusUsd;
      if (corp.weeksLeft > 1) nextCorp.push({ ...corp, weeksLeft: corp.weeksLeft - 1 });
    }
    player.corporateContracts = nextCorp;
  }
  if (contractBonusRevenue > 0) {
    totalRevenue += contractBonusRevenue;
    totalRouteContribution += contractBonusRevenue;
  }
  if (player.ffp?.active && totalPax > 0) {
    player.ffp.members += Math.round(totalPax * 0.08);
  }

  // 5. Fleet Fixed Costs, Commonality Surcharge, MRO Hangar Discount & Check Timers
  const familyStats = computeFleetFamilyStats(player, world);
  const commonalityMult = 1 + familyStats.surchargePct;
  const salaryMult = player.crew.salaryMultiplier;
  const hasMroHangar = Object.values(player.mroHangars ?? {}).some(Boolean);
  const mroMaintFactor = hasMroHangar ? 1 - FLEET.mroHangarMaintDiscount : 1.0;

  let totalFleetFixed = 0;
  let totalLeaseCost = 0;
  let totalMaintCost = 0;
  let totalStaffFixed = 0;
  for (const ac of player.fleet) {
    if (ac.status === 'delivery') continue;
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) continue;
    const flownBh = Math.round(bhByAircraft.get(ac.id) ?? 0);
    ac.ageWeeks += 1;
    ac.blockHours += flownBh;
    ac.hoursSinceCCheck += flownBh;
    ac.weeksSinceCCheck += 1;
    ac.hoursSinceDCheck += flownBh;
    ac.weeksSinceDCheck += 1;
    if (ac.ownership === 'leased' && ac.leaseRemainingWeeks > 0) {
      ac.leaseRemainingWeeks -= 1;
    }

    const ageMaintFactor = 1 + Math.max(0, ac.ageWeeks / 52) * 0.035;
    const maint = Math.round(
      acType.maintBaseWeekUsd * ageMaintFactor * commonalityMult * mroMaintFactor,
    );
    totalLeaseCost += ac.leaseWeekUsd;
    totalMaintCost += maint;
    totalFleetFixed += ac.leaseWeekUsd + maint;
    if (!ac.isWetLease) {
      totalStaffFixed += Math.round(
        OPERATIONS.crewAndInsuranceFixedWeekUsd[acType.class] * commonalityMult * salaryMult,
      );
    }

    if (ac.status !== 'maintenance' && (isCCheckDue(ac) || isDCheckDue(ac))) {
      weekEvents.push({
        id: `evt-check-due-${ac.id}-${state.week}`,
        week: state.week,
        severity: 'important',
        title: `Heavy check due: ${ac.reg}`,
        detail: `${isDCheckDue(ac) ? 'D-check' : 'C-check'} overdue - book in Fleet inspector to prevent OTP loss.`,
      });
    }
  }

  // 5b. Fuel Hedge Settlements & Expiry
  const weeklyFuelLiters =
    state.fuel.pricePerLiterUsd > 0 ? totalFuelCosts / state.fuel.pricePerLiterUsd : 0;
  const hedgeSettlementUsd = computeWeeklyHedgeSettlement(
    player.fuelHedges,
    state.fuel.pricePerLiterUsd,
    weeklyFuelLiters,
  );
  player.fuelHedges = player.fuelHedges
    .map((h) => ({ ...h, weeksLeft: h.weeksLeft - 1 }))
    .filter((h) => h.weeksLeft > 0);
  // Adjust route contribution & flying costs by hedge settlement (gain lowers effective fuel cost)
  totalRouteContribution += hedgeSettlementUsd;
  totalFlyingCosts = Math.max(0, totalFlyingCosts - hedgeSettlementUsd);
  const netFuelCost = Math.max(0, totalFuelCosts - hedgeSettlementUsd);

  // 6. Gates, Self-Handled Stations, Brand Spend & HQ Overhead
  let totalGateRent = 0;
  let totalStationCost = 0;
  for (const [iata, count] of Object.entries(player.gates)) {
    const ap = world.airportsByIata.get(iata);
    if (ap && count > 0) {
      totalGateRent += ap.fees.gateRentWeekUsd * count;
      if (player.selfHandledStations[iata]) {
        totalStationCost += FLEET.selfHandledStationWeekByTierUsd[ap.tier];
      }
    }
  }
  const allianceDuesUsd = player.allianceId
    ? (state.alliances.find((a) => a.id === player.allianceId)?.weeklyDuesUsd ?? 0)
    : 0;
  const codeshareFeesUsd = player.codeshares.reduce((s, c) => s + c.weeklyFeeUsd, 0);
  const hqOverhead =
    OPERATIONS.hqBaseOverheadWeekUsd +
    player.routes.length * OPERATIONS.overheadPerRouteWeekUsd +
    allianceDuesUsd +
    codeshareFeesUsd;
  const gatesAndHq = totalGateRent + totalStationCost + hqOverhead;
  const brandSpendUsd = Math.round(totalRevenue * (player.brandSpendPct ?? 0));

  // 7. Operating Profit, Loan Interest/Repayments, Tax & Net Profit
  const fixedAndOverhead = totalFleetFixed + totalStaffFixed + gatesAndHq + brandSpendUsd;
  const operatingProfit = totalRouteContribution - fixedAndOverhead;

  // Process weekly loan amortization
  let loanInterestUsd = 0;
  let loanPrincipalUsd = 0;
  const nextLoans = [];
  let missedAnyLoanThisWeek = false;

  for (const loan of player.loans) {
    const step = amortizeLoanWeek(loan);
    const cashAvailableForLoan = player.cash + operatingProfit;
    if (!state.sandbox && cashAvailableForLoan < step.totalDueUsd) {
      missedAnyLoanThisWeek = true;
      nextLoans.push(loan);
    } else {
      loanInterestUsd += step.interestUsd;
      loanPrincipalUsd += step.principalUsd;
      if (step.nextLoan) nextLoans.push(step.nextLoan);
    }
  }
  player.loans = nextLoans;
  player.debt = player.loans.reduce((s, l) => s + l.balanceUsd, 0);

  if (missedAnyLoanThisWeek && !state.sandbox) {
    player.missedLoanPayments += 1;
    if (player.missedLoanPayments >= FINANCE.bankruptcyMissedLoanPayments) {
      player.bankrupt = true;
      player.bankruptcyReason = 'missed_loans';
      weekEvents.push({
        id: `evt-bankrupt-loan-${state.week}`,
        week: state.week,
        severity: 'critical',
        title: 'Bankruptcy declared (loan default)',
        detail: `${player.name} missed ${FINANCE.bankruptcyMissedLoanPayments} scheduled loan payments.`,
      });
    } else {
      weekEvents.push({
        id: `evt-missed-loan-${state.week}`,
        week: state.week,
        severity: 'critical',
        title: 'Missed loan payment',
        detail: `Missed payment ${player.missedLoanPayments} of ${FINANCE.bankruptcyMissedLoanPayments}. Default triggers bankruptcy.`,
      });
    }
  }

  const preTaxProfit = operatingProfit - loanInterestUsd;
  let corporateTax = 0;
  if (preTaxProfit > 0) {
    const offset = Math.min(preTaxProfit, player.lossCarryForward);
    player.lossCarryForward -= offset;
    const taxable = preTaxProfit - offset;
    corporateTax = Math.round(taxable * FINANCE.corporateTaxRate);
  } else {
    player.lossCarryForward += Math.abs(preTaxProfit);
  }

  const netProfit = preTaxProfit - corporateTax;
  if (!state.sandbox) {
    player.cash += netProfit - loanPrincipalUsd;
  }

  // 8. Reputation & Negative-Cash Bankruptcy Check
  if (player.routes.length > 0) {
    const avgLf = totalSeats > 0 ? totalPax / totalSeats : 0;
    const otpBoost = player.otp >= 85 ? 0.2 : player.otp < 65 ? -0.5 : 0;
    const brandBoost = (player.brandSpendPct ?? 0) * 100 * 0.06;
    const repDelta = (avgLf >= 0.72 ? 0.3 : -0.15) + otpBoost + brandBoost;
    player.reputation = Number(
      Math.max(10, Math.min(100, player.reputation + repDelta)).toFixed(1),
    );
  }

  if (player.cash < 0 && !state.sandbox) {
    player.negativeCashWeeks += 1;
    if (player.negativeCashWeeks >= FINANCE.bankruptcyNegativeCashWeeks) {
      player.bankrupt = true;
      player.bankruptcyReason = player.bankruptcyReason ?? 'negative_cash';
      weekEvents.push({
        id: `evt-bankrupt-${state.week}`,
        week: state.week,
        severity: 'critical',
        title: 'Bankruptcy declared',
        detail: `${player.name} recorded ${FINANCE.bankruptcyNegativeCashWeeks} consecutive weeks of negative cash.`,
      });
    } else {
      weekEvents.push({
        id: `evt-negcash-${state.week}`,
        week: state.week,
        severity: 'critical',
        title: 'Negative cash warning',
        detail: `Week ${player.negativeCashWeeks} of ${FINANCE.bankruptcyNegativeCashWeeks} below zero cash.`,
      });
    }
  } else {
    player.negativeCashWeeks = 0;
  }

  // 9. Weekly Report & History Snapshot
  const servedAirports = new Set<string>(Object.keys(player.gates));
  const servedCountries = new Set<string>();
  for (const iata of servedAirports) {
    const ap = world.airportsByIata.get(iata);
    if (ap) servedCountries.add(ap.countryId);
  }

  const loadFactor = totalSeats > 0 ? totalPax / totalSeats : 0;
  const yieldCentsPerPkm =
    totalPkm > 0 ? Number(((totalTicketRev * 100) / totalPkm).toFixed(2)) : 0;
  const avgFarePerPax = totalPax > 0 ? Math.round(totalTicketRev / totalPax) : 0;
  const revenueDeltaPct =
    prevRevenue > 0 ? Number((((totalRevenue - prevRevenue) / prevRevenue) * 100).toFixed(1)) : 0;

  movers.sort((a, b) => Math.abs(b.profitDelta) - Math.abs(a.profitDelta));

  const report: WeeklyReport = {
    week: state.week,
    kpis: {
      cash: player.cash,
      cashDelta: player.cash - prevCash,
      netProfit,
      profitMarginPct: totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0,
      revenue: totalRevenue,
      revenueDeltaPct,
      fleetCount: player.fleet.length,
      routeCount: player.routes.length,
      airportsCount: servedAirports.size,
      countriesCount: servedCountries.size,
      loadFactor,
      paxPerWeek: totalPax,
      yieldCentsPerPkm,
      avgFarePerPax,
      fuelIndex: state.fuel.index,
      reputation: player.reputation,
    },
    waterfall: {
      revenue: totalRevenue,
      flying: -totalFlyingCosts,
      fleet: -(totalFleetFixed + stagedPaymentsPaidThisWeek),
      staff: -totalStaffFixed,
      gatesAndHq: -gatesAndHq,
      brand: -brandSpendUsd,
      loansAndTax: -(corporateTax + loanInterestUsd + loanPrincipalUsd),
      netCash: player.cash - prevCash,
    },
    pnl: {
      revenue: totalRevenue,
      routeOperatingProfit: totalRouteContribution,
      fixedAndOverhead,
      operatingProfit,
      corporateTax,
      netProfit,
    },
    costMix: {
      fuel: netFuelCost,
      crew: totalStaffFixed,
      leases: totalLeaseCost,
      maintenance: totalMaintCost,
      gatesAndFees: totalLandingFees + totalGateRent + totalStationCost,
      service: totalServiceAndBooking,
      overhead: hqOverhead + brandSpendUsd,
      loansAndTax: corporateTax + loanInterestUsd + loanPrincipalUsd,
    },
    hedgeSettlementUsd,
    loanInterestUsd,
    loanPrincipalUsd,
    movers: movers.slice(0, 6),
    events: weekEvents,
  };

  const recentOp = state.history.slice(-51);
  const annualizedOp =
    recentOp.length > 0
      ? ((recentOp.reduce((s, h) => s + h.operatingProfit, 0) + operatingProfit) /
          (recentOp.length + 1)) *
        52
      : operatingProfit * 52;
  const bsNow = computeBalanceSheet(player, world, annualizedOp);
  player.prevValuationUsd = player.valuationUsd;
  player.valuationUsd = bsNow.marketCapUsd;

  state.history = [
    ...state.history.slice(-51),
    {
      week: state.week,
      cash: player.cash,
      revenue: totalRevenue,
      operatingProfit,
      netProfit,
      fuelIndex: state.fuel.index,
      loadFactor,
      pax: totalPax,
      equity: bsNow.bookEquityUsd,
      debt: bsNow.totalDebtUsd,
    },
  ];

  // 10. AI Competitors & Board Mandates/Objectives
  const rivalStep = stepRivalsWeekly(state, world);
  weekEvents.push(...rivalStep.events);

  const boardStep = stepBoardWeekly(state, report, world);
  weekEvents.push(...boardStep.events);
  report.kpis.cash = player.cash;
  report.events = weekEvents;

  state.lastReport = report;
  state.recentEvents = [...weekEvents, ...state.recentEvents].slice(0, 40);

  // 11. Historical Era completion check (Year 2050 ranked by Market Cap)
  if (state.era === 'historical' && state.endYear && !state.eraCompleted) {
    const curYear = getCurrentGameYear(state);
    if (curYear >= state.endYear) {
      state.eraCompleted = true;
      const ranked = [...state.airlines]
        .filter((a) => !a.liquidated)
        .sort((a, b) => b.valuationUsd - a.valuationUsd);
      const rank = ranked.findIndex((a) => a.isPlayer) + 1;
      const endEvt: SimEvent = {
        id: `evt-era-complete-${state.week}`,
        week: state.week,
        severity: 'important',
        title: `Historical Era Complete (${state.startYear}–${state.endYear})`,
        detail: `${player.name} finished #${rank} of ${ranked.length} airlines with $${player.valuationUsd.toLocaleString('en-US')} market cap.`,
      };
      weekEvents.push(endEvt);
      state.recentEvents = [endEvt, ...state.recentEvents].slice(0, 40);
    }
  }

  return { state, report, events: weekEvents };
}

/** Pure non-mutating projection of the upcoming week's report (for Overview "This week (proj.)"). */
export function computeProjectedReport(state: GameState, world: SimWorldLookup): WeeklyReport {
  return stepWeek(state, [], world).report;
}

/** Converts absolute week index (1-based) to readable calendar string ("Wk 3 · Oct · Y3" or "Wk 3 · Oct · 1972"). */
export function formatGameWeek(week: number, startYear?: number): string {
  const MONTHS = [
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
  const zeroBased = Math.max(0, week - 1);
  const year = Math.floor(zeroBased / 52) + 1;
  const weekInYear = zeroBased % 52;
  const monthIdx = Math.min(11, Math.floor((weekInYear / 52) * 12));
  const weekInMonth = (weekInYear % 4) + 1;
  const yearLabel = startYear ? String(startYear + year - 1) : `Y${year}`;
  return `Wk ${weekInMonth} · ${MONTHS[monthIdx]} · ${yearLabel}`;
}

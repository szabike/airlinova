import { AIRPORTS, DEMAND, FLEET, OPERATIONS } from '@/data/balance';
import type { AircraftType, Airport, HubTier, Metro } from '@/data/types';
import {
  allocateDemandLogit,
  computePairMarket,
  computeRouteMaturity,
  haversineKm,
} from './demand';
import type { PairMarket, RouteOffer } from './demand';
import {
  computeCargoCorridorMultiplier,
  computeFourClassCabinLoads,
} from './deepEcon';
import {
  computeCabinSeatProductScore,
  computeCabinTotalSeats,
  computeCabinYieldMultiplier,
  computeEffectiveRangeKm,
  defaultCabinConfig,
} from './fleet';
import { computeHotAndHighRangeFactor } from './network';
import type {
  Aircraft,
  Airline,
  CabinConfig,
  CabinFareMap,
  CargoClass,
  RoutePreviewInput,
  RoutePreviewResult,
  RouteQualityBreakdown,
  RouteRecommendation,
  RouteStats,
} from './types';

export interface SimWorldLookup {
  airportsByIata: Map<string, Airport>;
  metrosById: Map<string, Metro>;
  aircraftById: Map<string, AircraftType>;
  aircraftList: AircraftType[];
}

export function computeBlockHoursPerRoundTrip(distanceKm: number, acType: AircraftType): number {
  const flightHours = distanceKm / Math.max(250, acType.cruiseKmh);
  const taxiHours = OPERATIONS.taxiMinutesPerSector / 60;
  const turnHours = OPERATIONS.turnaroundMinutesByClass[acType.class] / 60;
  const sectorHours = flightHours + taxiHours + turnHours;
  return Number((sectorHours * 2).toFixed(2));
}

export function computeMaxFrequencyForAircraft(
  distanceKm: number,
  acType: AircraftType,
  alreadyUsedBlockHours = 0,
): number {
  const bhPerRt = computeBlockHoursPerRoundTrip(distanceKm, acType);
  const remaining = Math.max(0, OPERATIONS.maxBlockHoursPerWeek - alreadyUsedBlockHours);
  return Math.floor(remaining / Math.max(0.5, bhPerRt));
}

export function computeQualityBreakdown(params: {
  aircraftAgeWeeks: number;
  hubTierA: HubTier;
  hubTierB: HubTier;
  freqPerWeek: number;
  otp: number;
  reputation: number;
  cabinConfig?: CabinConfig;
  seatsMax?: number;
}): RouteQualityBreakdown {
  const seatProduct =
    params.cabinConfig && params.seatsMax
      ? computeCabinSeatProductScore(params.cabinConfig, params.seatsMax)
      : 22;
  const ageYears = params.aircraftAgeWeeks / 52;
  const fleetAge = Math.max(0, Math.round(20 * (1 - ageYears / 13)));
  const hubBonus = Math.max(
    AIRPORTS.hubTiers[params.hubTierA].qualityBonus,
    AIRPORTS.hubTiers[params.hubTierB].qualityBonus,
  );
  const frequency = Math.min(18, Math.round(Math.log2(1 + params.freqPerWeek) * 4.5));
  const otpAndReputation = Math.round(params.otp * 0.14 + params.reputation * 0.16);
  const total = Math.max(
    10,
    Math.min(100, seatProduct + fleetAge + hubBonus + frequency + otpAndReputation),
  );
  return { total, seatProduct, fleetAge, hubBonus, frequency, otpAndReputation };
}

export function getUsedSlotsAtAirport(
  airline: Airline,
  iata: string,
  excludeRouteId?: string,
): number {
  let slots = 0;
  for (const r of airline.routes) {
    if (excludeRouteId && r.id === excludeRouteId) continue;
    if (r.a === iata || r.b === iata) {
      slots += r.freqPerWeek; // 1 departure slot per round trip at each end
    }
  }
  return slots;
}

export function getAircraftBlockHoursUsed(
  airline: Airline,
  aircraftId: string,
  excludeRouteId?: string,
): number {
  let bh = 0;
  for (const r of airline.routes) {
    if (excludeRouteId && r.id === excludeRouteId) continue;
    const assigned = [r.aircraftId, ...(r.additionalAircraftIds ?? [])];
    if (assigned.includes(aircraftId)) {
      bh += r.stats.blockHoursPerWeek / assigned.length;
    }
  }
  return bh;
}

export function computeRouteOpeningCost(distanceKm: number): number {
  return Math.round(DEMAND.routeOpeningBaseUsd + distanceKm * DEMAND.routeOpeningPerKmUsd);
}

/**
 * Pure route economics evaluator used both for live Route Planner previews (<16ms)
 * and weekly simulation ticks.
 */
export function evaluateRouteEconomics(params: {
  a: Airport;
  b: Airport;
  acType: AircraftType;
  seatsPerFlight: number;
  leaseWeekUsd: number;
  aircraftAgeWeeks: number;
  freqPerWeek: number;
  fareUsd: number;
  fuelPricePerLiterUsd: number;
  market: PairMarket;
  capturedDemand: number;
  maturityMultiplier: number;
  quality: RouteQualityBreakdown;
  /** Fraction of aircraft weekly fixed cost allocated to this route (0..1). */
  aircraftAllocationFraction?: number;
  cabinConfig?: CabinConfig;
  cabinFares?: CabinFareMap;
  cargoClass?: CargoClass;
  selfHandledBonusFactor?: number;
  baggageFeeUsd?: number;
}): RouteStats {
  const {
    a,
    b,
    acType,
    seatsPerFlight,
    leaseWeekUsd,
    freqPerWeek,
    fareUsd,
    fuelPricePerLiterUsd,
    market,
    capturedDemand,
    maturityMultiplier,
    quality,
  } = params;

  const isFreighter = acType.class === 'freighter' || acType.seatsMax === 0;
  const cfg = params.cabinConfig ?? defaultCabinConfig(seatsPerFlight);
  const effectiveSeats = isFreighter ? 0 : computeCabinTotalSeats(cfg);
  const yieldMult = isFreighter ? 1 : computeCabinYieldMultiplier(cfg);
  const flightsPerWeek = freqPerWeek * 2;
  const seatsPerWeek = flightsPerWeek * effectiveSeats;

  // Freighter main-deck cargo vs Passenger + belly cargo
  const cargoCapacityTonsWeek = flightsPerWeek * (acType.cargoKg / 1000);
  const cargoClassMult =
    params.cargoClass === 'coldchain' ? 1.42 : params.cargoClass === 'express' ? 1.28 : 1.0;
  const cargoDemandTonsWeek =
    market.totalDemandWeek * 0.055 * (1 + market.businessShare) * maturityMultiplier;
  const carriedTons = isFreighter
    ? Math.min(
        cargoCapacityTonsWeek,
        cargoDemandTonsWeek * (market.refFareUsd / Math.max(40, fareUsd)) ** 0.7,
      )
    : 0;

  // Spill with 15% recapture if demand slightly exceeds capacity
  const rawPax = isFreighter ? 0 : Math.min(seatsPerWeek, capturedDemand);
  const spill = isFreighter ? 0 : Math.max(0, capturedDemand - seatsPerWeek);
  const basePax = isFreighter
    ? 0
    : Math.min(seatsPerWeek, Math.round(rawPax + spill * DEMAND.spillRecaptureRate));

  const fourClass = isFreighter
    ? null
    : computeFourClassCabinLoads({
        cabinConfig: cfg,
        flightsPerWeek,
        baseCapturedPax: basePax,
        baseFareUsd: fareUsd,
        businessShare: market.businessShare,
        cabinFares: params.cabinFares,
      });

  const pax = isFreighter ? 0 : params.cabinFares && fourClass ? fourClass.totalPax : basePax;
  const loadFactor = isFreighter
    ? cargoCapacityTonsWeek > 0
      ? Math.min(1, carriedTons / cargoCapacityTonsWeek)
      : 0
    : seatsPerWeek > 0
      ? pax / seatsPerWeek
      : 0;

  const ticketRevenue = isFreighter
    ? 0
    : params.cabinFares && fourClass
      ? fourClass.totalTicketRevenue
      : Math.round(pax * fareUsd * yieldMult);
  const cargoCorridorMult = isFreighter ? computeCargoCorridorMultiplier(a.iata, b.iata) : 1;
  const cargoRevenue = isFreighter
    ? Math.round(
        carriedTons *
          market.distanceKm *
          0.38 *
          cargoClassMult *
          cargoCorridorMult *
          (fareUsd / Math.max(40, market.refFareUsd)),
      )
    : Math.round(
        flightsPerWeek * (acType.cargoKg / 1000) * market.distanceKm * OPERATIONS.bellyCargoUsdPerTonKm,
      );
  const ancillaryRevenue =
    !isFreighter && (params.baggageFeeUsd ?? 0) > 0
      ? Math.round(pax * (params.baggageFeeUsd ?? 0) * 0.42)
      : 0;
  const revenue = ticketRevenue + cargoRevenue + ancillaryRevenue;

  // Variable costs
  const fuel = Math.round(
    flightsPerWeek *
      (acType.burnLPer100Km * OPERATIONS.fuelBurnBlockFactor) *
      (market.distanceKm / 100) *
      fuelPricePerLiterUsd,
  );

  const landing = Math.round(
    freqPerWeek * (a.fees.landingBaseUsd[acType.class] + b.fees.landingBaseUsd[acType.class]),
  );

  const handlingScale = params.selfHandledBonusFactor ?? 1.0;
  const paxVariable = isFreighter
    ? Math.round(carriedTons * 42 * handlingScale)
    : Math.round(pax * OPERATIONS.paxVariableCostUsd * handlingScale);
  const booking = isFreighter ? 0 : Math.round(ticketRevenue * OPERATIONS.bookingDistributionPct);

  const bhPerRt = computeBlockHoursPerRoundTrip(market.distanceKm, acType);
  const blockHoursPerWeek = Number((bhPerRt * freqPerWeek).toFixed(2));
  const sectorBlockHours = bhPerRt / 2;
  const crewHotels =
    sectorBlockHours > OPERATIONS.hotelThresholdBlockHours
      ? Math.round(flightsPerWeek * OPERATIONS.crewHotelPerSectorUsd)
      : 0;

  const variableCosts = fuel + landing + paxVariable + booking + crewHotels;

  // Allocated fixed costs (by default full aircraft if single-route, or proportional to BH share)
  const alloc = params.aircraftAllocationFraction ?? 1.0;
  const lease = Math.round(leaseWeekUsd * alloc);
  const ageMaintFactor = 1 + Math.max(0, params.aircraftAgeWeeks / 52) * 0.035;
  const maintenance = Math.round(acType.maintBaseWeekUsd * ageMaintFactor * alloc);
  const crewFixedAndInsurance = Math.round(
    OPERATIONS.crewAndInsuranceFixedWeekUsd[acType.class] * alloc,
  );
  const allocatedFixedCosts = lease + maintenance + crewFixedAndInsurance;

  const contribution = revenue - variableCosts;
  const fullyLoadedProfit = contribution - allocatedFixedCosts;

  // Break-even load factor (variable + fixed costs covered by ticket fare minus per-pax variable & booking)
  const netFarePerPax = Math.max(
    1,
    fareUsd * (1 - OPERATIONS.bookingDistributionPct) - OPERATIONS.paxVariableCostUsd,
  );
  const fixedPlusFlightCosts =
    fuel + landing + crewHotels + allocatedFixedCosts - (isFreighter ? 0 : cargoRevenue);
  const breakEvenPax = Math.max(0, fixedPlusFlightCosts / netFarePerPax);
  const breakEvenLoadFactor = isFreighter
    ? cargoCapacityTonsWeek > 0 && revenue > 0
      ? Math.min(
          1.5,
          Number(
            (
              (variableCosts + allocatedFixedCosts) /
              Math.max(1, revenue / Math.max(0.05, loadFactor))
            ).toFixed(3),
          ),
        )
      : 1
    : seatsPerWeek > 0
      ? Math.min(1.5, breakEvenPax / seatsPerWeek)
      : 1;

  const pkm = pax * market.distanceKm;
  const yieldCentsPerPkm = pkm > 0 ? Number(((ticketRevenue * 100) / pkm).toFixed(2)) : 0;

  return {
    distanceKm: market.distanceKm,
    flightsPerWeek,
    seatsPerWeek,
    demandTotal: market.totalDemandWeek,
    capturedDemand,
    pax,
    cabinLoads: fourClass?.breakdown,
    loadFactor,
    refFareUsd: market.refFareUsd,
    fareUsd,
    yieldCentsPerPkm,
    ticketRevenue,
    cargoRevenue,
    ancillaryRevenue: ancillaryRevenue > 0 ? ancillaryRevenue : undefined,
    revenue,
    variableCosts,
    allocatedFixedCosts,
    contribution,
    fullyLoadedProfit,
    breakEvenLoadFactor,
    blockHoursPerWeek,
    maturityMultiplier,
    costs: {
      fuel,
      landing,
      paxVariable,
      booking,
      crewHotels,
      lease,
      maintenance,
      crewFixedAndInsurance,
    },
    quality,
  };
}

/**
 * Preview a candidate route for the Route Planner inspector (<16ms synchronous).
 */
export function previewRoutePlan(
  airline: Airline,
  fuelPricePerLiterUsd: number,
  week: number,
  econDemandMultiplier: number,
  world: SimWorldLookup,
  input: RoutePreviewInput,
): RoutePreviewResult {
  const a = world.airportsByIata.get(input.a);
  const b = world.airportsByIata.get(input.b);
  const acType = world.aircraftById.get(input.aircraftTypeId);
  if (!a || !b || !acType) {
    throw new Error('Invalid origin, destination, or aircraft type');
  }

  const metroA = world.metrosById.get(a.metroId);
  const metroB = world.metrosById.get(b.metroId);
  if (!metroA || !metroB) {
    throw new Error('Missing metro pool for airport');
  }

  const via =
    input.viaAirportId && input.viaAirportId !== a.iata && input.viaAirportId !== b.iata
      ? world.airportsByIata.get(input.viaAirportId)
      : undefined;

  const baseMarket = computePairMarket(a, b, metroA, metroB, week, econDemandMultiplier);
  let longestLegKm = baseMarket.distanceKm;
  const market = via
    ? (() => {
        const leg1 = Math.round(haversineKm(a.lat, a.lon, via.lat, via.lon));
        const leg2 = Math.round(haversineKm(via.lat, via.lon, b.lat, b.lon));
        longestLegKm = Math.max(leg1, leg2);
        return {
          ...baseMarket,
          distanceKm: leg1 + leg2,
          // Fifth-freedom / tag-on stopover captures intermediate traffic (+14% net demand)
          totalDemandWeek: Math.round(baseMarket.totalDemandWeek * 1.14),
        };
      })()
    : baseMarket;
  const fareUsd = Math.round(input.fareUsd ?? market.refFareUsd);
  const fleetAc: Aircraft | undefined = input.aircraftId
    ? airline.fleet.find((f) => f.id === input.aircraftId)
    : undefined;

  const existingBh = fleetAc ? getAircraftBlockHoursUsed(airline, fleetAc.id) : 0;
  const bhNeeded = computeBlockHoursPerRoundTrip(market.distanceKm, acType) * input.freqPerWeek;
  const slotsCapA = (airline.gates[a.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek;
  const slotsCapB = (airline.gates[b.iata] ?? 0) * AIRPORTS.slotsPerGatePerWeek;
  const slotsUsedA = getUsedSlotsAtAirport(airline, a.iata);
  const slotsUsedB = getUsedSlotsAtAirport(airline, b.iata);

  const needsDestGate = (airline.gates[b.iata] ?? 0) === 0;
  const effectiveSlotsAvailA = Math.max(0, slotsCapA - slotsUsedA);
  const effectiveSlotsAvailB = needsDestGate
    ? AIRPORTS.slotsPerGatePerWeek
    : Math.max(0, slotsCapB - slotsUsedB);

  let feasible = true;
  let infeasibleReason: string | undefined;

  const hotHighFactor = Math.min(
    computeHotAndHighRangeFactor(a),
    computeHotAndHighRangeFactor(b),
  );
  const effectiveRangeKm = Math.round(
    computeEffectiveRangeKm(acType, fleetAc?.cabinConfig) * hotHighFactor,
  );

  if (a.iata === b.iata) {
    feasible = false;
    infeasibleReason = 'Origin and destination must be different airports.';
  } else if (longestLegKm > effectiveRangeKm) {
    feasible = false;
    infeasibleReason = via
      ? `Longest leg via ${via.iata} (${longestLegKm.toLocaleString()} km) exceeds ${acType.model} range (${effectiveRangeKm.toLocaleString()} km).`
      : `Distance (${market.distanceKm.toLocaleString()} km) exceeds ${acType.model} range (${effectiveRangeKm.toLocaleString()} km).`;
  } else if (
    a.runwayM < acType.runwayNeedM ||
    b.runwayM < acType.runwayNeedM ||
    (via && via.runwayM < acType.runwayNeedM)
  ) {
    feasible = false;
    infeasibleReason = `Runway too short for ${acType.model} (requires ${acType.runwayNeedM.toLocaleString()} m).`;
  } else if (existingBh + bhNeeded > OPERATIONS.maxBlockHoursPerWeek) {
    feasible = false;
    infeasibleReason = `Exceeds ${OPERATIONS.maxBlockHoursPerWeek} block-hours/week aircraft cap.`;
  } else if (input.freqPerWeek > effectiveSlotsAvailA) {
    feasible = false;
    infeasibleReason = `Not enough departure slots at ${a.iata} (${effectiveSlotsAvailA} free).`;
  } else if (input.freqPerWeek > effectiveSlotsAvailB) {
    feasible = false;
    infeasibleReason = `Not enough departure slots at ${b.iata} (${effectiveSlotsAvailB} free).`;
  }

  const maturityMultiplier = input.assumeMature ? 1.0 : computeRouteMaturity(1);
  const quality = computeQualityBreakdown({
    aircraftAgeWeeks: fleetAc?.ageWeeks ?? 0,
    hubTierA: airline.hubs[a.iata] ?? 'none',
    hubTierB: airline.hubs[b.iata] ?? 'none',
    freqPerWeek: input.freqPerWeek,
    otp: airline.otp,
    reputation: airline.reputation,
  });

  const buildOffers = (candidateFare: number): RouteOffer[] => [
    {
      id: 'candidate',
      fareUsd: candidateFare,
      freqPerWeek: input.freqPerWeek,
      quality: quality.total,
      maturityMultiplier,
    },
    ...(input.extraCompetitors ?? []).map((c, idx) => ({
      id: `rival-${idx}`,
      fareUsd: c.fareUsd,
      freqPerWeek: c.freqPerWeek,
      quality: c.quality,
      maturityMultiplier: 1.0,
    })),
  ];

  const evalAtFare = (candidateFare: number): RouteStats => {
    const shares = allocateDemandLogit(market, buildOffers(candidateFare));
    const totalBh = Math.max(bhNeeded, existingBh + bhNeeded);
    const allocFrac = totalBh > 0 ? bhNeeded / totalBh : 1;
    return evaluateRouteEconomics({
      a,
      b,
      acType,
      seatsPerFlight: fleetAc?.seatsEconomy ?? acType.seatsMax,
      leaseWeekUsd: fleetAc?.leaseWeekUsd ?? acType.leaseWeekUsd,
      aircraftAgeWeeks: fleetAc?.ageWeeks ?? 0,
      freqPerWeek: input.freqPerWeek,
      fareUsd: candidateFare,
      fuelPricePerLiterUsd,
      market,
      capturedDemand: shares.candidate ?? 0,
      maturityMultiplier,
      quality,
      cabinConfig: fleetAc?.cabinConfig,
      cargoClass: input.cargoClass,
      aircraftAllocationFraction: existingBh > 0 ? allocFrac : 1.0,
    });
  };

  const stats = evalAtFare(fareUsd);

  // Elasticity curve preview across 0.6×..2.4× reference fare
  const ratios = [0.6, 0.8, 1.0, 1.2, 1.5, 1.8, 2.2, 2.6];
  const elasticityCurve = ratios.map((fareRatio) => {
    const f = Math.round(market.refFareUsd * fareRatio);
    const s = evalAtFare(f);
    return { fareRatio, fareUsd: f, pax: s.pax, profit: s.fullyLoadedProfit };
  });

  const openingCostUsd = computeRouteOpeningCost(market.distanceKm);
  const destGateCostUsd = needsDestGate ? b.fees.gateRentWeekUsd * 4 : 0; // 4-week gate setup deposit
  const leaseDepositUsd = fleetAc ? 0 : acType.leaseWeekUsd * FLEET.leaseDepositWeeks;

  return {
    distanceKm: market.distanceKm,
    refFareUsd: market.refFareUsd,
    marketDemandWeek: market.totalDemandWeek,
    leisureShare: market.leisureShare,
    businessShare: market.businessShare,
    drivingLeakagePct: Math.round(market.drivingLeakage * 100),
    openingCostUsd,
    needsDestGate,
    destGateCostUsd,
    leaseDepositUsd,
    slotsAvailableA: effectiveSlotsAvailA,
    slotsAvailableB: effectiveSlotsAvailB,
    blockHoursUsedOnAircraft: Number(existingBh.toFixed(1)),
    feasible,
    infeasibleReason,
    stats,
    elasticityCurve,
  };
}

/**
 * Ranks idle fleet + popular leaseable aircraft types by mature weekly profit
 * for a given airport pair (Route Planner top 3 cards).
 */
export function recommendAircraftForPair(
  airline: Airline,
  fuelPricePerLiterUsd: number,
  week: number,
  econDemandMultiplier: number,
  world: SimWorldLookup,
  aIata: string,
  bIata: string,
): RouteRecommendation[] {
  const a = world.airportsByIata.get(aIata);
  const b = world.airportsByIata.get(bIata);
  if (!a || !b) return [];

  const recs: RouteRecommendation[] = [];

  // 1. Evaluate player's existing aircraft with spare block hours (including dedicated freighters)
  for (const ac of airline.fleet) {
    if (ac.status === 'delivery' || ac.status === 'maintenance' || ac.fullyScheduled) continue;
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) continue;
    const effectiveRangeKm = computeEffectiveRangeKm(acType, ac.cabinConfig);
    const usedBh = getAircraftBlockHoursUsed(airline, ac.id);
    const freeBh = Number(Math.max(0, OPERATIONS.maxBlockHoursPerWeek - usedBh).toFixed(1));
    const previewBase = previewRoutePlan(
      airline,
      fuelPricePerLiterUsd,
      week,
      econDemandMultiplier,
      world,
      {
        a: aIata,
        b: bIata,
        aircraftTypeId: acType.id,
        aircraftId: ac.id,
        freqPerWeek: 1,
        assumeMature: true,
      },
    );
    const bhPerRt = Number(
      computeBlockHoursPerRoundTrip(previewBase.distanceKm, acType).toFixed(1),
    );
    const maxFreqByBh = computeMaxFrequencyForAircraft(previewBase.distanceKm, acType, usedBh);
    const exactMaxFreq = Math.min(
      previewBase.slotsAvailableA,
      previewBase.slotsAvailableB,
      maxFreqByBh,
    );
    const hasEnoughBh = maxFreqByBh >= 1;
    const idealFreq = Math.max(
      1,
      Math.min(
        Math.max(1, exactMaxFreq),
        Math.max(4, Math.round(previewBase.marketDemandWeek / (ac.seatsEconomy * 2 * 0.8))),
      ),
    );
    const evalRes = previewRoutePlan(
      airline,
      fuelPricePerLiterUsd,
      week,
      econDemandMultiplier,
      world,
      {
        a: aIata,
        b: bIata,
        aircraftTypeId: acType.id,
        aircraftId: ac.id,
        freqPerWeek: idealFreq,
        assumeMature: true,
      },
    );
    recs.push({
      aircraftTypeId: acType.id,
      aircraftId: ac.id,
      modelName: `${acType.model} (${ac.reg})`,
      aircraftClass: acType.class,
      isOwnedOrInFleet: true,
      seats: ac.seatsEconomy,
      rangeKm: effectiveRangeKm,
      freeBlockHours: freeBh,
      blockHoursPerRt: bhPerRt,
      maxFreqAvailable: maxFreqByBh,
      recommendedFreq: idealFreq,
      projectedProfitWeek: evalRes.stats.fullyLoadedProfit,
      projectedLoadFactor: evalRes.stats.loadFactor,
      breakEvenLoadFactor: evalRes.stats.breakEvenLoadFactor,
      leaseDepositUsd: 0,
      feasible: evalRes.feasible && hasEnoughBh,
      infeasibleReason: !hasEnoughBh
        ? `Only ${freeBh}h free (needs ${bhPerRt}h per round trip).`
        : evalRes.infeasibleReason,
    });
  }

  // 2. Evaluate curated modern lease candidates across passenger & freighter classes
  const candidateIds = [
    'dh8-q400',
    'erj-170',
    'e195-e2',
    'a220-300',
    'b737-800',
    'a320neo',
    'a321xlr',
    'b787-9',
    'a350-900',
    'b767-300f',
    'b777f',
  ];
  for (const typeId of candidateIds) {
    const acType = world.aircraftById.get(typeId);
    if (!acType) continue;
    const probe = previewRoutePlan(
      airline,
      fuelPricePerLiterUsd,
      week,
      econDemandMultiplier,
      world,
      { a: aIata, b: bIata, aircraftTypeId: typeId, freqPerWeek: 7, assumeMature: true },
    );
    const maxFreq = Math.min(
      probe.slotsAvailableA,
      probe.slotsAvailableB,
      computeMaxFrequencyForAircraft(probe.distanceKm, acType, 0),
    );
    const idealFreq = Math.max(
      1,
      Math.min(
        Math.max(1, maxFreq),
        Math.max(4, Math.round(probe.marketDemandWeek / (acType.seatsMax * 2 * 0.8))),
      ),
    );
    const evalRes = previewRoutePlan(
      airline,
      fuelPricePerLiterUsd,
      week,
      econDemandMultiplier,
      world,
      { a: aIata, b: bIata, aircraftTypeId: typeId, freqPerWeek: idealFreq, assumeMature: true },
    );
    const bhPerRt = Number(computeBlockHoursPerRoundTrip(probe.distanceKm, acType).toFixed(1));
    const maxFreqByBh = computeMaxFrequencyForAircraft(probe.distanceKm, acType, 0);
    recs.push({
      aircraftTypeId: acType.id,
      modelName: `${acType.manufacturer} ${acType.model}`,
      aircraftClass: acType.class,
      isOwnedOrInFleet: false,
      seats: acType.seatsMax,
      rangeKm: acType.rangeKm,
      freeBlockHours: OPERATIONS.maxBlockHoursPerWeek,
      blockHoursPerRt: bhPerRt,
      maxFreqAvailable: maxFreqByBh,
      recommendedFreq: idealFreq,
      projectedProfitWeek: evalRes.stats.fullyLoadedProfit,
      projectedLoadFactor: evalRes.stats.loadFactor,
      breakEvenLoadFactor: evalRes.stats.breakEvenLoadFactor,
      leaseDepositUsd: acType.leaseWeekUsd * FLEET.leaseDepositWeeks,
      feasible: evalRes.feasible,
      infeasibleReason: evalRes.infeasibleReason,
    });
  }

  return recs.sort((x, y) => {
    if (x.isOwnedOrInFleet !== y.isOwnedOrInFleet) return x.isOwnedOrInFleet ? -1 : 1;
    if (x.feasible !== y.feasible) return x.feasible ? -1 : 1;
    if (x.isOwnedOrInFleet && y.isOwnedOrInFleet && x.freeBlockHours !== y.freeBlockHours) {
      return y.freeBlockHours - x.freeBlockHours;
    }
    return y.projectedProfitWeek - x.projectedProfitWeek;
  });
}

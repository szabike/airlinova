import { AIRPORTS, FLEET, OPERATIONS } from '@/data/balance';
import type { AircraftType, HubTier } from '@/data/types';
import type { SimWorldLookup } from './economics';
import { nextFloat } from './rng';
import type {
  Aircraft,
  Airline,
  CabinConfig,
  EconomyState,
  OtpBreakdown,
  UsedAircraftListing,
} from './types';

export function defaultCabinConfig(seatsMax: number): CabinConfig {
  return { economy: seatsMax, premium: 0, business: 0, first: 0 };
}

export function computeCabinFloorUsed(cfg: CabinConfig): number {
  const w = FLEET.cabinSpaceWeight;
  return Number(
    (
      cfg.economy * w.economy +
      cfg.premium * w.premium +
      cfg.business * w.business +
      cfg.first * w.first
    ).toFixed(2),
  );
}

export function computeCabinTotalSeats(cfg: CabinConfig): number {
  return cfg.economy + cfg.premium + cfg.business + cfg.first;
}

/**
 * Blended yield multiplier across economy/premium/business/first seats relative to base economy fare.
 */
export function computeCabinYieldMultiplier(cfg: CabinConfig): number {
  const total = computeCabinTotalSeats(cfg);
  if (total <= 0) return 1;
  const m = FLEET.cabinFareMultiplier;
  const weighted =
    cfg.economy * m.economy +
    cfg.premium * m.premium +
    cfg.business * m.business +
    cfg.first * m.first;
  return Number((weighted / total).toFixed(3));
}

/**
 * Seat product quality (0–32 pts): rewards premium cabins + unused spaciousness.
 */
export function computeCabinSeatProductScore(cfg: CabinConfig, seatsMax: number): number {
  const total = computeCabinTotalSeats(cfg);
  if (total <= 0 || seatsMax <= 0) return 22;
  const premiumShare = (cfg.premium * 0.6 + cfg.business * 1.4 + cfg.first * 2.2) / total;
  const floorUsed = computeCabinFloorUsed(cfg);
  const spaciousBonus = Math.max(0, Math.min(4, ((seatsMax - floorUsed) / seatsMax) * 20));
  return Math.min(32, Math.round(22 + premiumShare * 18 + spaciousBonus));
}

/**
 * Dynamic payload-to-range scaling:
 * Lighter, premium-heavy cabins carry less passenger/baggage weight and unlock up to +12% extra range.
 * Max-density all-economy cabins trim up to -4% range.
 */
export function computeEffectiveRangeDeltaPct(acType: AircraftType, cfg?: CabinConfig): number {
  if (!cfg || acType.seatsMax <= 0) return 0;
  const totalSeats = computeCabinTotalSeats(cfg);
  const fill = Math.max(0.35, Math.min(1, totalSeats / acType.seatsMax));
  if (fill < 0.85) {
    return Number(Math.min(0.12, (0.85 - fill) * 0.24).toFixed(4));
  }
  if (fill > 0.92) {
    return Number((-Math.min(0.04, (fill - 0.92) * 0.5)).toFixed(4));
  }
  return 0;
}

export function computeEffectiveRangeKm(acType: AircraftType, cfg?: CabinConfig): number {
  const delta = computeEffectiveRangeDeltaPct(acType, cfg);
  return Math.round(acType.rangeKm * (1 + delta));
}

/** One-click cabin presets respecting exact airframe floor-space weights. */
export function buildCabinPreset(
  seatsMax: number,
  preset: 'dense' | 'balanced' | 'premium',
): CabinConfig {
  if (seatsMax <= 0) return { economy: 0, premium: 0, business: 0, first: 0 };
  if (preset === 'dense') {
    return { economy: seatsMax, premium: 0, business: 0, first: 0 };
  }
  const w = FLEET.cabinSpaceWeight;
  if (preset === 'balanced') {
    const business = Math.floor((seatsMax * 0.14) / w.business);
    const premium = Math.floor((seatsMax * 0.14) / w.premium);
    const used = business * w.business + premium * w.premium;
    const economy = Math.max(1, Math.floor((seatsMax - used) / w.economy));
    return { economy, premium, business, first: 0 };
  }
  // premium long-haul: spacious J + F + W, lighter total headcount -> boosts range
  const first = seatsMax >= 240 ? Math.floor((seatsMax * 0.08) / w.first) : 0;
  const business = Math.floor((seatsMax * 0.34) / w.business);
  const premium = Math.floor((seatsMax * 0.2) / w.premium);
  const used = first * w.first + business * w.business + premium * w.premium;
  const economy = Math.max(1, Math.floor((seatsMax - used) / w.economy));
  return { economy, premium, business, first };
}

export function computeBulkDiscount(quantity: number): number {
  let best = 0;
  for (const tier of FLEET.bulkDiscounts) {
    if (quantity >= tier.minUnits) best = tier.discount;
  }
  return best;
}

export function computeBookValue(acType: AircraftType, ageWeeks: number): number {
  const ageYears = Math.max(0, ageWeeks / 52);
  const factor = Math.max(
    FLEET.minBookValueFraction,
    (1 - FLEET.annualDepreciationPct) ** ageYears,
  );
  return Math.round(acType.priceUsd * factor);
}

export function computeLeaseEarlyReturnPenalty(aircraft: Aircraft): number {
  return Math.round(
    aircraft.leaseRemainingWeeks * aircraft.leaseWeekUsd * FLEET.leaseEarlyReturnRemainingFraction,
  );
}

export function computeLeaseBuyoutCost(aircraft: Aircraft, acType: AircraftType): number {
  const book = computeBookValue(acType, aircraft.ageWeeks);
  return Math.max(0, Math.round(book * (1 + FLEET.leaseBuyoutPremium) - aircraft.leaseDepositUsd));
}

export function computeAircraftResaleValue(aircraft: Aircraft, acType: AircraftType): number {
  const book = computeBookValue(acType, aircraft.ageWeeks);
  return Math.round(book * (1 - FLEET.resaleHaircutPct));
}

export function isCCheckDue(aircraft: Aircraft): boolean {
  return (
    aircraft.hoursSinceCCheck >= FLEET.cCheckBlockHours ||
    aircraft.weeksSinceCCheck >= FLEET.cCheckWeeksInterval
  );
}

export function isDCheckDue(aircraft: Aircraft): boolean {
  return (
    aircraft.hoursSinceDCheck >= FLEET.dCheckBlockHours ||
    aircraft.weeksSinceDCheck >= FLEET.dCheckWeeksInterval
  );
}

export function computeFleetFamilyStats(
  airline: Airline,
  world: SimWorldLookup,
): { families: string[]; extraFamilies: number; surchargePct: number } {
  const set = new Set<string>();
  for (const ac of airline.fleet) {
    if (ac.status === 'delivery') continue;
    const t = world.aircraftById.get(ac.typeId);
    if (t) set.add(t.family);
  }
  const families = Array.from(set).sort();
  const extraFamilies = Math.max(0, families.length - 1);
  return {
    families,
    extraFamilies,
    surchargePct: extraFamilies * FLEET.extraFamilyPayrollSurchargePct,
  };
}

export function computeCrewRequirements(
  airline: Airline,
  world: SimWorldLookup,
): { pilots: number; cabin: number; ground: number } {
  let pilots = 0;
  let cabin = 0;
  let ground = 0;
  for (const ac of airline.fleet) {
    if (ac.status === 'delivery' || ac.isWetLease) continue;
    const t = world.aircraftById.get(ac.typeId);
    if (!t) continue;
    const req = FLEET.crewRequiredByClass[t.class];
    pilots += req.pilots;
    cabin += req.cabin;
    ground += req.ground;
  }
  return { pilots, cabin, ground };
}

export function computeOtpBreakdown(airline: Airline, world: SimWorldLookup): OtpBreakdown {
  const base = 88;
  const w = OPERATIONS.otpMoraleWeights;
  const weightedMorale =
    airline.crew.morale.pilots * w.pilots +
    airline.crew.morale.ground * w.ground +
    airline.crew.morale.cabin * w.cabin;
  // Morale 75 = neutral; higher adds up to +6, lower penalizes sharply
  const moraleEffect = Math.round((weightedMorale - 75) * 0.28);

  // Average aircraft utilization across active fleet
  const bhByAc = new Map<string, number>();
  for (const r of airline.routes) {
    bhByAc.set(r.aircraftId, (bhByAc.get(r.aircraftId) ?? 0) + r.stats.blockHoursPerWeek);
  }
  const activeCount = Math.max(1, bhByAc.size);
  let overUtilSum = 0;
  for (const bh of bhByAc.values()) {
    if (bh > 85) overUtilSum += (bh - 85) * 0.45;
  }
  const utilizationPenalty = Math.round(overUtilSum / activeCount);

  // Crew shortfall penalty
  const req = computeCrewRequirements(airline, world);
  const pilotGap = Math.max(0, req.pilots - airline.crew.pilots);
  const cabinGap = Math.max(0, req.cabin - airline.crew.cabin);
  const groundGap = Math.max(0, req.ground - airline.crew.ground);
  const crewShortfallPenalty = Math.min(35, pilotGap * 3 + cabinGap * 1.5 + groundGap * 1);

  // Overdue maintenance checks penalty
  let overdueCount = 0;
  for (const ac of airline.fleet) {
    if (ac.status === 'active' && (isCCheckDue(ac) || isDCheckDue(ac))) {
      overdueCount += 1;
    }
  }
  const maintenancePenalty = Math.min(24, overdueCount * 6);

  // Self-handled station bonus (if home hub or >=1 station self-handled)
  const selfHandledCount = Object.values(airline.selfHandledStations).filter(Boolean).length;
  const selfHandledBonus = selfHandledCount > 0 ? FLEET.selfHandledOtpBonus : 0;

  const raw =
    base +
    moraleEffect -
    utilizationPenalty -
    crewShortfallPenalty -
    maintenancePenalty +
    selfHandledBonus;
  const total = Math.max(OPERATIONS.otpFloor, Math.min(99, Math.round(raw)));

  return {
    total,
    base,
    moraleEffect,
    utilizationPenalty,
    crewShortfallPenalty,
    maintenancePenalty,
    selfHandledBonus,
  };
}

const HUB_TIER_ORDER: readonly HubTier[] = ['none', 'focus', 'hub', 'major_hub', 'gateway'];

export interface HubUpgradeStatus {
  currentTier: HubTier;
  nextTier: HubTier | null;
  gatesHave: number;
  gatesNeed: number;
  routesHave: number;
  routesNeed: number;
  intlHave: number;
  intlNeed: number;
  upgradeCostUsd: number;
  nextQualityBonus: number;
  eligible: boolean;
}

export function computeHubUpgradeEligibility(
  airline: Airline,
  iata: string,
  world: SimWorldLookup,
): HubUpgradeStatus {
  const currentTier: HubTier = airline.hubs[iata] ?? 'none';
  const idx = HUB_TIER_ORDER.indexOf(currentTier);
  const nextTier =
    idx >= 0 && idx < HUB_TIER_ORDER.length - 1 ? (HUB_TIER_ORDER[idx + 1] ?? null) : null;

  const gatesHave = airline.gates[iata] ?? 0;
  const ap = world.airportsByIata.get(iata);
  const connectedRoutes = airline.routes.filter((r) => r.a === iata || r.b === iata);
  const routesHave = connectedRoutes.length;
  const intlDestinations = new Set<string>();
  for (const r of connectedRoutes) {
    const otherIata = r.a === iata ? r.b : r.a;
    const otherAp = world.airportsByIata.get(otherIata);
    if (ap && otherAp && otherAp.countryId !== ap.countryId) {
      intlDestinations.add(otherIata);
    }
  }
  const intlHave = intlDestinations.size;

  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      gatesHave,
      gatesNeed: gatesHave,
      routesHave,
      routesNeed: routesHave,
      intlHave,
      intlNeed: intlHave,
      upgradeCostUsd: 0,
      nextQualityBonus: AIRPORTS.hubTiers[currentTier].qualityBonus,
      eligible: false,
    };
  }

  const req = AIRPORTS.hubTiers[nextTier];
  const eligible =
    gatesHave >= req.minGates && routesHave >= req.minRoutes && intlHave >= req.minIntl;

  return {
    currentTier,
    nextTier,
    gatesHave,
    gatesNeed: req.minGates,
    routesHave,
    routesNeed: req.minRoutes,
    intlHave,
    intlNeed: req.minIntl,
    upgradeCostUsd: req.upgradeCostUsd,
    nextQualityBonus: req.qualityBonus,
    eligible,
  };
}

/**
 * Generates a deterministic pool of 16 second-hand aircraft listings (passenger + freighters).
 */
export function generateUsedMarket(
  week: number,
  rngState: number,
  economy: EconomyState,
  world: SimWorldLookup,
): { listings: UsedAircraftListing[]; rngState: number } {
  const passengerTypes = world.aircraftList.filter(
    (t) => t.seatsMax > 0 && t.intro <= 2026 && (!t.retire || t.retire >= 2005),
  );
  const freighterTypes = world.aircraftList.filter(
    (t) => t.class === 'freighter' && t.intro <= 2026 && (!t.retire || t.retire >= 2005),
  );
  let state = rngState;
  const listings: UsedAircraftListing[] = [];

  for (let i = 0; i < 16; i++) {
    const dType = nextFloat(state);
    state = dType.nextState;
    const dAge = nextFloat(state);
    state = dAge.nextState;

    // Guarantee at least 3 used freighters per market refresh when freighters exist
    const pool = i >= 13 && freighterTypes.length > 0 ? freighterTypes : passengerTypes;
    const acType = pool[Math.floor(dType.value * pool.length)];
    if (!acType) continue;

    const ageYears = Math.round(3 + dAge.value * 11); // 3..14 years old
    const ageWeeks = ageYears * 52;
    const book = computeBookValue(acType, ageWeeks);
    // Second-hand market discounts 8-15% below book depending on age
    const priceUsd = Math.round(book * (0.92 - (ageYears / 14) * 0.08));
    const leaseWeekUsd = Math.round(
      acType.leaseWeekUsd * (priceUsd / acType.priceUsd) * 1.12 * economy.leaseRateMultiplier,
    );

    listings.push({
      id: `used-${week}-${i + 1}`,
      typeId: acType.id,
      ageYears,
      blockHours: Math.round(ageYears * 3_150),
      priceUsd,
      leaseWeekUsd,
      conditionPct: Math.max(58, Math.round(98 - ageYears * 2.4)),
    });
  }

  return { listings, rngState: state };
}

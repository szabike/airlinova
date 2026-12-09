import { COMPETITION, FLEET, OPERATIONS, TIME } from '@/data/balance';
import type { Airport, RivalPersonality } from '@/data/types';
import { computePairMarket, haversineKm } from './demand';
import {
  computeBlockHoursPerRoundTrip,
  computeQualityBreakdown,
  evaluateRouteEconomics,
} from './economics';
import type { SimWorldLookup } from './economics';
import { computeBookValue, defaultCabinConfig } from './fleet';
import { nextFloat } from './rng';
import type {
  Aircraft,
  Airline,
  Alliance,
  BusinessModelTag,
  GameState,
  LiquidationOffer,
  RivalDecisionLog,
  Route,
  SimEvent,
} from './types';

interface RivalTemplate {
  name: string;
  homeIata: string;
  livery: string;
  personality: RivalPersonality;
  model: BusinessModelTag;
}

/** 60 purely fictional global airlines (zero real airline trademarks). */
const FICTIONAL_RIVALS: readonly RivalTemplate[] = [
  {
    name: 'Aurelia Air',
    homeIata: 'LHR',
    livery: '#6E5CE6',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'NorthJet',
    homeIata: 'FRA',
    livery: '#E5484D',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Solis Airways',
    homeIata: 'MAD',
    livery: '#F59E0B',
    personality: 'expansionist',
    model: 'legacy',
  },
  {
    name: 'Pacifica Wings',
    homeIata: 'HND',
    livery: '#0EA5E9',
    personality: 'balanced',
    model: 'premium',
  },
  { name: 'Nordstar', homeIata: 'CPH', livery: '#14B8A6', personality: 'niche', model: 'legacy' },
  {
    name: 'Veloce Italia',
    homeIata: 'FCO',
    livery: '#10B981',
    personality: 'copycat',
    model: 'legacy',
  },
  {
    name: 'Lumina Air',
    homeIata: 'CDG',
    livery: '#8B5CF6',
    personality: 'fortress',
    model: 'premium',
  },
  {
    name: 'Helvetia Sky',
    homeIata: 'ZRH',
    livery: '#EF4444',
    personality: 'niche',
    model: 'premium',
  },
  {
    name: 'BlueRidge Air',
    homeIata: 'JFK',
    livery: '#2563EB',
    personality: 'expansionist',
    model: 'legacy',
  },
  {
    name: 'SunCoast Jet',
    homeIata: 'LAX',
    livery: '#F97316',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Heartland Air',
    homeIata: 'ORD',
    livery: '#3B82F6',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'MapleLink',
    homeIata: 'YYZ',
    livery: '#DC2626',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Sands International',
    homeIata: 'DXB',
    livery: '#D97706',
    personality: 'expansionist',
    model: 'premium',
  },
  {
    name: 'Crescent Sky',
    homeIata: 'IST',
    livery: '#E11D48',
    personality: 'aggressive',
    model: 'legacy',
  },
  {
    name: 'Orient Pearl',
    homeIata: 'SIN',
    livery: '#059669',
    personality: 'fortress',
    model: 'premium',
  },
  {
    name: 'Jade Dragon Air',
    homeIata: 'HKG',
    livery: '#0D9488',
    personality: 'balanced',
    model: 'premium',
  },
  {
    name: 'Han River Air',
    homeIata: 'ICN',
    livery: '#0284C7',
    personality: 'expansionist',
    model: 'legacy',
  },
  {
    name: 'Southern Cross',
    homeIata: 'SYD',
    livery: '#1D4ED8',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'Andes Express',
    homeIata: 'GRU',
    livery: '#16A34A',
    personality: 'balanced',
    model: 'budget',
  },
  {
    name: 'Azteca Fly',
    homeIata: 'MEX',
    livery: '#EA580C',
    personality: 'copycat',
    model: 'budget',
  },
  {
    name: 'Lowlands Air',
    homeIata: 'AMS',
    livery: '#0891B2',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'Baltic Breeze',
    homeIata: 'ARN',
    livery: '#4F46E5',
    personality: 'niche',
    model: 'budget',
  },
  {
    name: 'Danube Wings',
    homeIata: 'PRG',
    livery: '#7C3AED',
    personality: 'copycat',
    model: 'budget',
  },
  {
    name: 'Vistula Air',
    homeIata: 'WAW',
    livery: '#BE123C',
    personality: 'balanced',
    model: 'legacy',
  },
  { name: 'Aegean Sun', homeIata: 'ATH', livery: '#0369A1', personality: 'niche', model: 'budget' },
  {
    name: 'Atlas Royal',
    homeIata: 'CMN',
    livery: '#B45309',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Savanna Airways',
    homeIata: 'JNB',
    livery: '#15803D',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'Monsoon Jet',
    homeIata: 'DEL',
    livery: '#C2410C',
    personality: 'expansionist',
    model: 'budget',
  },
  {
    name: 'Deccan Sky',
    homeIata: 'BOM',
    livery: '#9333EA',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Lotus Air',
    homeIata: 'BKK',
    livery: '#A21CAF',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Emerald Air',
    homeIata: 'DUB',
    livery: '#047857',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Tagus Wings',
    homeIata: 'LIS',
    livery: '#0F766E',
    personality: 'niche',
    model: 'legacy',
  },
  {
    name: 'Alpine Jet',
    homeIata: 'MUC',
    livery: '#4338CA',
    personality: 'copycat',
    model: 'legacy',
  },
  {
    name: 'LoneStar Fly',
    homeIata: 'DFW',
    livery: '#1E40AF',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'PeachTree Air',
    homeIata: 'ATL',
    livery: '#B91C1C',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'BayBridge Air',
    homeIata: 'SFO',
    livery: '#0284C7',
    personality: 'niche',
    model: 'premium',
  },
  {
    name: 'Coral Sea Jet',
    homeIata: 'MEL',
    livery: '#0D9488',
    personality: 'copycat',
    model: 'budget',
  },
  {
    name: 'Kiwi Horizon',
    homeIata: 'AKL',
    livery: '#115E59',
    personality: 'niche',
    model: 'premium',
  },
  {
    name: 'Silver Cloud',
    homeIata: 'PVG',
    livery: '#6D28D9',
    personality: 'expansionist',
    model: 'legacy',
  },
  {
    name: 'Capital Wings',
    homeIata: 'PEK',
    livery: '#DC2626',
    personality: 'fortress',
    model: 'legacy',
  },
  {
    name: 'Gulf Mirage',
    homeIata: 'DOH',
    livery: '#7E22CE',
    personality: 'expansionist',
    model: 'premium',
  },
  {
    name: 'Nile Horizon',
    homeIata: 'CAI',
    livery: '#A16207',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Bosphorus Jet',
    homeIata: 'SAW',
    livery: '#E11D48',
    personality: 'aggressive',
    model: 'budget',
  },
  { name: 'FjordLine', homeIata: 'OSL', livery: '#1D4ED8', personality: 'niche', model: 'budget' },
  {
    name: 'Aurora Sky',
    homeIata: 'HEL',
    livery: '#0369A1',
    personality: 'niche',
    model: 'premium',
  },
  {
    name: 'Flanders Air',
    homeIata: 'BRU',
    livery: '#4D7C0F',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Catalan Fly',
    homeIata: 'BCN',
    livery: '#D97706',
    personality: 'copycat',
    model: 'budget',
  },
  {
    name: 'Lombardy Air',
    homeIata: 'MXP',
    livery: '#059669',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Cascade Jet',
    homeIata: 'SEA',
    livery: '#0E7490',
    personality: 'niche',
    model: 'legacy',
  },
  {
    name: 'Everglade Air',
    homeIata: 'MIA',
    livery: '#EC4899',
    personality: 'expansionist',
    model: 'legacy',
  },
  {
    name: 'RockyPeak Air',
    homeIata: 'DEN',
    livery: '#65A30D',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Pacifico Sur',
    homeIata: 'SCL',
    livery: '#2563EB',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Plata Wings',
    homeIata: 'EZE',
    livery: '#0284C7',
    personality: 'niche',
    model: 'legacy',
  },
  {
    name: 'ElDorado Air',
    homeIata: 'BOG',
    livery: '#CA8A04',
    personality: 'balanced',
    model: 'legacy',
  },
  {
    name: 'Archipelago Air',
    homeIata: 'CGK',
    livery: '#EA580C',
    personality: 'expansionist',
    model: 'budget',
  },
  {
    name: 'Straits Express',
    homeIata: 'KUL',
    livery: '#E11D48',
    personality: 'aggressive',
    model: 'budget',
  },
  {
    name: 'Manila Sky',
    homeIata: 'MNL',
    livery: '#2563EB',
    personality: 'balanced',
    model: 'budget',
  },
  {
    name: 'Formosa Wings',
    homeIata: 'TPE',
    livery: '#16A34A',
    personality: 'balanced',
    model: 'premium',
  },
  {
    name: 'Rift Valley Air',
    homeIata: 'NBO',
    livery: '#B45309',
    personality: 'niche',
    model: 'legacy',
  },
  {
    name: 'RedSea Wings',
    homeIata: 'JED',
    livery: '#0F766E',
    personality: 'expansionist',
    model: 'legacy',
  },
];

export function routePairKey(a: string, b: string): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export interface RivalRouteOffer {
  id: string;
  airlineId: string;
  airlineName: string;
  livery: string;
  personality?: RivalPersonality;
  routeId: string;
  fareUsd: number;
  freqPerWeek: number;
  quality: number;
  maturityMultiplier: number;
}

export function getCompetitorsOnPair(
  state: GameState,
  a: string,
  b: string,
  excludeAirlineId: string,
): RivalRouteOffer[] {
  const key = routePairKey(a, b);
  const offers: RivalRouteOffer[] = [];

  for (const airline of state.airlines) {
    if (airline.id === excludeAirlineId || airline.bankrupt || airline.liquidated) continue;
    for (const r of airline.routes) {
      if (routePairKey(r.a, r.b) === key) {
        offers.push({
          id: `${airline.id}:${r.id}`,
          airlineId: airline.id,
          airlineName: airline.name,
          livery: airline.livery,
          personality: airline.personality,
          routeId: r.id,
          fareUsd: r.fareUsd,
          freqPerWeek: r.freqPerWeek,
          quality: r.stats.quality.total,
          maturityMultiplier: 1.0,
        });
      }
    }
  }
  return offers;
}

export function generateRivals(
  rngStart: number,
  count: number,
  playerHomeIata: string,
  world: SimWorldLookup,
): { rivals: Airline[]; alliances: Alliance[]; rngState: number } {
  let rngState = rngStart;
  const clampedCount = Math.max(
    COMPETITION.minRivalCount,
    Math.min(COMPETITION.maxRivalCount, Math.round(count)),
  );

  // Pick popular mega/major airports for rival networks
  const majorHubs = Array.from(world.airportsByIata.values())
    .filter((ap) => ap.tier === 'mega' || ap.tier === 'major')
    .sort((a, b) => {
      const popA = world.metrosById.get(a.metroId)?.pop ?? 0;
      const popB = world.metrosById.get(b.metroId)?.pop ?? 0;
      return popB - popA;
    })
    .slice(0, 75);

  const narrowType =
    world.aircraftById.get('a320neo') ??
    world.aircraftById.get('b737-800') ??
    world.aircraftList[0];
  const wideType =
    world.aircraftById.get('b787-9') ?? world.aircraftById.get('a350-900') ?? narrowType;
  const rivals: Airline[] = [];

  for (let i = 0; i < clampedCount; i++) {
    const tpl = FICTIONAL_RIVALS[i % FICTIONAL_RIVALS.length];
    if (!tpl || !narrowType || !wideType) continue;

    let home = world.airportsByIata.get(tpl.homeIata);
    if (!home || home.iata === playerHomeIata) {
      home =
        majorHubs.find(
          (h) => h.iata !== playerHomeIata && !rivals.some((r) => r.homeAirportId === h.iata),
        ) ?? majorHubs[i % majorHubs.length];
    }
    if (!home) continue;

    const r1 = nextFloat(rngState);
    rngState = r1.nextState;
    const r2 = nextFloat(rngState);
    rngState = r2.nextState;

    const initialRouteCount = 3 + Math.floor(r1.value * 4); // 3-6 initial routes per rival
    const startingCash = Math.round(18_000_000 + r2.value * 42_000_000);
    const baseRep = tpl.model === 'premium' ? 78 : tpl.model === 'legacy' ? 70 : 60;

    // Pick feasible destination hubs within narrow/wide range
    const candidates = majorHubs
      .filter((dest) => {
        if (dest.iata === home.iata) return false;
        const d = haversineKm(home.lat, home.lon, dest.lat, dest.lon);
        return d >= 450 && d <= 8_500;
      })
      .sort((a, b) => {
        const da = haversineKm(home.lat, home.lon, a.lat, a.lon);
        const db = haversineKm(home.lat, home.lon, b.lat, b.lon);
        return da - db;
      });

    const fleet: Aircraft[] = [];
    const routes: Route[] = [];
    const gates: Record<string, number> = { [home.iata]: 6 };

    for (let k = 0; k < Math.min(initialRouteCount, candidates.length); k++) {
      const destIdx = Math.min(
        candidates.length - 1,
        Math.floor((k * 2.3 + (i % 5)) % candidates.length),
      );
      const dest = candidates[destIdx];
      if (!dest || routes.some((rt) => rt.b === dest.iata)) continue;
      const dist = haversineKm(home.lat, home.lon, dest.lat, dest.lon);
      const acType = dist > narrowType.rangeKm * 0.85 ? wideType : narrowType;
      const acId = `rival-${i + 1}-ac-${k + 1}`;
      const ageWeeks = 104 + ((i * 29 + k * 41) % 312);
      const ac: Aircraft = {
        id: acId,
        typeId: acType.id,
        reg: `RV-${(i + 1).toString().padStart(2, '0')}${k + 1}`,
        ownership: k % 2 === 0 ? 'owned' : 'leased',
        ageWeeks,
        blockHours: ageWeeks * 55,
        seatsEconomy: acType.seatsMax,
        cabinConfig: defaultCabinConfig(acType.seatsMax),
        status: 'active',
        leaseWeekUsd: k % 2 === 0 ? 0 : acType.leaseWeekUsd,
        leaseDepositUsd: k % 2 === 0 ? 0 : acType.leaseWeekUsd * FLEET.leaseDepositWeeks,
        leaseRemainingWeeks: k % 2 === 0 ? 0 : 120,
        deliveryWeeksLeft: 0,
        installments: [],
        hoursSinceCCheck: 1200,
        weeksSinceCCheck: 30,
        hoursSinceDCheck: 5000,
        weeksSinceDCheck: 100,
        maintenanceWeeksLeft: 0,
        routeIds: [`rival-${i + 1}-rt-${k + 1}`],
      };
      fleet.push(ac);
      gates[dest.iata] = (gates[dest.iata] ?? 0) + 1;

      const metroA = world.metrosById.get(home.metroId);
      const metroB = world.metrosById.get(dest.metroId);
      if (!metroA || !metroB) continue;
      const market = computePairMarket(home, dest, metroA, metroB, 1, 1.0);
      const fareMult = tpl.model === 'budget' ? 0.92 : tpl.model === 'premium' ? 1.12 : 1.02;
      const fareUsd = Math.round(market.refFareUsd * fareMult);
      const bhPerRt = computeBlockHoursPerRoundTrip(market.distanceKm, acType);
      const freqPerWeek = Math.max(4, Math.min(14, Math.floor(72 / Math.max(1.5, bhPerRt))));
      const quality = computeQualityBreakdown({
        aircraftAgeWeeks: ac.ageWeeks,
        hubTierA: 'hub',
        hubTierB: 'none',
        freqPerWeek,
        otp: 86,
        reputation: baseRep,
        cabinConfig: ac.cabinConfig,
        seatsMax: acType.seatsMax,
      });
      const stats = evaluateRouteEconomics({
        a: home,
        b: dest,
        acType,
        seatsPerFlight: acType.seatsMax,
        leaseWeekUsd: ac.leaseWeekUsd,
        aircraftAgeWeeks: ac.ageWeeks,
        freqPerWeek,
        fareUsd,
        fuelPricePerLiterUsd: 1.45,
        market,
        capturedDemand: Math.round(market.totalDemandWeek * 0.58),
        maturityMultiplier: 1.0,
        quality,
        aircraftAllocationFraction: 1,
        cabinConfig: ac.cabinConfig,
      });

      routes.push({
        id: `rival-${i + 1}-rt-${k + 1}`,
        a: home.iata,
        b: dest.iata,
        aircraftId: ac.id,
        freqPerWeek,
        fareUsd,
        seasonalFares: false,
        ageWeeks: 40,
        stats,
      });
    }

    const fleetBookValue = fleet.reduce((sum, f) => {
      const t = world.aircraftById.get(f.typeId);
      return sum + (t && f.ownership === 'owned' ? computeBookValue(t, f.ageWeeks) : 0);
    }, 0);
    const weeklyOpProfit = routes.reduce((s, rt) => s + rt.stats.fullyLoadedProfit, 0);
    const valuationUsd = Math.max(
      15_000_000,
      Math.round(startingCash + fleetBookValue + Math.max(0, weeklyOpProfit) * 52 * 5.5),
    );

    rivals.push({
      id: `rival-${i + 1}`,
      name: tpl.name,
      livery: tpl.livery,
      isPlayer: false,
      personality: tpl.personality,
      businessModel: tpl.model,
      homeAirportId: home.iata,
      cash: startingCash,
      debt: 0,
      lossCarryForward: 0,
      reputation: baseRep,
      otp: 86,
      otpBreakdown: {
        total: 86,
        base: 86,
        moraleEffect: 0,
        utilizationPenalty: 0,
        crewShortfallPenalty: 0,
        maintenancePenalty: 0,
        selfHandledBonus: 0,
      },
      negativeCashWeeks: 0,
      missedLoanPayments: 0,
      bankrupt: false,
      restructuredOnce: false,
      liquidated: false,
      valuationUsd,
      prevValuationUsd: valuationUsd,
      codeshares: [],
      fleet,
      routes,
      gates,
      hubs: { [home.iata]: 'hub' },
      selfHandledStations: { [home.iata]: true },
      crew: {
        pilots: fleet.length * 8,
        cabin: fleet.length * 5,
        ground: fleet.length * 12,
        pilotsInTraining: [],
        salaryMultiplier: 1.0,
        morale: { pilots: 78, cabin: 76, ground: 76 },
      },
      loans: [],
      fuelHedges: [],
      efficiencyPrograms: [],
      brandSpendPct: 0.02,
    });
  }

  // Assign non-budget top rivals across the 5 alliances
  const alliances: Alliance[] = COMPETITION.alliances.map((a) => ({
    ...a,
    memberAirlineIds: [],
  }));

  rivals.forEach((rv, idx) => {
    if (rv.businessModel === 'budget' && idx % 3 !== 0) return;
    const targetAlliance = alliances[idx % alliances.length];
    if (targetAlliance && targetAlliance.memberAirlineIds.length < 4) {
      targetAlliance.memberAirlineIds.push(rv.id);
      rv.allianceId = targetAlliance.id;
    }
  });

  return { rivals, alliances, rngState };
}

/**
 * Weekly AI rival decision loop:
 * - Enters profitable player routes (>=80% LF & >=+10% above ref fare)
 * - Launches fare wars on contested routes
 * - Retreats from sustained money-losing routes
 * - Restructures on 1st failure, closes & lists book-value fleet on 2nd failure (8 wks)
 * - Updates valuations for the live Ticker
 */
export function stepRivalsWeekly(
  state: GameState,
  world: SimWorldLookup,
): { events: SimEvent[]; decisions: RivalDecisionLog[] } {
  const events: SimEvent[] = [];
  const decisions: RivalDecisionLog[] = [];
  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) return { events, decisions };

  // Expire old liquidation offers
  state.liquidationOffers = state.liquidationOffers.filter((o) => o.expiresWeek > state.week);

  const narrowType =
    world.aircraftById.get('a320neo') ??
    world.aircraftById.get('b737-800') ??
    world.aircraftList[0];
  const wideType =
    world.aircraftById.get('b787-9') ?? world.aircraftById.get('a350-900') ?? narrowType;

  // Identify juicy player routes ripe for AI entry (>=80% LF and >=+10% above reference fare)
  const juicyPlayerRoutes = player.routes.filter(
    (r) =>
      r.stats.loadFactor >= COMPETITION.entryLoadFactorThreshold &&
      r.fareUsd >= r.stats.refFareUsd * (1 + COMPETITION.entryFareAboveRefPct),
  );

  // Also allow a seeded entry if player has a super-full route (>= 88% LF) even at normal fare for Copycat/Aggressive
  const hotPlayerRoutes = player.routes.filter((r) => r.stats.loadFactor >= 0.88);
  const candidateTargets = juicyPlayerRoutes.length > 0 ? juicyPlayerRoutes : hotPlayerRoutes;

  let enteredThisWeek = 0;

  for (const rival of state.airlines) {
    if (rival.isPlayer || rival.bankrupt || rival.liquidated) continue;

    // 1. Evaluate rival's weekly cash flow & valuation drift
    let rivalWeeklyProfit = 0;
    const routesToKeep: Route[] = [];

    for (const rt of rival.routes) {
      const a = world.airportsByIata.get(rt.a);
      const b = world.airportsByIata.get(rt.b);
      const ac = rival.fleet.find((f) => f.id === rt.aircraftId);
      const acType = ac ? world.aircraftById.get(ac.typeId) : narrowType;
      if (!a || !b || !acType) {
        routesToKeep.push(rt);
        continue;
      }

      // Check if player shares this route -> potential fare war!
      const playerOnSame = player.routes.find(
        (pr) => routePairKey(pr.a, pr.b) === routePairKey(rt.a, rt.b),
      );
      if (
        playerOnSame &&
        (rival.personality === 'aggressive' || rival.personality === 'copycat') &&
        rt.fareUsd > rt.stats.refFareUsd * 0.85
      ) {
        const roll = nextFloat(state.rngState);
        state.rngState = roll.nextState;
        if (roll.value < COMPETITION.fareWarChancePerWeek) {
          const newFare = Math.max(
            Math.round(rt.stats.refFareUsd * 0.72),
            Math.round(
              Math.min(rt.fareUsd, playerOnSame.fareUsd) * (1 - COMPETITION.fareWarDiscountPct),
            ),
          );
          if (newFare < rt.fareUsd) {
            rt.fareUsd = newFare;
            const dec: RivalDecisionLog = {
              id: `dec-fw-${state.week}-${rival.id}-${rt.id}`,
              week: state.week,
              airlineId: rival.id,
              airlineName: rival.name,
              livery: rival.livery,
              action: 'fare_war',
              routeKey: `${rt.a}–${rt.b}`,
              airportId: rt.a,
              summary: `${rival.name} launched a fare war on ${rt.a}–${rt.b}`,
              reason: `Slashed economy fare to $${newFare} (−${Math.round(COMPETITION.fareWarDiscountPct * 100)}%) to pressure ${player.name} on this contested corridor.`,
            };
            decisions.push(dec);
            events.push({
              id: `evt-fw-${state.week}-${rival.id}`,
              week: state.week,
              severity: 'important',
              title: `Fare war on ${rt.a}–${rt.b}`,
              detail: dec.reason,
              airportId: rt.a,
            });
          }
        }
      }

      // Approximate rival weekly profit on route scaled by world economy & fuel
      const fuelImpact = (state.fuel.index - 1.0) * (rt.stats.costs.fuel || 40_000);
      const econImpact = (state.economy.demandMultiplier - 1.0) * (rt.stats.revenue || 220_000);
      const fareRatio = rt.fareUsd / Math.max(1, rt.stats.refFareUsd);
      const pricePenalty =
        fareRatio < 0.85 ? -(0.85 - fareRatio) * (rt.stats.revenue || 200_000) : 0;
      const estimatedProfit = Math.round(
        rt.stats.fullyLoadedProfit - fuelImpact + econImpact + pricePenalty,
      );
      rt.stats.fullyLoadedProfit = estimatedProfit;
      rt.ageWeeks += 1;
      rivalWeeklyProfit += estimatedProfit;

      // Retreat after prolonged unprofitable pricing below reference
      if (
        estimatedProfit < -45_000 &&
        fareRatio < 0.92 &&
        rt.ageWeeks > COMPETITION.retreatLossWeeksThreshold &&
        rival.routes.length > 1
      ) {
        const dec: RivalDecisionLog = {
          id: `dec-ret-${state.week}-${rival.id}-${rt.id}`,
          week: state.week,
          airlineId: rival.id,
          airlineName: rival.name,
          livery: rival.livery,
          action: 'retreat',
          routeKey: `${rt.a}–${rt.b}`,
          airportId: rt.a,
          summary: `${rival.name} exited ${rt.a}–${rt.b}`,
          reason: `Sustained losses of $${Math.abs(estimatedProfit).toLocaleString('en-US')}/wk with fares below reference.`,
        };
        decisions.push(dec);
        continue;
      }

      routesToKeep.push(rt);
    }
    rival.routes = routesToKeep;

    // 2. Rival opportunistic entry onto player's juicy routes (capped to 1 rival entry per week for pacing)
    if (enteredThisWeek === 0 && candidateTargets.length > 0 && narrowType && wideType) {
      const target = candidateTargets[state.week % candidateTargets.length];
      if (target) {
        const alreadyFlying = rival.routes.some(
          (r) => routePairKey(r.a, r.b) === routePairKey(target.a, target.b),
        );
        const aAp = world.airportsByIata.get(target.a);
        const bAp = world.airportsByIata.get(target.b);
        const homeAp = world.airportsByIata.get(rival.homeAirportId);
        if (!alreadyFlying && aAp && bAp && homeAp) {
          const distFromHome = Math.min(
            haversineKm(homeAp.lat, homeAp.lon, aAp.lat, aAp.lon),
            haversineKm(homeAp.lat, homeAp.lon, bAp.lat, bAp.lon),
          );
          const inRegion = distFromHome < 2_600 || rival.personality === 'expansionist';
          const entryChance =
            rival.personality === 'copycat'
              ? 0.28
              : rival.personality === 'aggressive'
                ? 0.22
                : rival.personality === 'expansionist'
                  ? 0.16
                  : rival.personality === 'fortress' &&
                      (rival.homeAirportId === target.a || rival.homeAirportId === target.b)
                    ? 0.45
                    : 0.08;

          const roll = nextFloat(state.rngState);
          state.rngState = roll.nextState;

          if (inRegion && roll.value < entryChance && rival.cash > 3_500_000) {
            const acType =
              target.stats.distanceKm > narrowType.rangeKm * 0.85 ? wideType : narrowType;
            const newAcId = `${rival.id}-ac-${rival.fleet.length + 1}`;
            const newRtId = `${rival.id}-rt-${rival.routes.length + 1}`;
            const undercut =
              rival.personality === 'aggressive'
                ? 0.92
                : rival.businessModel === 'budget'
                  ? 0.94
                  : 0.98;
            const entryFare = Math.max(
              Math.round(target.stats.refFareUsd * 0.85),
              Math.round(target.fareUsd * undercut),
            );
            const entryFreq = Math.max(4, Math.min(14, Math.round(target.freqPerWeek * 0.75)));

            const newAc: Aircraft = {
              id: newAcId,
              typeId: acType.id,
              reg: `RV-${rival.id.slice(-2)}-${rival.fleet.length + 1}`,
              ownership: 'leased',
              ageWeeks: 40,
              blockHours: 1_500,
              seatsEconomy: acType.seatsMax,
              cabinConfig: defaultCabinConfig(acType.seatsMax),
              status: 'active',
              leaseWeekUsd: acType.leaseWeekUsd,
              leaseDepositUsd: acType.leaseWeekUsd * FLEET.leaseDepositWeeks,
              leaseRemainingWeeks: 104,
              deliveryWeeksLeft: 0,
              installments: [],
              hoursSinceCCheck: 1000,
              weeksSinceCCheck: 25,
              hoursSinceDCheck: 1500,
              weeksSinceDCheck: 40,
              maintenanceWeeksLeft: 0,
              routeIds: [newRtId],
            };
            rival.fleet.push(newAc);
            rival.gates[target.a] = (rival.gates[target.a] ?? 0) + 1;
            rival.gates[target.b] = (rival.gates[target.b] ?? 0) + 1;

            const metroA = world.metrosById.get(aAp.metroId);
            const metroB = world.metrosById.get(bAp.metroId);
            if (metroA && metroB) {
              const market = computePairMarket(
                aAp,
                bAp,
                metroA,
                metroB,
                state.week,
                state.economy.demandMultiplier,
              );
              const quality = computeQualityBreakdown({
                aircraftAgeWeeks: newAc.ageWeeks,
                hubTierA: rival.hubs[target.a] ?? 'none',
                hubTierB: rival.hubs[target.b] ?? 'none',
                freqPerWeek: entryFreq,
                otp: rival.otp,
                reputation: rival.reputation,
                cabinConfig: newAc.cabinConfig,
                seatsMax: acType.seatsMax,
              });
              const stats = evaluateRouteEconomics({
                a: aAp,
                b: bAp,
                acType,
                seatsPerFlight: acType.seatsMax,
                leaseWeekUsd: newAc.leaseWeekUsd,
                aircraftAgeWeeks: newAc.ageWeeks,
                freqPerWeek: entryFreq,
                fareUsd: entryFare,
                fuelPricePerLiterUsd: state.fuel.pricePerLiterUsd,
                market,
                capturedDemand: Math.round(market.totalDemandWeek * 0.35),
                maturityMultiplier: 0.75,
                quality,
                aircraftAllocationFraction: 1,
                cabinConfig: newAc.cabinConfig,
              });

              rival.routes.push({
                id: newRtId,
                a: target.a,
                b: target.b,
                aircraftId: newAcId,
                freqPerWeek: entryFreq,
                fareUsd: entryFare,
                seasonalFares: false,
                ageWeeks: 1,
                stats,
              });

              const lfPct = Math.round(target.stats.loadFactor * 100);
              const aboveRefPct = Math.round(
                ((target.fareUsd - target.stats.refFareUsd) /
                  Math.max(1, target.stats.refFareUsd)) *
                  100,
              );
              const reason = `${rival.name} (${rival.personality}) entered ${target.a}–${target.b} at $${entryFare} (${entryFreq}/wk) because load factor reached ${lfPct}%${aboveRefPct > 0 ? ` and fares were +${aboveRefPct}% above reference` : ''}.`;
              const dec: RivalDecisionLog = {
                id: `dec-ent-${state.week}-${rival.id}`,
                week: state.week,
                airlineId: rival.id,
                airlineName: rival.name,
                livery: rival.livery,
                action: 'enter',
                routeKey: `${target.a}–${target.b}`,
                airportId: target.a,
                summary: `${rival.name} entered ${target.a}–${target.b}`,
                reason,
              };
              decisions.push(dec);
              events.push({
                id: `evt-rival-enter-${state.week}-${rival.id}`,
                week: state.week,
                severity: 'important',
                title: `New competitor on ${target.a}–${target.b}`,
                detail: reason,
                airportId: target.a,
              });
              enteredThisWeek += 1;
            }
          }
        }
      }
    }

    // 3. Apply weekly cash drift, restructuring on 1st failure, liquidation on 2nd failure
    const noiseRoll = nextFloat(state.rngState);
    state.rngState = noiseRoll.nextState;
    const marketNoise = Math.round((noiseRoll.value - 0.48) * 320_000);
    rival.cash += rivalWeeklyProfit + marketNoise - OPERATIONS.hqBaseOverheadWeekUsd;

    if (rival.cash < COMPETITION.restructureCashFloorUsd) {
      if (!rival.restructuredOnce) {
        rival.restructuredOnce = true;
        rival.cash = COMPETITION.restructureRescueCashUsd;
        // Cut worst-performing route
        if (rival.routes.length > 1) {
          rival.routes.sort((x, y) => y.stats.fullyLoadedProfit - x.stats.fullyLoadedProfit);
          rival.routes.pop();
        }
        const dec: RivalDecisionLog = {
          id: `dec-rest-${state.week}-${rival.id}`,
          week: state.week,
          airlineId: rival.id,
          airlineName: rival.name,
          livery: rival.livery,
          action: 'restructure',
          airportId: rival.homeAirportId,
          summary: `${rival.name} entered bankruptcy restructuring`,
          reason: `Cash fell below $${Math.abs(COMPETITION.restructureCashFloorUsd).toLocaleString('en-US')} deficit; creditors injected bridge capital for one final turnaround.`,
        };
        decisions.push(dec);
        events.push({
          id: `evt-rest-${state.week}-${rival.id}`,
          week: state.week,
          severity: 'info',
          title: `${rival.name} restructuring`,
          detail: dec.reason,
          airportId: rival.homeAirportId,
        });
      } else {
        // Second failure -> liquidate and offer owned aircraft at book value for 8 weeks!
        rival.bankrupt = true;
        rival.liquidated = true;
        rival.routes = [];

        const newOffers: LiquidationOffer[] = [];
        for (const ac of rival.fleet.slice(0, 4)) {
          const acType = world.aircraftById.get(ac.typeId);
          if (!acType) continue;
          const bookVal = Math.round(
            computeBookValue(acType, ac.ageWeeks) * COMPETITION.liquidationBookValueMultiplier,
          );
          newOffers.push({
            id: `liq-${state.week}-${rival.id}-${ac.id}`,
            sellerAirlineId: rival.id,
            sellerName: rival.name,
            typeId: ac.typeId,
            reg: ac.reg,
            ageYears: Math.max(1, Math.round(ac.ageWeeks / 52)),
            blockHours: ac.blockHours,
            bookValueUsd: bookVal,
            expiresWeek: state.week + TIME.liquidationOfferWeeks,
          });
        }
        state.liquidationOffers = [...newOffers, ...state.liquidationOffers].slice(0, 16);

        // Remove from alliances
        for (const al of state.alliances) {
          al.memberAirlineIds = al.memberAirlineIds.filter((id) => id !== rival.id);
        }

        const dec: RivalDecisionLog = {
          id: `dec-liq-${state.week}-${rival.id}`,
          week: state.week,
          airlineId: rival.id,
          airlineName: rival.name,
          livery: rival.livery,
          action: 'liquidate',
          airportId: rival.homeAirportId,
          summary: `${rival.name} collapsed — liquidation sale live`,
          reason: `Second insolvency forced permanent closure. ${newOffers.length} aircraft offered at book value for ${TIME.liquidationOfferWeeks} weeks.`,
        };
        decisions.push(dec);
        events.push({
          id: `evt-liq-${state.week}-${rival.id}`,
          week: state.week,
          severity: 'critical',
          title: `${rival.name} liquidation sale (${newOffers.length} aircraft)`,
          detail: dec.reason,
          airportId: rival.homeAirportId,
        });
      }
    }

    // 4. Update rival valuation for live Ticker
    rival.prevValuationUsd = rival.valuationUsd;
    const ownedBook = rival.fleet.reduce((s, f) => {
      const t = world.aircraftById.get(f.typeId);
      return s + (t && f.ownership === 'owned' ? computeBookValue(t, f.ageWeeks) : 0);
    }, 0);
    const targetVal = Math.max(
      5_000_000,
      Math.round(rival.cash + ownedBook + Math.max(0, rivalWeeklyProfit) * 52 * 5.5),
    );
    rival.valuationUsd = Math.round(rival.valuationUsd * 0.85 + targetVal * 0.15);
  }

  // Keep latest 40 rival decisions
  if (decisions.length > 0) {
    state.rivalDecisions = [...decisions, ...state.rivalDecisions].slice(0, 40);
  }

  return { events, decisions };
}

/** Trigger an immediate seeded liquidation offer if none exist yet by week 6 so players can experience liquidation early in long runs (optional helper used in tests too). */
export function liquidateRivalNow(
  state: GameState,
  rivalId: string,
  world: SimWorldLookup,
): LiquidationOffer[] {
  const rival = state.airlines.find((a) => a.id === rivalId && !a.isPlayer);
  if (!rival || rival.liquidated) return [];
  rival.bankrupt = true;
  rival.liquidated = true;
  rival.routes = [];

  const offers: LiquidationOffer[] = [];
  for (const ac of rival.fleet.slice(0, 4)) {
    const acType = world.aircraftById.get(ac.typeId);
    if (!acType) continue;
    offers.push({
      id: `liq-${state.week}-${rival.id}-${ac.id}`,
      sellerAirlineId: rival.id,
      sellerName: rival.name,
      typeId: ac.typeId,
      reg: ac.reg,
      ageYears: Math.max(1, Math.round(ac.ageWeeks / 52)),
      blockHours: ac.blockHours,
      bookValueUsd: Math.round(
        computeBookValue(acType, ac.ageWeeks) * COMPETITION.liquidationBookValueMultiplier,
      ),
      expiresWeek: state.week + TIME.liquidationOfferWeeks,
    });
  }
  state.liquidationOffers = [...offers, ...state.liquidationOffers].slice(0, 16);
  return offers;
}

export function getAirportMarketShare(
  state: GameState,
  iata: string,
): {
  airlineId: string;
  name: string;
  livery: string;
  isPlayer: boolean;
  seatsPerWeek: number;
  sharePct: number;
}[] {
  const seatMap = new Map<string, { airline: Airline; seats: number }>();
  let total = 0;

  for (const airline of state.airlines) {
    if (airline.bankrupt || airline.liquidated) continue;
    let airlineSeats = 0;
    for (const r of airline.routes) {
      if (r.a === iata || r.b === iata) {
        airlineSeats += r.stats.seatsPerWeek;
      }
    }
    if (airlineSeats > 0) {
      seatMap.set(airline.id, { airline, seats: airlineSeats });
      total += airlineSeats;
    }
  }

  return Array.from(seatMap.values())
    .sort((a, b) => b.seats - a.seats)
    .map(({ airline, seats }) => ({
      airlineId: airline.id,
      name: airline.name,
      livery: airline.livery,
      isPlayer: airline.isPlayer,
      seatsPerWeek: seats,
      sharePct: total > 0 ? Math.round((seats / total) * 100) : 0,
    }));
}

export function checkAllianceEligibility(
  player: Airline,
  alliance: Alliance,
): { eligible: boolean; reasons: string[]; avgQuality: number } {
  const avgQuality =
    player.routes.length > 0
      ? Math.round(
          player.routes.reduce((s, r) => s + r.stats.quality.total, 0) / player.routes.length,
        )
      : Math.round(player.reputation);

  const reasons: string[] = [];
  if (player.allianceId) {
    reasons.push('Leave your current alliance first.');
  }
  if (player.routes.length < alliance.minRoutes) {
    reasons.push(
      `Need at least ${alliance.minRoutes} active routes (have ${player.routes.length}).`,
    );
  }
  if (avgQuality < alliance.minQuality) {
    reasons.push(`Need average route quality ${alliance.minQuality}+ (currently ${avgQuality}).`);
  }
  if (player.cash < alliance.initiationFeeUsd) {
    reasons.push(`Need $${alliance.initiationFeeUsd.toLocaleString('en-US')} initiation fee.`);
  }
  return { eligible: reasons.length === 0, reasons, avgQuality };
}

export function getAllianceAndCodeshareDemandBoost(
  player: Airline,
  alliances: readonly Alliance[],
  a: Airport,
  b: Airport,
): number {
  let boost = 1.0;
  if (player.allianceId) {
    const al = alliances.find((x) => x.id === player.allianceId);
    if (al) boost += al.feedDemandBoost;
  }
  for (const cs of player.codeshares) {
    if (cs.hubIata === a.iata || cs.hubIata === b.iata) {
      boost += cs.demandBoost;
    }
  }
  return Math.min(1.45, boost);
}

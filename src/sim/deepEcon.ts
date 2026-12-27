import { FLEET } from '@/data/balance';
import type { AircraftType, Id } from '@/data/types';
import type { SimWorldLookup } from './economics';
import { computeBookValue } from './fleet';
import { nextFloat } from './rng';
import type {
  Aircraft,
  CabinConfig,
  CabinFareMap,
  CabinLoadBreakdown,
  CargoContract,
  CorporateContract,
  GameState,
  SlotAuction,
} from './types';

/** Major global airfreight gateways that receive elevated cargo demand & directional trade yield. */
export const MAJOR_CARGO_HUBS = new Set<string>([
  'HKG',
  'PVG',
  'ICN',
  'ANC',
  'MEM',
  'SDF',
  'LEJ',
  'LUX',
  'DXB',
  'DOH',
  'MIA',
  'FRA',
  'AMS',
  'NRT',
  'SIN',
  'TPE',
  'ORD',
  'LAX',
  'CAN',
  'SZX',
]);

/** Congested Level-3 slot-coordinated hubs eligible for periodic Slot Auctions. */
const SLOT_AUCTION_HUBS = ['LHR', 'JFK', 'HND', 'FRA', 'CDG', 'AMS', 'DXB', 'ORD', 'SIN', 'HKG'];

/** Mapping from eligible passenger airframes to their P2F converted freighter counterpart. */
export const P2F_CONVERSION_MAP: Readonly<Record<string, string>> = {
  'b737-800': 'b737-800bcf',
  'b737-700': 'b737-700bdsf',
  'b737-400': 'b737-400sf',
  a320ceo: 'a320p2f',
  a321ceo: 'a321p2f',
  'b757-200': 'b757-200pcf',
  'b767-300er': 'b767-300bcf',
  'b767-200er': 'b767-200sf',
  'a300-600r': 'a300-600rf',
  'a330-300': 'a330-300p2f',
  'a330-200': 'a330-200f',
  'b777-300er': 'b777-300ersf',
  'b747-400': 'b747-400f',
  'b747-200b': 'b747-200f',
  'dc10-30': 'dc10-30f',
  'md-11': 'md11f',
  e190: 'e190f',
  'atr72-600': 'atr72-600f',
  'atr72-500': 'atr72-500f',
  'dh8-q400': 'dh8-q400f',
  'bae146-300': 'bae146-300qt',
};

export function getP2FTargetType(ac: Aircraft, world: SimWorldLookup): AircraftType | null {
  if (ac.ownership !== 'owned') return null;
  const targetId = P2F_CONVERSION_MAP[ac.typeId];
  if (!targetId) return null;
  return world.aircraftById.get(targetId) ?? null;
}

export function computeP2FConversionCost(ac: Aircraft, acType: AircraftType): number {
  const book = computeBookValue(acType, ac.ageWeeks);
  return Math.max(1_200_000, Math.round(book * FLEET.p2fConversionCostFraction));
}

/**
 * Splits route demand into explicit Economy (Y), Premium Economy (W), Business (J), and First (F)
 * fare buckets with per-cabin price elasticity, buy-up spill, and independent cabin fare support.
 */
export function computeFourClassCabinLoads(params: {
  cabinConfig: CabinConfig;
  flightsPerWeek: number;
  baseCapturedPax: number;
  baseFareUsd: number;
  businessShare: number;
  cabinFares?: CabinFareMap;
}): {
  breakdown: CabinLoadBreakdown;
  totalPax: number;
  totalTicketRevenue: number;
} {
  const { cabinConfig, flightsPerWeek, baseCapturedPax, baseFareUsd, businessShare, cabinFares } =
    params;
  const m = FLEET.cabinFareMultiplier;
  const refFares: CabinFareMap = {
    economy: Math.max(25, Math.round(baseFareUsd * m.economy)),
    premium: Math.max(40, Math.round(baseFareUsd * m.premium)),
    business: Math.max(80, Math.round(baseFareUsd * m.business)),
    first: Math.max(120, Math.round(baseFareUsd * m.first)),
  };
  const activeFares: CabinFareMap = cabinFares
    ? {
        economy: Math.max(20, Math.round(cabinFares.economy)),
        premium: Math.max(30, Math.round(cabinFares.premium)),
        business: Math.max(50, Math.round(cabinFares.business)),
        first: Math.max(80, Math.round(cabinFares.first)),
      }
    : refFares;

  const capY = cabinConfig.economy * flightsPerWeek;
  const capW = cabinConfig.premium * flightsPerWeek;
  const capJ = cabinConfig.business * flightsPerWeek;
  const capF = cabinConfig.first * flightsPerWeek;

  // Natural cabin demand shares driven by business/leisure mix
  const biz = Math.max(0.1, Math.min(0.65, businessShare));
  const shareF = capF > 0 ? biz * 0.09 : 0;
  const shareJ = capJ > 0 ? biz * 0.42 : 0;
  const shareW = capW > 0 ? 0.14 + biz * 0.12 : 0;
  const shareY = Math.max(0.25, 1 - shareF - shareJ - shareW);
  const sumShare = shareY + shareW + shareJ + shareF;

  const elast = (actual: number, ref: number, sensitivity: number) =>
    Math.max(0.15, Math.min(1.6, (ref / Math.max(1, actual)) ** sensitivity));

  const demY = Math.round(
    baseCapturedPax * (shareY / sumShare) * elast(activeFares.economy, refFares.economy, 1.5),
  );
  let demW = Math.round(
    baseCapturedPax * (shareW / sumShare) * elast(activeFares.premium, refFares.premium, 1.25),
  );
  let demJ = Math.round(
    baseCapturedPax * (shareJ / sumShare) * elast(activeFares.business, refFares.business, 0.9),
  );
  const demF = Math.round(
    baseCapturedPax * (shareF / sumShare) * elast(activeFares.first, refFares.first, 0.75),
  );

  // Realistic spill-up when Economy sells out (18% buy up to W, 8% to J)
  if (demY > capY && capW > 0) {
    demW += Math.round((demY - capY) * 0.18);
  }
  if (demW > capW && capJ > 0) {
    demJ += Math.round((demW - capW) * 0.14);
  }

  const paxY = Math.min(capY, Math.max(0, demY));
  const paxW = Math.min(capW, Math.max(0, demW));
  const paxJ = Math.min(capJ, Math.max(0, demJ));
  const paxF = Math.min(capF, Math.max(0, demF));

  const totalPax = paxY + paxW + paxJ + paxF;
  const totalTicketRevenue =
    paxY * activeFares.economy +
    paxW * activeFares.premium +
    paxJ * activeFares.business +
    paxF * activeFares.first;

  return {
    breakdown: {
      economy: {
        seats: capY,
        pax: paxY,
        lf: capY > 0 ? Number((paxY / capY).toFixed(3)) : 0,
        fareUsd: activeFares.economy,
      },
      premium: {
        seats: capW,
        pax: paxW,
        lf: capW > 0 ? Number((paxW / capW).toFixed(3)) : 0,
        fareUsd: activeFares.premium,
      },
      business: {
        seats: capJ,
        pax: paxJ,
        lf: capJ > 0 ? Number((paxJ / capJ).toFixed(3)) : 0,
        fareUsd: activeFares.business,
      },
      first: {
        seats: capF,
        pax: paxF,
        lf: capF > 0 ? Number((paxF / capF).toFixed(3)) : 0,
        fareUsd: activeFares.first,
      },
    },
    totalPax,
    totalTicketRevenue,
  };
}

/** Cargo gateway & directional trade imbalance bonus multiplier. */
export function computeCargoCorridorMultiplier(origin: Id, dest: Id): number {
  let mult = 1.0;
  if (MAJOR_CARGO_HUBS.has(origin)) mult += 0.18;
  if (MAJOR_CARGO_HUBS.has(dest)) mult += 0.18;
  return Number(mult.toFixed(2));
}

const CARGO_SHIPPERS = [
  { name: 'Nordic BioPharma Cold-Chain', cargoClass: 'coldchain' as const, tonnes: 140, bonus: 115_000 },
  { name: 'Apex E-Commerce Express', cargoClass: 'express' as const, tonnes: 260, bonus: 145_000 },
  { name: 'Kanto Semiconductor Logistics', cargoClass: 'express' as const, tonnes: 190, bonus: 132_000 },
  { name: 'EuroAuto AOG Heavy Freight', cargoClass: 'general' as const, tonnes: 380, bonus: 168_000 },
];

export function refreshCargoContracts(
  state: GameState,
  world: SimWorldLookup,
): { contracts: CargoContract[] } {
  const player = state.airlines.find((a) => a.isPlayer);
  const home = player?.homeAirportId ?? 'VIE';
  const cargoHubs = Array.from(MAJOR_CARGO_HUBS).filter(
    (iata) => iata !== home && world.airportsByIata.has(iata),
  );
  let rng = ((state.seed ^ (state.week * 2654435761)) >>> 0) || 1;
  const contracts: CargoContract[] = [];

  for (let i = 0; i < CARGO_SHIPPERS.length; i++) {
    const d = nextFloat(rng);
    rng = d.nextState;
    const dest = cargoHubs[Math.floor(d.value * cargoHubs.length)] ?? 'FRA';
    const spec = CARGO_SHIPPERS[i];
    if (!spec) continue;
    contracts.push({
      id: `cargo-${state.week}-${i + 1}`,
      shipper: spec.name,
      origin: home,
      destination: dest,
      cargoClass: spec.cargoClass,
      weeklyTonnesRequired: spec.tonnes,
      weeklyBonusUsd: spec.bonus,
      weeksLeft: 16,
      accepted: false,
    });
  }

  return { contracts };
}

export function refreshSlotAuctions(
  state: GameState,
  world: SimWorldLookup,
): { auctions: SlotAuction[] } {
  let rng = ((state.seed ^ ((state.week + 17) * 1597334677)) >>> 0) || 1;
  const auctions: SlotAuction[] = [];
  const used = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const d = nextFloat(rng);
    rng = d.nextState;
    const iata = SLOT_AUCTION_HUBS[Math.floor(d.value * SLOT_AUCTION_HUBS.length)] ?? 'LHR';
    if (used.has(iata)) continue;
    used.add(iata);
    const ap = world.airportsByIata.get(iata);
    if (!ap) continue;
    const minBid = Math.round(ap.fees.gateRentWeekUsd * 16);
    auctions.push({
      id: `slot-${state.week}-${iata}`,
      iata,
      city: ap.city,
      slotsCount: 50,
      minBidUsd: minBid,
      currentBidUsd: minBid,
      weeksLeft: 6,
    });
  }
  return { auctions };
}

const CORP_COMPANIES = [
  { name: 'Helvetia Global Banking', paxBonus: 180, revBonus: 62_000, minRep: 65 },
  { name: 'Vanguard MedTech Group', paxBonus: 240, revBonus: 84_000, minRep: 72 },
  { name: 'Kestrel Energy & Cloud', paxBonus: 320, revBonus: 112_000, minRep: 78 },
];

export function refreshCorporateContracts(state: GameState): CorporateContract[] {
  const player = state.airlines.find((a) => a.isPlayer);
  const home = player?.homeAirportId ?? 'VIE';
  return CORP_COMPANIES.map((c, idx) => ({
    id: `corp-${state.week}-${idx + 1}`,
    companyName: c.name,
    hubIata: home,
    weeklyBusinessPaxBonus: c.paxBonus,
    weeklyRevenueBonusUsd: c.revBonus,
    minReputation: c.minRep,
    weeksLeft: 26,
    active: false,
  }));
}

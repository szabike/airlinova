import { OPERATIONS } from '@/data/balance';
import type { Airport, HubTier, Id } from '@/data/types';
import { computePairMarket, haversineKm } from './demand';
import type { SimWorldLookup } from './economics';
import type { Aircraft, Airline, Route, WaveBankId } from './types';

export interface HubTransferAllocation {
  connectingPax: number;
  connectingRevenueUsd: number;
}

export interface TimetableBlock {
  day: number; // 0 = Mon .. 6 = Sun
  startHour: number; // 0..24
  durationHours: number;
  routeId: Id;
  label: string;
  waveBank: WaveBankId;
  curfewConflict: boolean;
}

const HUB_TIER_TRANSFER_MULT: Record<HubTier, number> = {
  none: 0.65, // Home base with >=2 routes acts as organic mini-hub
  focus: 0.85,
  hub: 1.05,
  major_hub: 1.28,
  gateway: 1.5,
};

const CURFEW_SET = new Set<string>(OPERATIONS.curfewAirports);

export function isCurfewAirport(iata: string): boolean {
  return CURFEW_SET.has(iata);
}

/**
 * Hot & High density-altitude performance factor (1.0 at sea level down to ~0.82 at extreme altitude).
 * Applies when an airport sits above 3,500 ft (e.g. DEN, MEX, BOG, JNB, LPB).
 */
export function computeHotAndHighRangeFactor(airport: Airport | undefined): number {
  if (!airport || airport.elevationFt <= OPERATIONS.hotAndHighThresholdFt) return 1.0;
  const excessThousands = (airport.elevationFt - OPERATIONS.hotAndHighThresholdFt) / 1000;
  return Math.max(0.78, Number((1 - excessThousands * OPERATIONS.hotAndHighPenaltyPer1000Ft).toFixed(3)));
}

export function defaultDepartureHourForWave(wave: WaveBankId | undefined): number {
  if (wave === 'morning') return 7;
  if (wave === 'midday') return 12;
  if (wave === 'evening') return 18;
  if (wave === 'redeye') return 23;
  return 8;
}

/**
 * Computes real 1-stop Hub-and-Spoke connecting passenger flows (Spoke X -> Hub H -> Spoke Y)
 * across an airline's active passenger routes.
 * Respects remaining seat capacity on both legs, detour ratio <= 1.38x, and Wave Bank synergy.
 */
export function computeHubTransferFlows(
  airline: Airline,
  week: number,
  economyDemandMult: number,
  world: SimWorldLookup,
): {
  byRoute: Map<Id, HubTransferAllocation>;
  byHub: Record<Id, number>;
} {
  const byRoute = new Map<Id, HubTransferAllocation>();
  const byHub: Record<Id, number> = {};

  // Only passenger routes with spare capacity participate in connecting passenger flow
  const paxRoutes = airline.routes.filter((r) => {
    if (r.stats.seatsPerWeek <= 0) return false;
    const ac = airline.fleet.find((f) => f.id === r.aircraftId);
    if (!ac || ac.status === 'maintenance' || ac.status === 'delivery') return false;
    const acType = world.aircraftById.get(ac.typeId);
    return Boolean(acType && acType.class !== 'freighter');
  });

  if (paxRoutes.length < 2) return { byRoute, byHub };

  // Track remaining seat headroom on each route so transfers never exceed 100% load factor
  const spareSeats = new Map<Id, number>();
  for (const r of paxRoutes) {
    spareSeats.set(r.id, Math.max(0, r.stats.seatsPerWeek - r.stats.pax));
  }

  // Group routes by candidate connecting hub
  const routesByHub = new Map<Id, Route[]>();
  for (const r of paxRoutes) {
    for (const endIata of [r.a, r.b]) {
      const tier = airline.hubs[endIata] ?? 'none';
      if (tier === 'none' && endIata !== airline.homeAirportId) continue;
      const list = routesByHub.get(endIata) ?? [];
      list.push(r);
      routesByHub.set(endIata, list);
    }
  }

  for (const [hubIata, hubRoutes] of routesByHub.entries()) {
    if (hubRoutes.length < 2) continue;
    const hubAp = world.airportsByIata.get(hubIata);
    if (!hubAp) continue;
    const tier = airline.hubs[hubIata] ?? 'none';
    const tierMult = HUB_TIER_TRANSFER_MULT[tier];
    // Cap pairwise scans on mega-hubs to the 28 highest-capacity spokes to guarantee <5ms ticks
    const capped =
      hubRoutes.length > 28
        ? [...hubRoutes].sort((x, y) => y.stats.seatsPerWeek - x.stats.seatsPerWeek).slice(0, 28)
        : hubRoutes;

    for (let i = 0; i < capped.length; i++) {
      const r1 = capped[i];
      if (!r1) continue;
      const spare1 = spareSeats.get(r1.id) ?? 0;
      if (spare1 < 5) continue;
      const spoke1Iata = r1.a === hubIata ? r1.b : r1.a;
      const ap1 = world.airportsByIata.get(spoke1Iata);
      const m1 = ap1 ? world.metrosById.get(ap1.metroId) : undefined;
      if (!ap1 || !m1) continue;

      for (let j = i + 1; j < capped.length; j++) {
        const r2 = capped[j];
        if (!r2) continue;
        const spare2 = spareSeats.get(r2.id) ?? 0;
        if (spare2 < 5) continue;
        const spoke2Iata = r2.a === hubIata ? r2.b : r2.a;
        if (spoke2Iata === spoke1Iata) continue;
        const ap2 = world.airportsByIata.get(spoke2Iata);
        const m2 = ap2 ? world.metrosById.get(ap2.metroId) : undefined;
        if (!ap2 || !m2) continue;

        const directKm = Math.max(120, haversineKm(ap1.lat, ap1.lon, ap2.lat, ap2.lon));
        const viaKm = r1.stats.distanceKm + r2.stats.distanceKm;
        const detourRatio = viaKm / directKm;
        if (detourRatio > OPERATIONS.hubTransferMaxDetourRatio) continue;

        // Wave-bank synchronization boost: aligned wave banks connect cleanly inside 40-360 min window
        const w1 = r1.waveBank ?? 'auto';
        const w2 = r2.waveBank ?? 'auto';
        const waveMult =
          w1 !== 'auto' && w1 === w2 ? 1.28 : w1 === 'auto' || w2 === 'auto' ? 1.05 : 0.88;

        const detourPenalty = Math.max(0.35, 1.15 - (detourRatio - 1) * 1.8);
        const odMarket = computePairMarket(ap1, ap2, m1, m2, week, economyDemandMult);
        const freqFactor = Math.min(1.1, Math.sqrt(Math.min(r1.freqPerWeek, r2.freqPerWeek) / 7));
        const desiredTransferPax = Math.round(
          odMarket.totalDemandWeek *
            OPERATIONS.hubTransferBaseCaptureShare *
            tierMult *
            waveMult *
            detourPenalty *
            freqFactor,
        );

        const actualTransferPax = Math.min(
          desiredTransferPax,
          spareSeats.get(r1.id) ?? 0,
          spareSeats.get(r2.id) ?? 0,
        );
        if (actualTransferPax <= 0) continue;

        spareSeats.set(r1.id, (spareSeats.get(r1.id) ?? 0) - actualTransferPax);
        spareSeats.set(r2.id, (spareSeats.get(r2.id) ?? 0) - actualTransferPax);

        // Through-fare is discounted ~12% vs two separate point-to-point tickets, prorated by leg distance
        const throughFare = Math.round(odMarket.refFareUsd * 0.92);
        const totalTransferRev = actualTransferPax * throughFare;
        const leg1Share = r1.stats.distanceKm / Math.max(1, viaKm);
        const leg1Rev = Math.round(totalTransferRev * leg1Share);
        const leg2Rev = totalTransferRev - leg1Rev;

        const prev1 = byRoute.get(r1.id) ?? { connectingPax: 0, connectingRevenueUsd: 0 };
        prev1.connectingPax += actualTransferPax;
        prev1.connectingRevenueUsd += leg1Rev;
        byRoute.set(r1.id, prev1);

        const prev2 = byRoute.get(r2.id) ?? { connectingPax: 0, connectingRevenueUsd: 0 };
        prev2.connectingPax += actualTransferPax;
        prev2.connectingRevenueUsd += leg2Rev;
        byRoute.set(r2.id, prev2);

        byHub[hubIata] = (byHub[hubIata] ?? 0) + actualTransferPax;
      }
    }
  }

  return { byRoute, byHub };
}

/**
 * Generates deterministic 7-day visual timetable blocks (Monday = 0 .. Sunday = 6)
 * for an individual aircraft across all routes assigned to it.
 */
export function buildAircraftWeeklyTimetable(
  aircraft: Aircraft,
  routes: Route[],
): TimetableBlock[] {
  const assigned = routes.filter(
    (r) => r.aircraftId === aircraft.id || r.additionalAircraftIds?.includes(aircraft.id),
  );
  const blocks: TimetableBlock[] = [];
  const dayCursor = [6, 6, 6, 6, 6, 6, 6]; // tracks next free hour per day

  for (const r of assigned) {
    const numAc = 1 + (r.additionalAircraftIds?.length ?? 0);
    const freqForThisAc = Math.max(1, Math.round(r.freqPerWeek / numAc));
    const bhPerRt = Math.max(
      1.2,
      Number((r.stats.blockHoursPerWeek / Math.max(1, r.freqPerWeek)).toFixed(1)),
    );
    const wave = r.waveBank ?? 'auto';
    const prefStart = r.departureHour ?? defaultDepartureHourForWave(wave);
    const hasCurfew = isCurfewAirport(r.a) || isCurfewAirport(r.b);

    for (let f = 0; f < freqForThisAc; f++) {
      const day = Math.floor((f * 7) / freqForThisAc) % 7;
      const baseHour = Math.max(dayCursor[day] ?? 6, f < 7 ? prefStart : (dayCursor[day] ?? 6));
      const startHour = Math.min(23.5, baseHour);
      const durationHours = Math.min(bhPerRt, Math.max(1, 24 - startHour));
      dayCursor[day] = Math.min(24, startHour + durationHours + 0.5);

      const curfewConflict = hasCurfew && (startHour >= 23 || startHour < 6);
      blocks.push({
        day,
        startHour,
        durationHours,
        routeId: r.id,
        label: `${r.a}-${r.b}`,
        waveBank: wave,
        curfewConflict,
      });
    }
  }

  return blocks.sort((a, b) => a.day - b.day || a.startHour - b.startHour);
}

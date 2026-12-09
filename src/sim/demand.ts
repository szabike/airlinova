import { DEMAND, TIME } from '@/data/balance';
import type { Airport, Metro } from '@/data/types';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Concave reference fare in USD calibrated to ~$178 at 1,100 km. */
export function computeReferenceFareUsd(distanceKm: number): number {
  const d = Math.max(80, distanceKm);
  const raw =
    DEMAND.referenceFare.baseUsd +
    DEMAND.referenceFare.distanceCoeff * d ** DEMAND.referenceFare.distanceExponent;
  return Math.round(raw);
}

/** Logistic driving/rail leakage share (0..1); trips <650 km lose heavy demand to cars/rail. */
export function computeDrivingLeakage(distanceKm: number): number {
  const x = DEMAND.drivingSteepness * (distanceKm - DEMAND.drivingMidpointKm);
  // 1 / (1 + e^x) -> ~0.95 at 300km, 0.50 at 650km, ~0.05 at 1000km
  return 1 / (1 + Math.exp(x));
}

/** Smoothstep route maturity multiplier ramping from 0.45 -> 1.0 over 16 weeks. */
export function computeRouteMaturity(ageWeeks: number): number {
  const t = Math.max(0, Math.min(1, ageWeeks / TIME.routeMaturityWeeks));
  const smooth = t * t * (3 - 2 * t);
  return TIME.routeMaturityStartMultiplier + (1 - TIME.routeMaturityStartMultiplier) * smooth;
}

export interface PairMarket {
  distanceKm: number;
  refFareUsd: number;
  totalDemandWeek: number;
  leisureShare: number;
  businessShare: number;
  drivingLeakage: number;
}

/**
 * Gravity-model O&D passenger demand (both directions combined, pax/week).
 */
export function computePairMarket(
  a: Airport,
  b: Airport,
  metroA: Metro,
  metroB: Metro,
  weekOfYear: number,
  econDemandMultiplier: number,
): PairMarket {
  const distanceKm = Math.max(80, haversineKm(a.lat, a.lon, b.lat, b.lon));
  const refFareUsd = computeReferenceFareUsd(distanceKm);
  const drivingLeakage = computeDrivingLeakage(distanceKm);

  const wIdx = ((weekOfYear % 52) + 52) % 52;
  const seasonA = metroA.seasonality[wIdx] ?? 1;
  const seasonB = metroB.seasonality[wIdx] ?? 1;
  const seasonality = (seasonA + seasonB) / 2;

  // GDP wealth lift (log-scaled so wealthy metros generate higher air travel propensity)
  const avgGdp = (metroA.gdpPerCap + metroB.gdpPerCap) / 2;
  const gdpLift = Math.max(0.45, Math.min(2.1, (avgGdp / 32_000) ** 0.42));

  // Gateway & hub bonus for mega/major international endpoints
  const tierFactor = (t: Airport['tier']) =>
    t === 'mega' ? 1.32 : t === 'major' ? 1.12 : t === 'regional' ? 0.92 : 0.72;
  const gateway = Math.sqrt(tierFactor(a.tier) * tierFactor(b.tier));

  const tourism = Math.sqrt(metroA.tourism * metroB.tourism);

  const base =
    DEMAND.gravityConstant *
    metroA.pop ** DEMAND.popExponent *
    metroB.pop ** DEMAND.popExponent *
    (1 / distanceKm ** DEMAND.distExponent) *
    gdpLift *
    tourism *
    gateway *
    seasonality *
    econDemandMultiplier;

  // Apply driving leakage (cap leakage at 88% so short island/mountain hops still have air traffic)
  const effectiveAirShare = Math.max(0.12, 1 - drivingLeakage * 0.88);
  const totalDemandWeek = Math.max(40, Math.round(base * effectiveAirShare));

  // Business vs Leisure split: rises with GDP, hub status, and medium haul (<4,000 km)
  const gdpBiz = Math.min(0.28, (avgGdp / 65_000) * 0.24);
  const distBiz = distanceKm < 4_000 ? 0.14 : 0.08;
  const tourismPenalty = Math.max(0, (tourism - 1.1) * 0.16);
  const businessShare = Math.max(0.12, Math.min(0.58, 0.14 + gdpBiz + distBiz - tourismPenalty));
  const leisureShare = 1 - businessShare;

  return {
    distanceKm: Math.round(distanceKm),
    refFareUsd,
    totalDemandWeek,
    leisureShare,
    businessShare,
    drivingLeakage,
  };
}

export interface RouteOffer {
  id: string;
  fareUsd: number;
  freqPerWeek: number;
  quality: number; // 0..100
  maturityMultiplier: number;
}

/**
 * Hard fare ceiling response: smoothly reaches 0 at 3× reference fare (Section 1.1 / 6.3).
 */
export function fareDemandCap(fareRatio: number): number {
  if (fareRatio >= DEMAND.maxFareRatio) return 0;
  if (fareRatio <= 1) return 1;
  // Smooth taper to 0 at 3.0×
  const t = (fareRatio - 1) / (DEMAND.maxFareRatio - 1);
  return Math.max(0, 1 - t * t);
}

/**
 * Multinomial logit choice across competing offers + outside "no-fly" option,
 * evaluated separately for Leisure and Business passenger segments.
 * Returns captured demand per offer id.
 */
export function allocateDemandLogit(
  market: PairMarket,
  offers: readonly RouteOffer[],
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const o of offers) result[o.id] = 0;
  if (offers.length === 0 || market.totalDemandWeek <= 0) return result;

  const segments: { share: number; w: { price: number; quality: number; frequency: number } }[] = [
    { share: market.leisureShare, w: DEMAND.segmentWeights.leisure },
    { share: market.businessShare, w: DEMAND.segmentWeights.business },
  ];

  for (const seg of segments) {
    const segDemand = market.totalDemandWeek * seg.share;
    const exps: { id: string; exp: number; cap: number; maturity: number }[] = [];
    // Outside "no-fly" option utility calibrated so reference fare + typical quality captures ~80% of addressable demand
    const outsideExp = Math.exp(DEMAND.outsideOptionUtility);
    let sumExp = outsideExp;

    for (const offer of offers) {
      const ratio = Math.max(0.35, offer.fareUsd / Math.max(1, market.refFareUsd));
      const cap = fareDemandCap(ratio);
      if (cap <= 0 || offer.freqPerWeek <= 0) {
        exps.push({ id: offer.id, exp: 0, cap: 0, maturity: offer.maturityMultiplier });
        continue;
      }
      const qNorm = offer.quality / 50; // ~1.0 at quality 50, ~1.4 at quality 70
      const u =
        -seg.w.price * Math.log(ratio) +
        seg.w.quality * qNorm +
        seg.w.frequency * Math.log(1 + offer.freqPerWeek) * 0.45;
      const e = Math.exp(Math.max(-12, Math.min(12, u))) * cap;
      sumExp += e;
      exps.push({ id: offer.id, exp: e, cap, maturity: offer.maturityMultiplier });
    }

    for (const entry of exps) {
      const share = sumExp > 0 ? entry.exp / sumExp : 0;
      const prev = result[entry.id] ?? 0;
      result[entry.id] = prev + segDemand * share * entry.maturity;
    }
  }

  for (const key of Object.keys(result)) {
    result[key] = Math.round(result[key] ?? 0);
  }
  return result;
}

export function classifyRegion(lat: number, lon: number, countryId: string) {
  const middleEast = new Set([
    'AE',
    'QA',
    'SA',
    'OM',
    'BH',
    'KW',
    'IL',
    'JO',
    'LB',
    'IQ',
    'IR',
    'TR',
  ]);
  if (middleEast.has(countryId)) return 'Middle East' as const;
  if (lat >= 34 && lon >= -25 && lon <= 45) return 'Europe' as const;
  if (lon < -30) return lat >= 12 ? ('North America' as const) : ('South America' as const);
  if (lat < 35 && lon >= -20 && lon <= 52) return 'Africa' as const;
  if (lat < -8 && lon >= 110) return 'Oceania' as const;
  return 'Asia' as const;
}

/**
 * Ranks top route market opportunities from an origin airport (for the Demand Lens Route Finder).
 * Deduplicates by metro (keeps primary airport per metro) so cities aren't repeated,
 * and returns region, competition, and estimated weekly profit.
 */
export function computeMarketDossier(params: {
  origin: Airport;
  airports: readonly Airport[];
  metrosById: Map<string, Metro>;
  week: number;
  economyDemandMultiplier: number;
  playerServedKeys: Set<string>;
  competitorCountByPair: Map<string, number>;
  limit?: number;
}) {
  const {
    origin,
    airports,
    metrosById,
    week,
    economyDemandMultiplier,
    playerServedKeys,
    competitorCountByPair,
    limit = 60,
  } = params;

  const originMetro = metrosById.get(origin.metroId);
  if (!originMetro) return [];

  const tierRank: Record<string, number> = { mega: 0, major: 1, regional: 2, minor: 3 };
  const bestByMetro = new Map<
    string,
    {
      originIata: string;
      destIata: string;
      destCity: string;
      destCountry: string;
      destTier: string;
      region: ReturnType<typeof classifyRegion>;
      distanceKm: number;
      weeklyDemand: number;
      businessShare: number;
      leisureShare: number;
      refFareUsd: number;
      competitorCount: number;
      alreadyServed: boolean;
      estProfitWeek: number;
      opportunityScore: number;
      tierOrd: number;
      runwayM: number;
    }
  >();

  for (const dest of airports) {
    if (dest.iata === origin.iata) continue;
    if (dest.tier === 'minor') continue;
    const destMetro = metrosById.get(dest.metroId);
    if (!destMetro) continue;

    const market = computePairMarket(
      origin,
      dest,
      originMetro,
      destMetro,
      week,
      economyDemandMultiplier,
    );
    if (market.distanceKm < 260 || market.totalDemandWeek < 450) continue;

    const pairKey =
      origin.iata < dest.iata ? `${origin.iata}-${dest.iata}` : `${dest.iata}-${origin.iata}`;
    const competitorCount = competitorCountByPair.get(pairKey) ?? 0;
    const alreadyServed = playerServedKeys.has(pairKey);

    const compFactor = 1 / (1 + competitorCount * 0.45);
    const addressablePax = Math.min(3_200, Math.round(market.totalDemandWeek * 0.45 * compFactor));
    const estProfitWeek = Math.round(addressablePax * market.refFareUsd * 0.24 - 45_000);
    const opportunityScore = Math.round(
      (market.totalDemandWeek * market.refFareUsd * compFactor) / 1000,
    );

    const tierOrd = tierRank[dest.tier] ?? 2;
    const existing = bestByMetro.get(dest.metroId);
    if (
      !existing ||
      tierOrd < existing.tierOrd ||
      (tierOrd === existing.tierOrd && dest.runwayM > existing.runwayM)
    ) {
      bestByMetro.set(dest.metroId, {
        originIata: origin.iata,
        destIata: dest.iata,
        destCity: dest.city,
        destCountry: dest.countryId,
        destTier: dest.tier,
        region: classifyRegion(dest.lat, dest.lon, dest.countryId),
        distanceKm: market.distanceKm,
        weeklyDemand: market.totalDemandWeek,
        businessShare: market.businessShare,
        leisureShare: market.leisureShare,
        refFareUsd: market.refFareUsd,
        competitorCount,
        alreadyServed,
        estProfitWeek,
        opportunityScore,
        tierOrd,
        runwayM: dest.runwayM,
      });
    }
  }

  return Array.from(bestByMetro.values())
    .sort((a, b) => b.opportunityScore - a.opportunityScore)
    .slice(0, limit)
    .map(({ tierOrd: _t, runwayM: _r, ...rest }) => rest);
}

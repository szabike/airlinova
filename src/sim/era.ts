import type { GameEra, ScenarioId } from './types';

export interface EraMilestone {
  year: number;
  id: string;
  title: string;
  detail: string;
}

export const HISTORICAL_MILESTONES: readonly EraMilestone[] = [
  {
    year: 1958,
    id: 'ms-jet-age',
    title: 'Dawn of the Jet Age (1958)',
    detail:
      'Comet 4 and Boeing 707 enter transatlantic service, halving crossing times and igniting global air demand.',
  },
  {
    year: 1970,
    id: 'ms-widebody',
    title: 'Widebody Revolution (1970)',
    detail:
      'The 747 and twin-aisle trijets open mass intercontinental travel, slashing seat-mile costs on trunk corridors.',
  },
  {
    year: 1973,
    id: 'ms-oil-shock',
    title: '1973 Oil Crisis Fuel Shock',
    detail:
      'Global Jet-A prices surge sharply. Fuel-efficient airframes and fuel hedging protect margins.',
  },
  {
    year: 1978,
    id: 'ms-deregulation',
    title: 'Airline Deregulation Act (1978)',
    detail:
      'Fare controls lift and hub-and-spoke competition intensifies worldwide (+12% structural traffic growth).',
  },
  {
    year: 1988,
    id: 'ms-etops',
    title: 'ETOPS-180 Twinjet Era (1988)',
    detail:
      'Twin-engine widebodies like the 767 and A310 unlock long over-water crossings with lower maintenance overhead.',
  },
  {
    year: 2000,
    id: 'ms-lcc-boom',
    title: 'Low-Cost Carrier Boom (2000s)',
    detail:
      'Single-type high-density narrowbody fleets drive record leisure demand and intense short-haul fare competition.',
  },
  {
    year: 2011,
    id: 'ms-composites',
    title: 'Next-Gen Composite Widebodies (2011)',
    detail:
      '787 Dreamliner and A350 cut long-haul fuel burn by 20%, opening ultra-long thin point-to-point routes.',
  },
  {
    year: 2035,
    id: 'ms-saf-mandate',
    title: 'Global Sustainable Aviation Fuel Mandate (2035)',
    detail:
      'Environmental surcharges reward modern neo, MAX, E2, A350, and 787 fleets while penalizing older gas-guzzlers.',
  },
];

/**
 * Returns realistic historical demand & fuel multipliers for a given year in Historical Era.
 * Classic Era always returns neutral 1.0 multipliers.
 */
export function getHistoricalMacroMultipliers(
  era: GameEra,
  year: number,
  scenarioId?: ScenarioId,
): { demandMult: number; fuelFloorMult: number; label: string } {
  if (scenarioId === 'oil_shock_1973' && year >= 1973 && year <= 1975) {
    return { demandMult: 0.72, fuelFloorMult: 1.55, label: '1973 Oil Shock' };
  }
  if (era !== 'historical') {
    return { demandMult: 1.0, fuelFloorMult: 1.0, label: 'Modern Era' };
  }
  if (year < 1960) return { demandMult: 0.42, fuelFloorMult: 0.75, label: 'Prop & Early Jet Era' };
  if (year < 1970) return { demandMult: 0.58, fuelFloorMult: 0.8, label: 'Jet Age Expansion' };
  if (year >= 1973 && year <= 1975)
    return { demandMult: 0.68, fuelFloorMult: 1.48, label: '1973 Oil Crisis' };
  if (year < 1980) return { demandMult: 0.72, fuelFloorMult: 0.95, label: 'Widebody Decade' };
  if (year < 1990) return { demandMult: 0.84, fuelFloorMult: 0.95, label: 'Deregulation Boom' };
  if (year < 2000) return { demandMult: 0.94, fuelFloorMult: 0.92, label: 'Global Alliances' };
  if (year === 2020 || year === 2021)
    return { demandMult: 0.52, fuelFloorMult: 0.85, label: 'Global Travel Slump' };
  if (year < 2030) return { demandMult: 1.04, fuelFloorMult: 1.02, label: 'Modern Aviation' };
  if (year < 2040) return { demandMult: 1.15, fuelFloorMult: 1.12, label: 'SAF Transition Era' };
  return { demandMult: 1.24, fuelFloorMult: 1.18, label: 'Net-Zero Aviation' };
}

export interface ScenarioSpec {
  id: ScenarioId;
  title: string;
  badge: string;
  summary: string;
  homeAirportId: string;
  difficulty: 'relaxed' | 'standard' | 'hard' | 'brutal';
  era: GameEra;
  startYear: number;
  rivalsCount: number;
  targetDescription: string;
  startingCashOverride?: number;
}

export const SCENARIOS: readonly ScenarioSpec[] = [
  {
    id: 'freeplay',
    title: 'Freeplay Sandbox / Career',
    badge: 'Open Career',
    summary: 'Design your own airline from scratch at any of 4,009 global airports.',
    homeAirportId: 'VIE',
    difficulty: 'standard',
    era: 'classic',
    startYear: 2026,
    rivalsCount: 25,
    targetDescription: 'Build a global airline empire at your own pace.',
  },
  {
    id: 'lcc_disruptor',
    title: 'Low-Cost Disruptor',
    badge: 'Challenge · EU',
    summary:
      'Launch from Budapest (BUD) with $5M capital and high-density narrowbodies against 40 fierce rivals.',
    homeAirportId: 'BUD',
    difficulty: 'brutal',
    era: 'classic',
    startYear: 2026,
    rivalsCount: 40,
    targetDescription: 'Reach $100M valuation & 15 European routes within Year 3.',
  },
  {
    id: 'oil_shock_1973',
    title: '1973 Oil Shock Survivor',
    badge: 'Historical · 1972',
    summary:
      'Start in London (LHR) in 1972 right before global Jet-A prices surge. Hedge early and survive.',
    homeAirportId: 'LHR',
    difficulty: 'hard',
    era: 'historical',
    startYear: 1972,
    rivalsCount: 25,
    targetDescription: 'Stay solvent through 1976 with positive operating cash flow.',
  },
  {
    id: 'freight_king',
    title: 'Transpacific Freight King',
    badge: 'Cargo Only · ANC',
    summary:
      'Operate a pure airfreight carrier from Anchorage (ANC) linking Asian factories to North American hubs.',
    homeAirportId: 'ANC',
    difficulty: 'standard',
    era: 'classic',
    startYear: 2026,
    rivalsCount: 20,
    targetDescription: 'Reach $250M valuation flying dedicated freighters and cargo tenders.',
  },
  {
    id: 'island_hopper',
    title: 'Pacific Island Hopper',
    badge: 'STOL · NAN',
    summary:
      'Connect short-runway South Pacific islands from Nadi (NAN) using nimble turboprops and Twin Otters.',
    homeAirportId: 'NAN',
    difficulty: 'standard',
    era: 'classic',
    startYear: 2026,
    rivalsCount: 15,
    targetDescription: 'Serve 12 Pacific airports with >= 90% On-Time Performance.',
  },
  {
    id: 'weekly_seed',
    title: 'Weekly Deterministic Seed',
    badge: 'Leaderboard Seed',
    summary:
      'Identical world seed, fuel curve, and AI rivals shared by every player this calendar week.',
    homeAirportId: 'VIE',
    difficulty: 'standard',
    era: 'classic',
    startYear: 2026,
    rivalsCount: 25,
    targetDescription: 'Maximize Year-3 & Year-5 Airline Valuation on the shared weekly seed.',
  },
];

/** Deterministic shared seed derived from the current ISO calendar year + week number. */
export function computeWeeklyChallengeSeed(now = new Date()): number {
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  const weekNum = Math.floor(dayOfYear / 7) + 1;
  return now.getUTCFullYear() * 100 + weekNum;
}

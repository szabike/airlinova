import { AIRPORTS, BOARD, FINANCE } from '@/data/balance';
import type { SimWorldLookup } from './economics';
import { computeBalanceSheet } from './finance';
import type {
  Airline,
  BoardMandate,
  BoardObjective,
  BoardState,
  GameState,
  MandateType,
  SimEvent,
  WeeklyReport,
} from './types';

interface ObjectiveSpec {
  id: string;
  tier: BoardObjective['tier'];
  title: string;
  detail: string;
  rewardUsd: number;
  target: number;
  measure: (
    state: GameState,
    player: Airline,
    report: WeeklyReport | null,
    world: SimWorldLookup,
  ) => number;
}

function countCountries(player: Airline, world: SimWorldLookup): number {
  const s = new Set<string>();
  const home = world.airportsByIata.get(player.homeAirportId);
  if (home) s.add(home.countryId);
  for (const r of player.routes) {
    const a = world.airportsByIata.get(r.a);
    const b = world.airportsByIata.get(r.b);
    if (a) s.add(a.countryId);
    if (b) s.add(b.countryId);
  }
  return s.size;
}

function countAirports(player: Airline): number {
  const s = new Set<string>([player.homeAirportId]);
  for (const r of player.routes) {
    s.add(r.a);
    s.add(r.b);
  }
  return s.size;
}

function countProfitableConsecutiveWeeks(state: GameState): number {
  let streak = 0;
  for (let i = state.history.length - 1; i >= 0; i--) {
    if ((state.history[i]?.netProfit ?? 0) > 0) streak += 1;
    else break;
  }
  return streak;
}

function hasHubAtLeast(player: Airline, tierOrder: number): number {
  const order = { none: 0, focus: 1, hub: 2, major_hub: 3, gateway: 4 };
  return Object.values(player.hubs).some((h) => order[h] >= tierOrder) ? 1 : 0;
}

/** 22 tiered Board Objectives across Year 1, Year 2, Year 3, and Legacy tiers. */
export const OBJECTIVE_SPECS: readonly ObjectiveSpec[] = [
  // Year 1 · Strategic (6)
  {
    id: 'obj-first-departure',
    tier: 'Year 1 · Strategic',
    title: 'First Departure',
    detail: 'Launch your first scheduled commercial route.',
    rewardUsd: 250_000,
    target: 1,
    measure: (_s, p) => Math.min(1, p.routes.length),
  },
  {
    id: 'obj-in-the-black',
    tier: 'Year 1 · Strategic',
    title: 'In the Black',
    detail: 'Post a positive weekly net profit.',
    rewardUsd: 400_000,
    target: 1,
    measure: (_s, _p, r) => ((r?.pnl.netProfit ?? 0) > 0 ? 1 : 0),
  },
  {
    id: 'obj-growing-fleet',
    tier: 'Year 1 · Strategic',
    title: 'Growing Fleet',
    detail: 'Operate or hold orders for at least 3 aircraft.',
    rewardUsd: 500_000,
    target: 3,
    measure: (_s, p) => p.fleet.length,
  },
  {
    id: 'obj-network-builder',
    tier: 'Year 1 · Strategic',
    title: 'Network Builder',
    detail: 'Serve at least 5 distinct airports.',
    rewardUsd: 600_000,
    target: 5,
    measure: (_s, p) => countAirports(p),
  },
  {
    id: 'obj-route-network',
    tier: 'Year 1 · Strategic',
    title: 'Route Network',
    detail: 'Operate 6 active routes simultaneously.',
    rewardUsd: 750_000,
    target: 6,
    measure: (_s, p) => p.routes.length,
  },
  {
    id: 'obj-profitable-quarter',
    tier: 'Year 1 · Strategic',
    title: 'Profitable Quarter',
    detail: 'Deliver 13 consecutive profitable weeks.',
    rewardUsd: 1_200_000,
    target: 13,
    measure: (s) => countProfitableConsecutiveWeeks(s),
  },

  // Year 2 · Expansion (6)
  {
    id: 'obj-international',
    tier: 'Year 2 · Expansion',
    title: 'Cross-Border Carrier',
    detail: 'Fly scheduled service across 5 countries.',
    rewardUsd: 900_000,
    target: 5,
    measure: (_s, p, _r, w) => countCountries(p, w),
  },
  {
    id: 'obj-focus-city',
    tier: 'Year 2 · Expansion',
    title: 'Focus City Established',
    detail: 'Upgrade any airport to Focus City tier or higher.',
    rewardUsd: 1_000_000,
    target: 1,
    measure: (_s, p) => hasHubAtLeast(p, 1),
  },
  {
    id: 'obj-fuel-discipline',
    tier: 'Year 2 · Expansion',
    title: 'Fuel Discipline',
    detail: 'Activate 3 permanent Fuel Efficiency Programmes.',
    rewardUsd: 800_000,
    target: 3,
    measure: (_s, p) => p.efficiencyPrograms.length,
  },
  {
    id: 'obj-high-reliability',
    tier: 'Year 2 · Expansion',
    title: 'Clockwork Operations',
    detail: 'Achieve 90%+ On-Time Performance with 3+ routes.',
    rewardUsd: 950_000,
    target: 90,
    measure: (_s, p) => (p.routes.length >= 3 ? Math.round(p.otp) : 0),
  },
  {
    id: 'obj-codeshare-partner',
    tier: 'Year 2 · Expansion',
    title: 'Partner Network',
    detail: 'Sign a bilateral codeshare or join a global alliance.',
    rewardUsd: 850_000,
    target: 1,
    measure: (_s, p) => (p.codeshares.length > 0 || p.allianceId ? 1 : 0),
  },
  {
    id: 'obj-ten-aircraft',
    tier: 'Year 2 · Expansion',
    title: 'Mid-Size Carrier',
    detail: 'Expand your fleet to 10 aircraft.',
    rewardUsd: 1_500_000,
    target: 10,
    measure: (_s, p) => p.fleet.length,
  },

  // Year 3 · Global (5)
  {
    id: 'obj-alliance-member',
    tier: 'Year 3 · Global',
    title: 'Alliance Member',
    detail: 'Earn admission into one of the 5 global airline alliances.',
    rewardUsd: 1_800_000,
    target: 1,
    measure: (_s, p) => (p.allianceId ? 1 : 0),
  },
  {
    id: 'obj-hub-fortress',
    tier: 'Year 3 · Global',
    title: 'Hub Fortress',
    detail: 'Upgrade your primary base to Hub tier (10+ gates).',
    rewardUsd: 2_200_000,
    target: 1,
    measure: (_s, p) => hasHubAtLeast(p, 2),
  },
  {
    id: 'obj-ten-countries',
    tier: 'Year 3 · Global',
    title: 'Continental Reach',
    detail: 'Operate flights touching 10 distinct countries.',
    rewardUsd: 2_000_000,
    target: 10,
    measure: (_s, p, _r, w) => countCountries(p, w),
  },
  {
    id: 'obj-50k-pax',
    tier: 'Year 3 · Global',
    title: '50K Weekly Travelers',
    detail: 'Carry 50,000 passengers in a single week.',
    rewardUsd: 2_500_000,
    target: 50_000,
    measure: (_s, _p, r) => r?.kpis.paxPerWeek ?? 0,
  },
  {
    id: 'obj-5m-rev',
    tier: 'Year 3 · Global',
    title: '$5M Weekly Revenue',
    detail: 'Generate $5,000,000 in weekly top-line revenue.',
    rewardUsd: 2_500_000,
    target: 5_000_000,
    measure: (_s, _p, r) => r?.kpis.revenue ?? 0,
  },

  // Legacy (5)
  {
    id: 'obj-25-fleet',
    tier: 'Legacy',
    title: 'Major Fleet Operator',
    detail: 'Operate 25 aircraft across your global network.',
    rewardUsd: 4_000_000,
    target: 25,
    measure: (_s, p) => p.fleet.length,
  },
  {
    id: 'obj-reputation-85',
    tier: 'Legacy',
    title: 'Five-Star Flag Carrier',
    detail: 'Reach 85+ airline reputation.',
    rewardUsd: 3_000_000,
    target: 85,
    measure: (_s, p) => Math.round(p.reputation),
  },
  {
    id: 'obj-major-hub',
    tier: 'Legacy',
    title: 'Major Global Hub',
    detail: 'Upgrade an airport to Major Hub tier (15+ gates, 20+ routes).',
    rewardUsd: 5_000_000,
    target: 1,
    measure: (_s, p) => hasHubAtLeast(p, 3),
  },
  {
    id: 'obj-100m-cap',
    tier: 'Legacy',
    title: '$100M Market Cap',
    detail: 'Grow estimated airline market capitalization above $100M.',
    rewardUsd: 5_000_000,
    target: 100_000_000,
    measure: (s, p, _r, w) => {
      const trailingOp = s.history.reduce((sum, h) => sum + h.operatingProfit, 0);
      return computeBalanceSheet(p, w, trailingOp).marketCapUsd;
    },
  },
  {
    id: 'obj-20-countries',
    tier: 'Legacy',
    title: 'Intercontinental Icon',
    detail: 'Serve 20 countries worldwide.',
    rewardUsd: 6_000_000,
    target: 20,
    measure: (_s, p, _r, w) => countCountries(p, w),
  },
];

export function createInitialBoardState(): BoardState {
  return {
    mandate: null,
    mandateHistory: [],
    objectives: OBJECTIVE_SPECS.map((spec) => ({
      id: spec.id,
      tier: spec.tier,
      title: spec.title,
      detail: spec.detail,
      rewardUsd: spec.rewardUsd,
      progress: 0,
      target: spec.target,
    })),
    totalRewardsEarnedUsd: 0,
  };
}

function createQuarterMandate(
  state: GameState,
  player: Airline,
  report: WeeklyReport,
  world: SimWorldLookup,
): BoardMandate {
  const quarter = Math.floor((state.week - 1) / BOARD.mandateDurationWeeks) + 1;
  const types: MandateType[] = [
    'grow_pax',
    'fill_aircraft',
    'open_routes',
    'widen_margin',
    'new_country',
    'please_passengers',
  ];
  const type = types[(quarter - 2 + state.seed) % types.length] ?? 'grow_pax';
  const bonusUsd = Math.round(
    FINANCE.quarterlyMandateBonusUsd * BOARD.difficultyMandateScale[state.difficulty],
  );
  const endWeek = state.week + BOARD.mandateDurationWeeks - 1;

  if (type === 'grow_pax') {
    const base = Math.max(1_000, report.kpis.paxPerWeek);
    const target = Math.round(base * 1.25);
    return {
      id: `mandate-q${quarter}`,
      quarter,
      type,
      title: 'Grow Weekly Traffic +25%',
      detail: `Lift weekly passengers to ${target.toLocaleString('en-US')} pax/wk before Q${quarter} closes.`,
      startWeek: state.week,
      endWeek,
      baselineValue: base,
      targetValue: target,
      currentValue: report.kpis.paxPerWeek,
      unit: 'pax',
      bonusUsd,
      status: 'active',
    };
  }
  if (type === 'fill_aircraft') {
    const target = 78;
    return {
      id: `mandate-q${quarter}`,
      quarter,
      type,
      title: 'Fill Your Aircraft (78% Load)',
      detail: 'Achieve a network load factor of at least 78% before the quarter closes.',
      startWeek: state.week,
      endWeek,
      baselineValue: Math.round(report.kpis.loadFactor * 100),
      targetValue: target,
      currentValue: Math.round(report.kpis.loadFactor * 100),
      unit: 'pct',
      bonusUsd,
      status: 'active',
    };
  }
  if (type === 'open_routes') {
    const target = player.routes.length + 2;
    return {
      id: `mandate-q${quarter}`,
      quarter,
      type,
      title: 'Open 2 New Routes',
      detail: `Expand your active network to ${target} routes this quarter.`,
      startWeek: state.week,
      endWeek,
      baselineValue: player.routes.length,
      targetValue: target,
      currentValue: player.routes.length,
      unit: 'routes',
      bonusUsd,
      status: 'active',
    };
  }
  if (type === 'widen_margin') {
    const target = 12;
    return {
      id: `mandate-q${quarter}`,
      quarter,
      type,
      title: 'Widen Profit Margin to 12%',
      detail: 'Deliver a weekly net profit margin of at least 12% by quarter end.',
      startWeek: state.week,
      endWeek,
      baselineValue: Math.round(report.kpis.profitMarginPct),
      targetValue: target,
      currentValue: Math.round(report.kpis.profitMarginPct),
      unit: 'pct',
      bonusUsd,
      status: 'active',
    };
  }
  if (type === 'new_country') {
    const current = countCountries(player, world);
    const target = current + 1;
    return {
      id: `mandate-q${quarter}`,
      quarter,
      type,
      title: 'Enter a New Country',
      detail: `Expand scheduled flights to at least ${target} countries.`,
      startWeek: state.week,
      endWeek,
      baselineValue: current,
      targetValue: target,
      currentValue: current,
      unit: 'countries',
      bonusUsd,
      status: 'active',
    };
  }

  // please_passengers
  const target = Math.min(92, Math.max(75, Math.round(player.reputation) + 4));
  return {
    id: `mandate-q${quarter}`,
    quarter,
    type: 'please_passengers',
    title: `Reach ${target} Airline Reputation`,
    detail: `Improve OTP, service, and brand standing to reach ${target} reputation.`,
    startWeek: state.week,
    endWeek,
    baselineValue: Math.round(player.reputation),
    targetValue: target,
    currentValue: Math.round(player.reputation),
    unit: 'score',
    bonusUsd,
    status: 'active',
  };
}

function evaluateMandateValue(
  mandate: BoardMandate,
  player: Airline,
  report: WeeklyReport,
  world: SimWorldLookup,
): number {
  switch (mandate.type) {
    case 'grow_pax':
      return report.kpis.paxPerWeek;
    case 'fill_aircraft':
      return Math.round(report.kpis.loadFactor * 100);
    case 'open_routes':
      return player.routes.length;
    case 'widen_margin':
      return Math.round(report.kpis.profitMarginPct);
    case 'new_country':
      return countCountries(player, world);
    case 'please_passengers':
      return Math.round(player.reputation);
  }
}

export function stepBoardWeekly(
  state: GameState,
  report: WeeklyReport,
  world: SimWorldLookup,
): { events: SimEvent[] } {
  const events: SimEvent[] = [];
  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) return { events };

  // 1. Evaluate all 22 Board Objectives
  for (const spec of OBJECTIVE_SPECS) {
    const obj = state.board.objectives.find((o) => o.id === spec.id);
    if (!obj || obj.completedWeek !== undefined) continue;
    const progress = spec.measure(state, player, report, world);
    obj.progress = Math.min(obj.target, progress);
    if (progress >= obj.target) {
      obj.completedWeek = state.week;
      if (!state.sandbox) player.cash += obj.rewardUsd;
      state.board.totalRewardsEarnedUsd += obj.rewardUsd;
      events.push({
        id: `evt-obj-${obj.id}`,
        week: state.week,
        severity: 'info',
        title: `Objective achieved: ${obj.title}`,
        detail: `${obj.tier} milestone complete - Board awarded $${obj.rewardUsd.toLocaleString('en-US')}.`,
      });
    }
  }

  // 2. Evaluate active Quarterly Board Mandate (starts Q2 = week 14)
  const active = state.board.mandate;
  if (active && active.status === 'active') {
    active.currentValue = evaluateMandateValue(active, player, report, world);
    if (active.currentValue >= active.targetValue) {
      active.status = 'completed';
      if (!state.sandbox) player.cash += active.bonusUsd;
      state.board.totalRewardsEarnedUsd += active.bonusUsd;
      state.board.mandateHistory = [active, ...state.board.mandateHistory].slice(0, 12);
      state.board.mandate = null;
      events.push({
        id: `evt-mandate-win-${active.id}`,
        week: state.week,
        severity: 'important',
        title: `Q${active.quarter} Board Mandate Completed`,
        detail: `${active.title} achieved! $${active.bonusUsd.toLocaleString('en-US')} bonus credited to cash.`,
      });
    } else if (state.week >= active.endWeek) {
      active.status = 'failed';
      state.board.mandateHistory = [active, ...state.board.mandateHistory].slice(0, 12);
      state.board.mandate = null;
      events.push({
        id: `evt-mandate-fail-${active.id}`,
        week: state.week,
        severity: 'info',
        title: `Q${active.quarter} Board Mandate Missed`,
        detail: `${active.title} closed at ${active.currentValue}/${active.targetValue}. A new mandate begins next quarter.`,
      });
    }
  }

  // Spawn next quarterly mandate at the start of Q2+ (weeks 14, 27, 40, ...)
  const isQuarterStart =
    state.week >= BOARD.mandateStartWeek &&
    (state.week - BOARD.mandateStartWeek) % BOARD.mandateDurationWeeks === 0;
  if (!state.board.mandate && isQuarterStart) {
    const next = createQuarterMandate(state, player, report, world);
    state.board.mandate = next;
    events.push({
      id: `evt-mandate-new-${next.id}`,
      week: state.week,
      severity: 'info',
      title: `New Q${next.quarter} Board Mandate: ${next.title}`,
      detail: `${next.detail} Bonus: $${next.bonusUsd.toLocaleString('en-US')}.`,
    });
  }

  // Keep unused import lint happy while referencing AIRPORTS if needed
  void AIRPORTS;
  return { events };
}

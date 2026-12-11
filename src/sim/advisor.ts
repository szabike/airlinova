import { ADVISOR, AIRPORTS } from '@/data/balance';
import { getCompetitorsOnPair } from './competition';
import { getUsedSlotsAtAirport } from './economics';
import type { SimWorldLookup } from './economics';
import { getActiveHedgeCoverage } from './finance';
import { isCCheckDue, isDCheckDue } from './fleet';
import type { AdvisorTip, GameState } from './types';

const SEVERITY_ORDER: Record<AdvisorTip['severity'], number> = {
  critical: 0,
  important: 1,
  info: 2,
};

/**
 * Pure ranked Advisor rules engine (Section 4.3 & 6.11).
 * Explicitly skips pricing/load-factor nags for routes younger than 16 weeks (route maturity ramp).
 */
export function computeAdvisorTips(state: GameState, world: SimWorldLookup): AdvisorTip[] {
  const player = state.airlines.find((a) => a.isPlayer);
  if (!player) return [];

  const tips: AdvisorTip[] = [];

  // 1. Critical: Negative cash runway
  if (player.cash < 0 && !state.sandbox) {
    tips.push({
      id: 'adv-neg-cash',
      severity: 'critical',
      category: 'Finance',
      title: `Negative cash balance (${player.negativeCashWeeks}/6 wks to bankruptcy)`,
      why: 'Six consecutive weeks of negative cash triggers insolvency. Draw a working-capital loan, return an idle leased aircraft, or trim losing routes.',
      fixLabel: 'Open Loans',
      fixAction: { kind: 'open_finance', tab: 'loans' },
    });
  }

  // 2. Critical: Overdue heavy maintenance checks (C/D-check)
  for (const ac of player.fleet) {
    if (ac.status === 'maintenance' || ac.status === 'delivery') continue;
    if (isDCheckDue(ac) || isCCheckDue(ac)) {
      const checkType = isDCheckDue(ac) ? 'D-check' : 'C-check';
      tips.push({
        id: `adv-check-${ac.id}`,
        severity: 'critical',
        category: 'Fleet',
        title: `${ac.reg} overdue for ${checkType}`,
        why: `Operating past ${checkType} intervals degrades airline OTP and passenger reputation every week.`,
        fixLabel: 'Book check',
        fixAction: { kind: 'open_fleet', aircraftId: ac.id },
      });
    }
  }

  // 3. Critical/Important: Pilot shortfall
  const activeCount = player.fleet.filter((f) => f.status !== 'delivery').length;
  const requiredPilots = activeCount * 8;
  if (player.crew.pilots < requiredPilots) {
    const gap = requiredPilots - player.crew.pilots;
    tips.push({
      id: 'adv-pilot-shortfall',
      severity: 'critical',
      category: 'Operations',
      title: `Pilot shortfall of ${gap} flight crew`,
      why: 'Pilots carry 50% of your OTP morale weight and take 10 weeks to train. Start a training class immediately.',
      fixLabel: 'Hire & train',
      fixAction: { kind: 'open_operations' },
    });
  }

  // 4. Important: No aircraft or no routes yet
  if (player.fleet.length === 0) {
    tips.push({
      id: 'adv-no-fleet',
      severity: 'important',
      category: 'Fleet',
      title: 'Order your first aircraft',
      why: 'You start from scratch with 0 aircraft. Visit the Aircraft Market to lease or buy your first plane (or grab an instant-delivery used jet).',
      fixLabel: 'Order aircraft',
      fixAction: { kind: 'open_market' },
    });
  } else if (player.routes.length === 0) {
    tips.push({
      id: 'adv-no-routes',
      severity: 'important',
      category: 'Network',
      title: 'Launch your first route',
      why: 'Your aircraft is sitting idle on the ramp while weekly lease, crew, and gate rent continue accruing.',
      fixLabel: 'Open route',
      fixAction: { kind: 'open_route', origin: player.homeAirportId },
    });
  }

  // 5. Important: Idle aircraft on ramp
  const idleAircraft = player.fleet.filter((f) => f.status === 'idle');
  if (idleAircraft.length > 0 && player.routes.length > 0) {
    tips.push({
      id: 'adv-idle-ac',
      severity: 'important',
      category: 'Fleet',
      title: `${idleAircraft.length} idle aircraft burning fixed costs`,
      why: 'Unassigned aircraft still incur weekly lease/maintenance and crew payroll without generating ticket revenue.',
      fixLabel: 'Assign aircraft',
      fixAction: { kind: 'open_route', origin: player.homeAirportId },
    });
  }

  // 6. Important: Elevated fuel with low hedge coverage
  const hedgeCov = getActiveHedgeCoverage(player.fuelHedges);
  if (state.fuel.index >= ADVISOR.highFuelUnhedgedIndex && hedgeCov < 0.25) {
    tips.push({
      id: 'adv-fuel-unhedged',
      severity: 'important',
      category: 'Finance',
      title: `Jet-A fuel at ${state.fuel.index.toFixed(2)}× with ${Math.round(hedgeCov * 100)}% hedged`,
      why: 'Fuel is your largest operating expense. Lock a 13–26w hedge or invest in permanent fuel efficiency programmes.',
      fixLabel: 'Open Fuel & Hedging',
      fixAction: { kind: 'open_finance', tab: 'fuel' },
    });
  }

  // 7. Important: Rival liquidation sale active
  if (state.liquidationOffers.length > 0) {
    tips.push({
      id: 'adv-liquidation',
      severity: 'important',
      category: 'Competition',
      title: `${state.liquidationOffers.length} liquidation aircraft available at book value`,
      why: 'A collapsed rival is liquidating aircraft with zero delivery wait for 8 weeks.',
      fixLabel: 'View Liquidation',
      fixAction: { kind: 'open_competition', tab: 'liquidation' },
    });
  }

  // 8. Route pricing & competition checks - STRICTLY skipping routes younger than 16 weeks!
  for (const rt of player.routes) {
    if (rt.ageWeeks < ADVISOR.minRouteAgeWeeksForPricingTips) continue;

    const rivals = getCompetitorsOnPair(state, rt.a, rt.b, player.id);
    const undercuttingRival = rivals.find((rv) => rv.fareUsd < rt.fareUsd * 0.88);

    if (undercuttingRival && rt.stats.loadFactor < 0.72) {
      tips.push({
        id: `adv-farewar-${rt.id}`,
        severity: 'important',
        category: 'Competition',
        title: `${undercuttingRival.airlineName} is undercutting ${rt.a}–${rt.b}`,
        why: `Rival fare is $${undercuttingRival.fareUsd} vs your $${rt.fareUsd}, pulling load factor down to ${Math.round(rt.stats.loadFactor * 100)}%.`,
        fixLabel: 'Adjust route',
        fixAction: { kind: 'select_route', routeId: rt.id },
      });
    } else if (rt.stats.loadFactor < ADVISOR.lowLoadFactorThreshold) {
      tips.push({
        id: `adv-lowlf-${rt.id}`,
        severity: 'important',
        category: 'Route',
        title: `Low load factor on ${rt.a}–${rt.b} (${Math.round(rt.stats.loadFactor * 100)}%)`,
        why: `Mature route (${rt.ageWeeks}w) is flying well below break-even capacity. Lower fare closer to $${rt.stats.refFareUsd} reference or trim weekly frequency.`,
        fixLabel: 'Tune route',
        fixAction: { kind: 'select_route', routeId: rt.id },
      });
    } else if (
      rt.stats.loadFactor >= ADVISOR.highLoadFactorThreshold &&
      rt.fareUsd <= rt.stats.refFareUsd * 1.05
    ) {
      tips.push({
        id: `adv-underpriced-${rt.id}`,
        severity: 'info',
        category: 'Route',
        title: `Raise fare or frequency on ${rt.a}–${rt.b} (${Math.round(rt.stats.loadFactor * 100)}% full)`,
        why: 'Consistent 92%+ load leaves yield on the table (and invites aggressive competitors if left unchecked).',
        fixLabel: 'Optimize fare',
        fixAction: { kind: 'select_route', routeId: rt.id },
      });
    }
  }

  // 9. Gate congestion warnings
  for (const [iata, gates] of Object.entries(player.gates)) {
    if (gates <= 0) continue;
    const cap = gates * AIRPORTS.slotsPerGatePerWeek;
    const used = getUsedSlotsAtAirport(player, iata);
    if (cap > 0 && used / cap >= ADVISOR.gateCongestionThreshold) {
      tips.push({
        id: `adv-gates-${iata}`,
        severity: 'info',
        category: 'Network',
        title: `Gate slots ${Math.round((used / cap) * 100)}% full at ${iata}`,
        why: `${used} of ${cap} weekly slots used across ${gates} gate(s). Lease an extra gate before scheduling new departures.`,
        fixLabel: `Inspect ${iata}`,
        fixAction: { kind: 'open_airport', iata },
      });
    }
  }

  // 10. Alliance readiness tip
  if (!player.allianceId && player.routes.length >= 3) {
    tips.push({
      id: 'adv-alliance',
      severity: 'info',
      category: 'Competition',
      title: 'Eligible to join an airline alliance',
      why: 'Joining an alliance feeds +10% to +18% connecting passengers onto your routes.',
      fixLabel: 'View Alliances',
      fixAction: { kind: 'open_competition', tab: 'alliances' },
    });
  }

  // Touch world lookup to keep signature consistent for future airport-specific rules
  void world;

  return tips.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]).slice(0, 12);
}

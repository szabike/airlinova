import { EVENTS } from '@/data/balance';
import type { SimWorldLookup } from './economics';
import { nextFloat } from './rng';
import type { GameState, MapDisruption, SimEvent } from './types';

interface DisruptionTemplate {
  kind: MapDisruption['kind'];
  title: (city: string, iata: string) => string;
  detail: (city: string, iata: string) => string;
  severity: MapDisruption['severity'];
  minWeeks: number;
  maxWeeks: number;
  demandMult: number;
  otpPenalty: number;
}

const DISRUPTION_TEMPLATES: readonly DisruptionTemplate[] = [
  {
    kind: 'storm',
    title: (city) => `Severe Storm System — ${city}`,
    detail: (_city, iata) =>
      `Crosswinds and de-icing delays at ${iata} are cutting demand −14% and reducing OTP by 9 pts.`,
    severity: 'important',
    minWeeks: 2,
    maxWeeks: 3,
    demandMult: 0.86,
    otpPenalty: 9,
  },
  {
    kind: 'strike',
    title: (city) => `ATC Industrial Action — ${city}`,
    detail: (_city, iata) =>
      `Air traffic control staffing restrictions at ${iata} lower capacity and reduce OTP by 14 pts.`,
    severity: 'critical',
    minWeeks: 2,
    maxWeeks: 4,
    demandMult: 0.82,
    otpPenalty: 14,
  },
  {
    kind: 'runway',
    title: (_city, iata) => `Runway Resurfacing — ${iata}`,
    detail: (_city, iata) =>
      `Single-runway operations at ${iata} add taxi delays (−6 OTP) and trim traffic −8%.`,
    severity: 'important',
    minWeeks: 3,
    maxWeeks: 5,
    demandMult: 0.92,
    otpPenalty: 6,
  },
  {
    kind: 'ash',
    title: (city) => `Volcanic Ash Advisory — ${city}`,
    detail: (_city, iata) =>
      `Airspace rerouting around ${iata} disrupts schedules (−18% demand, −12 OTP).`,
    severity: 'critical',
    minWeeks: 2,
    maxWeeks: 3,
    demandMult: 0.82,
    otpPenalty: 12,
  },
  {
    kind: 'boom',
    title: (city) => `Global Expo & Tourism Surge — ${city}`,
    detail: (_city, iata) =>
      `Major international event drives +24% passenger demand into ${iata} for several weeks.`,
    severity: 'info',
    minWeeks: 4,
    maxWeeks: 6,
    demandMult: 1.24,
    otpPenalty: 0,
  },
];

export function stepWorldDisruptions(
  state: GameState,
  world: SimWorldLookup,
): { events: SimEvent[] } {
  const events: SimEvent[] = [];

  // Decrement active disruptions
  state.disruptions = state.disruptions
    .map((d) => ({ ...d, weeksLeft: d.weeksLeft - 1 }))
    .filter((d) => d.weeksLeft > 0);

  if (state.disruptions.length >= EVENTS.maxActiveDisruptions) {
    return { events };
  }

  const roll = nextFloat(state.rngState);
  state.rngState = roll.nextState;

  if (roll.value > EVENTS.weeklyDisruptionChance) {
    return { events };
  }

  // Prefer airports the player or major global hubs touch so disruptions feel meaningful on the map
  const player = state.airlines.find((a) => a.isPlayer);
  const playerAirports = new Set<string>();
  if (player) {
    playerAirports.add(player.homeAirportId);
    for (const r of player.routes) {
      playerAirports.add(r.a);
      playerAirports.add(r.b);
    }
  }

  const majorPool = Array.from(world.airportsByIata.values())
    .filter((ap) => ap.tier === 'mega' || ap.tier === 'major' || playerAirports.has(ap.iata))
    .slice(0, 60);

  if (majorPool.length === 0) return { events };

  const apRoll = nextFloat(state.rngState);
  state.rngState = apRoll.nextState;
  const tplRoll = nextFloat(state.rngState);
  state.rngState = tplRoll.nextState;
  const durRoll = nextFloat(state.rngState);
  state.rngState = durRoll.nextState;

  // 40% bias toward a player-network airport if player has routes, else global mega/major hub
  const usePlayerAp = playerAirports.size > 0 && apRoll.value < 0.4;
  const targetIataList = usePlayerAp ? Array.from(playerAirports) : majorPool.map((a) => a.iata);
  const chosenIata =
    targetIataList[Math.floor(apRoll.value * targetIataList.length) % targetIataList.length];
  const airport = chosenIata ? world.airportsByIata.get(chosenIata) : majorPool[0];
  const tpl =
    DISRUPTION_TEMPLATES[Math.floor(tplRoll.value * DISRUPTION_TEMPLATES.length)] ??
    DISRUPTION_TEMPLATES[0];

  if (!airport || !tpl) return { events };
  if (state.disruptions.some((d) => d.airportId === airport.iata)) return { events };

  const weeksLeft = tpl.minWeeks + Math.floor(durRoll.value * (tpl.maxWeeks - tpl.minWeeks + 1));

  const disruption: MapDisruption = {
    id: `dis-${state.week}-${airport.iata}`,
    kind: tpl.kind,
    title: tpl.title(airport.city, airport.iata),
    detail: tpl.detail(airport.city, airport.iata),
    airportId: airport.iata,
    lat: airport.lat,
    lon: airport.lon,
    severity: tpl.severity,
    weeksLeft,
    demandMult: tpl.demandMult,
    otpPenalty: tpl.otpPenalty,
  };

  state.disruptions.push(disruption);

  events.push({
    id: `evt-dis-${state.week}-${airport.iata}`,
    week: state.week,
    severity: disruption.severity,
    title: disruption.title,
    detail: `${disruption.detail} (${weeksLeft} wks)`,
    airportId: airport.iata,
  });

  return { events };
}

export function getPairDisruptionImpact(
  disruptions: readonly MapDisruption[],
  aIata: string,
  bIata: string,
): { demandMult: number; otpPenalty: number } {
  let demandMult = 1.0;
  let otpPenalty = 0;
  for (const d of disruptions) {
    if (d.airportId === aIata || d.airportId === bIata) {
      demandMult *= d.demandMult;
      otpPenalty += d.otpPenalty;
    }
  }
  return { demandMult, otpPenalty };
}

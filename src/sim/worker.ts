import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Metro } from '@/data/types';
import * as Comlink from 'comlink';
import { computeAdvisorTips } from './advisor';
import { getAirportMarketShare, getCompetitorsOnPair, routePairKey } from './competition';
import { computeMarketDossier } from './demand';
import { previewRoutePlan, recommendAircraftForPair } from './economics';
import type { SimWorldLookup } from './economics';
import {
  applyPlayerOrder,
  computeProjectedReport,
  createInitialGameState,
  stepWeek,
} from './engine';
import {
  checkLoanEligibility,
  compute12WeekForecast,
  computeBalanceSheet,
  computeByAirportFinancials,
  computeUnitEconomics,
} from './finance';
import type {
  AdvisorTip,
  AirportFinancialRow,
  BalanceSheet,
  GameState,
  LoanEligibility,
  NewGameConfig,
  RoutePreviewInput,
  RoutePreviewResult,
  RouteRecommendation,
  SimEvent,
  SimOrder,
  WeeklyReport,
} from './types';

const airports = airportsRaw as Airport[];
const metros = metrosRaw as Metro[];
const aircraftList = aircraftRaw as AircraftType[];

const worldLookup: SimWorldLookup = {
  airportsByIata: new Map(airports.map((a) => [a.iata, a])),
  metrosById: new Map(metros.map((m) => [m.id, m])),
  aircraftById: new Map(aircraftList.map((ac) => [ac.id, ac])),
  aircraftList,
};

const simApi = {
  createNewGame(config: NewGameConfig): GameState {
    return createInitialGameState(config, worldLookup);
  },

  applyOrder(
    state: GameState,
    order: SimOrder,
  ): { state: GameState; error?: string; event?: SimEvent } {
    return applyPlayerOrder(state, order, worldLookup);
  },

  step(
    state: GameState,
    orders: readonly SimOrder[],
  ): { state: GameState; report: WeeklyReport; events: SimEvent[] } {
    return stepWeek(state, orders, worldLookup);
  },

  previewRoute(state: GameState, input: RoutePreviewInput): RoutePreviewResult {
    const player = state.airlines.find((a) => a.isPlayer);
    if (!player) throw new Error('Player airline missing');
    const liveRivals =
      input.extraCompetitors ??
      getCompetitorsOnPair(state, input.a, input.b, player.id).map((r) => ({
        fareUsd: r.fareUsd,
        freqPerWeek: r.freqPerWeek,
        quality: r.quality,
      }));
    return previewRoutePlan(
      player,
      state.fuel.pricePerLiterUsd,
      state.week,
      state.economy.demandMultiplier,
      worldLookup,
      { ...input, extraCompetitors: liveRivals },
    );
  },

  recommendAircraft(state: GameState, a: string, b: string): RouteRecommendation[] {
    const player = state.airlines.find((al) => al.isPlayer);
    if (!player) return [];
    return recommendAircraftForPair(
      player,
      state.fuel.pricePerLiterUsd,
      state.week,
      state.economy.demandMultiplier,
      worldLookup,
      a,
      b,
    );
  },

  getProjectedReport(state: GameState): WeeklyReport {
    return computeProjectedReport(state, worldLookup);
  },

  getBalanceSheet(state: GameState): BalanceSheet {
    const player = state.airlines.find((al) => al.isPlayer);
    if (!player) throw new Error('Player missing');
    const recent = state.history.slice(-52);
    const annualizedOp =
      recent.length > 0
        ? (recent.reduce((s, h) => s + h.operatingProfit, 0) / recent.length) * 52
        : 0;
    return computeBalanceSheet(player, worldLookup, annualizedOp);
  },

  getByAirportFinancials(state: GameState): AirportFinancialRow[] {
    const player = state.airlines.find((al) => al.isPlayer);
    if (!player) return [];
    return computeByAirportFinancials(player, worldLookup);
  },

  get12WeekForecast(state: GameState) {
    return compute12WeekForecast(state, worldLookup);
  },

  getUnitEconomics(state: GameState) {
    const player = state.airlines.find((al) => al.isPlayer);
    if (!player) return null;
    return computeUnitEconomics(player, worldLookup);
  },

  checkLoan(
    state: GameState,
    principalUsd: number,
    termWeeks: number,
    collateralAircraftId?: string,
  ): LoanEligibility {
    const player = state.airlines.find((al) => al.isPlayer);
    if (!player) throw new Error('Player missing');
    return checkLoanEligibility({
      airline: player,
      economy: state.economy,
      history: state.history,
      world: worldLookup,
      principalUsd,
      termWeeks,
      collateralAircraftId,
    });
  },

  getAdvisorTips(state: GameState): AdvisorTip[] {
    return computeAdvisorTips(state, worldLookup);
  },

  getAirportMarketShare(state: GameState, iata: string) {
    return getAirportMarketShare(state, iata);
  },

  getMarketDossier(state: GameState, originIata: string) {
    const origin = worldLookup.airportsByIata.get(originIata);
    const player = state.airlines.find((a) => a.isPlayer);
    if (!origin || !player) return [];
    const playerServedKeys = new Set(player.routes.map((r) => routePairKey(r.a, r.b)));
    const compCounts = new Map<string, number>();
    for (const airline of state.airlines) {
      if (airline.isPlayer || airline.bankrupt || airline.liquidated) continue;
      for (const r of airline.routes) {
        const key = routePairKey(r.a, r.b);
        compCounts.set(key, (compCounts.get(key) ?? 0) + 1);
      }
    }
    return computeMarketDossier({
      origin,
      airports,
      metrosById: worldLookup.metrosById,
      week: state.week,
      economyDemandMultiplier: state.economy.demandMultiplier,
      playerServedKeys,
      competitorCountByPair: compCounts,
      limit: 30,
    });
  },
};

export type SimWorkerApi = typeof simApi;

Comlink.expose(simApi);

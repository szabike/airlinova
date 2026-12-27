import { RULESET_VERSION, SAVE_SCHEMA_VERSION } from '@/data/balance';
import type { GameState, SaveSlotSummary } from '@/sim/types';
import Dexie from 'dexie';
import type { EntityTable } from 'dexie';

export interface SaveRecord {
  slotId: string; // 'autosave' | 'slot-1' | 'slot-2' | 'slot-3'
  airlineName: string;
  homeAirportId: string;
  week: number;
  cash: number;
  routeCount: number;
  ruleset: string;
  schema: number;
  savedAt: string;
  state: GameState;
}

class AirlinovaDatabase extends Dexie {
  saves!: EntityTable<SaveRecord, 'slotId'>;

  constructor() {
    super('airlinova-airline-db');
    this.version(1).stores({
      saves: 'slotId, savedAt',
    });
  }
}

export const saveDb = new AirlinovaDatabase();

export const MANUAL_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;

export async function persistGameState(slotId: string, state: GameState): Promise<void> {
  const player = state.airlines.find((a) => a.isPlayer);
  const record: SaveRecord = {
    slotId,
    airlineName: player?.name ?? 'Airlinova',
    homeAirportId: player?.homeAirportId ?? 'VIE',
    week: state.week,
    cash: player?.cash ?? 0,
    routeCount: player?.routes.length ?? 0,
    ruleset: state.ruleset,
    schema: state.schema,
    savedAt: new Date().toISOString(),
    state,
  };
  await saveDb.saves.put(record);
}

export function migrateGameState(raw: GameState): GameState {
  const migrated: GameState = {
    ...raw,
    schema: SAVE_SCHEMA_VERSION,
    ruleset: raw.ruleset || RULESET_VERSION,
    availableCargoContracts: raw.availableCargoContracts ?? [],
    slotAuctions: raw.slotAuctions ?? [],
    availableCorpContracts: raw.availableCorpContracts ?? [],
    eraMilestonesShown: raw.eraMilestonesShown ?? [],
    airlines: raw.airlines.map((al) => ({
      ...al,
      mroHangars: al.mroHangars ?? {},
      retiredFleet: al.retiredFleet ?? [],
      cargoContracts: al.cargoContracts ?? [],
      corporateContracts: al.corporateContracts ?? [],
      ffp: al.ffp ?? { active: false, name: `${al.name} Miles`, members: 0, lounges: {} },
      serviceProfile: al.serviceProfile ?? {
        wifiTier: 'paid',
        ifeTier: 'byod',
        baggageFeeUsd: 0,
        seatPitchInches: 31,
      },
      fleet: al.fleet.map((ac) => ({
        ...ac,
        deliveredWeek: ac.deliveredWeek ?? 1,
        lifetimePax: ac.lifetimePax ?? 0,
        lifetimeCargoKg: ac.lifetimeCargoKg ?? 0,
        lifetimeRevenueUsd: ac.lifetimeRevenueUsd ?? 0,
      })),
    })),
  };
  return migrated;
}

export async function loadGameState(slotId: string): Promise<GameState | null> {
  const rec = await saveDb.saves.get(slotId);
  if (!rec) return null;
  return migrateGameState(rec.state);
}

export async function listSaveSlots(): Promise<SaveSlotSummary[]> {
  const all = await saveDb.saves.toArray();
  return all.map((r) => ({
    slotId: r.slotId,
    airlineName: r.airlineName,
    homeAirportId: r.homeAirportId,
    week: r.week,
    cash: r.cash,
    routeCount: r.routeCount,
    savedAt: r.savedAt,
    ruleset: r.ruleset,
  }));
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  await saveDb.saves.delete(slotId);
}

export function serializeSaveForExport(state: GameState): string {
  return JSON.stringify(
    {
      format: 'airlinova-save',
      ruleset: state.ruleset || RULESET_VERSION,
      schema: state.schema || SAVE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2,
  );
}

export function parseImportedSave(jsonText: string): GameState {
  const parsed = JSON.parse(jsonText) as { format?: string; state?: GameState };
  if (
    (parsed.format !== 'airlinova-save' && parsed.format !== 'meridian-save') ||
    !parsed.state ||
    !Array.isArray(parsed.state.airlines)
  ) {
    throw new Error('Invalid Airlinova save file.');
  }
  return migrateGameState(parsed.state);
}

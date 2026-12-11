import { FLEET } from '@/data/balance';
import type { SimWorldLookup } from '@/sim/economics';
import { defaultCabinConfig } from '@/sim/fleet';
import type { Aircraft, GameState } from '@/sim/types';

/**
 * Adds a ready leased 737-800 ('ac-1') to the player's fleet for unit tests
 * that start from a fresh zero-aircraft GameState and immediately test routing,
 * lease buyouts, or cabin configuration.
 */
export function addTestLeasedB738(state: GameState, world: SimWorldLookup, id = 'ac-1'): Aircraft {
  const player = state.airlines.find((a) => a.isPlayer);
  const b738 = world.aircraftById.get('b737-800');
  if (!player || !b738) {
    throw new Error('Expected player airline and b737-800 in world dataset');
  }
  const ac: Aircraft = {
    id,
    typeId: b738.id,
    reg: 'OE-ABA',
    ownership: 'leased',
    ageWeeks: 52,
    blockHours: 1_800,
    seatsEconomy: b738.seatsMax,
    cabinConfig: defaultCabinConfig(b738.seatsMax),
    status: 'idle',
    leaseWeekUsd: b738.leaseWeekUsd,
    leaseDepositUsd: b738.leaseWeekUsd * FLEET.leaseDepositWeeks,
    leaseRemainingWeeks: b738.minLeaseWeeks,
    deliveryWeeksLeft: 0,
    installments: [],
    hoursSinceCCheck: 1_800 % FLEET.cCheckBlockHours,
    weeksSinceCCheck: 52 % FLEET.cCheckWeeksInterval,
    hoursSinceDCheck: 1_800 % FLEET.dCheckBlockHours,
    weeksSinceDCheck: 52 % FLEET.dCheckWeeksInterval,
    maintenanceWeeksLeft: 0,
    routeIds: [],
  };
  player.fleet.push(ac);
  return ac;
}

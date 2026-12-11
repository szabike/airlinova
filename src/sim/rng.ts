/**
 * Pure, deterministic Mulberry32 PRNG.
 * Zero Math.random calls anywhere in src/sim - every draw advances an explicit
 * uint32 state stored inside GameState so saves and replays are 100% reproducible.
 */
export interface RngDraw {
  value: number; // [0, 1)
  nextState: number;
}

export function normalizeSeed(seed: number): number {
  const n = Math.trunc(seed) >>> 0;
  return n === 0 ? 0x9e3779b9 : n;
}

export function nextFloat(state: number): RngDraw {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: next };
}

/** Standard normal draw via Box-Muller using two deterministic uniform draws. */
export function nextNormal(state: number): RngDraw {
  const d1 = nextFloat(state);
  const d2 = nextFloat(d1.nextState);
  const u1 = Math.max(1e-9, d1.value);
  const u2 = d2.value;
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return { value: z, nextState: d2.nextState };
}

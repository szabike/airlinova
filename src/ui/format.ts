/**
 * Apple-HIG consistent money & metric formatting (true minus '−', pinned en-US commas).
 */
const INT_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatInt(n: number): string {
  return INT_FMT.format(Math.round(n));
}

export function formatMoneyCompact(amount: number, showSign = false): string {
  const neg = amount < 0;
  const abs = Math.abs(amount);
  let numStr: string;
  if (abs >= 1_000_000_000) {
    numStr = `$${(abs / 1_000_000_000).toFixed(2)}B`;
  } else if (abs >= 1_000_000) {
    numStr = `$${(abs / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 1_000) {
    numStr = `$${INT_FMT.format(Math.round(abs / 1_000))}K`;
  } else {
    numStr = `$${INT_FMT.format(Math.round(abs))}`;
  }
  if (neg) return `−${numStr}`;
  if (showSign && amount > 0) return `+${numStr}`;
  return numStr;
}

export function formatMoneyExact(amount: number, showSign = false): string {
  const neg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  const core = `$${INT_FMT.format(abs)}`;
  if (neg) return `−${core}`;
  if (showSign && amount > 0) return `+${core}`;
  return core;
}

export function formatDistance(km: number, unit: 'km' | 'mi'): string {
  if (unit === 'mi') {
    return `${INT_FMT.format(Math.round(km * 0.621371))} mi`;
  }
  return `${INT_FMT.format(Math.round(km))} km`;
}

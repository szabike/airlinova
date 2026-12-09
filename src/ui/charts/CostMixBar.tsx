import type { CostBucket } from '@/sim/types';
import { formatMoneyCompact } from '@/ui/format';

interface CostMixBarProps {
  costMix: Record<CostBucket, number>;
}

const BUCKET_META: { key: CostBucket; label: string; color: string; symbol: string }[] = [
  { key: 'fuel', label: 'Fuel', color: '#FF8D28', symbol: '●' },
  { key: 'crew', label: 'Crew', color: '#0088FF', symbol: '■' },
  { key: 'leases', label: 'Leases', color: '#5856D6', symbol: '▲' },
  { key: 'maintenance', label: 'Maint.', color: '#AF52DE', symbol: '◆' },
  { key: 'gatesAndFees', label: 'Gates & Fees', color: '#34C759', symbol: '▪' },
  { key: 'service', label: 'Service', color: '#32ADE6', symbol: '○' },
  { key: 'overhead', label: 'Overhead', color: '#8E8E93', symbol: '▫' },
  { key: 'loansAndTax', label: 'Loans & Tax', color: '#FF383C', symbol: '▼' },
];

export function CostMixBar({ costMix }: CostMixBarProps) {
  const entries = BUCKET_META.map((m) => ({
    ...m,
    amount: Math.max(0, costMix[m.key] ?? 0),
  })).filter((e) => e.amount > 0);

  const total = entries.reduce((s, e) => s + e.amount, 0);

  if (total <= 0) {
    return <p className="t-caption">No operating costs recorded yet.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div
        role="img"
        aria-label={`Weekly cost mix totaling ${formatMoneyCompact(total)}: ${entries
          .map((e) => `${e.label} ${Math.round((e.amount / total) * 100)}%`)
          .join(', ')}`}
        style={{
          display: 'flex',
          height: 14,
          borderRadius: 'var(--radius-capsule)',
          overflow: 'hidden',
          gap: 1.5,
          background: 'var(--fill-3)',
        }}
      >
        {entries.map((e) => (
          <div
            key={e.key}
            title={`${e.label}: ${formatMoneyCompact(e.amount)} (${Math.round((e.amount / total) * 100)}%)`}
            style={{
              width: `${(e.amount / total) * 100}%`,
              background: e.color,
              minWidth: 3,
            }}
          />
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))',
          gap: '6px 12px',
        }}
      >
        {entries.map((e) => (
          <div
            key={e.key}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
            }}
          >
            <span
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              className="t-caption"
            >
              <span style={{ color: e.color, fontSize: 10 }} aria-hidden="true">
                {e.symbol}
              </span>
              {e.label}
            </span>
            <span className="t-micro t-num" style={{ color: 'var(--label)' }}>
              {Math.round((e.amount / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

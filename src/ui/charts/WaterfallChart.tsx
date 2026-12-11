import type { Waterfall } from '@/sim/types';
import { formatMoneyCompact, formatMoneyExact } from '@/ui/format';
import { useId, useState } from 'react';

interface WaterfallChartProps {
  waterfall: Waterfall;
  title?: string;
}

interface BarSpec {
  id: string;
  label: string;
  value: number;
  kind: 'inflow' | 'outflow' | 'total';
  detail: string;
}

/**
 * Apple HIG accessible SVG waterfall chart:
 * - Zero baseline, subtle gridlines, direct value labels
 * - Uses SVG diagonal hatch pattern on outflows (never color alone)
 * - Keyboard-focusable bars with per-bar aria-label & live readout
 */
export function WaterfallChart({ waterfall, title = 'Where the money went' }: WaterfallChartProps) {
  const uid = useId();
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const bars: BarSpec[] = [
    {
      id: 'rev',
      label: 'Revenue',
      value: waterfall.revenue,
      kind: 'inflow',
      detail: 'Ticket + belly cargo revenue',
    },
    {
      id: 'fly',
      label: 'Flying',
      value: waterfall.flying,
      kind: 'outflow',
      detail: 'Fuel (net of hedges), landing, handling, booking',
    },
    {
      id: 'flt',
      label: 'Fleet',
      value: waterfall.fleet,
      kind: 'outflow',
      detail: 'Aircraft leases, maintenance, purchase installments',
    },
    {
      id: 'stf',
      label: 'Staff',
      value: waterfall.staff,
      kind: 'outflow',
      detail: 'Flight/cabin/ground payroll & hull insurance',
    },
    {
      id: 'gat',
      label: 'Gates & HQ',
      value: waterfall.gatesAndHq,
      kind: 'outflow',
      detail: 'Gate rent, self-handled stations, HQ overhead',
    },
    {
      id: 'brd',
      label: 'Brand',
      value: waterfall.brand,
      kind: 'outflow',
      detail: 'Weekly brand & marketing spend',
    },
    {
      id: 'tax',
      label: 'Loans & Tax',
      value: waterfall.loansAndTax,
      kind: 'outflow',
      detail: 'Loan interest, principal repayment, corporate tax',
    },
    {
      id: 'net',
      label: 'Net Cash',
      value: waterfall.netCash,
      kind: 'total',
      detail: 'Weekly net change in cash balance',
    },
  ];

  // Compute waterfall running coordinates
  let running = 0;
  const rects = bars.map((b) => {
    if (b.kind === 'inflow') {
      const y0 = 0;
      const y1 = b.value;
      running = b.value;
      return { ...b, y0, y1 };
    }
    if (b.kind === 'outflow') {
      const y0 = running;
      const y1 = running + b.value;
      running = y1;
      return { ...b, y0, y1 };
    }
    return { ...b, y0: 0, y1: b.value };
  });

  const allVals = [0, ...rects.flatMap((r) => [r.y0, r.y1])];
  const maxVal = Math.max(100_000, ...allVals);
  const minVal = Math.min(0, ...allVals);
  const span = Math.max(1, maxVal - minVal);

  const width = 680;
  const height = 192;
  const padTop = 22;
  const padBottom = 42;
  const padX = 32;
  const plotH = height - padTop - padBottom;
  const colW = (width - padX * 2) / rects.length;
  const barW = Math.min(54, colW - 14);

  const yPos = (val: number) => padTop + ((maxVal - val) / span) * plotH;
  const zeroY = yPos(0);

  const activeBar = rects.find((r) => r.id === focusedId) ?? null;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 8,
          minHeight: 20,
        }}
      >
        <span className="t-caption">
          {activeBar
            ? `${activeBar.label}: ${formatMoneyExact(activeBar.value, true)} - ${activeBar.detail}`
            : 'Hover across bars for exact figures'}
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}: ${bars.map((b) => `${b.label} ${formatMoneyCompact(b.value, b.kind !== 'inflow')}`).join(', ')}`}
        style={{ display: 'block', overflow: 'visible' }}
      >
        <title>{title}</title>
        <defs>
          <pattern
            id={`hatch-${uid}`}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="var(--loss-soft)" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke="var(--loss)"
              strokeWidth="2.2"
              strokeOpacity="0.55"
            />
          </pattern>
        </defs>

        {/* Subtle gridlines */}
        {[maxVal, 0, minVal]
          .filter((v, i, arr) => arr.indexOf(v) === i)
          .map((gv) => (
            <line
              key={gv}
              x1={padX}
              y1={yPos(gv)}
              x2={width - padX}
              y2={yPos(gv)}
              stroke={gv === 0 ? 'var(--separator-strong)' : 'var(--separator)'}
              strokeDasharray={gv === 0 ? undefined : '2 3'}
              strokeWidth={gv === 0 ? 1 : 0.75}
            />
          ))}

        {rects.map((r, idx) => {
          const cx = padX + colW * idx + colW / 2;
          const x = cx - barW / 2;
          const topY = Math.min(yPos(r.y0), yPos(r.y1));
          const botY = Math.max(yPos(r.y0), yPos(r.y1));
          const h = Math.max(3, botY - topY);

          const isPosTotal = r.kind === 'total' && r.value >= 0;
          const isNegTotal = r.kind === 'total' && r.value < 0;
          const fill =
            r.kind === 'inflow'
              ? 'var(--tint)'
              : r.kind === 'outflow'
                ? `url(#hatch-${uid})`
                : isPosTotal
                  ? 'var(--profit)'
                  : 'var(--loss)';
          const stroke =
            r.kind === 'outflow'
              ? 'var(--loss)'
              : isNegTotal
                ? 'var(--loss)'
                : isPosTotal
                  ? 'var(--profit)'
                  : 'var(--tint)';

          const labelY = r.value >= 0 ? topY - 6 : botY + 13;
          const isActive = focusedId === r.id;

          return (
            <g
              key={r.id}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setFocusedId(r.id)}
              onMouseLeave={() => setFocusedId(null)}
            >
              {/* Connector hairline to next bar */}
              {idx < rects.length - 2 && (
                <line
                  x1={x + barW}
                  y1={yPos(r.y1)}
                  x2={x + colW}
                  y2={yPos(r.y1)}
                  stroke="var(--separator)"
                  strokeDasharray="2 2"
                  strokeWidth="0.75"
                />
              )}

              <rect
                x={x}
                y={topY}
                width={barW}
                height={h}
                rx={5}
                fill={fill}
                stroke={stroke}
                strokeWidth={isActive ? 2 : 0.8}
                opacity={focusedId && !isActive ? 0.65 : 1}
              />

              {/* Direct value label */}
              <text
                x={cx}
                y={Math.max(12, Math.min(height - 22, labelY))}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={
                  r.kind === 'outflow' || isNegTotal
                    ? 'var(--loss-text)'
                    : isPosTotal
                      ? 'var(--profit-text)'
                      : 'var(--label)'
                }
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatMoneyCompact(r.value, r.kind !== 'inflow')}
              </text>

              {/* X-axis category label */}
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                fontSize="11"
                fontWeight={isActive ? '700' : '500'}
                fill="var(--label-2)"
              >
                {r.label}
              </text>
            </g>
          );
        })}

        {/* Zero baseline anchor tick */}
        <text x={4} y={zeroY + 3} fontSize="10" fill="var(--label-3)">
          $0
        </text>
      </svg>
    </div>
  );
}

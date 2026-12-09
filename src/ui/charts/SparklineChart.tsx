interface SparklineChartProps {
  values: readonly number[];
  label: string;
  color?: string;
  height?: number;
  showZeroLine?: boolean;
}

export function SparklineChart({
  values,
  label,
  color = 'var(--tint)',
  height = 56,
  showZeroLine = false,
}: SparklineChartProps) {
  const data = values.length >= 2 ? values : [...values, values[0] ?? 0];
  const width = 260;
  const pad = 6;
  const minV = Math.min(showZeroLine ? 0 : Number.POSITIVE_INFINITY, ...data);
  const maxV = Math.max(showZeroLine ? 0 : Number.NEGATIVE_INFINITY, ...data);
  const span = Math.max(1e-6, maxV - minV);

  const pts = data.map((v, i) => {
    const x = pad + (i / Math.max(1, data.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - minV) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const zeroY = height - pad - ((0 - minV) / span) * (height - pad * 2);

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      style={{ display: 'block' }}
    >
      <title>{label}</title>
      {showZeroLine && (
        <line
          x1={pad}
          y1={zeroY}
          x2={width - pad}
          y2={zeroY}
          stroke="var(--separator)"
          strokeDasharray="2 2"
          strokeWidth="0.9"
        />
      )}
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
}

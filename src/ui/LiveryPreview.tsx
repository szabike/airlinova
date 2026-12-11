import type { LiveryDesign, LiveryTemplate } from '@/sim/types';
import { useId } from 'react';

export const LIVERY_TEMPLATES: readonly { id: LiveryTemplate; label: string }[] = [
  { id: 'classic', label: 'Classic Cheatline' },
  { id: 'eurowhite', label: 'Eurowhite' },
  { id: 'wave', label: 'Sweeping Wave' },
  { id: 'slash', label: 'Forward Slash' },
  { id: 'dualtone', label: 'Dual-Tone' },
  { id: 'stripes', label: 'Retro Stripes' },
  { id: 'gradient', label: 'Gradient Tail' },
];

export const LIVERY_SWATCHES: readonly string[] = [
  '#0071E3',
  '#0B1F3A',
  '#D41F27',
  '#0D7C3E',
  '#D97706',
  '#6366F1',
  '#0EA5E9',
  '#1C1C1E',
  '#E5E7EB',
  '#F59E0B',
];

export function defaultLiveryDesign(primary = '#0071E3'): LiveryDesign {
  return {
    template: 'wave',
    primary,
    secondary: '#0B1F3A',
    accent: '#38BDF8',
    engineColor: primary,
    wingletColor: primary,
  };
}

export interface LiveryAircraftSvgProps {
  design: LiveryDesign;
  airlineName: string;
  width?: number;
}

/**
 * Desktop-first vector aircraft side-profile preview with independent fuselage template,
 * vertical stabilizer tail fin, engine nacelle, and winglet color layers.
 */
export function LiveryAircraftSvg({
  design,
  airlineName,
  width = 480,
}: LiveryAircraftSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bodyClip = `fuselage-clip-${uid}`;
  const tailClip = `tail-clip-${uid}`;
  const tailGrad = `tail-grad-${uid}`;

  return (
    <svg
      width="100%"
      viewBox="0 0 560 200"
      style={{ maxWidth: width, height: 'auto', display: 'block', margin: '0 auto' }}
      role="img"
      aria-label={`${airlineName} aircraft livery preview (${design.template})`}
    >
      <defs>
        {/* Fuselage silhouette clip */}
        <clipPath id={bodyClip}>
          <path d="M 86 108 L 434 102 C 474 102 514 114 524 128 C 527 134 522 142 508 144 L 444 146 L 136 144 L 68 124 C 66 116 74 109 86 108 Z" />
        </clipPath>
        {/* Vertical tail fin clip */}
        <clipPath id={tailClip}>
          <path d="M 94 114 L 54 34 C 52 28 58 24 66 24 L 96 24 C 102 24 106 28 110 34 L 154 112 Z" />
        </clipPath>
        <linearGradient id={tailGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={design.primary} />
          <stop offset="55%" stopColor={design.secondary} />
          <stop offset="100%" stopColor={design.accent} />
        </linearGradient>
      </defs>

      {/* Subtle runway ground shadow */}
      <ellipse cx="290" cy="176" rx="196" ry="7" fill="currentColor" opacity="0.12" />

      {/* Vertical stabilizer (tail fin) */}
      <g clipPath={`url(#${tailClip})`}>
        <rect
          x="46"
          y="20"
          width="116"
          height="98"
          fill={design.template === 'gradient' ? `url(#${tailGrad})` : design.primary}
        />
        {design.template === 'wave' && (
          <path
            d="M 48 92 C 74 68 110 86 156 54 L 156 116 L 48 116 Z"
            fill={design.accent}
            opacity="0.9"
          />
        )}
        {design.template === 'slash' && (
          <>
            <polygon points="48,116 118,22 138,22 72,116" fill={design.accent} />
            <polygon points="78,116 144,22 158,22 96,116" fill={design.secondary} />
          </>
        )}
        {design.template === 'stripes' && (
          <>
            <rect x="46" y="48" width="120" height="10" fill={design.secondary} />
            <rect x="46" y="64" width="120" height="8" fill={design.accent} />
          </>
        )}
        {design.template === 'dualtone' && (
          <polygon points="46,74 156,52 156,118 46,118" fill={design.secondary} />
        )}
        {design.template === 'classic' && (
          <path d="M 62 34 L 128 112 L 106 112 L 50 42 Z" fill={design.accent} opacity="0.92" />
        )}
        {/* Minimal delta emblem on tail */}
        <polygon points="94,48 80,76 95,69 110,76" fill="#FFFFFF" opacity="0.92" />
      </g>
      <path
        d="M 94 114 L 54 34 C 52 28 58 24 66 24 L 96 24 C 102 24 106 28 110 34 L 154 112 Z"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="1.2"
      />

      {/* Main fuselage base */}
      <g clipPath={`url(#${bodyClip})`}>
        <rect x="60" y="96" width="474" height="58" fill="#F8FAFC" />

        {/* Template artwork clipped to fuselage */}
        {design.template === 'classic' && (
          <>
            <rect x="60" y="122" width="474" height="7" fill={design.primary} />
            <rect x="60" y="129" width="474" height="3" fill={design.accent} />
            <rect x="60" y="135" width="474" height="16" fill="#CBD5E1" opacity="0.45" />
          </>
        )}
        {design.template === 'eurowhite' && (
          <rect x="60" y="136" width="474" height="16" fill={design.secondary} opacity="0.16" />
        )}
        {design.template === 'wave' && (
          <>
            <path
              d="M 60 128 C 160 108 260 148 390 124 C 450 112 496 122 534 130 L 534 154 L 60 154 Z"
              fill={design.primary}
            />
            <path
              d="M 60 133 C 165 114 265 152 395 129 C 452 119 496 127 534 134 L 534 140 L 60 140 Z"
              fill={design.accent}
            />
          </>
        )}
        {design.template === 'slash' && (
          <>
            <polygon points="105,152 182,96 214,96 138,152" fill={design.primary} />
            <polygon points="146,152 222,96 238,96 164,152" fill={design.accent} />
            <rect x="60" y="136" width="474" height="16" fill={design.secondary} />
          </>
        )}
        {design.template === 'dualtone' && (
          <>
            <rect x="60" y="129" width="474" height="24" fill={design.secondary} />
            <rect x="60" y="126" width="474" height="3.5" fill={design.accent} />
          </>
        )}
        {design.template === 'stripes' && (
          <>
            <rect x="60" y="119" width="474" height="4" fill={design.primary} />
            <rect x="60" y="124" width="474" height="3.5" fill={design.secondary} />
            <rect x="60" y="128.5" width="474" height="3" fill={design.accent} />
          </>
        )}
        {design.template === 'gradient' && (
          <path
            d="M 60 96 L 240 96 L 190 154 L 60 154 Z"
            fill={`url(#${tailGrad})`}
            opacity="0.92"
          />
        )}

        {/* Subtle underside shading */}
        <rect x="60" y="140" width="474" height="10" fill="#0F172A" opacity="0.12" />
      </g>

      {/* Fuselage outline */}
      <path
        d="M 86 108 L 434 102 C 474 102 514 114 524 128 C 527 134 522 142 508 144 L 444 146 L 136 144 L 68 124 C 66 116 74 109 86 108 Z"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1.3"
      />

      {/* Cockpit windows */}
      <path
        d="M 484 113 L 502 117 L 500 123 L 482 120 Z"
        fill="#0F172A"
        opacity="0.86"
      />

      {/* Cabin window line */}
      <line
        x1="168"
        y1="118"
        x2="458"
        y2="115"
        stroke="#0F172A"
        strokeWidth="3.2"
        strokeDasharray="4 4.5"
        strokeLinecap="round"
        opacity="0.58"
      />

      {/* Airline title along forward fuselage */}
      <text
        x="348"
        y="112"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="700"
        letterSpacing="0.06em"
        fill={design.template === 'gradient' ? '#0F172A' : design.secondary}
      >
        {airlineName.toUpperCase().slice(0, 18)}
      </text>

      {/* Wing & independent Winglet layer */}
      <path d="M 244 134 L 352 134 L 298 148 L 222 146 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="0.9" />
      <path d="M 222 146 L 204 126 L 214 124 L 232 145 Z" fill={design.wingletColor} />

      {/* Independent Engine nacelle layer */}
      <g>
        <rect
          x="278"
          y="141"
          width="46"
          height="19"
          rx="8"
          fill={design.engineColor}
          stroke="#0F172A"
          strokeOpacity="0.25"
          strokeWidth="1"
        />
        <rect x="317" y="143" width="6" height="15" rx="2.5" fill="#E2E8F0" />
        <rect x="275" y="145" width="7" height="11" rx="2" fill="#334155" />
      </g>
    </svg>
  );
}

export interface TailBadgeProps {
  design?: LiveryDesign;
  fallbackColor?: string;
  size?: number;
}

/** Crisp miniature tail-fin badge for fleet rows, route lists, and leaderboards. */
export function TailBadge({ design, fallbackColor = '#0071E3', size = 20 }: TailBadgeProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clip = `tb-clip-${uid}`;
  const d = design ?? defaultLiveryDesign(fallbackColor);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      style={{ flexShrink: 0, display: 'inline-block' }}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clip}>
          <path d="M 7 25 L 3 5 C 2.8 3.6 3.8 2.5 5.4 2.5 L 13.5 2.5 C 14.8 2.5 15.8 3.4 16.6 4.8 L 25 25 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect x="0" y="0" width="28" height="28" fill={d.primary} />
        <path d="M 0 18 C 8 12 16 18 28 10 L 28 28 L 0 28 Z" fill={d.accent} opacity="0.88" />
        <polygon points="12,8 9,15 12.2,13.4 15.4,15" fill="#FFFFFF" opacity="0.92" />
      </g>
      <path
        d="M 7 25 L 3 5 C 2.8 3.6 3.8 2.5 5.4 2.5 L 13.5 2.5 C 14.8 2.5 15.8 3.4 16.6 4.8 L 25 25 Z"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="1"
      />
    </svg>
  );
}

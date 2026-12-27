import type { AircraftClass } from '@/data/types';
import type { LiveryDesign, LiveryEmblem, LiveryFinish, LiveryTemplate } from '@/sim/types';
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

export const LIVERY_EMBLEMS: readonly { id: LiveryEmblem; label: string }[] = [
  { id: 'wings', label: 'Wings' },
  { id: 'globe', label: 'Globe' },
  { id: 'star', label: 'North Star' },
  { id: 'compass', label: 'Compass' },
  { id: 'crown', label: 'Crown' },
  { id: 'bolt', label: 'Swift Bolt' },
  { id: 'none', label: 'Clean' },
];

export const LIVERY_FINISHES: readonly { id: LiveryFinish; label: string }[] = [
  { id: 'gloss', label: 'Gloss White' },
  { id: 'metallic', label: 'Brushed Metal' },
  { id: 'matte', label: 'Matte Satin' },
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
    bellyColor: '#CBD5E1',
    emblem: 'wings',
    finish: 'gloss',
  };
}

export interface LiveryAircraftSvgProps {
  design: LiveryDesign;
  airlineName: string;
  aircraftClass?: AircraftClass;
  width?: number;
}

function TailEmblemGlyph({ emblem }: { emblem: LiveryEmblem }) {
  if (emblem === 'none') return null;
  if (emblem === 'globe') {
    return (
      <g stroke="#FFFFFF" strokeWidth="2" fill="none" opacity="0.92">
        <circle cx="94" cy="63" r="13" />
        <ellipse cx="94" cy="63" rx="6" ry="13" />
        <line x1="81" y1="63" x2="107" y2="63" />
      </g>
    );
  }
  if (emblem === 'star') {
    return (
      <polygon
        points="94,46 98,58 110,62 98,66 94,78 90,66 78,62 90,58"
        fill="#FFFFFF"
        opacity="0.94"
      />
    );
  }
  if (emblem === 'compass') {
    return (
      <g opacity="0.94">
        <polygon points="94,47 101,62 94,77 87,62" fill="#FFFFFF" />
        <circle cx="94" cy="62" r="3" fill="#0F172A" />
      </g>
    );
  }
  if (emblem === 'crown') {
    return (
      <path
        d="M 80 73 L 83 56 L 90 64 L 94 52 L 98 64 L 105 56 L 108 73 Z"
        fill="#FFFFFF"
        opacity="0.94"
      />
    );
  }
  if (emblem === 'bolt') {
    return (
      <polygon points="98,46 82,65 93,65 89,80 106,60 95,60" fill="#FFFFFF" opacity="0.94" />
    );
  }
  // Default 'wings' delta
  return <polygon points="94,48 80,76 95,69 110,76" fill="#FFFFFF" opacity="0.92" />;
}

/**
 * Livery Studio 2.0 multi-airframe vector side-profile renderer.
 * Adapts fuselage geometry across Narrowbody, Widebody, Double-Decker Flagship,
 * High-Wing Turboprop, and Dedicated Freighter (no cabin windows + cargo door markings).
 */
export function LiveryAircraftSvg({
  design,
  airlineName,
  aircraftClass = 'narrow',
  width = 480,
}: LiveryAircraftSvgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bodyClip = `fuselage-clip-${uid}`;
  const tailClip = `tail-clip-${uid}`;
  const tailGrad = `tail-grad-${uid}`;
  const metalGrad = `metal-grad-${uid}`;

  const isFlagship = aircraftClass === 'flagship';
  const isTurboprop = aircraftClass === 'turboprop';
  const isFreighter = aircraftClass === 'freighter';
  const isWide = aircraftClass === 'wide' || isFlagship;

  const fuselagePath = isFlagship
    ? 'M 84 104 L 424 90 C 468 90 510 105 524 126 C 528 134 522 144 506 146 L 444 148 L 136 146 L 66 124 C 64 114 72 106 84 104 Z'
    : isTurboprop
      ? 'M 94 112 L 420 108 C 458 108 494 118 506 130 C 508 135 504 141 492 143 L 434 144 L 142 142 L 82 126 C 80 118 86 113 94 112 Z'
      : 'M 86 108 L 434 102 C 474 102 514 114 524 128 C 527 134 522 142 508 144 L 444 146 L 136 144 L 68 124 C 66 116 74 109 86 108 Z';

  const baseBodyFill =
    design.finish === 'metallic'
      ? `url(#${metalGrad})`
      : design.finish === 'matte'
        ? '#EEF2F6'
        : '#F8FAFC';

  const emblem: LiveryEmblem = design.emblem ?? 'wings';
  const displayTitle = (design.billboardText?.trim() || airlineName || 'AIRLINOVA')
    .toUpperCase()
    .slice(0, 18);

  return (
    <svg
      width="100%"
      viewBox="0 0 560 200"
      style={{ maxWidth: width, height: 'auto', display: 'block', margin: '0 auto' }}
      role="img"
      aria-label={`${airlineName} ${aircraftClass} aircraft livery preview (${design.template})`}
    >
      <defs>
        <clipPath id={bodyClip}>
          <path d={fuselagePath} />
        </clipPath>
        <clipPath id={tailClip}>
          <path d="M 94 114 L 54 34 C 52 28 58 24 66 24 L 96 24 C 102 24 106 28 110 34 L 154 112 Z" />
        </clipPath>
        <linearGradient id={tailGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={design.primary} />
          <stop offset="55%" stopColor={design.secondary} />
          <stop offset="100%" stopColor={design.accent} />
        </linearGradient>
        <linearGradient id={metalGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="45%" stopColor="#CBD5E1" />
          <stop offset="70%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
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
        <TailEmblemGlyph emblem={emblem} />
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
        <rect x="60" y="86" width="474" height="68" fill={baseBodyFill} />

        {/* Template artwork clipped to fuselage */}
        {design.template === 'classic' && (
          <>
            <rect x="60" y="122" width="474" height="7" fill={design.primary} />
            <rect x="60" y="129" width="474" height="3" fill={design.accent} />
            <rect x="60" y="135" width="474" height="16" fill={design.bellyColor ?? '#CBD5E1'} opacity="0.55" />
          </>
        )}
        {design.template === 'eurowhite' && (
          <rect
            x="60"
            y="136"
            width="474"
            height="16"
            fill={design.bellyColor ?? design.secondary}
            opacity="0.22"
          />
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
            <polygon points="105,152 182,88 214,88 138,152" fill={design.primary} />
            <polygon points="146,152 222,88 238,88 164,152" fill={design.accent} />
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
            d="M 60 88 L 240 88 L 190 154 L 60 154 Z"
            fill={`url(#${tailGrad})`}
            opacity="0.92"
          />
        )}

        {/* Gloss top specular highlight */}
        {design.finish !== 'matte' && (
          <rect x="90" y="102" width="410" height="4" fill="#FFFFFF" opacity="0.35" />
        )}
        <rect x="60" y="140" width="474" height="10" fill="#0F172A" opacity="0.12" />
      </g>

      {/* Fuselage outline */}
      <path
        d={fuselagePath}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="1.3"
      />

      {/* Cockpit windows */}
      <path
        d={
          isFlagship
            ? 'M 476 104 L 496 109 L 494 115 L 474 111 Z'
            : 'M 484 113 L 502 117 L 500 123 L 482 120 Z'
        }
        fill="#0F172A"
        opacity="0.86"
      />

      {/* Cabin windows (hidden on Freighters; dual deck on Flagships!) */}
      {!isFreighter && (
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
      )}
      {isFlagship && (
        <line
          x1="210"
          y1="106"
          x2="444"
          y2="103"
          stroke="#0F172A"
          strokeWidth="2.8"
          strokeDasharray="3.8 4.4"
          strokeLinecap="round"
          opacity="0.58"
        />
      )}
      {isFreighter && (
        <>
          <rect
            x="212"
            y="108"
            width="44"
            height="22"
            rx="2"
            fill="none"
            stroke="#334155"
            strokeDasharray="3 2"
            strokeWidth="1.2"
          />
          <text
            x="430"
            y="124"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="800"
            letterSpacing="0.14em"
            fill={design.primary}
          >
            CARGO
          </text>
        </>
      )}

      {/* Airline billboard title */}
      <text
        x={isFreighter ? '342' : '348'}
        y={isFlagship ? '129' : '112'}
        textAnchor="middle"
        fontSize={isWide ? '13' : '11.5'}
        fontWeight="700"
        letterSpacing="0.06em"
        fill={design.template === 'gradient' ? '#0F172A' : design.secondary}
      >
        {displayTitle}
      </text>

      {/* Wing & Engine / Turboprop Propeller */}
      {isTurboprop ? (
        <>
          <path d="M 248 112 L 340 112 L 296 122 L 236 120 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="0.9" />
          <rect x="278" y="114" width="38" height="12" rx="4" fill={design.engineColor} />
          <line x1="322" y1="100" x2="322" y2="140" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path
            d="M 244 134 L 352 134 L 298 148 L 222 146 Z"
            fill="#CBD5E1"
            stroke="#64748B"
            strokeWidth="0.9"
          />
          <path d="M 222 146 L 204 126 L 214 124 L 232 145 Z" fill={design.wingletColor} />
          <g>
            <rect
              x="278"
              y="141"
              width={isWide ? '52' : '46'}
              height={isWide ? '21' : '19'}
              rx="8"
              fill={design.engineColor}
              stroke="#0F172A"
              strokeOpacity="0.25"
              strokeWidth="1"
            />
            <rect x={isWide ? '323' : '317'} y="143" width="6" height="15" rx="2.5" fill="#E2E8F0" />
            <rect x="275" y="145" width="7" height="11" rx="2" fill="#334155" />
          </g>
        </>
      )}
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

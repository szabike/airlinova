/**
 * Real-world ITU / ICAO aircraft nationality registration prefixes by ISO-3166-1 alpha-2 country code.
 * Used to auto-assign realistic tail numbers based on an airline's home hub country.
 */
export interface RegistrationRule {
  prefix: string;
  /** Whether a hyphen separates prefix and suffix (e.g. "OE-NVA" vs "N101AN" / "JA101A"). */
  hyphen: boolean;
  /** Suffix style: 'letters3', 'letters4', 'usNumeric', 'jpNumeric', 'cnNumeric', 'krNumeric'. */
  style: 'letters3' | 'letters4' | 'usNumeric' | 'jpNumeric' | 'cnNumeric' | 'krNumeric';
}

const PREFIX_TABLE: Readonly<Record<string, RegistrationRule>> = {
  // North America
  US: { prefix: 'N', hyphen: false, style: 'usNumeric' },
  CA: { prefix: 'C', hyphen: true, style: 'letters4' },
  MX: { prefix: 'XA', hyphen: true, style: 'letters3' },
  CR: { prefix: 'TI', hyphen: true, style: 'letters3' },
  PA: { prefix: 'HP', hyphen: true, style: 'cnNumeric' },
  CU: { prefix: 'CU', hyphen: true, style: 'cnNumeric' },
  DO: { prefix: 'HI', hyphen: true, style: 'cnNumeric' },
  JM: { prefix: '6Y', hyphen: true, style: 'letters3' },
  BS: { prefix: 'C6', hyphen: true, style: 'letters3' },

  // Europe
  AT: { prefix: 'OE', hyphen: true, style: 'letters3' },
  GB: { prefix: 'G', hyphen: true, style: 'letters4' },
  DE: { prefix: 'D', hyphen: true, style: 'letters4' },
  FR: { prefix: 'F', hyphen: true, style: 'letters4' },
  ES: { prefix: 'EC', hyphen: true, style: 'letters3' },
  IT: { prefix: 'I', hyphen: true, style: 'letters4' },
  NL: { prefix: 'PH', hyphen: true, style: 'letters3' },
  BE: { prefix: 'OO', hyphen: true, style: 'letters3' },
  CH: { prefix: 'HB', hyphen: true, style: 'letters3' },
  PT: { prefix: 'CS', hyphen: true, style: 'letters3' },
  IE: { prefix: 'EI', hyphen: true, style: 'letters3' },
  SE: { prefix: 'SE', hyphen: true, style: 'letters3' },
  NO: { prefix: 'LN', hyphen: true, style: 'letters3' },
  DK: { prefix: 'OY', hyphen: true, style: 'letters3' },
  FI: { prefix: 'OH', hyphen: true, style: 'letters3' },
  IS: { prefix: 'TF', hyphen: true, style: 'letters3' },
  PL: { prefix: 'SP', hyphen: true, style: 'letters3' },
  CZ: { prefix: 'OK', hyphen: true, style: 'letters3' },
  SK: { prefix: 'OM', hyphen: true, style: 'letters3' },
  HU: { prefix: 'HA', hyphen: true, style: 'letters3' },
  RO: { prefix: 'YR', hyphen: true, style: 'letters3' },
  BG: { prefix: 'LZ', hyphen: true, style: 'letters3' },
  GR: { prefix: 'SX', hyphen: true, style: 'letters3' },
  HR: { prefix: '9A', hyphen: true, style: 'letters3' },
  SI: { prefix: 'S5', hyphen: true, style: 'letters3' },
  RS: { prefix: 'YU', hyphen: true, style: 'letters3' },
  UA: { prefix: 'UR', hyphen: true, style: 'letters3' },
  LT: { prefix: 'LY', hyphen: true, style: 'letters3' },
  LV: { prefix: 'YL', hyphen: true, style: 'letters3' },
  EE: { prefix: 'ES', hyphen: true, style: 'letters3' },
  LU: { prefix: 'LX', hyphen: true, style: 'letters3' },
  MT: { prefix: '9H', hyphen: true, style: 'letters3' },
  CY: { prefix: '5B', hyphen: true, style: 'letters3' },
  TR: { prefix: 'TC', hyphen: true, style: 'letters3' },
  RU: { prefix: 'RA', hyphen: true, style: 'cnNumeric' },

  // Middle East
  AE: { prefix: 'A6', hyphen: true, style: 'letters3' },
  QA: { prefix: 'A7', hyphen: true, style: 'letters3' },
  SA: { prefix: 'HZ', hyphen: true, style: 'letters3' },
  KW: { prefix: '9K', hyphen: true, style: 'letters3' },
  BH: { prefix: 'A9C', hyphen: true, style: 'letters3' },
  OM: { prefix: 'A4O', hyphen: true, style: 'letters3' },
  JO: { prefix: 'JY', hyphen: true, style: 'letters3' },
  IL: { prefix: '4X', hyphen: true, style: 'letters3' },
  LB: { prefix: 'OD', hyphen: true, style: 'letters3' },
  IQ: { prefix: 'YI', hyphen: true, style: 'letters3' },
  IR: { prefix: 'EP', hyphen: true, style: 'letters3' },

  // Asia
  JP: { prefix: 'JA', hyphen: false, style: 'jpNumeric' },
  KR: { prefix: 'HL', hyphen: false, style: 'krNumeric' },
  CN: { prefix: 'B', hyphen: true, style: 'cnNumeric' },
  HK: { prefix: 'B', hyphen: true, style: 'letters3' },
  TW: { prefix: 'B', hyphen: true, style: 'cnNumeric' },
  SG: { prefix: '9V', hyphen: true, style: 'letters3' },
  MY: { prefix: '9M', hyphen: true, style: 'letters3' },
  TH: { prefix: 'HS', hyphen: true, style: 'letters3' },
  ID: { prefix: 'PK', hyphen: true, style: 'letters3' },
  PH: { prefix: 'RP', hyphen: true, style: 'cnNumeric' },
  VN: { prefix: 'VN', hyphen: true, style: 'letters3' },
  IN: { prefix: 'VT', hyphen: true, style: 'letters3' },
  PK: { prefix: 'AP', hyphen: true, style: 'letters3' },
  BD: { prefix: 'S2', hyphen: true, style: 'letters3' },
  LK: { prefix: '4R', hyphen: true, style: 'letters3' },
  NP: { prefix: '9N', hyphen: true, style: 'letters3' },
  KZ: { prefix: 'UP', hyphen: true, style: 'letters3' },
  UZ: { prefix: 'UK', hyphen: true, style: 'cnNumeric' },
  MN: { prefix: 'JU', hyphen: true, style: 'cnNumeric' },

  // Oceania
  AU: { prefix: 'VH', hyphen: true, style: 'letters3' },
  NZ: { prefix: 'ZK', hyphen: true, style: 'letters3' },
  FJ: { prefix: 'DQ', hyphen: true, style: 'letters3' },
  PG: { prefix: 'P2', hyphen: true, style: 'letters3' },

  // South America
  BR: { prefix: 'PR', hyphen: true, style: 'letters3' },
  AR: { prefix: 'LV', hyphen: true, style: 'letters3' },
  CL: { prefix: 'CC', hyphen: true, style: 'letters3' },
  CO: { prefix: 'HK', hyphen: true, style: 'cnNumeric' },
  PE: { prefix: 'OB', hyphen: true, style: 'cnNumeric' },
  EC: { prefix: 'HC', hyphen: true, style: 'letters3' },
  VE: { prefix: 'YV', hyphen: true, style: 'cnNumeric' },
  UY: { prefix: 'CX', hyphen: true, style: 'letters3' },
  PY: { prefix: 'ZP', hyphen: true, style: 'letters3' },
  BO: { prefix: 'CP', hyphen: true, style: 'cnNumeric' },

  // Africa
  ZA: { prefix: 'ZS', hyphen: true, style: 'letters3' },
  EG: { prefix: 'SU', hyphen: true, style: 'letters3' },
  MA: { prefix: 'CN', hyphen: true, style: 'letters3' },
  KE: { prefix: '5Y', hyphen: true, style: 'letters3' },
  ET: { prefix: 'ET', hyphen: true, style: 'letters3' },
  NG: { prefix: '5N', hyphen: true, style: 'letters3' },
  GH: { prefix: '9G', hyphen: true, style: 'letters3' },
  TN: { prefix: 'TS', hyphen: true, style: 'letters3' },
  DZ: { prefix: '7T', hyphen: true, style: 'letters3' },
  MU: { prefix: '3B', hyphen: true, style: 'letters3' },
  TZ: { prefix: '5H', hyphen: true, style: 'letters3' },
  AO: { prefix: 'D2', hyphen: true, style: 'letters3' },
};

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function getRegistrationRule(countryId: string): RegistrationRule {
  const code = countryId.trim().toUpperCase();
  return (
    PREFIX_TABLE[code] ?? {
      prefix: code.slice(0, 2) || 'AN',
      hyphen: true,
      style: 'letters3',
    }
  );
}

/**
 * Deterministically formats a realistic ITU/ICAO aircraft tail registration
 * for the given ISO-2 country code and sequential fleet index (1-based).
 */
export function formatCountryRegistration(countryId: string, index: number): string {
  const safeIndex = Math.max(1, Math.floor(index));
  const rule = getRegistrationRule(countryId);
  const sep = rule.hyphen ? '-' : '';
  const n = LETTERS.length;

  const l1 = LETTERS[safeIndex % n] ?? 'A';
  const l2 = LETTERS[Math.floor(safeIndex / n) % n] ?? 'B';
  const l3 = LETTERS[Math.floor(safeIndex / (n * n)) % n] ?? 'A';

  if (rule.style === 'usNumeric') {
    return `${rule.prefix}${100 + safeIndex}AN`;
  }
  if (rule.style === 'jpNumeric') {
    return `${rule.prefix}${String(100 + safeIndex).padStart(3, '0')}${l1}`;
  }
  if (rule.style === 'krNumeric') {
    return `${rule.prefix}${7000 + safeIndex}`;
  }
  if (rule.style === 'cnNumeric') {
    return `${rule.prefix}${sep}${1000 + safeIndex}`;
  }
  if (rule.style === 'letters4') {
    // Prefix like G-, D-, F-, I-, C- followed by 4 letters (e.g. G-ANBA, D-AABA)
    const lead = rule.prefix === 'D' ? 'A' : rule.prefix === 'C' ? 'F' : 'A';
    return `${rule.prefix}${sep}${lead}${l3}${l2}${l1}`;
  }
  // Standard 3-letter suffix (e.g. OE-ABA, HA-ABA, VH-ABA, A6-ABA)
  return `${rule.prefix}${sep}${l3}${l2}${l1}`;
}

import type { AircraftClass, AirportTier, HubTier } from './types';

/**
 * Single source of truth for all simulation & economic balance constants.
 * Zero magic numbers in simulation modules - every tunable value lives here.
 *
 * Calibrated against the verified 737-800 worked fixture (Section 1.1):
 * - 1,100 km route, 14 round trips/wk (28 sectors), 189 seats, 79% load
 * - Contribution ≈ $269K/wk, fully-loaded profit ≈ $133K/wk
 * - Fuel spike 1.45× → ≈ -$34K/wk; rival entry → ≈ -$43K/wk
 */
export const RULESET_VERSION = '2026.2';
export const SAVE_SCHEMA_VERSION = 2;

export const TIME = {
  weeksPerQuarter: 13,
  weeksPerYear: 52,
  routeMaturityWeeks: 16,
  routeMaturityStartMultiplier: 0.45,
  pilotTrainingWeeks: 10,
  liquidationOfferWeeks: 8,
  classicStartYear: 2026,
  historicalMinYear: 1950,
  historicalMaxYear: 2040,
  historicalEndYear: 2050,
} as const;

export const START = {
  startingCashUsd: 10_000_000,
  defaultHomeAirportIata: 'VIE',
  starterGatesAtHome: 1,
  starterCrewAircraftCovered: 2,
  difficultyCashScale: {
    relaxed: 2.0,
    standard: 1.0,
    hard: 0.7,
    brutal: 0.5,
  },
} as const;

export const DEMAND = {
  gravityConstant: 0.021,
  popExponent: 0.52,
  distExponent: 0.62,
  drivingMidpointKm: 650,
  drivingSteepness: 0.0085,
  maxFareRatio: 3.0,
  minFareRatio: 0.5,
  spillRecaptureRate: 0.15,
  seasonalFareMaxDelta: 0.4,
  /** Verified multinomial logit utility weights by passenger segment. */
  segmentWeights: {
    leisure: { price: 1.8, quality: 0.5, frequency: 0.7 },
    business: { price: 0.8, quality: 1.4, frequency: 1.4 },
  },
  /** Reference fare concave curve: refFare = base + rate * dist^exp (1,100 km ≈ $178). */
  referenceFare: {
    baseUsd: 42,
    distanceCoeff: 0.62,
    distanceExponent: 0.77,
  },
  hubConnectionWindowMin: 40,
  hubConnectionWindowMax: 360,
  /** Outside-option utility offset so higher fares smoothly shrink total market volume. */
  outsideOptionUtility: 0.35,
  /** Route opening one-off marketing & station setup cost. */
  routeOpeningBaseUsd: 120_000,
  routeOpeningPerKmUsd: 95,
} as const;

export const OPERATIONS = {
  maxBlockHoursPerWeek: 100,
  turnaroundMinutesByClass: {
    turboprop: 25,
    regional: 30,
    narrow: 40,
    wide: 75,
    freighter: 85,
    flagship: 95,
  } satisfies Record<AircraftClass, number>,
  taxiMinutesPerSector: 18,
  bookingDistributionPct: 0.025,
  hotelThresholdBlockHours: 4.0,
  crewHotelPerSectorUsd: 480,
  otpFloor: 35,
  otpMoraleWeights: {
    pilots: 0.5,
    ground: 0.3,
    cabin: 0.2,
  },
  delayEscalationRate: 0.1,
  delayCompUsd: {
    short: 275, // < 1500 km
    medium: 440, // 1500 - 3500 km
    long: 660, // > 3500 km
  },
  /** Total block fuel factor (accounts for climb, taxi, reserve, and short-sector burn vs cruise spec). */
  fuelBurnBlockFactor: 2.28,
  /** Per-passenger variable catering, ground & navigation base cost (USD). */
  paxVariableCostUsd: 8.5,
  /** Belly cargo revenue per available cargo-kg per 1,000 km per sector. */
  bellyCargoUsdPerTonKm: 0.02,
  /** Weekly fixed crew + hull insurance cost by aircraft size class. */
  crewAndInsuranceFixedWeekUsd: {
    turboprop: 24_000,
    regional: 34_000,
    narrow: 51_500,
    wide: 98_000,
    freighter: 86_000,
    flagship: 148_000,
  } satisfies Record<AircraftClass, number>,
  /** Weekly HQ overhead baseline + per-route admin cost. */
  hqBaseOverheadWeekUsd: 18_000,
  overheadPerRouteWeekUsd: 3_500,
  /** Major noise-sensitive airports with night curfew restrictions (23:00-06:00 local). */
  curfewAirports: ['LHR', 'FRA', 'ZRH', 'HND', 'SYD', 'ORY', 'STN', 'DUS', 'BER', 'SNA'] as const,
  /** Elevation threshold (ft) above which "hot & high" density altitude trims takeoff range. */
  hotAndHighThresholdFt: 3_500,
  hotAndHighPenaltyPer1000Ft: 0.032,
  /** Hub connecting transfer utility penalty and max detour ratio vs nonstop. */
  hubTransferMaxDetourRatio: 1.38,
  hubTransferBaseCaptureShare: 0.22,
} as const;

export const FUEL = {
  basePricePerLiterUsd: 1.45,
  minIndex: 0.55,
  maxIndex: 1.9,
  meanReversionRate: 0.06,
  weeklyVolatility: 0.055,
  spikeChancePerWeek: 0.012,
  spikeMinPct: 0.15,
  spikeMaxPct: 0.3,
  hedgeTermsWeeks: [8, 13, 26, 52] as const,
  hedgeCoverageSteps: [0.25, 0.5, 0.75] as const,
  hedgePremiumByTerm: {
    8: 0.015,
    13: 0.025,
    26: 0.04,
    52: 0.06,
  } as const,
  hedgeEarlyExitHaircut: 0.015,
  efficiencyPrograms: [
    { id: 'single-engine-taxi', name: 'Single-Engine Taxi', reductionPct: 0.01, costUsd: 350_000 },
    {
      id: 'winglets',
      name: 'Sharklet / Winglet Retrofit',
      reductionPct: 0.018,
      costUsd: 1_800_000,
    },
    {
      id: 'flight-planning',
      name: 'Wind-Optimal Flight Planning',
      reductionPct: 0.012,
      costUsd: 600_000,
    },
    {
      id: 'cabin-weight',
      name: 'Lightweight Cabin Interiors',
      reductionPct: 0.008,
      costUsd: 950_000,
    },
    { id: 'engine-wash', name: 'Scheduled Core Engine Wash', reductionPct: 0.01, costUsd: 450_000 },
    {
      id: 'continuous-descent',
      name: 'Continuous Descent Ops',
      reductionPct: 0.012,
      costUsd: 700_000,
    },
    {
      id: 'apu-reduction',
      name: 'Ground Power / APU Reduction',
      reductionPct: 0.01,
      costUsd: 500_000,
    },
  ] as const,
} as const;

export const FLEET = {
  leaseDepositWeeks: 12,
  leaseEarlyReturnRemainingFraction: 0.5,
  leaseBuyoutPremium: 0.1,
  wetLeaseRateMultiplier: 1.28,
  wetLeaseDepositWeeks: 4,
  wetLeaseMinWeeks: 26,
  p2fConversionCostFraction: 0.24,
  p2fConversionDurationWeeks: 4,
  mroHangarBuildCostByTierUsd: {
    mega: 18_000_000,
    major: 11_000_000,
    regional: 6_500_000,
    minor: 3_500_000,
  } satisfies Record<AirportTier, number>,
  mroHangarWeeklyCostByTierUsd: {
    mega: 65_000,
    major: 42_000,
    regional: 24_000,
    minor: 14_000,
  } satisfies Record<AirportTier, number>,
  mroHangarCheckDiscount: 0.3,
  mroHangarMaintDiscount: 0.18,
  purchaseScheduleWeeksBeforeDelivery: [18, 12, 6] as const,
  bulkDiscounts: [
    { minUnits: 3, discount: 0.03 },
    { minUnits: 10, discount: 0.07 },
    { minUnits: 25, discount: 0.12 },
    { minUnits: 50, discount: 0.16 },
    { minUnits: 100, discount: 0.2 },
  ] as const,
  cCheckBlockHours: 4_500,
  cCheckWeeksInterval: 104,
  cCheckDurationWeeks: 2,
  dCheckBlockHours: 24_000,
  dCheckWeeksInterval: 312,
  dCheckDurationWeeks: 5,
  cCheckCostByClassUsd: {
    turboprop: 180_000,
    regional: 260_000,
    narrow: 420_000,
    wide: 880_000,
    freighter: 820_000,
    flagship: 1_450_000,
  } satisfies Record<AircraftClass, number>,
  dCheckCostByClassUsd: {
    turboprop: 780_000,
    regional: 1_150_000,
    narrow: 1_950_000,
    wide: 4_200_000,
    freighter: 3_800_000,
    flagship: 6_800_000,
  } satisfies Record<AircraftClass, number>,
  purchaseDepositPct: 0.2,
  resaleHaircutPct: 0.12,
  annualDepreciationPct: 0.055,
  minBookValueFraction: 0.18,
  extraFamilyPayrollSurchargePct: 0.045,
  /** Floor-space units per seat by cabin class (relative to 1 economy seat). */
  cabinSpaceWeight: {
    economy: 1.0,
    premium: 1.35,
    business: 2.2,
    first: 3.6,
  },
  /** Fare yield multipliers by cabin class relative to base economy fare. */
  cabinFareMultiplier: {
    economy: 1.0,
    premium: 1.45,
    business: 2.35,
    first: 3.6,
  },
  /** Crew headcount required per active aircraft by size class. */
  crewRequiredByClass: {
    turboprop: { pilots: 4, cabin: 2, ground: 6 },
    regional: { pilots: 6, cabin: 3, ground: 8 },
    narrow: { pilots: 8, cabin: 5, ground: 12 },
    wide: { pilots: 12, cabin: 10, ground: 18 },
    freighter: { pilots: 10, cabin: 0, ground: 14 },
    flagship: { pilots: 16, cabin: 16, ground: 24 },
  } satisfies Record<AircraftClass, { pilots: number; cabin: number; ground: number }>,
  /** Weekly salary per staff member at 100% market rate. */
  crewMarketSalaryWeekUsd: {
    pilot: 3_200,
    cabin: 1_150,
    ground: 950,
  },
  pilotTrainingCostPerHireUsd: 45_000,
  selfHandledStationWeekByTierUsd: {
    mega: 42_000,
    major: 26_000,
    regional: 12_000,
    minor: 6_000,
  } satisfies Record<AirportTier, number>,
  selfHandledHandlingDiscount: 0.35,
  selfHandledOtpBonus: 3,
} as const;

export const AIRPORTS = {
  slotsPerGatePerWeek: 50,
  metroMergeRadiusKm: 120,
  landingFeeByTierAndClass: {
    mega: {
      turboprop: 1_450,
      regional: 2_200,
      narrow: 3_800,
      wide: 6_900,
      freighter: 6_400,
      flagship: 10_500,
    },
    major: {
      turboprop: 900,
      regional: 1_450,
      narrow: 2_400,
      wide: 4_600,
      freighter: 4_200,
      flagship: 7_200,
    },
    regional: {
      turboprop: 420,
      regional: 680,
      narrow: 950,
      wide: 2_400,
      freighter: 2_100,
      flagship: 4_200,
    },
    minor: {
      turboprop: 240,
      regional: 420,
      narrow: 680,
      wide: 1_800,
      freighter: 1_600,
      flagship: 3_400,
    },
  } satisfies Record<AirportTier, Record<AircraftClass, number>>,
  gateRentWeekByTierUsd: {
    mega: 38_000,
    major: 22_000,
    regional: 9_500,
    minor: 4_200,
  } satisfies Record<AirportTier, number>,
  handlingPerPaxByTierUsd: {
    mega: 18,
    major: 13,
    regional: 8,
    minor: 5,
  } satisfies Record<AirportTier, number>,
  hubTiers: {
    none: { minGates: 0, minRoutes: 0, minIntl: 0, upgradeCostUsd: 0, qualityBonus: 0 },
    focus: { minGates: 5, minRoutes: 0, minIntl: 0, upgradeCostUsd: 1_000_000, qualityBonus: 3 },
    hub: { minGates: 10, minRoutes: 4, minIntl: 0, upgradeCostUsd: 5_000_000, qualityBonus: 8 },
    major_hub: {
      minGates: 15,
      minRoutes: 20,
      minIntl: 2,
      upgradeCostUsd: 25_000_000,
      qualityBonus: 14,
    },
    gateway: {
      minGates: 20,
      minRoutes: 50,
      minIntl: 6,
      upgradeCostUsd: 100_000_000,
      qualityBonus: 20,
    },
  } satisfies Record<
    HubTier,
    {
      minGates: number;
      minRoutes: number;
      minIntl: number;
      upgradeCostUsd: number;
      qualityBonus: number;
    }
  >,
} as const;

export const FINANCE = {
  corporateTaxRate: 0.2,
  bankruptcyNegativeCashWeeks: 6,
  bankruptcyMissedLoanPayments: 3,
  maxDebtToEquity: 4.0,
  maxRepaymentToCashflow: 0.5,
  baseLoanFacilitiesUsd: [5_000_000, 10_000_000, 20_000_000] as const,
  minLoanRateApr: 0.04,
  maxLoanRateApr: 0.11,
  aircraftFinanceSpreadDiscount: 0.015,
  marketCapOperatingProfitMultiple: 6.5,
  quarterlyMandateBonusUsd: 1_500_000,
} as const;

export const COMPETITION = {
  entryLoadFactorThreshold: 0.8,
  entryFareAboveRefPct: 0.1,
  defaultRivalCount: 25,
  minRivalCount: 5,
  maxRivalCount: 60,
  allianceCount: 5,
  fareWarDiscountPct: 0.15,
  fareWarChancePerWeek: 0.14,
  retreatLossWeeksThreshold: 12,
  restructureCashFloorUsd: -2_000_000,
  restructureRescueCashUsd: 4_500_000,
  liquidationBookValueMultiplier: 1.0,
  codeshareWeeklyFeeUsd: 18_000,
  codeshareDemandBoost: 0.09,
  maxCodeshares: 6,
  alliances: [
    {
      id: 'skybridge',
      name: 'SkyBridge Alliance',
      motto: 'Transatlantic & European network excellence',
      color: '#0071E3',
      initiationFeeUsd: 1_500_000,
      weeklyDuesUsd: 35_000,
      minRoutes: 5,
      minQuality: 65,
      feedDemandBoost: 0.14,
    },
    {
      id: 'meridian-star',
      name: 'Meridian Star',
      motto: 'Premier global hub-and-spoke carriers',
      color: '#5E5CE6',
      initiationFeeUsd: 2_500_000,
      weeklyDuesUsd: 55_000,
      minRoutes: 10,
      minQuality: 72,
      feedDemandBoost: 0.18,
    },
    {
      id: 'onehorizon',
      name: 'OneHorizon',
      motto: 'High-yield business & international gateways',
      color: '#0A84FF',
      initiationFeeUsd: 2_000_000,
      weeklyDuesUsd: 45_000,
      minRoutes: 8,
      minQuality: 70,
      feedDemandBoost: 0.16,
    },
    {
      id: 'aerounion',
      name: 'AeroUnion',
      motto: 'Regional reach and agile point-to-point growth',
      color: '#30B0C7',
      initiationFeeUsd: 750_000,
      weeklyDuesUsd: 20_000,
      minRoutes: 3,
      minQuality: 55,
      feedDemandBoost: 0.1,
    },
    {
      id: 'pacific-wing',
      name: 'Pacific Wing',
      motto: 'Asia-Pacific & long-haul intercontinental links',
      color: '#FF9F0A',
      initiationFeeUsd: 1_800_000,
      weeklyDuesUsd: 40_000,
      minRoutes: 6,
      minQuality: 68,
      feedDemandBoost: 0.15,
    },
  ] as const,
} as const;

export const BOARD = {
  mandateStartWeek: 14, // Start of Q2
  mandateDurationWeeks: 13,
  difficultyMandateScale: {
    relaxed: 1.25,
    standard: 1.0,
    hard: 0.85,
    brutal: 0.75,
  },
} as const;

export const EVENTS = {
  weeklyDisruptionChance: 0.18,
  maxActiveDisruptions: 4,
} as const;

export const ADVISOR = {
  minRouteAgeWeeksForPricingTips: 16,
  lowLoadFactorThreshold: 0.58,
  highLoadFactorThreshold: 0.92,
  gateCongestionThreshold: 0.88,
  highFuelUnhedgedIndex: 1.15,
} as const;

export const BRAND = {
  maxSpendPct: 0.08,
  reputationTargetBonusPerPct: 1.8,
  demandBoostPerPct: 0.012,
} as const;

export const CATERING = {
  levels: [
    {
      id: 'no_service',
      name: 'No Service',
      description: 'Zero inflight catering cost; passengers expect bare-bones fares.',
      costPerPaxUsd: 0,
      ancillaryPerPaxUsd: 0,
      qualityDelta: -10,
    },
    {
      id: 'paid',
      name: 'Paid Service',
      description: 'Buy-on-board snacks & drinks generate ancillary revenue.',
      costPerPaxUsd: 4.2,
      ancillaryPerPaxUsd: 8.4,
      qualityDelta: -2,
    },
    {
      id: 'partial',
      name: 'Partial Service',
      description: 'Complimentary meals in premium cabins; buy-on-board in economy.',
      costPerPaxUsd: 9.5,
      ancillaryPerPaxUsd: 6.2,
      qualityDelta: 4,
    },
    {
      id: 'hybrid',
      name: 'Hybrid Service',
      description: 'Complimentary light meal & drinks across all cabins.',
      costPerPaxUsd: 14.0,
      ancillaryPerPaxUsd: 3.8,
      qualityDelta: 7,
    },
    {
      id: 'full',
      name: 'Full Service',
      description: 'Signature multi-course dining & full bar for flagship quality.',
      costPerPaxUsd: 18.5,
      ancillaryPerPaxUsd: 0,
      qualityDelta: 11,
    },
  ] as const,
} as const;

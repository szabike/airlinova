import type {
  AircraftClass,
  EconomyPhase,
  HubTier,
  Id,
  RivalPersonality,
  Week,
} from '@/data/types';

export type { EconomyPhase };

export type Difficulty = 'relaxed' | 'standard' | 'hard' | 'brutal';
export type GameEra = 'classic' | 'historical';

export type ScenarioId =
  | 'freeplay'
  | 'lcc_disruptor'
  | 'oil_shock_1973'
  | 'freight_king'
  | 'island_hopper'
  | 'weekly_seed';

export interface NewGameConfig {
  airlineName: string;
  livery: string;
  homeAirportId: Id;
  difficulty: Difficulty;
  seed: number;
  sandbox: boolean;
  rivalsCount?: number;
  era?: GameEra;
  startYear?: number;
  scenarioId?: ScenarioId;
  liveryDesign?: LiveryDesign;
}

export interface CabinConfig {
  economy: number;
  premium: number;
  business: number;
  first: number;
}

export interface PurchaseInstallment {
  dueWeek: Week;
  amountUsd: number;
  paid: boolean;
}

export interface Aircraft {
  id: Id;
  typeId: Id;
  reg: string;
  ownership: 'owned' | 'leased' | 'ordered';
  ageWeeks: number;
  blockHours: number;
  seatsEconomy: number;
  cabinConfig: CabinConfig;
  status: 'active' | 'maintenance' | 'idle' | 'delivery';
  leaseWeekUsd: number;
  leaseDepositUsd: number;
  leaseRemainingWeeks: number;
  deliveryWeeksLeft: number;
  installments: PurchaseInstallment[];
  hoursSinceCCheck: number;
  weeksSinceCCheck: number;
  hoursSinceDCheck: number;
  weeksSinceDCheck: number;
  maintenanceWeeksLeft: number;
  maintenanceType?: 'C' | 'D';
  /** Manual lock marking this aircraft as fully scheduled (hides it from Available Planes). */
  fullyScheduled?: boolean;
  /** Short-term ACMI wet-lease (includes crew, instant delivery, 4-wk deposit). */
  isWetLease?: boolean;
  /** True if converted from passenger airframe via P2F program. */
  convertedToFreighter?: boolean;
  /** Unplanned AOG grounding weeks left for aging high-hour frames. */
  aogWeeksLeft?: number;
  /** Cumulative career statistics for Aircraft Museum / Lifetime Logbook. */
  deliveredWeek?: Week;
  lifetimePax?: number;
  lifetimeCargoKg?: number;
  lifetimeRevenueUsd?: number;
  routeIds: Id[];
}

export interface RetiredAircraftRecord {
  id: Id;
  typeId: Id;
  model: string;
  reg: string;
  deliveredWeek: Week;
  retiredWeek: Week;
  ageYears: number;
  blockHours: number;
  lifetimePax: number;
  lifetimeCargoKg: number;
  lifetimeRevenueUsd: number;
  disposition: 'sold' | 'returned' | 'converted_p2f';
}

export interface UsedAircraftListing {
  id: Id;
  typeId: Id;
  ageYears: number;
  blockHours: number;
  priceUsd: number;
  leaseWeekUsd: number;
  conditionPct: number;
}

export interface PilotTrainingBatch {
  count: number;
  weeksLeft: number;
}

export interface CrewPools {
  pilots: number;
  cabin: number;
  ground: number;
  pilotsInTraining: PilotTrainingBatch[];
  salaryMultiplier: number; // 0.90..1.25
  morale: {
    pilots: number; // 0..100
    ground: number;
    cabin: number;
  };
}

export interface OtpBreakdown {
  total: number;
  base: number;
  moraleEffect: number;
  utilizationPenalty: number;
  crewShortfallPenalty: number;
  maintenancePenalty: number;
  selfHandledBonus: number;
}

export interface Loan {
  id: Id;
  label: string;
  principalUsd: number;
  balanceUsd: number;
  apr: number;
  termWeeks: number;
  weeksLeft: number;
  weeklyPaymentUsd: number;
  collateralAircraftId?: Id;
  originationWeek: Week;
}

export interface LoanEligibility {
  eligible: boolean;
  reason?: string;
  apr: number;
  weeklyPaymentUsd: number;
  maxDebtAllowedUsd: number;
  maxWeeklyRepaymentUsd: number;
}

export interface FuelHedgeContract {
  id: Id;
  coveragePct: number; // 0.25 | 0.50 | 0.75
  strikePricePerLiterUsd: number;
  termWeeks: number;
  weeksLeft: number;
  createdWeek: Week;
}

export interface ForecastWeekRow {
  offsetWeek: number;
  week: Week;
  monthLabel: string;
  seasonalityDeltaPct: number;
  revenueUsd: number;
  opCostsUsd: number;
  aircraftInstallmentsUsd: number;
  taxUsd: number;
  netCashDeltaUsd: number;
  endingCashUsd: number;
}

export interface TwelveWeekForecast {
  cashNowUsd: number;
  projectedWeek12CashUsd: number;
  peakRevenueUsd: number;
  peakMonth: string;
  troughRevenueUsd: number;
  troughMonth: string;
  staysPositive: boolean;
  firstNegativeOffsetWeek?: number;
  rows: ForecastWeekRow[];
}

export interface RouteUnitEconomicsRow {
  routeId: Id;
  pairLabel: string;
  aircraftModel: string;
  freqPerWeek: number;
  distanceKm: number;
  askPerWeek: number;
  raskUsd: number;
  caskUsd: number;
  spreadUsd: number;
  loadFactor: number;
  bepLoadFactor: number;
  aboveBep: boolean;
  grade: 'A' | 'B' | 'C' | 'D';
}

export interface FleetUnitEconomics {
  fleetRaskUsd: number;
  fleetCaskUsd: number;
  spreadUsd: number;
  yieldPerPkmUsd: number;
  systemLoadPct: number;
  operatingRatioPct: number;
  routes: RouteUnitEconomicsRow[];
}

export interface BalanceSheet {
  cashUsd: number;
  ownedAircraftBookUsd: number;
  leaseDepositsUsd: number;
  gateDepositsUsd: number;
  totalAssetsUsd: number;
  totalDebtUsd: number;
  remainingLeaseCommitmentsUsd: number;
  bookEquityUsd: number;
  marketCapUsd: number;
  debtToEquity: number;
}

export interface AirportFinancialRow {
  iata: Id;
  city: string;
  tier: string;
  gates: number;
  slotsUsed: number;
  routeCount: number;
  allocatedRevenueUsd: number;
  landingFeesUsd: number;
  gateAndStationCostUsd: number;
  netContributionUsd: number;
}

export interface WeeklyFinancialSnapshot {
  week: Week;
  cash: number;
  revenue: number;
  operatingProfit: number;
  netProfit: number;
  fuelIndex: number;
  loadFactor: number;
  pax: number;
  equity: number;
  debt: number;
}

export type CostBucket =
  | 'fuel'
  | 'crew'
  | 'leases'
  | 'maintenance'
  | 'gatesAndFees'
  | 'service'
  | 'overhead'
  | 'loansAndTax';

export interface RouteCostBreakdown {
  fuel: number;
  landing: number;
  paxVariable: number;
  booking: number;
  crewHotels: number;
  lease: number;
  maintenance: number;
  crewFixedAndInsurance: number;
}

export interface RouteQualityBreakdown {
  total: number;
  seatProduct: number;
  fleetAge: number;
  hubBonus: number;
  frequency: number;
  otpAndReputation: number;
}

export interface CabinFareMap {
  economy: number;
  premium: number;
  business: number;
  first: number;
}

export interface CabinLoadBreakdown {
  economy: { seats: number; pax: number; lf: number; fareUsd: number };
  premium: { seats: number; pax: number; lf: number; fareUsd: number };
  business: { seats: number; pax: number; lf: number; fareUsd: number };
  first: { seats: number; pax: number; lf: number; fareUsd: number };
}

export type WaveBankId = 'auto' | 'morning' | 'midday' | 'evening' | 'redeye';

export interface RouteStats {
  distanceKm: number;
  flightsPerWeek: number;
  seatsPerWeek: number;
  demandTotal: number;
  capturedDemand: number;
  pax: number;
  /** Subset of pax arriving/departing via 1-stop hub transfers across player's network. */
  connectingPax?: number;
  connectingRevenueUsd?: number;
  /** Per-cabin breakdown across Y / W / J / F. */
  cabinLoads?: CabinLoadBreakdown;
  loadFactor: number;
  refFareUsd: number;
  fareUsd: number;
  yieldCentsPerPkm: number;
  ticketRevenue: number;
  cargoRevenue: number;
  ancillaryRevenue?: number;
  revenue: number;
  variableCosts: number;
  allocatedFixedCosts: number;
  contribution: number;
  fullyLoadedProfit: number;
  breakEvenLoadFactor: number;
  blockHoursPerWeek: number;
  maturityMultiplier: number;
  costs: RouteCostBreakdown;
  quality: RouteQualityBreakdown;
}

export type CargoClass = 'general' | 'express' | 'coldchain';

export interface Route {
  id: Id;
  a: Id; // Origin IATA
  b: Id; // Destination IATA
  /** Optional intermediate stopover IATA for 1-stop / fifth-freedom / triangle itineraries (A → VIA → B). */
  viaAirportId?: Id;
  /** Freighter cargo class when operated by a dedicated freighter aircraft. */
  cargoClass?: CargoClass;
  aircraftId: Id;
  /** Additional uniformly-assigned aircraft IDs sharing block hours on high-frequency trunk routes. */
  additionalAircraftIds?: Id[];
  freqPerWeek: number; // round trips per week
  fareUsd: number;
  /** Optional independent per-cabin fare overrides (Y / W / J / F). */
  cabinFares?: CabinFareMap;
  /** Preferred hub wave departure bank for timetable scheduling & transfer boost. */
  waveBank?: WaveBankId;
  /** Preferred departure hour (0-23) in local origin time for visual 7-day Gantt timetable. */
  departureHour?: number;
  seasonalFares: boolean;
  ageWeeks: number;
  stats: RouteStats;
}

export type BusinessModelTag = 'budget' | 'legacy' | 'premium';

export interface CodeshareAgreement {
  id: Id;
  partnerAirlineId: Id;
  partnerName: string;
  hubIata: Id;
  weeklyFeeUsd: number;
  demandBoost: number;
  startedWeek: Week;
}

export type CateringLevelId = 'no_service' | 'paid' | 'partial' | 'hybrid' | 'full';

export type LiveryTemplate =
  | 'classic'
  | 'eurowhite'
  | 'wave'
  | 'slash'
  | 'dualtone'
  | 'stripes'
  | 'gradient';

export type LiveryEmblem = 'none' | 'globe' | 'wings' | 'star' | 'compass' | 'crown' | 'bolt';
export type LiveryFinish = 'gloss' | 'metallic' | 'matte';

export interface LiveryDesign {
  template: LiveryTemplate;
  primary: string;
  secondary: string;
  accent: string;
  engineColor: string;
  wingletColor: string;
  bellyColor?: string;
  emblem?: LiveryEmblem;
  finish?: LiveryFinish;
  billboardText?: string;
}

export interface CargoContract {
  id: Id;
  shipper: string;
  origin: Id;
  destination: Id;
  cargoClass: CargoClass;
  weeklyTonnesRequired: number;
  weeklyBonusUsd: number;
  weeksLeft: number;
  accepted: boolean;
}

export interface SlotAuction {
  id: Id;
  iata: Id;
  city: string;
  slotsCount: number;
  minBidUsd: number;
  currentBidUsd: number;
  weeksLeft: number;
}

export interface CorporateContract {
  id: Id;
  companyName: string;
  hubIata: Id;
  weeklyBusinessPaxBonus: number;
  weeklyRevenueBonusUsd: number;
  minReputation: number;
  weeksLeft: number;
  active: boolean;
}

export interface ServiceProfile {
  wifiTier: 'none' | 'paid' | 'free';
  ifeTier: 'none' | 'byod' | 'seatback';
  baggageFeeUsd: number; // 0 = included, 25-55 = ULCC ancillary
  seatPitchInches: 29 | 31 | 33;
}

export interface FrequentFlyerProgram {
  active: boolean;
  name: string;
  members: number;
  lounges: Record<Id, boolean>;
}

export interface Airline {
  id: Id;
  name: string;
  livery: string;
  isPlayer: boolean;
  personality?: RivalPersonality;
  businessModel?: BusinessModelTag;
  homeAirportId: Id;
  cash: number;
  debt: number;
  lossCarryForward: number;
  reputation: number;
  otp: number;
  otpBreakdown: OtpBreakdown;
  negativeCashWeeks: number;
  missedLoanPayments: number;
  bankrupt: boolean;
  bankruptcyReason?: 'negative_cash' | 'missed_loans';
  restructuredOnce?: boolean;
  liquidated?: boolean;
  valuationUsd: number;
  prevValuationUsd: number;
  allianceId?: Id;
  codeshares: CodeshareAgreement[];
  fleet: Aircraft[];
  routes: Route[];
  gates: Record<Id, number>;
  hubs: Record<Id, HubTier>;
  selfHandledStations: Record<Id, boolean>;
  crew: CrewPools;
  loans: Loan[];
  fuelHedges: FuelHedgeContract[];
  efficiencyPrograms: Id[];
  brandSpendPct: number;
  cateringLevel?: CateringLevelId;
  autoHireCrew?: boolean;
  liveryDesign?: LiveryDesign;
  /** Owned MRO maintenance hangars by airport IATA (cuts C/D checks 30% & weekly maint 18%). */
  mroHangars?: Record<Id, boolean>;
  /** Retired, sold, or converted aircraft archive for the Airline Museum. */
  retiredFleet?: RetiredAircraftRecord[];
  /** Frequent Flyer Program & hub airport lounges. */
  ffp?: FrequentFlyerProgram;
  /** In-flight service, Wi-Fi, IFE, seat pitch, and ULCC baggage ancillary settings. */
  serviceProfile?: ServiceProfile;
  /** Active corporate travel contracts boosting business-class capture. */
  corporateContracts?: CorporateContract[];
  /** Accepted recurring cargo tenders. */
  cargoContracts?: CargoContract[];
}

export interface FuelState {
  index: number; // ~0.55 - 1.90
  pricePerLiterUsd: number;
  spikeWeeksLeft: number;
  spikeDelta: number;
  history: number[];
}

export interface EconomyState {
  phase: EconomyPhase;
  momentum: number; // -1..+1
  demandMultiplier: number;
  leaseRateMultiplier: number;
  phaseWeeksElapsed: number;
}

export interface SimEvent {
  id: Id;
  week: Week;
  severity: 'info' | 'important' | 'critical';
  title: string;
  detail: string;
  airportId?: Id;
}

export interface Waterfall {
  revenue: number;
  flying: number;
  fleet: number;
  staff: number;
  gatesAndHq: number;
  brand: number;
  loansAndTax: number;
  netCash: number;
}

export interface PnL {
  revenue: number;
  routeOperatingProfit: number;
  fixedAndOverhead: number;
  operatingProfit: number;
  corporateTax: number;
  netProfit: number;
}

export interface Kpis {
  cash: number;
  cashDelta: number;
  netProfit: number;
  profitMarginPct: number;
  revenue: number;
  revenueDeltaPct: number;
  fleetCount: number;
  routeCount: number;
  airportsCount: number;
  countriesCount: number;
  loadFactor: number;
  paxPerWeek: number;
  yieldCentsPerPkm: number;
  avgFarePerPax: number;
  fuelIndex: number;
  reputation: number;
}

export interface RouteMover {
  routeId: Id;
  label: string;
  profit: number;
  profitDelta: number;
  loadFactor: number;
}

export interface WeeklyReport {
  week: Week;
  kpis: Kpis;
  waterfall: Waterfall;
  pnl: PnL;
  costMix: Record<CostBucket, number>;
  hedgeSettlementUsd: number;
  loanInterestUsd: number;
  loanPrincipalUsd: number;
  movers: RouteMover[];
  events: SimEvent[];
}

export interface RivalDecisionLog {
  id: Id;
  week: Week;
  airlineId: Id;
  airlineName: string;
  livery: string;
  action: 'enter' | 'fare_war' | 'retreat' | 'restructure' | 'liquidate';
  routeKey?: string;
  airportId?: Id;
  summary: string;
  reason: string;
}

export interface LiquidationOffer {
  id: Id;
  sellerAirlineId: Id;
  sellerName: string;
  typeId: Id;
  reg: string;
  ageYears: number;
  blockHours: number;
  bookValueUsd: number;
  expiresWeek: Week;
}

export interface Alliance {
  id: Id;
  name: string;
  motto: string;
  color: string;
  initiationFeeUsd: number;
  weeklyDuesUsd: number;
  minRoutes: number;
  minQuality: number;
  feedDemandBoost: number;
  memberAirlineIds: Id[];
}

export interface MapDisruption {
  id: Id;
  kind: 'storm' | 'strike' | 'ash' | 'runway' | 'boom';
  title: string;
  detail: string;
  airportId: Id;
  lat: number;
  lon: number;
  severity: 'info' | 'important' | 'critical';
  weeksLeft: number;
  demandMult: number;
  otpPenalty: number;
}

export type MandateType =
  | 'grow_pax'
  | 'widen_margin'
  | 'fill_aircraft'
  | 'please_passengers'
  | 'new_country'
  | 'open_routes';

export interface BoardMandate {
  id: Id;
  quarter: number;
  type: MandateType;
  title: string;
  detail: string;
  startWeek: Week;
  endWeek: Week;
  baselineValue: number;
  targetValue: number;
  currentValue: number;
  unit: 'pax' | 'pct' | 'score' | 'countries' | 'routes';
  bonusUsd: number;
  status: 'active' | 'completed' | 'failed';
}

export type ObjectiveTier =
  | 'Year 1 · Strategic'
  | 'Year 2 · Expansion'
  | 'Year 3 · Global'
  | 'Legacy';

export interface BoardObjective {
  id: Id;
  tier: ObjectiveTier;
  title: string;
  detail: string;
  rewardUsd: number;
  progress: number;
  target: number;
  completedWeek?: Week;
}

export interface BoardState {
  mandate: BoardMandate | null;
  mandateHistory: BoardMandate[];
  objectives: BoardObjective[];
  totalRewardsEarnedUsd: number;
}

export type AdvisorFixAction =
  | { kind: 'open_route'; origin?: Id }
  | { kind: 'select_route'; routeId: Id }
  | { kind: 'open_fleet'; aircraftId?: Id }
  | { kind: 'open_market' }
  | { kind: 'open_finance'; tab?: 'loans' | 'fuel' }
  | { kind: 'open_operations' }
  | { kind: 'open_competition'; tab?: 'rivals' | 'alliances' | 'liquidation' }
  | { kind: 'open_airport'; iata: Id };

export interface AdvisorTip {
  id: Id;
  severity: 'critical' | 'important' | 'info';
  category: 'Route' | 'Fleet' | 'Finance' | 'Operations' | 'Competition' | 'Network';
  title: string;
  why: string;
  fixLabel: string;
  fixAction: AdvisorFixAction;
}

export type WorldRegion =
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Middle East'
  | 'Asia'
  | 'Africa'
  | 'Oceania';

export interface MarketDossierEntry {
  originIata: Id;
  destIata: Id;
  destCity: string;
  destCountry: string;
  destTier: string;
  region: WorldRegion;
  distanceKm: number;
  weeklyDemand: number;
  businessShare: number;
  leisureShare: number;
  refFareUsd: number;
  competitorCount: number;
  alreadyServed: boolean;
  estProfitWeek: number;
  opportunityScore: number;
}

export interface GameState {
  id: Id;
  seed: number;
  ruleset: string;
  schema: number;
  era: GameEra;
  startYear: number;
  endYear: number | null;
  eraCompleted: boolean;
  scenarioId?: ScenarioId;
  difficulty: Difficulty;
  sandbox: boolean;
  week: Week;
  rngState: number;
  airlines: Airline[];
  alliances: Alliance[];
  liquidationOffers: LiquidationOffer[];
  rivalDecisions: RivalDecisionLog[];
  disruptions: MapDisruption[];
  availableCargoContracts?: CargoContract[];
  slotAuctions?: SlotAuction[];
  availableCorpContracts?: CorporateContract[];
  eraMilestonesShown?: string[];
  board: BoardState;
  fuel: FuelState;
  economy: EconomyState;
  usedMarket: UsedAircraftListing[];
  history: WeeklyFinancialSnapshot[];
  lastReport: WeeklyReport | null;
  recentEvents: SimEvent[];
}

export interface LaunchRouteOrder {
  type: 'LAUNCH_ROUTE';
  a: Id;
  b: Id;
  viaAirportId?: Id;
  cargoClass?: CargoClass;
  aircraftId: Id;
  leaseTypeId?: Id;
  freqPerWeek: number;
  fareUsd: number;
  seasonalFares: boolean;
}

export interface UpdateRouteOrder {
  type: 'UPDATE_ROUTE';
  routeId: Id;
  freqPerWeek: number;
  fareUsd: number;
  seasonalFares: boolean;
}

export interface CloseRouteOrder {
  type: 'CLOSE_ROUTE';
  routeId: Id;
}

export interface OrderAircraftOrder {
  type: 'ORDER_AIRCRAFT';
  typeId: Id;
  mode: 'lease' | 'wetlease' | 'buy';
  quantity: number;
  /** Optional custom 4-class cabin configuration applied at factory delivery. */
  cabinConfig?: CabinConfig;
  /** Optional custom registration (for 1 unit) or prefix (for multi-unit orders). */
  customReg?: string;
}

export interface BuyUsedAircraftOrder {
  type: 'BUY_USED_AIRCRAFT';
  listingId: Id;
  mode: 'buy' | 'lease';
}

export interface ReturnLeasedAircraftOrder {
  type: 'RETURN_LEASED_AIRCRAFT';
  aircraftId: Id;
}

export interface BuyoutLeasedAircraftOrder {
  type: 'BUYOUT_LEASED_AIRCRAFT';
  aircraftId: Id;
}

export interface SellAircraftOrder {
  type: 'SELL_AIRCRAFT';
  aircraftId: Id;
}

export interface BookMaintenanceOrder {
  type: 'BOOK_MAINTENANCE';
  aircraftId: Id;
  checkType: 'C' | 'D';
}

export interface ConfigureCabinOrder {
  type: 'CONFIGURE_CABIN';
  aircraftId: Id;
  cabinConfig: CabinConfig;
}

export interface LeaseGateOrder {
  type: 'LEASE_GATE';
  iata: Id;
  delta: number; // +1 to lease, -1 to release
}

export interface UpgradeHubOrder {
  type: 'UPGRADE_HUB';
  iata: Id;
}

export interface ToggleSelfHandledOrder {
  type: 'TOGGLE_SELF_HANDLED';
  iata: Id;
}

export interface HireCrewOrder {
  type: 'HIRE_CREW';
  role: 'pilots' | 'cabin' | 'ground';
  count: number;
}

export interface SetCrewSalaryOrder {
  type: 'SET_CREW_SALARY';
  multiplier: number; // 0.90..1.25
}

export interface TakeLoanOrder {
  type: 'TAKE_LOAN';
  principalUsd: number;
  termWeeks: number;
  collateralAircraftId?: Id;
}

export interface PayoffLoanOrder {
  type: 'PAYOFF_LOAN';
  loanId: Id;
}

export interface CreateFuelHedgeOrder {
  type: 'CREATE_FUEL_HEDGE';
  termWeeks: 8 | 13 | 26 | 52;
  coveragePct: 0.25 | 0.5 | 0.75;
}

export interface ExitFuelHedgeOrder {
  type: 'EXIT_FUEL_HEDGE';
  hedgeId: Id;
}

export interface BuyEfficiencyProgramOrder {
  type: 'BUY_EFFICIENCY_PROGRAM';
  programId: Id;
}

export interface JoinAllianceOrder {
  type: 'JOIN_ALLIANCE';
  allianceId: Id;
}

export interface LeaveAllianceOrder {
  type: 'LEAVE_ALLIANCE';
}

export interface SignCodeshareOrder {
  type: 'SIGN_CODESHARE';
  partnerAirlineId: Id;
}

export interface EndCodeshareOrder {
  type: 'END_CODESHARE';
  codeshareId: Id;
}

export interface BuyLiquidationAircraftOrder {
  type: 'BUY_LIQUIDATION_AIRCRAFT';
  offerId: Id;
}

export interface SetBrandSpendOrder {
  type: 'SET_BRAND_SPEND';
  brandSpendPct: number; // 0..0.08
}

export interface SetCateringLevelOrder {
  type: 'SET_CATERING_LEVEL';
  level: CateringLevelId;
}

export interface SetAutoHireCrewOrder {
  type: 'SET_AUTO_HIRE_CREW';
  enabled: boolean;
}

export interface BulkUpdateRoutesOrder {
  type: 'BULK_UPDATE_ROUTES';
  routeIds: Id[];
  fareMultiplier?: number; // e.g. 0.95 or 1.05
  resetToRefFare?: boolean;
  seasonalFares?: boolean;
}

export type SimOrder =
  | LaunchRouteOrder
  | UpdateRouteOrder
  | CloseRouteOrder
  | OrderAircraftOrder
  | BuyUsedAircraftOrder
  | ReturnLeasedAircraftOrder
  | BuyoutLeasedAircraftOrder
  | SellAircraftOrder
  | BookMaintenanceOrder
  | ConfigureCabinOrder
  | LeaseGateOrder
  | UpgradeHubOrder
  | ToggleSelfHandledOrder
  | HireCrewOrder
  | SetCrewSalaryOrder
  | TakeLoanOrder
  | PayoffLoanOrder
  | CreateFuelHedgeOrder
  | ExitFuelHedgeOrder
  | BuyEfficiencyProgramOrder
  | JoinAllianceOrder
  | LeaveAllianceOrder
  | SignCodeshareOrder
  | EndCodeshareOrder
  | BuyLiquidationAircraftOrder
  | SetBrandSpendOrder
  | SetCateringLevelOrder
  | SetAutoHireCrewOrder
  | BulkUpdateRoutesOrder
  | { type: 'TOGGLE_FULLY_SCHEDULED'; aircraftId: Id }
  | { type: 'CLOSE_STATION'; iata: Id }
  | { type: 'SET_LIVERY_DESIGN'; design: LiveryDesign }
  | { type: 'ASSIGN_ROUTE_AIRCRAFT'; routeId: Id; aircraftId: Id; mode: 'add' | 'remove' }
  | { type: 'SET_ROUTE_SCHEDULE'; routeId: Id; waveBank: WaveBankId; departureHour: number }
  | { type: 'SET_CABIN_FARES'; routeId: Id; cabinFares?: CabinFareMap }
  | { type: 'CONVERT_P2F'; aircraftId: Id }
  | { type: 'BUILD_MRO_HANGAR'; iata: Id }
  | { type: 'ACCEPT_CARGO_CONTRACT'; contractId: Id }
  | { type: 'BID_SLOT_AUCTION'; auctionId: Id; bidUsd: number }
  | { type: 'ACQUIRE_RIVAL_GATES'; rivalAirlineId: Id; iata: Id; count: number }
  | { type: 'TOGGLE_FFP'; name?: string }
  | { type: 'BUILD_LOUNGE'; iata: Id }
  | { type: 'SET_SERVICE_PROFILE'; profile: ServiceProfile }
  | { type: 'SIGN_CORP_CONTRACT'; contractId: Id };

export interface RoutePreviewInput {
  a: Id;
  b: Id;
  viaAirportId?: Id;
  cargoClass?: CargoClass;
  aircraftTypeId: Id;
  aircraftId?: Id;
  freqPerWeek: number;
  fareUsd?: number;
  seasonalFares?: boolean;
  assumeMature?: boolean;
  extraCompetitors?: { fareUsd: number; freqPerWeek: number; quality: number }[];
}

export interface RouteRecommendation {
  aircraftTypeId: Id;
  aircraftId?: Id;
  modelName: string;
  aircraftClass: AircraftClass;
  isOwnedOrInFleet: boolean;
  seats: number;
  rangeKm: number;
  freeBlockHours: number;
  blockHoursPerRt: number;
  maxFreqAvailable: number;
  recommendedFreq: number;
  projectedProfitWeek: number;
  projectedLoadFactor: number;
  breakEvenLoadFactor: number;
  leaseDepositUsd: number;
  feasible: boolean;
  infeasibleReason?: string;
}

export interface RoutePreviewResult {
  distanceKm: number;
  refFareUsd: number;
  marketDemandWeek: number;
  leisureShare: number;
  businessShare: number;
  drivingLeakagePct: number;
  openingCostUsd: number;
  needsDestGate: boolean;
  destGateCostUsd: number;
  leaseDepositUsd: number;
  slotsAvailableA: number;
  slotsAvailableB: number;
  blockHoursUsedOnAircraft: number;
  feasible: boolean;
  infeasibleReason?: string;
  stats: RouteStats;
  elasticityCurve: { fareRatio: number; fareUsd: number; pax: number; profit: number }[];
}

export interface SaveSlotSummary {
  slotId: string;
  airlineName: string;
  homeAirportId: string;
  week: number;
  cash: number;
  routeCount: number;
  savedAt: string;
  ruleset: string;
}

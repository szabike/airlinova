export type Id = string;
export type Week = number;

export type AirportTier = 'mega' | 'major' | 'regional' | 'minor';

export type AircraftClass = 'turboprop' | 'regional' | 'narrow' | 'wide' | 'freighter' | 'flagship';

export type HubTier = 'none' | 'focus' | 'hub' | 'major_hub' | 'gateway';

export type Cabin = 'economy' | 'premium' | 'business' | 'first';

export type EconomyPhase = 'expanding' | 'slowing' | 'contracting' | 'recovering';

export type RivalPersonality =
  | 'aggressive'
  | 'copycat'
  | 'fortress'
  | 'niche'
  | 'expansionist'
  | 'balanced';

export interface FeeSchedule {
  landingBaseUsd: Record<AircraftClass, number>;
  gateRentWeekUsd: number;
  handlingPerPaxUsd: number;
}

export interface Airport {
  id: Id;
  iata: string;
  icao: string;
  name: string;
  city: string;
  countryId: Id;
  metroId: Id;
  lat: number;
  lon: number;
  elevationFt: number;
  tier: AirportTier;
  runwayM: number;
  tz: string;
  fees: FeeSchedule;
}

export interface Metro {
  id: Id;
  name: string;
  countryId: Id;
  lat: number;
  lon: number;
  pop: number;
  gdpPerCap: number;
  tourism: number; // 0.5 – 2.5 index
  airportIds: Id[];
  /** 52-week seasonal multiplier curve (mean ~1.0). */
  seasonality: number[];
}

export interface Country {
  id: Id; // ISO2
  name: string;
  region: 'NA' | 'EU' | 'AS' | 'SA' | 'AF' | 'OC' | 'ME';
  gdpPerCap: number;
}

export interface AircraftType {
  id: Id;
  manufacturer: string;
  model: string;
  family: string;
  class: AircraftClass;
  seatsMax: number;
  seatsTypical: number;
  rangeKm: number;
  cruiseKmh: number;
  burnLPer100Km: number;
  runwayNeedM: number;
  priceUsd: number;
  leaseWeekUsd: number;
  maintBaseWeekUsd: number;
  intro: number;
  retire?: number;
  cargoKg: number;
  deliveryWeeks: number;
  minLeaseWeeks: number;
}

export interface WorldMetadata {
  generatedAt: string;
  ruleset: string;
  counts: {
    airports: number;
    metros: number;
    countries: number;
    aircraftTypes: number;
  };
  sources: readonly {
    name: string;
    license: string;
    url: string;
  }[];
}

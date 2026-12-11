import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { AIRPORTS, FINANCE, FLEET, FUEL, OPERATIONS, START, TIME } from '@/data/balance';
import countriesRaw from '@/data/countries.json';
import metadataRaw from '@/data/metadata.json';
import metrosRaw from '@/data/metros.json';
import { formatCountryRegistration } from '@/data/registrationPrefixes';
import type { AircraftClass, AircraftType, Airport, Country, Metro } from '@/data/types';
import { describe, expect, it } from 'vitest';

const airports = airportsRaw as Airport[];
const metros = metrosRaw as Metro[];
const countries = countriesRaw as Country[];
const aircraft = aircraftRaw as AircraftType[];

describe('Phase 0 World Data Pipeline', () => {
  it('generates 2,000–4,500 scheduled airports with unique 3-letter IATA codes', () => {
    expect(airports.length).toBeGreaterThanOrEqual(2000);
    expect(airports.length).toBeLessThanOrEqual(4500);
    const iatas = new Set(airports.map((a) => a.iata));
    expect(iatas.size).toBe(airports.length);
    for (const ap of airports.slice(0, 100)) {
      expect(ap.iata).toMatch(/^[A-Z]{3}$/);
      expect(ap.runwayM).toBeGreaterThan(0);
    }
  });

  it('maintains metro and country referential integrity', () => {
    const metroIds = new Set(metros.map((m) => m.id));
    const countryIds = new Set(countries.map((c) => c.id));
    expect(metros.length).toBeGreaterThan(1000);
    for (const ap of airports) {
      expect(metroIds.has(ap.metroId)).toBe(true);
      expect(countryIds.has(ap.countryId)).toBe(true);
    }
    for (const m of metros.slice(0, 100)) {
      expect(m.seasonality).toHaveLength(52);
      const mean = m.seasonality.reduce((s, v) => s + v, 0) / 52;
      expect(mean).toBeGreaterThan(0.95);
      expect(mean).toBeLessThan(1.05);
    }
  });

  it('includes >= 60 aircraft types with verified anchor specs from Section 1.1', () => {
    expect(aircraft.length).toBeGreaterThanOrEqual(60);

    const byId = new Map(aircraft.map((a) => [a.id, a]));
    const b738 = byId.get('b737-800');
    expect(b738).toBeDefined();
    expect(b738?.seatsMax).toBe(189);
    expect(b738?.rangeKm).toBe(5436);
    expect(b738?.leaseWeekUsd).toBe(68_000);
    expect(b738?.priceUsd).toBe(28_000_000);

    const q400 = byId.get('dh8-q400');
    expect(q400?.seatsMax).toBe(90);
    expect(q400?.leaseWeekUsd).toBe(43_000);

    const a321xlr = byId.get('a321xlr');
    expect(a321xlr?.seatsMax).toBe(244);
    expect(a321xlr?.rangeKm).toBe(8700);
    expect(a321xlr?.leaseWeekUsd).toBe(144_000);

    const b789 = byId.get('b787-9');
    expect(b789?.seatsMax).toBe(420);
    expect(b789?.leaseWeekUsd).toBe(336_000);

    const a380 = byId.get('a380-800');
    expect(a380?.seatsMax).toBe(853);
    expect(a380?.leaseWeekUsd).toBe(740_000);
  });

  it('matches metadata counts and verified balance constants', () => {
    expect(metadataRaw.counts.airports).toBe(airports.length);
    expect(metadataRaw.counts.metros).toBe(metros.length);
    expect(metadataRaw.counts.aircraftTypes).toBe(aircraft.length);

    expect(START.startingCashUsd).toBe(10_000_000);
    expect(TIME.routeMaturityWeeks).toBe(16);
    expect(AIRPORTS.slotsPerGatePerWeek).toBe(50);
    expect(OPERATIONS.maxBlockHoursPerWeek).toBe(100);
    expect(FUEL.basePricePerLiterUsd).toBe(1.45);
    expect(FLEET.leaseDepositWeeks).toBe(12);
    expect(FINANCE.bankruptcyNegativeCashWeeks).toBe(6);
    expect(FINANCE.bankruptcyMissedLoanPayments).toBe(3);
  });

  it('validates expanded passenger and freighter aircraft catalog integrity', () => {
    expect(aircraft.length).toBeGreaterThanOrEqual(110);
    const validClasses = new Set<AircraftClass>([
      'turboprop',
      'regional',
      'narrow',
      'wide',
      'freighter',
      'flagship',
    ]);
    const ids = new Set<string>();
    let freighterCount = 0;
    let passengerCount = 0;

    for (const ac of aircraft) {
      expect(ids.has(ac.id)).toBe(false);
      ids.add(ac.id);
      expect(validClasses.has(ac.class)).toBe(true);
      expect(ac.manufacturer.length).toBeGreaterThan(0);
      expect(ac.model.length).toBeGreaterThan(0);
      expect(ac.rangeKm).toBeGreaterThan(0);
      expect(ac.cruiseKmh).toBeGreaterThan(0);
      expect(ac.burnLPer100Km).toBeGreaterThan(0);
      expect(ac.runwayNeedM).toBeGreaterThan(0);
      expect(ac.priceUsd).toBeGreaterThan(0);
      expect(ac.leaseWeekUsd).toBeGreaterThan(0);
      expect(ac.maintBaseWeekUsd).toBeGreaterThan(0);
      expect(ac.cargoKg).toBeGreaterThan(0);
      expect(ac.intro).toBeGreaterThanOrEqual(1950);
      expect(ac.deliveryWeeks).toBeGreaterThan(0);
      expect(ac.minLeaseWeeks).toBeGreaterThan(0);

      if (ac.class === 'freighter') {
        freighterCount += 1;
        expect(ac.seatsMax).toBe(0);
        expect(ac.seatsTypical).toBe(0);
        expect(ac.cargoKg).toBeGreaterThanOrEqual(2000);
      } else {
        passengerCount += 1;
        expect(ac.seatsTypical).toBeGreaterThan(0);
        expect(ac.seatsMax).toBeGreaterThanOrEqual(ac.seatsTypical);
      }
    }

    expect(freighterCount).toBeGreaterThanOrEqual(20);
    expect(passengerCount).toBeGreaterThanOrEqual(90);
  });

  it('formats realistic ITU/ICAO aircraft registrations by country', () => {
    expect(formatCountryRegistration('US', 1)).toMatch(/^N\d+AN$/);
    expect(formatCountryRegistration('GB', 1)).toMatch(/^G-[A-Z]{4}$/);
    expect(formatCountryRegistration('AT', 1)).toMatch(/^OE-[A-Z]{3}$/);
    expect(formatCountryRegistration('DE', 2)).toMatch(/^D-A[A-Z]{3}$/);
    expect(formatCountryRegistration('HU', 3)).toMatch(/^HA-[A-Z]{3}$/);
    expect(formatCountryRegistration('JP', 4)).toMatch(/^JA\d{3}[A-Z]$/);
    expect(formatCountryRegistration('KR', 5)).toMatch(/^HL\d{4}$/);
    expect(formatCountryRegistration('CN', 6)).toMatch(/^B-\d{4}$/);
    expect(formatCountryRegistration('AU', 7)).toMatch(/^VH-[A-Z]{3}$/);
    expect(formatCountryRegistration('AE', 8)).toMatch(/^A6-[A-Z]{3}$/);
    expect(formatCountryRegistration('SG', 9)).toMatch(/^9V-[A-Z]{3}$/);
    expect(formatCountryRegistration('BR', 10)).toMatch(/^PR-[A-Z]{3}$/);
    expect(formatCountryRegistration('ZZ', 1)).toMatch(/^ZZ-[A-Z]{3}$/);
  });
});

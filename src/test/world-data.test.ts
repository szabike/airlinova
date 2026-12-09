import aircraftRaw from '@/data/aircraft.json';
import airportsRaw from '@/data/airports.json';
import { AIRPORTS, FINANCE, FLEET, FUEL, OPERATIONS, START, TIME } from '@/data/balance';
import countriesRaw from '@/data/countries.json';
import metadataRaw from '@/data/metadata.json';
import metrosRaw from '@/data/metros.json';
import type { AircraftType, Airport, Country, Metro } from '@/data/types';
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
});

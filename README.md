# Airlinova

A local-first browser airline-management strategy game built around a full-bleed interactive globe with an Apple Liquid Glass–inspired interface and a deterministic Web Worker economic simulation.

## Highlights

- **Interactive Globe & Map Lenses:** Full-bleed MapLibre GL JS globe-to-Mercator map with muted Light/Dark basemaps, day/night terminator, 4,009 scheduled airports, live aircraft movement, demand heatmap, rival ghost arcs, and live world disruptions.
- **Route Planning & Demand Engine:** Gravity-model passenger demand across 2,496 metros, leisure/business logit choice, 16-week route maturity curve, Available Planes filtered by free block hours, live P&L & elasticity preview, and metro-deduplicated Route Finder.
- **Fleet, Hubs & Operations:** 64 real aircraft profiles, new orders with bulk discounts & staged instalments, leasing, second-hand market, 4-class cabin configuration editor, C/D heavy checks, airport gates & hub tiers, self-handled stations, crew pools & 10-week pilot training, catering service plans, and hub departure boards.
- **Finance & Treasury:** 12-week cash forecast with seasonality & instalments, RASK/CASK unit economics (A–D route grading), Balance Sheet, loans & Aircraft Finance, Jet-A fuel hedging contracts, 7 permanent fuel efficiency programmes, and corporate tax.
- **AI Competition & Progression:** 5–60 fictional AI airlines across 6 personalities, fare wars, restructuring & 8-week book-value liquidation sales, 5 global alliances, bilateral codeshares, Quarterly Board Mandates, 22 tiered Board Objectives, ranked Advisor with Markdown briefing export, and Historical Era (1950–2050).
- **Local-First & Accessible:** IndexedDB autosave + 3 manual slots + JSON export/import, installable PWA shell, keyboard shortcuts, Reduced Motion / Reduce Glass / High Contrast modes, and WCAG 2.1 AA compliance.

## Quick Start

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — start local Vite dev server
- `npm run build` — strict TypeScript check + production bundle
- `npm test` — run Vitest simulation & scale benchmark suite
- `npm run lint` — run Biome lint & format checks
- `npm run build:data` — rebuild world airport/metro/aircraft JSON from public datasets

## Open Data & Credits

- **Airports & Runways:** OurAirports (Public Domain)
- **Basemap & Vector Tiles:** OpenFreeMap & OpenStreetMap contributors (ODbL)
- **Population & Economic Indicators:** Natural Earth & World Bank Open Data
- **Typography & Icons:** System UI stack with Inter Variable (SIL OFL) and Lucide Icons (ISC)

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/icon.svg" />
  <source media="(prefers-color-scheme: light)" srcset="public/icon-light.svg" />
  <img src="public/icon.svg" alt="Airlinova logo" width="88" height="88" />
</picture>

# Airlinova

**A local-first, globe-first global airline management strategy game built for the browser.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-Globe_%E2%86%92_Mercator-396CB2)](https://maplibre.org/)
[![Vitest](https://img.shields.io/badge/Tests-32%2F32_Passing-22C55E?logo=vitest&logoColor=white)](#verification--quality)
[![WCAG 2.1 AA](https://img.shields.io/badge/Accessibility-Axe_100%25_AA-0EA5E9)](#accessibility--pwa)
[![Local-First PWA](https://img.shields.io/badge/Offline-PWA_%2B_IndexedDB-6366F1)](#accessibility--pwa)

<br />

<img src="docs/screenshots/hero-route-planner.png" alt="Airlinova dark-mode 3D globe with live great-circle route planner, Available Planes selector, and demand elasticity curve" width="100%" />

*Command a global airline across **4,009 real-world airports**, **2,496 metropolitan areas**, and **64 real aircraft profiles** — running deterministically in a Web Worker with zero backend, zero accounts, and full offline play.*

</div>

---

## Table of Contents

- [Overview & Design Philosophy](#overview--design-philosophy)
- [Feature Showcase](#feature-showcase)
  - [Interactive 3D Globe & Live Route Planner](#1-interactive-3d-globe--live-route-planner)
  - [Demand Lens & Metro-Deduplicated Route Finder](#2-demand-lens--metro-deduplicated-route-finder)
  - [AI Rivals, Alliances & Global Competition](#3-ai-rivals-alliances--global-competition)
  - [Aircraft Market, Fleet Planning & Historical Era (1950–2050)](#4-aircraft-market-fleet-planning--historical-era-19502050)
  - [Executive Overview, Cash-Flow Waterfall & Bulk Repricing](#5-executive-overview-cash-flow-waterfall--bulk-repricing)
  - [Finance & Treasury: 12-Week Forecast, Unit Economics & Fuel Hedging](#6-finance--treasury-12-week-forecast-unit-economics--fuel-hedging)
  - [Operations, Auto-Staffing, Catering Plans & Live Departure Board](#7-operations-auto-staffing-catering-plans--live-departure-board)
  - [Board Mandates, Tiered Objectives & Strategic Advisor](#8-board-mandates-tiered-objectives--strategic-advisor)
  - [In-Game Handbook, Onboarding & Mobile Experience](#9-in-game-handbook-onboarding--mobile-experience)
- [Simulation & Economic Model](#simulation--economic-model)
- [Keyboard Shortcuts & Command Palette](#keyboard-shortcuts--command-palette)
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Getting Started](#getting-started)
- [Scripts & Verification](#scripts--verification)
- [Accessibility & PWA](#accessibility--pwa)
- [Open Data & Credits](#open-data--credits)

---

## Overview & Design Philosophy

**Airlinova** is designed around a single principle: **the world map is the canvas, never a thumbnail trapped inside a spreadsheet.**

- **Map-First Spatial Chrome:** At load, the full-bleed WebGL globe occupies 100% of the viewport, smoothly transitioning from 3D Globe projection to flat Mercator as you zoom into regional hubs. Floating translucent glass surfaces (top HUD, left Lenses sidebar, trailing inspector, bottom action dock) stay lightweight, dismissible, and never crowd the airspace.
- **Turn-Based Weekly Pacing:** Strategy happens at your speed. Every **Advance Week** click runs a deterministic weekly simulation tick in a dedicated Web Worker — calculating passenger demand, route maturity, hub connecting transfers, fare wars, fuel spot volatility, crew training pipelines, loan installments, taxes, and AI rival expansions in under 150 ms even at 25 AI airlines and 3,000+ routes.
- **Real-World Geography & Aviation Economics:** Every airport coordinate, runway length, elevation, country, metro population, GDP per capita, and aircraft spec (range, seats, cruise speed, turnaround, fuel burn, maintenance cost, and introduction/retirement year) feeds directly into a transparent economic model with live unit-economics readouts (`RASK`, `CASK`, `Yield`, `Break-Even Load Factor`).
- **100% Local-First & Private:** All saves, undo history, and custom JSON exports live locally in your browser via IndexedDB (Dexie). No server, no login, no tracking, and installable as an offline-capable Progressive Web App.

---

## Feature Showcase

### 1. Interactive 3D Globe & Live Route Planner

Click any airport on the globe — or search by IATA, ICAO, city, or country — to inspect its runway length, elevation, metro catchment, slot capacity, and active carrier seat share. Launching a route previews a live great-circle ghost arc directly on the globe while computing economics in real time.

- **Available Planes First:** The planner prioritizes aircraft already in your fleet that have enough free weekly block hours to fly the route (capped at 100 block-hours/week per airframe), showing remaining hours, seats, projected weekly profit, and break-even load factor. An optional **"Or lease new"** toggle lets you seamlessly quote a new lease if your fleet is fully utilized.
- **Interactive Fare Elasticity Curve:** Drag the fare multiplier slider (`0.60×`–`1.60×`) and watch the demand curve, load factor, revenue, and weekly net profit update instantaneously.
- **Frequency & Runway Checks:** Automatic validation against aircraft range, runway length requirements, gate slot limits (50 departures/gate/week), and cabin demand mix (Economy / Business / First).

<p align="center">
  <img src="docs/screenshots/hero-route-planner.png" alt="Route Planner inspector on dark globe" width="100%" />
</p>

---

### 2. Demand Lens & Metro-Deduplicated Route Finder

Switch to the **Demand** lens to light up global passenger corridors on the globe and open the **Market Dossier & Route Finder**.

- **Metro Deduplication:** Multi-airport metropolitan areas (such as London, New York, Tokyo, or Paris) are smartly grouped so high-potential city pairs don't flood your top opportunities list with duplicates.
- **Actionable Filtering:** Filter candidates by **Region**, **Sort By** (Weekly Profit, Demand, Distance, Uncontested), **Fleet Range** (restrict to destinations your current aircraft can actually reach), and **No Rivals** (find untapped monopoly markets).
- **One-Click Planning:** Click any candidate corridor to fly the camera to the route and open the Route Planner pre-filled with that origin-destination pair.

<p align="center">
  <img src="docs/screenshots/demand-route-finder.png" alt="Demand lens heatmap and Route Finder dossier" width="100%" />
</p>

---

### 3. AI Rivals, Alliances & Global Competition

Share the skies with **5 to 60 fictional AI airlines**, each operating under one of **6 distinct strategic personalities** (`Aggressive`, `Copycat`, `Fortress`, `Niche`, `Expansionist`, `Balanced`).

- **Live Rival Ghost Arcs:** Toggle the **Competition** lens to render color-coded AI route networks on the globe and inspect any rival's hubs, fleet, cash reserves, and market share.
- **Explainable AI Decisions:** Every major AI move — launching into your hub, starting a fare war, joining an alliance, entering restructuring, or liquidating aircraft — appears in both the **Rival Decisions** log and the bottom **Live Ticker** with transparent reasoning.
- **Alliances & Codeshares:** Apply to join one of **5 global alliances** for connecting-traffic synergy, or negotiate up to **6 bilateral codeshare agreements** with compatible carriers.
- **Distressed Fleet Liquidations:** When a rival goes bankrupt, its aircraft enter an **8-week book-value liquidation sale**, letting well-capitalized players snap up airframes at steep discounts.
- **Dynamic World Events:** Regional fuel spikes, tourism booms, airspace closures, volcanic ash clouds, and hub weather disruptions dynamically reshape weekly demand and operating costs.

<p align="center">
  <img src="docs/screenshots/competition-globe.png" alt="Light-mode globe with AI rival routes, global leaderboard, and explainable rival decisions" width="100%" />
</p>

---

### 4. Aircraft Market, Fleet Planning & Historical Era (1950–2050)

Browse **64 real-world commercial aircraft profiles** spanning regional turboprops, single-aisle narrowbodies, long-range widebodies, and supersonic classics.

- **Search, Brand & Class Filters:** Instantly filter the showroom by aircraft name or code, manufacturer brand pills (Airbus, Boeing, Embraer, ATR, Bombardier, McDonnell Douglas, Concorde, and more), or size class (`Regional`, `Narrowbody`, `Widebody`, `Ultra-Long`).
- **Buy New vs. Lease Calculator:** Compare upfront cash purchase (with asset equity and depreciation) against weekly operating leases (with security deposit and lower capital lockup), complete with delivery lead times and monthly/weekly financing impact.
- **Used & Liquidation Deals:** Track discounted pre-owned aircraft and bankrupt rival liquidations directly from the market badge.

<p align="center">
  <img src="docs/screenshots/aircraft-market.png" alt="Aircraft Market showroom with search, brand pills, and Buy vs Lease calculator" width="100%" />
</p>

#### Classic Mode (2026) vs. Historical Era (1950–2050)

Start a modern 2026 carrier with the full contemporary fleet unlocked, or launch a **Historical Era** campaign starting in **1950** — evolving from propeller airliners into the early Jet Age, widebody golden era, modern ultra-efficient twins, and next-generation future aircraft through **2050**, with an era-completion retrospective modal when you cross the century mark.

<p align="center">
  <img src="docs/screenshots/historical-era.png" alt="New Airline setup showing Classic 2026 and Historical 1950-2050 era selection" width="100%" />
</p>

---

### 5. Executive Overview, Cash-Flow Waterfall & Bulk Repricing

The **Overview** sheet brings your entire airline's pulse into one structured dashboard:

- **Cash-Flow Waterfall Chart:** Visually trace how weekly passenger & cargo revenue flows through fuel, crew, maintenance, leases, hub fees, marketing, interest, and corporate tax down to Net Profit.
- **Weekly P&L & Cost Mix:** Inspect period-over-period deltas, world economy cycle indicators (GDP growth, business/leisure demand index, Jet-A spot price), and your airline's cost breakdown bar.
- **Bulk Route Management:** Switch to the **Routes** tab to multi-select routes with checkboxes and apply batch fare adjustments (`-10%`, `-5%`, `+5%`, `+10%`) or inspect underperforming corridors in seconds.

<p align="center">
  <img src="docs/screenshots/overview-charts.png" alt="Overview sheet with weekly cash-flow waterfall chart, P&L statement, and cost mix" width="100%" />
</p>

---

### 6. Finance & Treasury: 12-Week Forecast, Unit Economics & Fuel Hedging

Airlinova treats airline finance as a first-class strategic pillar, split across five dedicated tabs in **Finance & Treasury**:

#### 12-Week Cash Forecast & Solvency Guardrails
Project your exact cash balance 12 weeks ahead, factoring in **seasonal demand curves**, scheduled **aircraft delivery installments**, loan principal/interest payments, and estimated taxes. If projected cash dips below zero, an automated solvency banner warns you exactly which week liquidity runs out so you can arrange financing or trim costs before triggering bankruptcy (6 consecutive negative-cash weeks or 3 missed loan payments).

<p align="center">
  <img src="docs/screenshots/finance-forecast.png" alt="12-Week Cash Forecast with solvency alert, KPI cards, balance line chart, and weekly table" width="100%" />
</p>

#### Unit Economics & Route Profitability Grades
Benchmark your network using real airline KPIs: **RASK** (Revenue per Available Seat-Kilometer), **CASK** (Cost per Available Seat-Kilometer), **RASK–CASK Spread**, **Yield**, **System Load Factor**, and **Operating Ratio**. Every active route is graded **A through D** alongside its exact break-even load factor (`BEP`) and margin contribution.

<p align="center">
  <img src="docs/screenshots/finance-unit-econ.png" alt="Unit Economics view showing fleet RASK, CASK, Spread, Yield, and per-route A-D grades" width="100%" />
</p>

#### Fuel Risk Management, Hedging & Efficiency Programmes
Jet fuel is an airline's most volatile cost. Monitor the live **Jet-A Spot Index (`0.55×`–`1.90×`)** on a visual range gauge, preview lock-in **Fuel Hedge Contracts** (customizable coverage % and duration with transparent premium cost and break-even spot price), and invest in **7 permanent Fuel Efficiency Programmes** (winglets, single-engine taxi, climb optimization, cabin weight reduction, APU minimization, predictive engine wash, and continuous descent approaches) for up to **~8.8% cumulative burn reduction**.

<p align="center">
  <img src="docs/screenshots/finance-fuel-hedging.png" alt="Fuel & Hedging dashboard with KPI cards, Jet-A range gauge, hedge contract preview, and 7 efficiency programmes" width="100%" />
</p>

#### Statements, Balance Sheet & Corporate Loans
- **Statements By Route:** Drill down into income statements across the airline or per individual route.
- **Double-Entry Balance Sheet:** Verify Assets = Liabilities + Equity with live fleet book value, lease obligations, retained earnings, and credit rating (`A`–`D`).
- **Corporate Financing & Tax:** Issue fixed-term loans scaled to your credit rating and collateral, with **20% corporate income tax** and automatic **loss carry-forward** credits.

---

### 7. Operations, Auto-Staffing, Catering Plans & Live Departure Board

Manage the human and operational backbone that determines your On-Time Performance (OTP), customer satisfaction, and repeat demand:

- **Crew Pools & Training Pipeline:** Hire and balance **Pilots** (with a realistic **10-week training pipeline**), **Cabin Crew**, and **Ground Staff**. Toggle **Auto-Staffing** to keep staffing ratios synced automatically as your fleet expands, or fine-tune **Salary Policy** to trade payroll cost against morale and attrition.
- **Weighted On-Time Performance:** System OTP is transparently computed as `50% Pilots + 30% Ground + 20% Cabin` (with a 35% operational floor), directly influencing passenger preference against rivals.
- **5 Catering Service Plans:** Choose from *No Service* up to *Signature Dining* — balancing per-passenger catering cost against brand reputation, load factor lift, and premium cabin yield.
- **Live Hub Departure Board:** Inspect scheduled departures across your hubs with aircraft assignments, gate slot utilization, and turnaround rhythm.

<p align="center">
  <img src="docs/screenshots/operations-catering.png" alt="Operations sheet with crew pools, auto-staffing, salary policy, OTP breakdown, and 5 catering service plans" width="100%" />
</p>

---

### 8. Board Mandates, Tiered Objectives & Strategic Advisor

Stay focused from your first regional hop to a five-continent megacarrier:

- **Quarterly Board Mandates:** Starting in **Q2**, your Board of Directors issues a rolling quarterly target (revenue growth, OTP threshold, load factor, hub expansion, or debt discipline) awarding a **$1.5M performance bonus** upon completion.
- **22 Tiered Board Objectives:** Progress across four prestige tiers — **Year 1 · Strategic**, **Year 2 · Expansion**, **Year 3 · Global**, and **Legacy** — tracking milestones in fleet scale, passenger volume, alliance leadership, and financial strength.
- **Actionable Strategic Advisor:** The **Advisor** lens audits your live network and ranks concrete recommendations (pricing gaps, underutilized aircraft, unprofitable mature routes — intentionally excluding newly launched `<16 week` ramping routes — crew shortages, and liquidity risks). Export the entire briefing with one click via **Copy Briefing** or **Download `.md`**.

<p align="center">
  <img src="docs/screenshots/board-objectives.png" alt="Board Mandates and 22 Tiered Board Objectives tracker" width="100%" />
</p>

---

### 9. In-Game Handbook, Onboarding & Mobile Experience

- **6-Step Guided Onboarding:** New players get an unobtrusive, dismissible step-by-step walkthrough covering hub inspection, launching a first route, leasing aircraft, advancing weeks, checking the Advisor, and reading the Weekly Report.
- **Searchable In-Game Handbook:** Full reference covering every game mechanic, economic formula, OTP weighting, tax rule, and open-data attribution — searchable offline right inside the app.
- **Responsive Mobile & Tablet UI:** On narrow viewports (`390×844` and up), the chrome adapts into a touch-friendly bottom tab bar, swipe-ready glass sheets, and concise status banners while preserving full map interaction.

<table>
  <tr>
    <td width="68%">
      <img src="docs/screenshots/handbook.png" alt="Searchable In-Game Handbook and Open-Data Credits" width="100%" />
      <p align="center"><em>Searchable In-Game Handbook &amp; Open-Data Credits</em></p>
    </td>
    <td width="32%">
      <img src="docs/screenshots/mobile-responsive.png" alt="Airlinova mobile responsive view at 390x844 in light theme" width="100%" />
      <p align="center"><em>Responsive Mobile Layout (390×844 Light Theme)</em></p>
    </td>
  </tr>
</table>

---

## Simulation & Economic Model

Every weekly tick runs deterministically from a seeded PRNG (`src/sim/rng.ts`) inside a Web Worker (`src/sim/worker.ts`). Key mechanics include:

| Domain | Core Formula / Rule |
| :--- | :--- |
| **Gravity Demand Model** | Origin–destination passenger demand derived from metro populations, GDP per capita, distance decay, business/leisure cabin split (Economy / Business / First), hemisphere seasonality, and world economic cycle. |
| **Route Maturity Curve** | New routes ramp smoothly over **16 weeks** via cubic smoothstep (`45% → 100%` of baseline demand), preventing instant day-one saturation while rewarding patience. |
| **Connecting Hub Flows** | Establishing hubs (with leaseable gates at **50 departure slots/gate/week**) unlocks spoke-to-spoke connecting passengers across your network and alliance partners. |
| **Fare Elasticity & Competition** | Passenger share splits across competing carriers using softmax utility over fare multiplier, frequency, aircraft comfort, OTP, brand reputation, and alliance/codeshare ties. |
| **Aircraft Utilization** | Each airframe has a hard cap of **100 block-hours/week**, accounting for great-circle block time (distance ÷ cruise speed) plus aircraft-specific turnaround time at each end. |
| **On-Time Performance (OTP)** | Weighted operational score: `50% Pilots + 30% Ground Staff + 20% Cabin Crew`, floored at `35%`. Pilot hiring enters a **10-week training pipeline**. |
| **Fuel & Hedging** | Mean-reverting stochastic Jet-A spot index (`0.55×`–`1.90×`), offset by fixed-price hedge contracts and up to `~8.8%` reduction from 7 capital efficiency programmes. |
| **Tax & Insolvency** | **20%** corporate tax on positive net income with automatic **loss carry-forward**. Bankruptcy triggers after **6 consecutive weeks of negative cash** or **3 missed loan payments**. |
| **Scale Performance** | Benchmarked at **25 AI airlines, 3,000 routes, and 1,500 aircraft** completing a full weekly tick in **< 150 ms**. |

---

## Keyboard Shortcuts & Command Palette

Press `⌘K` / `Ctrl+K` (or `/`) anywhere to open the **Command Palette** and jump straight to any airport (`JFK`, `Budapest`), active route, aircraft type, AI rival (`rival:`), or management sheet.

| Shortcut | Action |
| :--- | :--- |
| `⌘K` / `Ctrl+K` or `/` | Open / toggle Command Palette (supports `rival:` scope, IATA/ICAO, cities, sheets) |
| `N` | Advance simulation by 1 week |
| `O` | Toggle Executive Overview sheet |
| `1` – `6` | Switch Map Lens (`Network`, `Demand`, `Operations`, `Competition`, `Market`, `Advisor`) |
| `H` | Hide / restore all floating UI chrome for unobstructed globe viewing |
| `Escape` | Dismiss the innermost active modal, sheet, popover, or inspector |

---

## Architecture & Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6 | Component UI, strict typing, code-split bundles (~193 kB gz main chunk) |
| **Mapping** | MapLibre GL | Full-bleed WebGL 3D Globe → Mercator projection, great-circle arcs, demand heatmaps, custom styling |
| **Simulation** | Web Worker + Comlink + Immer | Off-main-thread deterministic weekly simulation engine with zero UI jank |
| **State & Storage** | Zustand + Dexie (IndexedDB) | Reactive UI state, multi-slot autosaves, undo snapshots, JSON import/export |
| **Motion & Icons** | Motion (`motion/react`) + Lucide React | Spring physics, reduced-motion awareness, crisp iconography |
| **Styling & Font** | Custom CSS Token System + Inter Variable | Light & Dark adaptive themes, translucent glass elevation tokens, WCAG AA contrast |
| **Quality** | Biome, Vitest, Playwright + `@axe-core/playwright` | Linting, 32 unit & scale tests, automated visual & accessibility verification |

### Project Structure

```text
airline-map-game/
├── docs/
│   └── screenshots/          # Curated UI & gameplay screenshots
├── public/
│   ├── icon.svg              # Vector PWA app icon
│   ├── manifest.webmanifest  # Offline-installable PWA manifest
│   └── sw.js                 # Service worker for offline caching
├── scripts/
│   ├── build-data.ts         # ETL pipeline generating world JSON datasets
│   └── verify-*.ts           # Automated Playwright + Axe verification suites
└── src/
    ├── a11y/                 # Keyboard-accessible MapObjectsList companion
    ├── app/                  # Root App router (Map Shell + /styleguide)
    ├── data/                 # Airports (4,009), Metros (2,496), Countries (233), Aircraft (64), balance constants
    ├── features/             # 19 modular feature slices:
    │   ├── advisor/          # Strategic Advisor inspector + Markdown export
    │   ├── airports/         # Airport dossier, runway/slot metrics & carrier share
    │   ├── chrome/           # TopBar, ModeSidebar, ActionDock, Ticker, MobileTabBar
    │   ├── competition/      # AI Leaderboard, Rival Inspector, Alliances & Codeshares
    │   ├── demand/           # Demand Lens Market Dossier & Route Finder
    │   ├── era/              # Historical Era (1950–2050) completion summary
    │   ├── finance/          # Finance & Treasury (5 tabs) + Bankruptcy modal
    │   ├── fleet/            # Fleet utilization, maintenance & aircraft assignments
    │   ├── handbook/         # Searchable in-game handbook & open-data credits
    │   ├── mapShell/         # Main shell orchestrator & keyboard shortcuts
    │   ├── market/           # Aircraft Market with Search, Brand pills & Lease/Buy
    │   ├── marketing/        # Brand campaigns & reputation investments
    │   ├── newGame/          # New airline wizard (Classic 2026 / Historical 1950–2050)
    │   ├── onboarding/       # 6-step guided onboarding checklist
    │   ├── operations/       # Crew pools, Auto-Staffing, Catering Plans & Departure Board
    │   ├── overview/         # Executive Overview, Waterfall chart, P&L & Bulk Route repricing
    │   ├── reports/          # Weekly Executive Report sheet
    │   ├── routePlanner/     # Live Route Planner with Available Planes & Elasticity curve
    │   ├── routes/           # Active Route Inspector & frequency/fare controls
    │   ├── saves/            # Multi-slot IndexedDB Save/Load + JSON Import/Export
    │   ├── search/           # Command Palette (Cmd/Ctrl+K)
    │   ├── settings/         # Theme, reduced transparency/motion, inspector side, layers
    │   └── styleguide/       # Live design-system showcase at /styleguide
    ├── map/                  # MapLibre WebGL Globe/Mercator canvas & GeoJSON layers
    ├── sim/                  # Pure deterministic simulation modules & Web Worker:
    │   ├── engine.ts         # Weekly tick orchestrator
    │   ├── demand.ts         # Gravity demand, seasonality & connecting flows
    │   ├── economics.ts      # Route P&L, elasticity, Available Planes & break-even math
    │   ├── fleet.ts          # Utilization, leases, depreciation & deliveries
    │   ├── finance.ts        # 12-week cash forecast, RASK/CASK, balance sheet, loans & fuel hedges
    │   ├── competition.ts    # AI airlines (6 personalities), fare wars, alliances & liquidations
    │   ├── events.ts         # Dynamic world & regional disruptions
    │   ├── board.ts          # Quarterly mandates & 22 tiered objectives
    │   ├── advisor.ts        # Automated network diagnostics & ranked tips
    │   └── worker.ts         # Comlink Web Worker boundary
    ├── state/                # Zustand stores (gameStore, mapStore, themeStore) & Dexie DB
    ├── test/                 # Vitest unit, economics, competition & 25-AI scale benchmark tests
    └── ui/                   # Reusable design primitives (Glass, Sheet, Inspector, Button, SegmentedControl, Popover)
```

---

## Getting Started

### Prerequisites

- **Node.js 20+** (tested with Node 22)
- **npm 10+**

### Install & Run Locally

```bash
# Clone the repository
git clone https://github.com/szabike/airlinova.git
cd airlinova

# Install dependencies
npm install

# Start the Vite development server
npm run dev
```

Open `http://localhost:5173` in your browser to play. You can also visit `http://localhost:5173/styleguide` to explore the interactive component and glass-token styleguide.

### Production Build

```bash
npm run build
npm run preview
```

---

## Scripts & Verification

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Type-check (`tsc -b`) and build optimized production bundle |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run Biome linter & formatter checks across the entire codebase |
| `npm test` | Run all **32 Vitest unit & performance tests** (including the 25-AI / 3,000-route `<150 ms` tick benchmark) |
| `npm run test:watch` | Run Vitest in interactive watch mode |
| `npm run build:data` | Rebuild curated world dataset JSONs (`airports`, `metros`, `countries`, `aircraft`) |
| `npm run verify:improvements` | Run automated Playwright + Axe WCAG AA visual & accessibility verification suite |

### Verification & Quality

- **Unit & Scale Tests:** `32 / 32` passing across world data integrity, economic modeling, fleet/hubs/crew, finance/hedging, AI competition/progression, historical era, and 25-AI / 3,000-route performance benchmarks.
- **Accessibility Audits:** `100 / 100` Axe WCAG 2.0 & 2.1 AA compliance verified across light mode, dark mode, mobile viewports, 200% zoom, RTL layout, and reduced-transparency / reduced-motion modes.
- **Static Analysis:** Zero TypeScript errors (`tsc -b`) and zero Biome lint diagnostics.

---

## Accessibility & PWA

Airlinova is engineered to be playable by everyone, everywhere:

- **WCAG 2.1 AA Contrast:** Every surface, semantic trend color, badge, and interactive button maintains ≥ 4.5:1 text contrast (and ≥ 3:1 UI contrast) in both **Light** and **Dark** themes.
- **Reduced Motion & Reduced Transparency:** Respects `prefers-reduced-motion` and `prefers-reduced-transparency` automatically, with manual overrides inside **Settings**.
- **Keyboard & Screen Reader Support:** Full focus trapping in sheets/dialogs, semantic ARIA landmarks, `aria-live="polite"` notifications, and a keyboard-navigable `MapObjectsList` companion for WebGL canvas objects.
- **Offline PWA:** Includes `manifest.webmanifest`, vector app icon, and a caching service worker (`public/sw.js`) so you can install Airlinova to your desktop or mobile home screen and play offline.

---

## Open Data & Credits

Airlinova's real-world aviation dataset is built from open-licensed public datasets (also credited directly inside the in-game **Handbook**):

- **Airports & Runways:** [OurAirports](https://ourairports.com/data/) (Public Domain)
- **Cities & Metropolitan Populations:** [GeoNames](https://www.geonames.org/) (CC BY 4.0)
- **Economic Indicators (GDP per Capita):** [World Bank Open Data](https://data.worldbank.org/) (CC BY 4.0)
- **Map Rendering & Styles:** [MapLibre GL JS](https://maplibre.org/) & [OpenFreeMap](https://openfreemap.org/) / [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- **Typography & Iconography:** [Inter Variable](https://rsms.me/inter/) (`@fontsource-variable/inter`, SIL OFL) & [Lucide Icons](https://lucide.dev/) (ISC)

---

<div align="center">
  <sub>Built with React, TypeScript, MapLibre GL, and a passion for aviation strategy.</sub>
</div>

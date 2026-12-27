# Airlinova - Comprehensive Product & Engineering Roadmap

> [!NOTE]
> This roadmap is grounded directly in the current Airlinova codebase (`main` at `6613186`). Every priority below distinguishes between **what already exists**, **what the game needs next to feel complete and deeply strategic**, and **what it would benefit from to stand out as a flagship desktop-first airline tycoon**.

---

## 1. Current Baseline (What Airlinova Already Has)

Before deciding what to build next, here is the verified foundation already shipped in the repository:

| Pillar | Current State in Codebase | Key Files |
| :--- | :--- | :--- |
| **World & Geography** | 4,009 scheduled airports, 2,496 metro areas, 233 countries, 52-week seasonality curves, interactive 3D MapLibre GL globe with Dark/Light cartography and 6 map lenses | [worldLoader.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/worldLoader.ts), [MapView.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/map/MapView.tsx) |
| **Aircraft & Tail Registry** | **179 aircraft** across 6 classes (42 Narrowbody, 30 Widebody, 28 Regional/Bizjet, 31 Turboprop, 35 Freighter, 13 Flagship), global ITU/ICAO registration prefixes (80+ countries), payload-to-range physics (`+12%` to `-4%`), 4-class cabin floor-area configurator | [aircraft.json](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/aircraft.json), [registrationPrefixes.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/registrationPrefixes.ts), [fleet.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/fleet.ts) |
| **Core Simulation Engine** | Deterministic Web Worker engine (`Comlink`), gravity demand + multinomial logit split, 16-week route maturity, 1-stop stopover routes, multi-aircraft trunk assignment, freighter cargo classes, C/D maintenance checks, 60 fictional AI rivals, 5 alliances, 22 Board Objectives + Quarterly Mandates, 5 disruption types | [engine.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/engine.ts), [economics.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/economics.ts), [competition.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/competition.ts), [board.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/board.ts) |
| **Finance & Operations** | Zero-aircraft scratch start, Loans with 4x D/E cap, Jet-A mean-reverting fuel + hedging, 7 fuel efficiency programs, 12-week cash forecast, RASK/CASK unit economics, balance sheet & P&L, crew hiring/training/morale, OTP breakdown | [finance.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/finance.ts), [FinanceSheet.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/finance/FinanceSheet.tsx) |
| **Front Door & UI** | Liquid Glass design system (Dark/Light + Day/Night logos), Homepage, live GitHub-synced Devlog, FAQ, Airline Creator (searchable Home Hub, Liquid Glass custom color picker), Yes/No interactive tutorial, collapsible Brand filter + Second-Hand categories, Dexie IndexedDB local saves | [HomePage.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/site/HomePage.tsx), [DevlogPage.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/site/DevlogPage.tsx), [AirlineCreatorPage.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/site/AirlineCreatorPage.tsx) |
| **Paused / Incomplete** | **Historical Era (1950 - 2050)** disabled in Airline Creator; **Livery Studio** disabled in Creator & Marketing; **Save Import/Export** not yet exposed; **Live Web Hosting** not yet deployed | [AirlineCreatorPage.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/site/AirlineCreatorPage.tsx), [LiveryPreview.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/ui/LiveryPreview.tsx) |

---

## 2. High-Level Release Flow

```mermaid
flowchart LR
    A["v0.6 - Core Polish & Early-Game Flow"] --> B["v0.7 - Hub Transfers & Weekly Timetable"]
    B --> C["v0.8 - Deep Economics, Slots & Cargo"]
    C --> D["v0.9 - Historical Era, Livery 2.0 & Live Globe"]
    D --> E["v1.0 - Scenarios, Cloud/PWA, Modding & Launch"]
```

---

## 3. Part 1 - What the Game NEEDS (Critical Gaps & Core Depth)

These are the features and fixes that directly impact **core gameplay quality, strategic depth, and player retention**. Without them, players will eventually hit a ceiling after 20-40 in-game weeks.

### 3.1 P0 - Immediate Gameplay & Unfinished Feature Gaps

#### 1. Zero-Aircraft Early-Game Balance & Friction Pass
Now that players start from scratch with **0 aircraft**, Weeks 1-4 expose a subtle early-game tension:
- **The Problem:** New aircraft leases take 1 to 10+ weeks to deliver, yet starter crew payroll (`16 pilots, 10 cabin, 24 ground`) and gate rent begin burning cash immediately every week. Meanwhile, opening the Route Planner with 0 planes shows an empty fleet unless the player knows to visit Second-Hand for instant delivery.
- **What Airlinova Needs:**
  - **Zero-plane crew grace / on-demand hiring:** Start with `0` crew payroll burn until the first aircraft arrives (or allow instant hiring of starter crew alongside the first aircraft order so players aren't penalized by a 10-week pilot training delay on Week 1).
  - **Short-term Wet-Lease (ACMI) option** in the Market for players who want to start flying on Week 1 while waiting for factory deliveries.
  - **Smart Route Planner Empty-Fleet CTA:** When `fleet.length === 0`, display a clear 1-click button inside [RoutePlannerInspector.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/routePlanner/RoutePlannerInspector.tsx) to jump straight to the Market filtered by range-capable planes (including instant Second-Hand listings).

#### 2. True Hub-and-Spoke Connecting Passenger Engine (Transfer Traffic)
> [!IMPORTANT]
> This is the **single highest-leverage strategic mechanic** missing from Airlinova. Today, `DEMAND.hubConnectionWindowMin/Max` exists in [balance.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/balance.ts#L57-L58), and Hub tiers grant a static quality score bonus, **but passengers do not actually connect from Route A->Hub onto Route Hub->B**.

- **Why It Matters:** Without real connecting flow, regional turboprops and narrowbodies feeding a hub only carry local point-to-point O&D demand. With real 6th-freedom connecting traffic, flying `BUD -> VIE` on a Dash 8 Q400 feeds high-yield long-haul passengers onto `VIE -> JFK` and `VIE -> NRT`, making hub strategy genuinely rewarding!
- **What to Build:**
  - For every upgraded `Focus City / Hub / Major Hub / Gateway`, compute valid 1-stop itineraries `Origin -> Hub -> Destination` across the airline's route graph (checking detour factor `<= 1.35x` great-circle distance and minimum connecting time).
  - Allocate a realistic connecting share via the existing logit model (applying a connection time/inconvenience utility penalty vs. nonstop competitors).
  - Split connecting ticket revenue proportionally by leg distance and show **Local O&D vs. Connecting Pax** right inside [RouteInspector.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/routes/RouteInspector.tsx) and [AirportInspector.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/airports/AirportInspector.tsx)!

#### 3. Visual 7-Day Aircraft Timetable & Wave-Banking Scheduler
- **Current State:** Aircraft utilization is an abstract counter (`blockHours / 100h per week`). Every flight has the same generic frequency utility regardless of departure time.
- **What Airlinova Needs:**
  - **Visual Weekly Gantt Strip** per aircraft in [FleetInspector.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/fleet/FleetInspector.tsx) showing Monday-Sunday flight blocks, turnaround pads, maintenance windows, and night curfews.
  - **Auto-Schedule + Manual Fine-Tune:** Default to smart auto-scheduling so casual players never drown in micromanagement, while power players can align **Hub Wave Banks** (e.g., 08:00 arrival wave -> 09:30 departure wave) to maximize connecting passenger capture and business-traveler appeal.
  - **Airport Night Curfews:** Major noise-sensitive airports (FRA, LHR, ZRH, HND, SYD) restrict 23:00-06:00 departures, creating authentic scheduling puzzles.

#### 4. Separate Cabin-Class Demand, Pricing & Load Factors (`Y / W / J / F`)
- **Current State:** Players can configure Economy, Premium Economy, Business, and First Class seats in both the Market and Fleet Inspector, which produces a single blended yield multiplier.
- **What Airlinova Needs:**
  - Split each route's market demand explicitly into **4 fare classes** (`Economy`, `Premium`, `Business`, `First`) driven by metro GDP, business/leisure ratio, and stage length.
  - Show **per-cabin Load Factor bars** (`Y 88% | W 74% | J 62% | F 40%`) inside [RouteInspector.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/routes/RouteInspector.tsx).
  - Allow independent per-cabin fare sliders (or an auto-pricing toggle) plus realistic **spill-up / buy-down** mechanics when one cabin sells out.

#### 5. Finish & Re-Enable Historical Era (1950 - 2050)
- **Current State:** The aircraft catalog already has dozens of classic aircraft (`DC-3`, `Super Constellation`, `Comet 4`, `Caravelle`, `707-320B`, `747-200B`, `Concorde`, `Tu-144`, `L-1011`, `MD-11`, `DC-10`), and `engine.ts` already has `isAircraftAvailableInYear` and `EraCompleteModal.tsx`, yet Historical Era is disabled in `AirlineCreatorPage.tsx`.
- **What It Needs to Be Great:**
  - **Historical Macro Curves:** Scale global passenger demand, inflation/fares, fuel shocks (1973 & 1979 oil crises, 2008 spike, 2020 pandemic dip), and aircraft prices by decade so 1960 economics feel authentic rather than 2026 numbers pasted onto a 707.
  - **Decade Tech Milestones:** Jet Age transition (1958), Widebody Revolution (1970), US Airline Deregulation (1978), ETOPS-180 twinjet transatlantic unlock (1988), LCC Boom (2000s), Next-Gen Composites (2010s), Sustainable Aviation Fuel / Net-Zero mandates (2035-2050).
  - **Historical Save Badge & Era Selector** re-enabled in [AirlineCreatorPage.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/site/AirlineCreatorPage.tsx).

#### 6. Finish & Re-Enable Livery Studio 2.0
- **Current State:** Temporarily disabled (`Coming soon`) while under design polish.
- **What It Needs:**
  - **Class-Accurate Aircraft Profiles:** Distinct crisp vector silhouettes for Turboprop, Regional, Narrowbody, Widebody, Double-Decker (`A380 / 747`), and Freighter (no passenger windows, nose/side cargo door markings!).
  - **Full Customizer:** Fuselage cheatlines, billboard titles, tail logo shapes/emblems (or custom SVG upload), engine nacelle & winglet colors, belly tint, and registration font placement.
  - **Show It Everywhere:** Display the airline's rendered livery thumbnail inside Fleet Inspector, Route Cards, Aircraft Delivery celebrations, and the Airline Creator preview.

---

### 3.2 P1 - Strategic Depth & Aviation Realism Needs

#### 7. Deep Cargo & Airfreight Ecosystem
Airlinova now has **35 dedicated freighters** (from Cessna 408 SkyCourier to An-225 Mriya), so cargo deserves first-class depth:
- **Dedicated Cargo Demand Lens & Heatmap:** Separate manufacturing/logistics cargo hubs (`HKG`, `PVG`, `ICN`, `ANC`, `MEM`, `SDF`, `LEJ`, `LUX`, `DXB`, `DOH`, `MIA`) from tourist-only beach airports!
- **Directional Trade Imbalances:** Real airfreight is asymmetric (e.g. Shenzhen/Hong Kong -> Europe/US is 95% full high-yield, while the return leg is lighter -> creating realistic **triangular freighter loops** like `HKG -> ANC -> ORD -> LUX -> HKG`!).
- **Freight Contracts & Charters:** Weekly/quarterly recurring cargo tenders (e-commerce express, pharma cold-chain, automotive AOG, outsize heavy-lift contracts tailored to An-124 / An-225 / 747-8F).
- **Passenger-to-Freighter (`P2F`) Conversions:** Convert your own paid-off aging `737-800`, `A321`, `767-300ER`, or `A330-300` airframes into freighters at an MRO facility for a fraction of a new freighter cost!

#### 8. Airport Slot Scarcity, Slot Auctions & Bilateral Traffic Rights
- **Current State:** Any airline can buy unlimited gates at any airport as long as it has cash.
- **What Airlinova Needs:**
  - **Tiered Slot Pools:** Level-3 slot-coordinated airports (`LHR`, `JFK`, `HND`, `FRA`, `CDG`, `AMS`, `DXB`) have finite total airport slot capacity shared across the player and all AI rivals.
  - **Slot Auctions & Trading:** Compete in periodic slot auctions or buy/lease spare slots from cash-strapped rivals (including during rival bankruptcies!).
  - **"Use It or Lose It" (80/20 Rule):** Hoarded unused slots get reclaimed after a full season if utilization drops below 80%.
  - **Bilateral Rights & Open Skies:** Domestic & Open Skies blocs (EU Single Market, US-EU, ASEAN) open freely; restricted bilateral country pairs require negotiating traffic rights or using a 5th-freedom stopover.

#### 9. Fleet Commonality, Cockpit Type Ratings & Ownable MRO Hangars
- **Cockpit Type Ratings:** Currently `extraFamilyPayrollSurchargePct` adds a flat payroll surcharge per aircraft family. Upgrade this into real **pilot type-rating pools** (`A320 family`, `737 family`, `A330/A350 cross-crew qualification`) so fleet standardization delivers tangible crew flexibility and lower training costs.
- **Ownable Maintenance Bases / Hangars:** Build an MRO hangar at your hub to cut C/D-check costs by 25-35%, shorten maintenance downtime, and even generate side revenue performing checks for smaller AI rivals.
- **Aircraft Aging & Reliability Curve:** Older airframes (`16+ years`) require higher maintenance spend and face occasional **AOG (Aircraft on Ground)** unplanned delays unless maintained proactively, giving players a real reason to replace aging classics with neo / MAX / A350 / 787 frames.

#### 10. Smarter AI Rivals, Mergers, Acquisitions & Interactive Alliances
- **Rival Strategy & Financial Realism:** Let AI rivals flex seasonal capacity, retire aging jets, launch dedicated cargo subsidiaries, and form competing hubs.
- **Airline Acquisitions & Takeovers:** Instead of only buying liquidated aircraft after a rival collapses, allow the player to **buy a struggling rival's gates/slots, route network, or entire subsidiary**!
- **Active Alliance Gameplay:** Vote on new alliance members, earn real connecting-passenger feed from alliance partners at partner hubs, share lounge networks, and unlock joint-venture transatlantic profit sharing.

#### 11. Save Schema Migration & Save Portability (JSON Export/Import)
> [!WARNING]
> Right now `SAVE_SCHEMA_VERSION = 1` exists in [balance.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/balance.ts#L12), and saves live strictly in browser IndexedDB (`Dexie`). Any structural addition (like timetables, slot pools, or per-cabin fares) risks breaking existing player saves unless a versioned migration pipeline is built first.

- Add `migrateGameState(raw)` in `src/state/saveDb.ts` that cleanly upgrades `v1 -> v2 -> v3` saves with safe defaults.
- Add **Export Save (`.airlinova.json`)** and **Import Save** buttons inside [SaveLoadSheet.tsx](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/features/saves/SaveLoadSheet.tsx) so players can back up airlines, share saves, or move between devices without needing an account.

---

## 4. Part 2 - What the Game Would BENEFIT FROM (Differentiators & Polish)

Once core depth is rock-solid, these enhancements will elevate Airlinova's feel, replayability, visual immersion, and community reach.

### 4.1 3D Globe Immersion & Visual Craft

| Feature | Player Benefit | Technical Notes |
| :--- | :--- | :--- |
| **Live Animated Aircraft on Route Arcs** | Brings the globe to life; instantly visualize fleet scale, trunk density, and cargo vs. passenger flights | Lightweight MapLibre GL GeoJSON/Symbol layer updated via `requestAnimationFrame` (automatically paused when `Reduce Motion` is enabled!) |
| **Dynamic Day/Night Solar Terminator** | Stunning atmospheric globe realism showing twilight across continents as weeks advance | Custom MapLibre polygon/shader overlay computed from solar declination + time-of-day toggle |
| **Interactive Weather & Disruption Overlays** | Visually see storm fronts, volcanic ash plumes, and airspace closures directly on the globe instead of text-only alerts | Animated semi-transparent GeoJSON polygons tied to `state.disruptions` in [events.ts](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/sim/events.ts) |
| **Hot & High Airport Performance** | High-elevation / hot airports (`MEX`, `BOG`, `DEN`, `JNB`, `LPB`) reduce effective takeoff weight/range, rewarding high-thrust jets (`757-200`, `A319`, `A220`) | Already have `elevationFt` and `runwayM` on every airport in [airports.json](file:///c:/Users/froxy/Documents/Antigravity/open-projects/airline-map-game/src/data/airports.json)! |
| **Opt-In Aviation Soundscape** | Subtle tactile feedback (soft cabin chime on route launch, quiet paper/tick on week advance, alert chime on disruption) | Web Audio API synthesized tones (zero heavy MP3 assets), off or quiet by default with TopBar mute toggle |

### 4.2 Deep Analytics, Loyalty & Corporate Gameplay

- **Frequent Flyer Program (FFP) & Airport Lounges:**
  - Launch a branded loyalty program (e.g., *Airlinova Miles*), build Flagship/Business Lounges at major hubs, and sign **Corporate Travel Contracts** with multinational firms that guarantee baseline Business-class demand on key trunk routes.
- **In-Flight Product & Service Designer:**
  - Customize seat pitch, IFE screens, high-speed Wi-Fi, baggage fees (ancillary revenue for ULCC strategies!), and onboard meal tiers. Let players play legitimately distinct archetypes: **Ultra-Low-Cost Carrier (Ryanair/Wizz style)**, **Five-Star Premium Flag Carrier (Singapore/Qatar style)**, **Regional Feeder**, or **Global Cargo Giant (FedEx/Cargolux style)**.
- **Executive Analytics Dashboard & Aircraft Museum:**
  - Interactive **Route Profitability Matrix** (Load Factor vs. Yield scatter plot to spot money-losers vs. underpriced goldmines in 1 second).
  - **Airframe Lifetime Logbook:** Every plane tracks its delivery date, total flight hours, passengers/tonnes carried, cumulative profit, and routes flown - archived in a **Retired Fleet Museum** when sold or scrapped!
  - **Shareable Annual Report Card:** One-click clean PNG/Markdown export of your airline's network map + Year-end KPIs for sharing on Discord/Reddit/GitHub.

### 4.3 Replayability, Scenarios & Community Ecosystem

- **Handcrafted Scenario & Challenge Mode:**
  - *"Low-Cost Disruptor"*: Start in Budapest (`BUD`) or Dublin (`DUB`) with \$5M and capture 25% European market share in 5 years.
  - *"70s Oil Shock Survivor"*: Start in 1972 right before fuel doubles - survive without bankruptcy.
  - *"Transpacific Freight King"*: Operate freighters only (`0` passenger seats allowed!) and reach \$500M valuation.
  - *"Island Hopper"*: Build a profitable turboprop/STOL empire across Oceania or the Caribbean using sub-1,200 m runways.
- **Weekly Deterministic Seed Challenges:**
  - Because Airlinova's simulation is 100% deterministic from `seed`, publish a shared **Weekly Seed** (same hub, same difficulty, same rival spawns, same fuel shocks) so players can compare Year-3 and Year-5 Airline Valuations fairly!
- **Modding & Custom Packs (Local JSON Import):**
  - Allow importing custom `aircraft-pack.json`, `rivals-pack.json`, or `events-pack.json` locally into IndexedDB so community players can build real-world airline mods or futuristic concept jets (`Boom Overture`, hydrogen regional turboprops, blended-wing bodies) without touching code.
- **In-Game Keyboard Power-User UX & Accessibility:**
  - Expand shortcuts (`N` Next Week, `Space` Auto-Advance, `Cmd/Ctrl+K` Search, `M` Market, `R` Route Planner, `O` Overview, `F` Finance, `1-6` Switch Lenses, `Esc` Close active sheet/inspector) with a `?` Shortcut Cheatsheet overlay.

### 4.4 Architecture, Performance, Deployment & QA Hardening

| Area | Current Gap | Recommended Upgrade |
| :--- | :--- | :--- |
| **Live Web Hosting** | Currently local-only (`npm run dev` / `vite preview`) | Deploy production static build to **Vercel** or **Cloudflare Pages** with automatic deploys on push to `main` and a live `Play Now` link in `README.md` |
| **Offline PWA Support** | Basic `sw.js` exists, needs update notification + cache versioning | Add Vite PWA build integration, versioned cache busting, offline-ready badge, and "New version available - Reload" toast |
| **JS Bundle Code-Splitting** | Main `index.js` is ~715 kB (Vite warns > 500 kB) | Lazy-load heavy sheets (`FinanceSheet`, `OverviewSheet`, `MarketSheet`, `OperationsSheet`, `HandbookSheet`) and route pages via `React.lazy` to cut initial Homepage load by ~60% |
| **Automated E2E & Visual Regression Tests** | 38 unit tests in Vitest, manual Playwright checks | Add CI GitHub Actions workflow running `biome lint`, `vitest run`, `npm run build`, and headless Playwright smoke tests (Homepage -> Airline Creator -> Zero-aircraft Market order -> Launch route -> Advance 4 weeks) on every push |
| **Sim Performance at Late Game** | Fast up to ~3,000 routes (~20-25 ms/tick) | Keep hub-transfer graph computations incremental (dirty-hub cache per airline) so late-game 5,000+ route empires stay under `50 ms/tick` |
| **Desktop App Packaging (Optional)** | Browser-only | Package optional lightweight **Tauri** desktop builds (Windows/macOS/Linux) for players who want Airlinova as a standalone Steam/itch.io native app |

---

## 5. Part 3 - Recommended Phased Execution Plan

| Milestone | Focus | Key Deliverables | Est. Effort | Impact |
| :--- | :--- | :--- | :--- | :--- |
| **v0.6 - Early-Game & Portability** | Smooth zero-aircraft start, safe saves, live web URL | Crew payroll grace before 1st jet, Wet-Lease (ACMI) quick-start, Route Planner empty-fleet CTA, Save schema migration + `.json` Export/Import, lazy-loaded sheets + Vercel live deployment + GitHub Actions CI | Small-Medium (1-2 sprints) | **Very High** (instant playability + safe future updates) |
| **v0.7 - Hub Network & Timetable** | Core airline strategy breakthrough | Real **Hub-and-Spoke Connecting Passenger Engine** (`A -> Hub -> B`), Local vs. Connecting breakdown UI, **Visual 7-Day Aircraft Timetable** with auto-scheduler, Hub Wave Banks, and airport night curfews | Medium-Large (2-3 sprints) | **Transformative** (elevates strategy to true tycoon tier) |
| **v0.8 - Deep Economics, Slots & Cargo** | Financial, cargo, and market mastery | Separate **4-Class (`Y/W/J/F`) Demand & Pricing**, Airport Slot Pools + Auctions + 80/20 rule, **Cargo Heatmap + Trade Imbalances + Freight Contracts**, `P2F` Passenger-to-Freighter conversions, Pilot Type Ratings & Ownable MRO Hangars | Large (3-4 sprints) | **Very High** (massive mid/late-game depth) |
| **v0.9 - Historical Era, Livery 2.0 & Live Globe** | Polish, identity, and visual wow-factor | Re-enable **Historical Era (1950 - 2050)** with decade macro curves & tech milestones, **Livery Studio 2.0** (class silhouettes + tail logos shown in UI), **Animated Live Flights** on 3D globe, solar day/night terminator, interactive weather/disruption polygons, Hot & High airport physics | Medium-Large (2-3 sprints) | **Very High** (visual differentiation + replayability) |
| **v1.0 - Scenarios, Loyalty & Community** | Full release & long-term replayability | Handcrafted **Scenario Challenges** + Weekly Seed Challenges, **Frequent Flyer Program & Lounges**, ULCC ancillary fees & in-flight service tiers, **Aircraft Museum & Route Scatter Analytics**, Modding JSON pack importer, opt-in Aviation Soundscape, optional Tauri desktop release | Large (3-4 sprints) | **High** (1.0 completeness & community growth) |

---

## 6. Quick-Win Priorities (Highest Value You Can Build Next)

If you want maximum player impact in the shortest amount of time, here are the **top 5 immediate wins** in order:

1. **Zero-Aircraft Start Polish + Wet-Lease / Crew Grace (`v0.6`)** - makes the first 5 minutes of every new airline feel intentional and frustration-free.
2. **Save Export/Import + Schema Migration (`v0.6`)** - protects player saves before introducing major simulation upgrades.
3. **Live Web Deployment (`v0.6`)** - gives you a real playable URL to share with testers and embed at the top of GitHub `README.md`.
4. **True Hub-and-Spoke Connecting Passenger Engine (`v0.7`)** - unlocks real hub-building strategy across all 4,009 airports.
5. **Animated Live Flights on the 3D Globe + Weather Overlays (`v0.9` cherry-pick)** - huge immediate visual upgrade that makes screenshots, demos, and gameplay feel alive.

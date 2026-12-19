# GRIDLOCK

**Tagline:** *Find the flaw in the AI's traffic plan—and prove your correction transfers to a new city.*

Built for **ConstructEd 2026**.

## Overview

GRIDLOCK is a deterministic, client-side educational traffic network simulation designed around a 4-step gated learning loop:

1. **Diagnose:** Inspect an **AI Teaching Baseline (not a state-of-the-art optimizer)** that over-allocates upstream green time without accounting for a narrow downstream link.
2. **Predict:** Before running the simulation, flag the predicted bottleneck road directly on the 2D city map and select the causal mechanism driving failure.
3. **Intervene & Compare:** Adjust junction signal splits (`0.10`–`0.90`) and compare your plan side-by-side against the AI Teaching Baseline under identical seeded demand (`Mulberry32`).
4. **Explain & Transfer:** Submit a causal explanation of why your fix prevented spillback to unlock **Scenario 2**—an unseen 5-junction network with a road closure (`R6`), shifted bottleneck (`R7`), and all hints disabled (`hintsEnabled: false`).

## Tech Stack

- React 19 + TypeScript + Vite
- Tailwind CSS v4
- Interactive 2D SVG network map
- Vitest for deterministic physics and anti-gaming calibration tests

## Running Locally

```bash
npm install
npm run dev
```

Run tests and typechecks:

```bash
npm test
npm run lint
npm run build
```

## Architecture

- `src/sim/types.ts` — Shared TypeScript contracts (`Junction`, `RoadEdge`, `SimMetrics`, `ScenarioConfig`, `PilotLogEntry`)
- `src/sim/engine.ts` — Deterministic discrete-time queueing engine with Mulberry32 PRNG and upstream spillback blocking
- `src/sim/metrics.ts` — System metrics accumulator and matched-seed comparison logic
- `src/scenarios/scenario1.ts` — Sector 1 (`J1–J5`) with `R2` hidden bottleneck and emergency vehicle corridor
- `src/scenarios/scenario2.ts` — Sector 2 unseen transfer topology (`hintsEnabled: false`, `R6` closure, `R7` bottleneck)
- `src/components/` — `CityMap.tsx`, `PredictModal.tsx`, `ControlPanel.tsx`, `CompareView.tsx`, `ExplainModal.tsx`, `PilotExport.tsx`
- `docs/PILOT_RESULTS.md` — Pilot evaluation protocol, benchmarks, and limitations

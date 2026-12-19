# GRIDLOCK

**Traffic Network Diagnosis & Causal Transfer Lab**

*Find the flaw in the AI's traffic plan, and prove your correction transfers to a new city.*

Built for **ConstructEd 2026**.

![GRIDLOCK interactive 2D city map](docs/map-preview.png)

## The Problem

Traffic is a common way to teach systems thinking, but most traffic simulations let students drag sliders until the numbers look better. That teaches trial and error, not understanding. A student can "fix" a network without ever learning why it failed.

GRIDLOCK targets one specific misconception: that congestion is simply wherever the cars are piling up. In a real network the visible jam is often a symptom. A narrow downstream link saturates, its queue backs up through the junction behind it, and the blockage spreads upstream. Fixing the visible jam does nothing, and the cause sits somewhere else. Students need to learn to reason about **capacity, queues, and spillback as a causal chain**, and to show that the reasoning holds in a city they have never seen.

<!-- TODO: add a citation or observed evidence for the "visible jam is a symptom" claim (e.g. TRB/textbook traffic-flow reference, or a note from pilot observation). Reviewers prefer sourced claims over assertions. -->

## What It Is

GRIDLOCK is a deterministic, client-side educational traffic simulation built around a gated four-step learning loop. Students diagnose an intentionally flawed "AI Teaching Baseline" (explicitly not a state-of-the-art optimizer), predict the bottleneck before anything runs, intervene with signal timing, and then prove their reasoning transfers to an unseen city with no hints.

## The Learning Loop

1. **Diagnose:** Inspect an AI Teaching Baseline that over-allocates upstream green time while ignoring a narrow downstream link.
2. **Predict:** Flag the bottleneck road directly on the 2D city map and commit to a causal mechanism. The simulation stays locked until both are chosen.
3. **Intervene & Compare:** Adjust junction signal splits (`0.10` to `0.90`) and compare your plan side by side against the AI Baseline under identical seeded demand (`Mulberry32`).
4. **Explain & Transfer:** Submit a causal explanation to unlock **Scenario 2**, an unseen 5-junction network with a road closure (`R6`), a shifted bottleneck (`R7`), and all hints disabled.

## Why It Is Designed This Way

- **Predict before run.** Committing to a bottleneck and a mechanism first means the simulation tests a hypothesis instead of rewarding guessing.
- **A strict definition of "solved."** A plan only counts when it has zero spillback events, lower average delay than the baseline, at least the baseline's throughput, and a faster emergency vehicle transit. Partial fixes and random slider tuning are rejected, and the test suite checks both.
- **Matched-seed comparison.** The student's plan and the AI Baseline face exactly the same demand, so any difference is caused by the signal plan and not by luck.
- **Transfer, not repetition.** Scenario 2 changes the topology, closes a road, moves the bottleneck, and removes all hints. A student who memorized "fix R2" fails. A student who understood the mechanism passes.
- **An honest baseline.** The AI is labeled a teaching baseline, not an optimizer. The point is for students to question an AI's plan, not defer to it.
- **Determinism.** The same seed and splits always give identical results (verified by Vitest), so results are reproducible and comparable across students.

## Features

- Interactive SVG city map. Roads fill with cars in proportion to their queue limit, so a jammed road is visibly packed and spillback shows up as the queue reaching the junction behind it. Cars are a picture of each queue, not individually simulated vehicles.
- Road status by color (flowing, queue at 60% or more, blocked), junction lock warnings, and a tracked emergency vehicle. Lane markings move only while playback runs, and motion is disabled for users who prefer reduced motion.
- Gated predict-before-run modal that separates learning outcomes from system outcomes.
- Side-by-side matched-seed comparison table (spillback events, average delay, throughput, emergency transit).
- Scenario 2 transfer gate: hints disabled, closure reroutes demand, new bottleneck location.
- **Restart this scenario**, with a confirmation step. It clears that scenario's prediction, splits, results, and explanation, and keeps the pilot log and the Scenario 2 unlock.
- **Saved progress.** Inputs are stored in the browser and results are recomputed on load, so a refresh does not cost a student their work.
- **New student** button for shared computers. It starts a fresh session and clears progress, and keeps the pilot log.
- Pilot evaluation export (JSON and CSV) with prediction accuracy, mechanism choice, causal explanations, student vs. baseline metrics, and an `attempt` number per session and scenario, so retries are distinguishable from first tries.

## Using It in a Classroom

Each student works through Sector 1 and then Sector 2 independently, without verbal hints. Everything runs in the browser, and nothing is sent to a server. Progress and pilot logs are stored in the browser's local storage, so a teacher exports them from the **Pilot Log** panel. On a shared computer, press **New student** between students so each gets a separate session.

<!-- TODO: time one full Sector 1 + Sector 2 run end to end and add the estimate here (e.g. "about 10 minutes per student"). Needed for classroom planning. -->

## Evaluation

GRIDLOCK separates **learning outcomes** from **system outcomes** so that slider trial and error is not mistaken for understanding.

**Learning outcomes** (recorded per attempt in `PilotLogEntry`):

- Pre-run bottleneck identification (`predictedBottleneck`, `predictionCorrect`)
- Causal mechanism choice (`mechanismChoice`)
- The student's own causal explanation (`explanationText`)
- Unseen transfer result on Scenario 2 (`transferPassed`)
- Attempt number (`attempt`)

**System outcomes** (matched seed, 40 ticks): spillback events, average delay, total throughput, and emergency transit time.

Reference benchmarks from the deterministic engine:

| Scenario | Plan | Avg delay (ticks) | Throughput | EMS transit | Spillback events |
| --- | --- | ---: | ---: | ---: | ---: |
| Sector 1 (`seed: 20261228`) | AI Teaching Baseline | 13.65 | 154 | 8 t | 81 |
| Sector 1 (`seed: 20261228`) | Valid student fix | 3.61 | 362 | 4 t | 0 |
| Sector 2 (`seed: 20261229`) | AI Teaching Baseline | 10.88 | 209 | 7 t | 83 |
| Sector 2 (`seed: 20261229`) | Valid transfer fix | 2.77 | 367 | 4 t | 0 |

`docs/PILOT_RESULTS.md` defines the full protocol for a 5 to 10 participant peer pilot: pre-run accuracy in Sector 1 vs. Sector 2, attempts before reaching zero spillback, the Sector 2 transfer pass rate, and recurring misconceptions found in the explanation text. Pilot session logs are included in `pilot-data/pilot-logs.json`: 11 logged runs from repeated sessions (6 Sector 1 completions, 5 Sector 2 transfers), all solved with zero spillback events and a 100% transfer pass rate. Teammate sessions will be merged as they are collected.

## Limitations

- The model is a discrete-time macroscopic queue model with fixed link lengths and a one-tick minimum traversal. It does not model continuous car-following.
- Signal splits represent steady phase allocation, not actuated loop detectors.
- Two scenarios are a small sample of network shapes. Transfer to a third topology is not yet tested.

<!-- TODO (optional): if time permits before submission, add a third transfer scenario to strengthen the generalization claim. Largest remaining feature lift. -->
- Logs live in browser local storage and are exported manually, which protects privacy but means a cleared browser loses the data.

## Tech Stack

- React 19, TypeScript, Vite
- Tailwind CSS v4
- Vitest (9 deterministic engine and anti-gaming tests)

## Running Locally

```bash
npm install --legacy-peer-deps
npm run dev
```

The app runs at `http://localhost:3000`.

Tests, typecheck, and production build:

```bash
npm test
npm run lint
npm run build
```

## Architecture

- `src/sim/types.ts`: shared contracts (`Junction`, `RoadEdge`, `SimMetrics`, `ScenarioConfig`, `PilotLogEntry`)
- `src/sim/engine.ts`: deterministic discrete-time queueing engine with Mulberry32 PRNG and upstream spillback blocking
- `src/sim/metrics.ts`: metrics accumulator and matched-seed comparison logic, including the "solved" criteria
- `src/scenarios/scenario1.ts`: Sector 1 (`J1` to `J5`) with the `R2` bottleneck and emergency corridor
- `src/scenarios/scenario2.ts`: Sector 2 transfer topology (`hintsEnabled: false`, `R6` closure, `R7` bottleneck)
- `src/components/`: `CityMap.tsx`, `PredictModal.tsx`, `ControlPanel.tsx`, `CompareView.tsx`, `ExplainModal.tsx`, `PilotExport.tsx`
- `src/App.tsx`: session state, saved progress, scenario restart, and the New student reset
- `docs/PILOT_RESULTS.md`: pilot protocol, reference benchmarks, and limitations
- `docs/map-preview.png`: screenshot used in this README
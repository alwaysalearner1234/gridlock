# GRIDLOCK

**Traffic Network Diagnosis & Causal Transfer Lab**

*Find the flaw in the AI's traffic plan, and prove your correction transfers to a new city.*

Built for **ConstructEd 2026**.

![GRIDLOCK interactive 2D city map](docs/map-preview.png)

## The Problem

Students can recite traffic rules of thumb, like "give the busiest road more green time," without understanding why those rules fail in a connected network. Most traffic simulations make this worse: students drag sliders until the numbers look better, which teaches trial and error, not understanding. A student can "fix" a network without ever learning why it failed.

**The traffic science.** Optimizing a signal in isolation can aggravate congestion across the network (Luo & Ding, 2026), and decentralized controllers can settle into locally myopic policies that hurt whole-network performance (Zhu et al., 2026). The mechanism is queue spillback: when a downstream link blocks departures, the upstream signal discharges below saturation flow (Geroliminis & Skabardonis, 2011). Spillovers are both a result of oversaturation and a cause of further queuing, and can raise travel delay on short links by 50-100% (Geroliminis & Skabardonis, 2011).

**The learning gap.** Science-education research finds that learners often reason in open-loop, one-way causal chains, with explanations that lack time horizons and delays (Sweeney & Sterman, 2007). Students struggle most with the difference between direct and indirect effects (Mambrey et al., 2020), and in one study only 17% described phenomena as arising from multiple interactions, even when asked directly (Stephens et al., 2022). Spillback is an indirect, delayed effect: the cause (a narrow downstream link) sits away from the symptom (a jammed upstream junction).

**Our hypothesis.** We have not found a study showing that students over-optimize single junctions for the same reason. We treat that link as a hypothesis, motivated by the two literatures above. The pilot tests it by logging whether students flag the downstream link or the visibly jammed one.

GRIDLOCK asks students to reason about **capacity, queues, and spillback as a causal chain**, and to show that the reasoning holds in a city they have never seen.

## What It Is

GRIDLOCK is a deterministic, client-side educational traffic simulation built around a gated four-step learning loop. Students diagnose an intentionally flawed "AI Teaching Baseline" (explicitly not a state-of-the-art optimizer), predict the bottleneck before anything runs, intervene with signal timing, and then prove their reasoning transfers to an unseen city with no hints.

## The Learning Loop

1. **Diagnose:** Inspect an AI Teaching Baseline that over-allocates upstream green time while ignoring a narrow downstream link.
2. **Predict:** Flag the bottleneck road directly on the 2D city map and commit to a causal mechanism. The simulation stays locked until both are chosen.
3. **Intervene & Compare:** Adjust junction signal splits (`0.10` to `0.90`) and compare your plan side by side against the AI Baseline under identical seeded demand (`Mulberry32`).
4. **Explain & Transfer:** Submit a causal explanation to unlock **Scenario 2**, an unseen 5-junction network with a road closure (`R6`), a shifted bottleneck (`R7`), and all hints disabled.

## Why It Is Designed This Way

- **Predict before run.** Committing to a bottleneck and a mechanism first means the simulation tests a hypothesis instead of rewarding guessing.
- **Mechanism choice, not just a click.** Scaffolding causal mechanisms improved systems-thinking performance in prior work (Khajeloo & Siegel, 2022), so the Predict step asks students to commit to a mechanism as well as a road. Questions about distal relationships between non-adjacent variables were the most productive at surfacing causal reasoning (Stephens et al., 2022), which is the relationship between the bottleneck and the jam behind it.
- **A strict definition of "solved."** A plan only counts when it has zero spillback events, lower average delay than the baseline, at least the baseline's throughput, and a faster emergency vehicle transit. Partial fixes and random slider tuning are rejected, and the test suite checks both.
- **Matched-seed comparison.** The student's plan and the AI Baseline face exactly the same demand, so any difference is caused by the signal plan and not by luck.
- **Transfer, not repetition.** Scenario 2 changes the topology, closes a road, moves the bottleneck, and removes all hints. A student who memorized "fix R2" fails. A student who understood the mechanism passes.
- **An honest baseline.** The AI is labeled a teaching baseline, not an optimizer. The point is for students to question an AI's plan, not defer to it.
- **Determinism.** The same seed and splits always give identical results (verified by Vitest), so results are reproducible and comparable across students.
- **Spillback is modeled explicitly.** Link queue models treat each link as a queue with demand and supply, capturing spillback and interactions among links, while models that ignore junction interactions cannot capture spillback at all (Jin, 2021). The engine follows this approach in simplified form.

## Features

- Interactive SVG city map. Roads fill with cars in proportion to their queue limit, so a jammed road is visibly packed and spillback shows up as the queue reaching the junction behind it. Cars are a picture of each queue, not individually simulated vehicles.
- Road status by color (flowing, queue at 60% or more, blocked), junction lock warnings, and a tracked emergency vehicle. Lane markings move only while playback runs, and motion is disabled for users who prefer reduced motion.
- Gated predict-before-run modal that separates learning outcomes from system outcomes.
- Side-by-side matched-seed comparison table (spillback events, average delay, throughput, emergency transit).
- Scenario 2 transfer gate: hints disabled, closure reroutes demand, new bottleneck location.
- **Restart this scenario**, with a confirmation step. It clears that scenario's prediction, splits, results, and explanation, and keeps the pilot log and the Scenario 2 unlock.
- **Saved progress.** Inputs are stored in the browser and results are recomputed on load, so a refresh does not cost a student their work.
- **New student** button for shared computers. It starts a fresh session and clears progress, and keeps the pilot log.
- Pilot evaluation export (JSON and CSV) with prediction accuracy, mechanism choice, causal explanations, student vs. baseline metrics, per-step time spent, and an `attempt` number per session and scenario, so retries are distinguishable from first tries.

## Using It in a Classroom

Each student works through Sector 1 and then Sector 2 independently, without verbal hints. Everything runs in the browser, and nothing is sent to a server. Progress and pilot logs are stored in the browser's local storage, so a teacher exports them from the **Pilot Log** panel. On a shared computer, press **New student** between students so each gets a separate session.

<!-- TODO: fill in the time estimate from pilot exports once sessions are collected. Each `PilotLogEntry` records `timeSpentMs` per learning-loop step (diagnose, predict, intervene, explain), so the CSV/JSON export gives per-student totals directly. Needed for classroom planning. -->

## Evaluation

GRIDLOCK separates **learning outcomes** from **system outcomes** so that slider trial and error is not mistaken for understanding.

**Learning outcomes** (recorded per attempt in `PilotLogEntry`):

- Pre-run bottleneck identification (`predictedBottleneck`, `predictionCorrect`)
- Causal mechanism choice (`mechanismChoice`)
- The student's own causal explanation (`explanationText`)
- Unseen transfer result on Scenario 2 (`transferPassed`)
- Attempt number (`attempt`)
- Wall-clock time per learning-loop step (`timeSpentMs`: diagnose, predict, intervene, explain)

**Coding the explanation text.** Student explanations in `explanationText` are coded using the causal-reasoning levels from systems-thinking studies: descriptive, relational, linear causal, and multicomponent (Szozda et al., 2023). Prior work found mostly descriptive-to-linear reasoning and no multicomponent reasoning in baseline maps, so the share of explanations that name the full chain (narrow link, then queue, then spillback, then upstream blockage) is a meaningful pilot measure.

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
- Link-based flow models that assume homogeneous states within a link underrepresent spillback because they miss turn-level queue changes (Wei et al., 2024). GRIDLOCK's macroscopic model shares this simplification: no turn-level queues, and a one-tick minimum traversal.

<!-- TODO (optional): if time permits before submission, add a third transfer scenario to strengthen the generalization claim. Largest remaining feature lift. -->
- Logs live in browser local storage and are exported manually, which protects privacy but means a cleared browser loses the data.

## Tech Stack

- React 19, TypeScript, Vite
- Tailwind CSS v4
- Vitest (9 deterministic engine and anti-gaming tests)

## Running Locally

Use either npm or Bun.

```bash
npm install        # or: bun install
npm run dev        # or: bun run dev
```

The app runs at `http://localhost:3000`.

Tests, typecheck, and production build:

```bash
npm run test       # or: bun run test (not `bun test`, which skips Vitest)
npm run lint       # or: bun run lint
npm run build      # or: bun run build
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

## References

- Geroliminis, N., & Skabardonis, A. (2011). Identification and analysis of queue spillovers in city street networks. *IEEE Transactions on Intelligent Transportation Systems, 12*, 1107-1115. https://doi.org/10.1109/tits.2011.2141991
- Jin, W. (2021). A link queue model of network traffic flow. *Transportation Science, 55*, 436-455. https://doi.org/10.1287/trsc.2020.1012
- Khajeloo, M., & Siegel, M. A. (2022). Concept map as a tool to assess and enhance students' system thinking skills. *Instructional Science, 50*, 571-597. https://doi.org/10.1007/s11251-022-09586-5
- Luo, P., & Ding, X. (2026). C-MAPPO-TSC: A collaborative multi-agent reinforcement learning framework for urban traffic signal control and congestion mitigation. *Fundamental Scientific Reports in Multidisciplinary Areas, 2*, 170-181. https://doi.org/10.66238/fsrma103
- Mambrey, S., Timm, J., Landskron, J. J., & Schmiemann, P. (2020). The impact of system specifics on systems thinking. *Journal of Research in Science Teaching, 57*, 1632-1651. https://doi.org/10.1002/tea.21649
- Stephens, A. L., Roderick, S., Shin, N., & Damelin, D. (2022). Students do not always mean what we think they mean: A questioning strategy to elicit the reasoning behind unexpected causal patterns in student system models. *International Journal of Science and Mathematics Education, 21*, 1591-1614. https://doi.org/10.1007/s10763-022-10308-z
- Sweeney, L. B., & Sterman, J. D. (2007). Thinking about systems: Student and teacher conceptions of natural and social systems. *System Dynamics Review, 23*, 285-311. https://doi.org/10.1002/sdr.366
- Szozda, A., Mahaffy, P. G., & Flynn, A. B. (2023). Identifying chemistry students' baseline systems thinking skills when constructing system maps for a topic on climate change. *Journal of Chemical Education, 100*, 1763-1776. https://doi.org/10.1021/acs.jchemed.2c00955
- Wei, L., Waller, S. T., Mei, Y., Chen, P., Wang, Y., & Wang, M. (2024). A link-based flow model with turn-level queue transmission and time-varying free-flow speed for urban road networks. *Transportation Research Part C: Emerging Technologies, 170*, 104937. https://doi.org/10.1016/j.trc.2024.104937
- Zhu, Y., Wen, H., Min, G., & Luo, M. (2026). HALO: Hierarchical reinforcement learning for large-scale adaptive traffic signal control. *Proceedings of the ACM Web Conference (WWW)*, 5368-5379. https://doi.org/10.1145/3774904.3792352
# GRIDLOCK — Pilot Evaluation Framework & Results Template

## Evaluation Design Principles

GRIDLOCK separates **Learning Outcomes** from **System Outcomes** so educators and researchers do not mistake signal-slider trial-and-error for genuine conceptual transfer.

### 1. Learning Outcomes (Recorded in `PilotLogEntry`)
- **Pre-Run Bottleneck Identification (`predictedBottleneck`, `predictionCorrect`)**: Did the learner identify the structural downstream capacity constraint (`R2` in Scenario 1; `R7` in Scenario 2) *before* running the simulation?
- **Causal Mechanism Selection (`mechanismChoice`)**: Did the learner attribute congestion to downstream capacity saturation and upstream spillback rather than random arrival noise?
- **Causal Explanation (`explanationText`)**: Learner-authored explanation of how metering the bottleneck approach and diverting upstream load prevented intersection box-blocking.
- **Unseen Transfer (`transferPassed`)**: Binary pass/fail on Scenario 2 (`hintsEnabled: false`, closed `R6`, shifted bottleneck `R7`).

### 2. System Outcomes (Matched-Seed, 40 Ticks)
- **Spillback Events (`spillbackEvents`)**: Edge-ticks spent in `isBlocked = true` (target: `0`).
- **Average Delay (`avgDelayTicks`)**: Mean ticks queued per spawned vehicle.
- **Total Throughput (`throughputTotal`)**: Total vehicles exiting sink nodes.
- **Emergency Transit Time (`emergencyTravelTicks`)**: Ticks from emergency vehicle spawn to destination arrival.

---

## Baseline vs. Target Reference Benchmarks (Deterministic Engine)

| Scenario | Plan | Avg Delay (ticks) | Throughput | EMS Transit | Spillback Events |
| --- | --- | ---: | ---: | ---: | ---: |
| Sector 1 (`seed: 20261228`) | AI Teaching Baseline | 13.65 | 154 | 8 t | 81 |
| Sector 1 (`seed: 20261228`) | Valid Student Fix | 3.61 | 362 | 4 t | 0 |
| Sector 2 (`seed: 20261229`) | AI Teaching Baseline | 10.88 | 209 | 7 t | 83 |
| Sector 2 (`seed: 20261229`) | Valid Transfer Fix | 2.77 | 367 | 4 t | 0 |

---

## Empirical Pilot Results

**Cohort:** 1 participant × repeated sessions (`sess_mxuo4rw9`), 11 logged runs. 6 Sector 1 completions + 5 Sector 2 transfers, collected 2026-12-19. Raw export: `pilot-data/pilot-logs.json` (same schema as the app's Pilot Log JSON export). This section should be updated when additional peer exports are merged.

### Headline Metrics

| Metric | Sector 1 (n=6) | Sector 2 (n=5) |
| --- | ---: | ---: |
| Pre-run bottleneck accuracy | 100% (6/6) | 100% (5/5) |
| Zero-spillback solves | 6/6 (100%) | 5/5 (100%) |
| Transfer passes | — | 5/5 (100%) |
| Mean avg delay (student) | 4.23 t | 2.98 t |
| Mean throughput (student) | 350 veh | 365 veh |
| Mean EMS transit (student) | 4 t | 4 t |

Baseline references for comparison: Sector 1 AI baseline = 13.65 t delay / 154 throughput / 8 t EMS / 81 spillback edge-ticks; Sector 2 = 10.88 t / 209 / 7 t / 83.

### Observations

- **Diagnostic transfer succeeded on the unseen topology.** The participant identified the relocated bottleneck (R7, the lowest-capacity open edge with the smallest queue buffer) and applied the same fix class — meter the bottleneck's inflow + force the mandatory detour — achieving 0 spillback on all 5 Sector 2 runs.
- **Reasoning variety across explanations.** Explanations ranged from capacity-matching ("inflow matched to R2's 4/tick capacity") to queue-buffer framing ("R2's 6-car queue maxed out") to structural-invariant framing ("looked for the smallest capacity-per-tick open edge instead of the biggest road").
- **First-run vs. converged performance.** The earliest Sector 1 run used a partial fix (delay 7.34 vs. optimal 3.61); subsequent runs converged on the optimal split combination, consistent with a learning curve rather than first-try mastery.

---

## Peer Pilot Protocol (5–10 Participants)

1. Have each participant complete **Sector 1** and **Sector 2** independently without verbal hints.
2. Export `gridlock-pilot-logs.json` or `gridlock-pilot-logs.csv` via the **Pilot Log** modal.
3. Summarize descriptive statistics below after collecting peer sessions:
   - Pre-run bottleneck accuracy in Sector 1 vs. Sector 2
   - Mean attempts before achieving `spillbackEvents === 0`
   - Unseen transfer pass rate on Sector 2 (`hintsEnabled: false`)
   - Recurring misconceptions observed in `explanationText`

## Known Limitations
- Discrete-time macroscopic queue model assumes fixed link lengths (1-tick minimum traversal) rather than continuous car-following dynamics.
- Signal splits model steady phase allocation rather than dynamic actuated loop detectors.
- Pilot logs are stored locally in browser `localStorage` and exported manually via JSON/CSV for privacy-preserving classroom evaluation.

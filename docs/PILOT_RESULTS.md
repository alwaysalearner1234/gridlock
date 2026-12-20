# GRIDLOCK: Pilot Evaluation Framework & Results Template

## Evaluation Design Principles

GRIDLOCK separates **Learning Outcomes** from **System Outcomes** so educators and researchers do not mistake signal-slider trial-and-error for genuine conceptual transfer.

### 1. Learning Outcomes (Recorded in `PilotLogEntry`)
- **Pre-Run Bottleneck Identification (`predictedBottleneck`, `predictionCorrect`)**: Did the learner identify the structural downstream capacity constraint (`R2` in Scenario 1; `R7` in Scenario 2) *before* running the simulation?
- **Causal Mechanism Selection (`mechanismChoice`)**: Did the learner attribute congestion to downstream capacity saturation and upstream spillback rather than random arrival noise?
- **Causal Explanation (`explanationText`)**: Learner-authored explanation of how metering the bottleneck approach and diverting upstream load prevented intersection box-blocking.
- **Unseen Transfer (`transferPassed`)**: Binary pass/fail on Scenario 2 (`hintsEnabled: false`, closed `R6`, shifted bottleneck `R7`).
- **Time per Step (`timeSpentMs`)**: Wall-clock milliseconds spent in each learning-loop step (diagnose, predict, intervene, explain). Used for classroom time estimates and to see where students stall; it measures elapsed time, not engaged time, so idle periods are included.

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

## Peer Pilot Protocol (5–10 Participants)

1. Have each participant complete **Sector 1** and **Sector 2** independently without verbal hints.
2. Export `gridlock-pilot-logs.json` or `gridlock-pilot-logs.csv` via the **Pilot Log** modal.
3. Summarize descriptive statistics below after collecting peer sessions:
   - Pre-run bottleneck accuracy in Sector 1 vs. Sector 2
   - Mean attempts before achieving `spillbackEvents === 0`
   - Unseen transfer pass rate on Sector 2 (`hintsEnabled: false`)
   - Recurring misconceptions observed in `explanationText`
   - Total and per-step time from `timeSpentMs` (median and range across participants)

## Known Limitations
- Discrete-time macroscopic queue model assumes fixed link lengths (1-tick minimum traversal) rather than continuous car-following dynamics.
- Signal splits model steady phase allocation rather than dynamic actuated loop detectors.
- Pilot logs are stored locally in browser `localStorage` and exported manually via JSON/CSV for privacy-preserving classroom evaluation.

import { describe, expect, it } from 'vitest';
import { SCENARIO_1, SCENARIO_1_OPTIMAL_SPLITS } from '../scenarios/scenario1';
import { SCENARIO_2, SCENARIO_2_OPTIMAL_SPLITS } from '../scenarios/scenario2';
import { createMulberry32, clampGreenSplit, runSimulation } from './engine';
import { compareSimMetrics } from './metrics';

describe('GRIDLOCK deterministic simulation engine', () => {
  it('produces bit-for-bit deterministic results for identical seeds and splits', () => {
    const runA = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);
    const runB = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);

    expect(runA.metrics).toEqual(runB.metrics);
    expect(runA.snapshots).toEqual(runB.snapshots);
  });

  it('does not mutate scenario configuration and responds to different seeds', () => {
    const before = JSON.stringify(SCENARIO_1);
    const runSeedA = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);
    const runSeedB = runSimulation(
      { ...SCENARIO_1, seed: SCENARIO_1.seed + 101 },
      SCENARIO_1.baselineSplits,
    );

    expect(JSON.stringify(SCENARIO_1)).toBe(before);
    expect(runSeedA.snapshots).not.toEqual(runSeedB.snapshots);
  });

  it('clamps junction greenSplit values safely within [0.1, 0.9]', () => {
    expect(clampGreenSplit(-0.5)).toBe(0.1);
    expect(clampGreenSplit(1.5)).toBe(0.9);
    expect(clampGreenSplit(Number.NaN)).toBe(0.5);
    expect(clampGreenSplit(0.456)).toBe(0.46);
  });

  it('causes AI Teaching Baseline to trigger R2 spillback onto R1 and delay the emergency vehicle in Scenario 1', () => {
    const baseline = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);

    expect(baseline.metrics.spillbackEvents).toBeGreaterThan(0);

    const everBlockedR2 = baseline.snapshots.some(
      (s) => s.edges.find((e) => e.id === 'R2')?.isBlocked,
    );
    const everBlockedR1 = baseline.snapshots.some(
      (s) => s.edges.find((e) => e.id === 'R1')?.isBlocked,
    );
    expect(everBlockedR2).toBe(true);
    expect(everBlockedR1).toBe(true);
  });

  it('solves Scenario 1 with zero spillback and faster emergency transit when J2 is metered and J1 routes via bypass', () => {
    const baseline = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);
    const student = runSimulation(SCENARIO_1, SCENARIO_1_OPTIMAL_SPLITS);
    const comparison = compareSimMetrics(student.metrics, baseline.metrics);

    expect(student.metrics.spillbackEvents).toBe(0);
    expect(student.metrics.avgDelayTicks).toBeLessThan(baseline.metrics.avgDelayTicks);
    expect(student.metrics.throughputTotal).toBeGreaterThanOrEqual(
      baseline.metrics.throughputTotal,
    );
    expect(student.metrics.emergencyTravelTicks).not.toBeNull();
    expect(comparison.studentSolved).toBe(true);
  });

  it('rejects partial fixes that only tune J1 or only meter J2', () => {
    const onlyJ1Fixed = runSimulation(SCENARIO_1, {
      ...SCENARIO_1.baselineSplits,
      J1: 0.25,
    });
    const onlyJ2Fixed = runSimulation(SCENARIO_1, {
      ...SCENARIO_1.baselineSplits,
      J2: 0.4,
    });

    expect(onlyJ1Fixed.metrics.spillbackEvents).toBeGreaterThan(0);
    expect(onlyJ2Fixed.metrics.spillbackEvents).toBeGreaterThan(0);
  });

  it('prevents naive random signal-tuning from solving Scenario 1 without addressing the bottleneck', () => {
    const rng = createMulberry32(991122);
    const baseline = runSimulation(SCENARIO_1, SCENARIO_1.baselineSplits);
    let randomSolvedCount = 0;
    const trials = 60;

    for (let i = 0; i < trials; i++) {
      const randomSplits = {
        J1: Number((0.1 + rng() * 0.8).toFixed(2)),
        J2: Number((0.1 + rng() * 0.8).toFixed(2)),
        J3: Number((0.1 + rng() * 0.8).toFixed(2)),
        J4: Number((0.1 + rng() * 0.8).toFixed(2)),
        J5: Number((0.1 + rng() * 0.8).toFixed(2)),
      };
      const result = runSimulation(SCENARIO_1, randomSplits);
      const cmp = compareSimMetrics(result.metrics, baseline.metrics);
      if (cmp.studentSolved) {
        randomSolvedCount += 1;
      }
    }

    expect(randomSolvedCount).toBeLessThanOrEqual(2);
  });

  it('enforces unseen transfer physics and resists random tuning in Scenario 2 with hints disabled', () => {
    expect(SCENARIO_2.hintsEnabled).toBe(false);

    const baseline = runSimulation(SCENARIO_2, SCENARIO_2.baselineSplits);
    const student = runSimulation(SCENARIO_2, SCENARIO_2_OPTIMAL_SPLITS);
    const comparison = compareSimMetrics(student.metrics, baseline.metrics);

    expect(baseline.metrics.spillbackEvents).toBeGreaterThan(0);
    expect(student.metrics.spillbackEvents).toBe(0);
    expect(student.metrics.avgDelayTicks).toBeLessThan(baseline.metrics.avgDelayTicks);
    expect(comparison.studentSolved).toBe(true);

    const rng = createMulberry32(445566);
    let randomSolvedCount = 0;
    for (let i = 0; i < 100; i++) {
      const randomSplits = Object.fromEntries(
        SCENARIO_2.junctions.map((j) => [j.id, Number((0.1 + rng() * 0.8).toFixed(2))]),
      );
      const result = runSimulation(SCENARIO_2, randomSplits);
      if (compareSimMetrics(result.metrics, baseline.metrics).studentSolved) {
        randomSolvedCount += 1;
      }
    }
    expect(randomSolvedCount).toBeLessThan(10);

    // Partial fix: only detouring J4 without rebalancing J1/J2 still fails with spillback
    const onlyJ4Detour = runSimulation(SCENARIO_2, {
      ...SCENARIO_2.baselineSplits,
      J4: 0.9,
    });
    expect(onlyJ4Detour.metrics.spillbackEvents).toBeGreaterThan(0);
  });

  it('handles stalled (null) emergency vehicle travel times cleanly in metrics comparison', () => {
    const stalledBaseline = {
      tick: 40,
      avgDelayTicks: 15,
      throughputTotal: 140,
      emergencyTravelTicks: null,
      spillbackEvents: 90,
    };
    const clearedStudent = {
      tick: 40,
      avgDelayTicks: 3.5,
      throughputTotal: 350,
      emergencyTravelTicks: 4,
      spillbackEvents: 0,
    };

    const cmp = compareSimMetrics(clearedStudent, stalledBaseline);
    expect(cmp.emergencyDelta).toBeNull();
    expect(cmp.studentSolved).toBe(true);
    expect(cmp.spillbackDelta).toBe(-90);
    expect(cmp.throughputDelta).toBe(210);
  });
});

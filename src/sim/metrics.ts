import type { RoadEdge, SimMetrics } from './types';

export interface MetricsAccumulator {
  totalVehicleDelayTicks: number;
  totalVehiclesSpawned: number;
  throughputTotal: number;
  spillbackEvents: number;
  emergencyArrivalTick: number | null;
  emergencySpawnTick: number;
}

export function createMetricsAccumulator(emergencySpawnTick: number): MetricsAccumulator {
  return {
    totalVehicleDelayTicks: 0,
    totalVehiclesSpawned: 0,
    throughputTotal: 0,
    spillbackEvents: 0,
    emergencyArrivalTick: null,
    emergencySpawnTick,
  };
}

export function recordTickQueues(
  acc: MetricsAccumulator,
  edges: RoadEdge[],
  entryQueues: Record<string, number>,
): void {
  let waitingVehicles = 0;
  for (const edge of edges) {
    waitingVehicles += edge.currentQueue;
    if (edge.isBlocked) {
      acc.spillbackEvents += 1;
    }
  }
  for (const q of Object.values(entryQueues)) {
    waitingVehicles += q;
  }
  acc.totalVehicleDelayTicks += waitingVehicles;
}

export function buildSimMetrics(tick: number, acc: MetricsAccumulator): SimMetrics {
  const denom = Math.max(1, acc.totalVehiclesSpawned);
  const avgDelayTicks = Number((acc.totalVehicleDelayTicks / denom).toFixed(2));
  const emergencyTravelTicks =
    acc.emergencyArrivalTick !== null
      ? acc.emergencyArrivalTick - acc.emergencySpawnTick + 1
      : null;

  return {
    tick,
    avgDelayTicks,
    throughputTotal: acc.throughputTotal,
    emergencyTravelTicks,
    spillbackEvents: acc.spillbackEvents,
  };
}

export interface MetricsComparison {
  avgDelayDelta: number;
  throughputDelta: number;
  emergencyDelta: number | null;
  spillbackDelta: number;
  studentSolved: boolean;
}

export function compareSimMetrics(
  student: SimMetrics,
  baseline: SimMetrics,
): MetricsComparison {
  const avgDelayDelta = Number((student.avgDelayTicks - baseline.avgDelayTicks).toFixed(2));
  const throughputDelta = student.throughputTotal - baseline.throughputTotal;
  const spillbackDelta = student.spillbackEvents - baseline.spillbackEvents;

  let emergencyDelta: number | null = null;
  if (student.emergencyTravelTicks !== null && baseline.emergencyTravelTicks !== null) {
    emergencyDelta = student.emergencyTravelTicks - baseline.emergencyTravelTicks;
  }

  const emergencyImproved =
    student.emergencyTravelTicks !== null &&
    (baseline.emergencyTravelTicks === null ||
      student.emergencyTravelTicks < baseline.emergencyTravelTicks);

  const studentSolved =
    student.spillbackEvents === 0 &&
    student.avgDelayTicks < baseline.avgDelayTicks &&
    student.throughputTotal >= baseline.throughputTotal &&
    emergencyImproved;

  return {
    avgDelayDelta,
    throughputDelta,
    emergencyDelta,
    spillbackDelta,
    studentSolved,
  };
}

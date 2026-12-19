import {
  buildSimMetrics,
  createMetricsAccumulator,
  recordTickQueues,
} from './metrics';
import type {
  Junction,
  RoadEdge,
  ScenarioConfig,
  SimulationResult,
  TickSnapshot,
} from './types';

export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clampGreenSplit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(0.9, Math.max(0.1, Number(value.toFixed(2))));
}

interface NodeCoord {
  x: number;
  y: number;
}

function buildCoordLookup(scenario: ScenarioConfig): Record<string, NodeCoord> {
  const coords: Record<string, NodeCoord> = {};
  for (const j of scenario.junctions) {
    coords[j.id] = { x: j.x, y: j.y };
  }
  for (const ext of scenario.externalNodes ?? []) {
    coords[ext.id] = { x: ext.x, y: ext.y };
  }
  return coords;
}

export function runSimulation(
  scenario: ScenarioConfig,
  customSplits?: Record<string, number>,
): SimulationResult {
  const rng = createMulberry32(scenario.seed);
  const closedSet = new Set(scenario.closedEdgeIds ?? []);

  // Deep-clone junctions and edges for immutable deterministic run
  const junctions: Junction[] = scenario.junctions.map((j) => ({
    ...j,
    greenSplit: clampGreenSplit(
      customSplits?.[j.id] ?? scenario.baselineSplits[j.id] ?? j.greenSplit,
    ),
  }));
  const junctionMap = new Map<string, Junction>(junctions.map((j) => [j.id, j]));

  const edges: RoadEdge[] = scenario.edges.map((e) => ({
    ...e,
    currentQueue: e.currentQueue ?? 0,
    isBlocked: Boolean(e.isBlocked),
  }));
  const edgeMap = new Map<string, RoadEdge>(edges.map((e) => [e.id, e]));

  const incomingEdgesByJunction = new Map<string, RoadEdge[]>();
  const outgoingEdgesByJunction = new Map<string, RoadEdge[]>();
  for (const j of junctions) {
    incomingEdgesByJunction.set(j.id, []);
    outgoingEdgesByJunction.set(j.id, []);
  }
  for (const edge of edges) {
    if (incomingEdgesByJunction.has(edge.to)) {
      incomingEdgesByJunction.get(edge.to)!.push(edge);
    }
    if (outgoingEdgesByJunction.has(edge.from)) {
      outgoingEdgesByJunction.get(edge.from)!.push(edge);
    }
  }

  const sources = scenario.sources ?? [];
  const entryQueues: Record<string, number> = {};
  for (const src of sources) {
    entryQueues[src.id] = 0;
  }

  const sinkIds = new Set(
    (scenario.externalNodes ?? [])
      .filter((n) => n.kind === 'sink')
      .map((n) => n.id),
  );

  const coords = buildCoordLookup(scenario);
  const evSpec = scenario.emergencyRoute;
  const acc = createMetricsAccumulator(evSpec?.spawnTick ?? 1);

  let evStatus: 'waiting' | 'in_transit' | 'arrived' = 'waiting';
  // stage 0 = in source entry queue; stage 1..N = on edgeSequence[stage - 1]
  let evStage = 0;
  let evCarsAhead = 0;
  let evSpawned = false;

  const snapshots: TickSnapshot[] = [];

  for (let tick = 1; tick <= scenario.totalTicks; tick++) {
    // 1. Seeded arrivals at external sources
    for (const src of sources) {
      const base = tick <= src.peakEndTick ? src.peakRate : src.offPeakRate;
      let arrivals = base;
      if (base >= 3) {
        const r = rng();
        if (r < 0.15) arrivals = base - 1;
        else if (r > 0.85) arrivals = base + 1;
      }
      entryQueues[src.id] = (entryQueues[src.id] ?? 0) + arrivals;
      acc.totalVehiclesSpawned += arrivals;
    }

    // Spawn emergency vehicle if scheduled
    if (evSpec && !evSpawned && tick >= evSpec.spawnTick) {
      evSpawned = true;
      evStatus = 'in_transit';
      evStage = 0;
      evCarsAhead = Math.max(0, Math.floor((entryQueues[evSpec.sourceId] ?? 0) * 0.65));
    }

    // 2. Update spillback blocking state BEFORE upstream entry
    for (const edge of edges) {
      if (closedSet.has(edge.id) || edge.capacityPerTick <= 0) {
        edge.isBlocked = false;
        continue;
      }
      if (edge.currentQueue >= edge.maxQueue) {
        edge.isBlocked = true;
      } else if (edge.isBlocked && edge.currentQueue <= Math.floor(edge.maxQueue * 0.5)) {
        edge.isBlocked = false;
      }
    }

    // Track per-edge and per-source outflow this tick for emergency vehicle progress
    const edgeOutflow: Record<string, number> = {};
    const sourceOutflow: Record<string, number> = {};
    for (const e of edges) edgeOutflow[e.id] = 0;
    for (const src of sources) sourceOutflow[src.id] = 0;

    // 3. Drain sink-connected edges first (e.g., R3 -> OUT_MAIN, R7 -> OUT_BYPASS)
    for (const edge of edges) {
      if (closedSet.has(edge.id)) continue;
      if (sinkIds.has(edge.to) || edge.to.startsWith('OUT_')) {
        const discharged = Math.min(edge.currentQueue, edge.capacityPerTick);
        edge.currentQueue -= discharged;
        edgeOutflow[edge.id] += discharged;
        acc.throughputTotal += discharged;
      }
    }

    // 4. Snapshot available upstream queues before inter-junction transfers
    const availableEdgeQueue: Record<string, number> = {};
    for (const edge of edges) {
      availableEdgeQueue[edge.id] = edge.currentQueue;
    }
    const availableSourceQueue: Record<string, number> = { ...entryQueues };

    // Determine which junctions are physically box-blocked by an incoming/outgoing blocked edge
    const boxBlockedJunctions = new Set<string>();
    for (const edge of edges) {
      if (edge.isBlocked && junctionMap.has(edge.from)) {
        boxBlockedJunctions.add(edge.from);
      }
    }

    // 5. Process each junction's dispatch according to greenSplit & spillback constraints
    for (const junction of junctions) {
      const rule = scenario.junctionRules?.[junction.id];
      const inEdges = (incomingEdgesByJunction.get(junction.id) ?? []).filter(
        (e) => !closedSet.has(e.id),
      );
      const inSources = sources.filter((s) => s.targetJunctionId === junction.id);
      const isBoxBlocked = boxBlockedJunctions.has(junction.id);

      // Compute total available demand waiting at this junction (sources + incoming edges)
      // Order incoming streams by priority if specified
      const orderedEdgeIds = rule?.incomingPriorityEdgeIds
        ? [
            ...rule.incomingPriorityEdgeIds.filter((id) =>
              inEdges.some((e) => e.id === id),
            ),
            ...inEdges
              .map((e) => e.id)
              .filter((id) => !rule.incomingPriorityEdgeIds!.includes(id)),
          ]
        : inEdges.map((e) => e.id);

      // Sum available cars from incoming edges (capped by each edge's capacityPerTick)
      let totalAvailable = 0;
      const streamSupply: Array<{
        kind: 'edge' | 'source';
        id: string;
        available: number;
      }> = [];

      for (const edgeId of orderedEdgeIds) {
        const edge = edgeMap.get(edgeId)!;
        const avail = Math.min(availableEdgeQueue[edgeId], edge.capacityPerTick);
        if (avail > 0) {
          streamSupply.push({ kind: 'edge', id: edgeId, available: avail });
          totalAvailable += avail;
        }
      }
      for (const src of inSources) {
        const avail = availableSourceQueue[src.id] ?? 0;
        if (avail > 0) {
          streamSupply.push({ kind: 'source', id: src.id, available: avail });
          totalAvailable += avail;
        }
      }

      if (totalAvailable === 0) continue;

      // Determine outgoing capacities allowed by greenSplit & spillback
      const primaryEdge = rule ? edgeMap.get(rule.primaryOutEdgeId) : outgoingEdgesByJunction.get(junction.id)?.[0];
      const secondaryEdge = rule?.secondaryOutEdgeId
        ? edgeMap.get(rule.secondaryOutEdgeId)
        : outgoingEdgesByJunction.get(junction.id)?.[1];

      // Determine max dispatch budget through this junction this tick
      let maxJunctionDispatch = totalAvailable;
      if (rule?.meteringMaxRate !== undefined) {
        maxJunctionDispatch = Math.min(
          maxJunctionDispatch,
          Math.round(junction.greenSplit * rule.meteringMaxRate),
        );
      } else if (primaryEdge && !secondaryEdge) {
        // Single-exit metered junction (e.g. J4 -> R6 or J3 -> R3)
        maxJunctionDispatch = Math.min(
          maxJunctionDispatch,
          Math.round(junction.greenSplit * (primaryEdge.capacityPerTick + 2)),
        );
      }

      // Physical box-blocking throttles junction clearing severely (gridlock crawl)
      if (isBoxBlocked) {
        maxJunctionDispatch = Math.min(maxJunctionDispatch, 1);
      }

      // Special case: merge junction with incomingPriorityEdgeIds (like J3 merging R2 and R5 into R3)
      // If junction has 2 incoming edges and 1 outgoing edge with metering/merge ratio:
      if (
        primaryEdge &&
        !secondaryEdge &&
        inEdges.length >= 2 &&
        rule?.meteringMaxRate === undefined
      ) {
        // Allocate primaryEdge's capacity across the two incoming streams via greenSplit
        const firstId = orderedEdgeIds[0];
        const secondId = orderedEdgeIds[1];
        const firstEdge = edgeMap.get(firstId)!;
        const secondEdge = edgeMap.get(secondId)!;

        const outRoom = primaryEdge.isBlocked
          ? 0
          : primaryEdge.capacityPerTick;
        const firstBudget = Math.round(outRoom * junction.greenSplit);
        const secondBudget = Math.max(0, outRoom - firstBudget);

        const sendFirst = Math.min(
          availableEdgeQueue[firstId],
          firstEdge.capacityPerTick,
          firstBudget,
        );
        const sendSecond = Math.min(
          availableEdgeQueue[secondId],
          secondEdge.capacityPerTick,
          secondBudget,
        );

        if (sendFirst > 0) {
          firstEdge.currentQueue -= sendFirst;
          edgeOutflow[firstId] += sendFirst;
          primaryEdge.currentQueue += sendFirst;
        }
        if (sendSecond > 0) {
          secondEdge.currentQueue -= sendSecond;
          edgeOutflow[secondId] += sendSecond;
          primaryEdge.currentQueue += sendSecond;
        }
        continue;
      }

      // Split junction (1 or 2 outgoing edges)
      let wantPrimary = 0;
      let wantSecondary = 0;

      if (primaryEdge && secondaryEdge) {
        const primaryClosed = closedSet.has(primaryEdge.id);
        const secondaryClosed = closedSet.has(secondaryEdge.id);

        if (primaryClosed && !secondaryClosed) {
          wantPrimary = 0;
          wantSecondary =
            junction.greenSplit <= 0.2
              ? maxJunctionDispatch
              : Math.round(maxJunctionDispatch * (1 - junction.greenSplit));
        } else if (secondaryClosed && !primaryClosed) {
          wantPrimary =
            junction.greenSplit >= 0.8
              ? maxJunctionDispatch
              : Math.round(maxJunctionDispatch * junction.greenSplit);
          wantSecondary = 0;
        } else {
          wantPrimary = Math.round(maxJunctionDispatch * junction.greenSplit);
          wantSecondary = Math.max(0, maxJunctionDispatch - wantPrimary);
        }
      } else if (primaryEdge) {
        wantPrimary = closedSet.has(primaryEdge.id) ? 0 : maxJunctionDispatch;
      }

      // Enforce spillback rule: if outgoing edge is blocked, 0 cars can enter even on green!
      const allowPrimary =
        primaryEdge && !primaryEdge.isBlocked && !closedSet.has(primaryEdge.id)
          ? wantPrimary
          : 0;
      const allowSecondary =
        secondaryEdge && !secondaryEdge.isBlocked && !closedSet.has(secondaryEdge.id)
          ? wantSecondary
          : 0;

      const totalAllowed = allowPrimary + allowSecondary;
      if (totalAllowed <= 0) continue;

      // Pull cars from incoming streams up to totalAllowed
      let remainingPull = totalAllowed;
      let pulled = 0;
      for (const stream of streamSupply) {
        if (remainingPull <= 0) break;
        const take = Math.min(stream.available, remainingPull);
        if (take <= 0) continue;
        if (stream.kind === 'edge') {
          edgeMap.get(stream.id)!.currentQueue -= take;
          edgeOutflow[stream.id] += take;
        } else {
          entryQueues[stream.id] -= take;
          sourceOutflow[stream.id] += take;
        }
        pulled += take;
        remainingPull -= take;
      }

      // Distribute pulled cars proportionally to allowPrimary / allowSecondary
      if (pulled > 0) {
        const toPrimary = Math.min(
          allowPrimary,
          Math.round((pulled * allowPrimary) / totalAllowed),
        );
        const toSecondary = Math.min(allowSecondary, pulled - toPrimary);

        if (primaryEdge && toPrimary > 0) {
          primaryEdge.currentQueue += toPrimary;
        }
        if (secondaryEdge && toSecondary > 0) {
          secondaryEdge.currentQueue += toSecondary;
        }
      }
    }

    // 6. Advance Emergency Vehicle
    if (evSpec && evSpawned && evStatus !== 'arrived') {
      if (evStage === 0) {
        const cleared = sourceOutflow[evSpec.sourceId] ?? 0;
        const entryBlocked = boxBlockedJunctions.has(evSpec.entryJunctionId);
        evCarsAhead = Math.max(0, evCarsAhead - cleared);
        if (evCarsAhead === 0 && cleared > 0 && !entryBlocked) {
          evStage = 1;
          const firstEdge = edgeMap.get(evSpec.edgeSequence[0]);
          evCarsAhead = firstEdge ? Math.floor(firstEdge.currentQueue * 0.5) : 0;
        }
      } else {
        const currentEdgeId = evSpec.edgeSequence[evStage - 1];
        const currentEdge = edgeMap.get(currentEdgeId);
        const cleared = edgeOutflow[currentEdgeId] ?? 0;
        evCarsAhead = Math.max(0, evCarsAhead - Math.max(cleared, currentEdge?.isBlocked ? 0 : 1));
        if (evCarsAhead === 0 && cleared > 0) {
          if (evStage >= evSpec.edgeSequence.length) {
            evStatus = 'arrived';
            acc.emergencyArrivalTick = tick;
          } else {
            evStage += 1;
            const nextEdge = edgeMap.get(evSpec.edgeSequence[evStage - 1]);
            evCarsAhead = nextEdge ? Math.floor(nextEdge.currentQueue * 0.5) : 0;
          }
        }
      }
    }

    // 7. Re-evaluate edge blocked state at end of tick for visualization accuracy & metrics
    for (const edge of edges) {
      if (closedSet.has(edge.id) || edge.capacityPerTick <= 0) {
        edge.isBlocked = false;
        continue;
      }
      if (edge.currentQueue >= edge.maxQueue) {
        edge.isBlocked = true;
      }
    }

    recordTickQueues(acc, edges, entryQueues);
    const metrics = buildSimMetrics(tick, acc);

    // Compute emergency coordinate for visualization
    let evCoord = { x: 80, y: 120 };
    let nodeOrEdgeId = evSpec?.sourceId ?? 'IN_NORTH';
    if (evSpec) {
      if (evStatus === 'arrived') {
        evCoord = coords[evSpec.destinationId] ?? { x: 740, y: 380 };
        nodeOrEdgeId = evSpec.destinationId;
      } else if (evStage === 0) {
        const srcC = coords[evSpec.sourceId] ?? { x: 60, y: 100 };
        const jC = coords[evSpec.entryJunctionId] ?? { x: 180, y: 120 };
        evCoord = {
          x: (srcC.x + jC.x) / 2,
          y: (srcC.y + jC.y) / 2,
        };
        nodeOrEdgeId = evSpec.sourceId;
      } else {
        const eId = evSpec.edgeSequence[evStage - 1];
        const edge = edgeMap.get(eId);
        if (edge) {
          const fromC = coords[edge.from] ?? { x: 200, y: 200 };
          const toC = coords[edge.to] ?? { x: 400, y: 200 };
          evCoord = {
            x: (fromC.x + toC.x) / 2,
            y: (fromC.y + toC.y) / 2,
          };
          nodeOrEdgeId = eId;
        }
      }
    }

    snapshots.push({
      tick,
      edges: edges.map((e) => ({ ...e })),
      entryQueues: { ...entryQueues },
      emergencyPosition: {
        status: evStatus,
        nodeOrEdgeId,
        x: evCoord.x,
        y: evCoord.y,
      },
      metrics,
    });
  }

  const finalMetrics = snapshots[snapshots.length - 1]?.metrics ?? buildSimMetrics(0, acc);
  const splitsRecord: Record<string, number> = {};
  for (const j of junctions) {
    splitsRecord[j.id] = j.greenSplit;
  }

  return {
    scenarioId: scenario.id,
    splits: splitsRecord,
    metrics: finalMetrics,
    snapshots,
  };
}

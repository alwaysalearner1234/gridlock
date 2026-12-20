export interface Junction {
  id: string;
  label: string;
  x: number;
  y: number;
  greenSplit: number; // 0.1 to 0.9
}

export interface RoadEdge {
  id: string;
  from: string;
  to: string;
  capacityPerTick: number;
  maxQueue: number;
  currentQueue: number;
  isBlocked: boolean;
  isBottleneck?: boolean;
}

export interface SimMetrics {
  tick: number;
  avgDelayTicks: number;
  throughputTotal: number;
  emergencyTravelTicks: number | null;
  spillbackEvents: number;
}

export interface ExternalNode {
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'source' | 'sink';
  baseRatePerTick?: number;
}

export interface SourceDemand {
  id: string;
  targetJunctionId: string;
  peakRate: number;
  peakEndTick: number;
  offPeakRate: number;
}

export interface JunctionRule {
  /** Primary outgoing edge controlled directly by greenSplit */
  primaryOutEdgeId: string;
  /** Secondary outgoing edge receiving (1 - greenSplit), if any */
  secondaryOutEdgeId?: string;
  /** Max total vehicles this junction can release per tick when greenSplit = 1.0 (for metering junctions) */
  meteringMaxRate?: number;
  /** Minimum greenSplit on primary edge before primary upstream chokes, or incoming edge priority */
  incomingPriorityEdgeIds?: string[];
  /** Human-readable control label for sliders (without giving away answers when hintsEnabled=false) */
  controlLabel: string;
  /** Direction labels for the two ends of the slider */
  lowSplitLabel: string;
  highSplitLabel: string;
}

export interface EmergencyRouteSpec {
  spawnTick: number;
  sourceId: string;
  destinationId: string;
  /** Sequence of RoadEdge IDs after leaving sourceId -> first junction */
  edgeSequence: string[];
  /** First junction reached from sourceId */
  entryJunctionId: string;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  description: string;
  hintsEnabled: boolean;
  totalTicks: number;
  seed: number;
  junctions: Junction[];
  edges: RoadEdge[];
  baselineSplits: Record<string, number>;
  bottleneckEdgeId: string;
  // Extended deterministic simulation metadata
  externalNodes?: ExternalNode[];
  sources?: SourceDemand[];
  junctionRules?: Record<string, JunctionRule>;
  emergencyRoute?: EmergencyRouteSpec;
  closedEdgeIds?: string[];
}

/** Learning-loop steps tracked for wall-clock time per attempt. */
export type LearningStep = 'diagnose' | 'predict' | 'intervene' | 'explain';

/** Milliseconds spent in each learning-loop step (absent in older logs). */
export type StepDurations = Partial<Record<LearningStep, number>>;

export interface PilotLogEntry {
  sessionId: string;
  scenarioId: string;
  predictedBottleneck: string;
  predictionCorrect: boolean;
  mechanismChoice: string;
  explanationText: string;
  studentMetrics: SimMetrics;
  baselineMetrics: SimMetrics;
  transferPassed: boolean;
  /** 1-based attempt number for this session + scenario (absent in older logs). */
  attempt?: number;
  /** Wall-clock milliseconds per learning-loop step for this attempt (absent in older logs). */
  timeSpentMs?: StepDurations;
  timestamp: string;
}

export interface TickSnapshot {
  tick: number;
  edges: RoadEdge[];
  entryQueues: Record<string, number>;
  emergencyPosition: {
    status: 'waiting' | 'in_transit' | 'arrived';
    nodeOrEdgeId: string;
    x: number;
    y: number;
  };
  metrics: SimMetrics;
}

export interface SimulationResult {
  scenarioId: string;
  splits: Record<string, number>;
  metrics: SimMetrics;
  snapshots: TickSnapshot[];
}

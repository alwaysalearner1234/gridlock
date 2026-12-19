import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Pause,
  Play,
  SkipForward,
  Unlock,
} from 'lucide-react';
import { CityMap } from './components/CityMap';
import { CompareView } from './components/CompareView';
import { ControlPanel } from './components/ControlPanel';
import { ExplainModal } from './components/ExplainModal';
import { PilotExport } from './components/PilotExport';
import { PredictModal } from './components/PredictModal';
import { SCENARIO_1 } from './scenarios/scenario1';
import { SCENARIO_2 } from './scenarios/scenario2';
import { runSimulation } from './sim/engine';
import { compareSimMetrics } from './sim/metrics';
import type { PilotLogEntry, ScenarioConfig, SimulationResult } from './sim/types';

const PILOT_STORAGE_KEY = 'gridlock_pilot_logs_v1';
const SESSION_STORAGE_KEY = 'gridlock_session_id_v1';

interface ScenarioState {
  splits: Record<string, number>;
  selectedRoadId: string | null;
  prediction: {
    roadId: string;
    mechanismChoice: string;
  } | null;
  hasRun: boolean;
  studentResult: SimulationResult | null;
  explanationText: string;
}

function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = `sess_${Date.now().toString(36)}`;
    localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return `sess_${Date.now().toString(36)}`;
  }
}

function loadPilotLogs(): PilotLogEntry[] {
  try {
    const raw = localStorage.getItem(PILOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function createInitialScenarioState(scenario: ScenarioConfig): ScenarioState {
  return {
    splits: { ...scenario.baselineSplits },
    selectedRoadId: null,
    prediction: null,
    hasRun: false,
    studentResult: null,
    explanationText: '',
  };
}

export default function App() {
  const [sessionId] = useState<string>(() => getOrCreateSessionId());
  const [activeScenarioId, setActiveScenarioId] = useState<'scenario-1' | 'scenario-2'>(
    'scenario-1',
  );
  const [scenario2Unlocked, setScenario2Unlocked] = useState<boolean>(false);

  const [states, setStates] = useState<Record<'scenario-1' | 'scenario-2', ScenarioState>>({
    'scenario-1': createInitialScenarioState(SCENARIO_1),
    'scenario-2': createInitialScenarioState(SCENARIO_2),
  });

  const [pilotLogs, setPilotLogs] = useState<PilotLogEntry[]>(() => loadPilotLogs());

  const [viewMode, setViewMode] = useState<'student' | 'baseline'>('baseline');
  const [playbackTick, setPlaybackTick] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [predictModalOpen, setPredictModalOpen] = useState<boolean>(false);
  const [explainModalOpen, setExplainModalOpen] = useState<boolean>(false);
  const [pilotModalOpen, setPilotModalOpen] = useState<boolean>(false);

  const scenario = activeScenarioId === 'scenario-1' ? SCENARIO_1 : SCENARIO_2;
  const activeState = states[activeScenarioId];

  // Deterministic AI Teaching Baseline simulation (matched seed & ticks)
  const baselineResult = useMemo(
    () => runSimulation(scenario, scenario.baselineSplits),
    [scenario],
  );

  // Persist pilot logs
  useEffect(() => {
    try {
      localStorage.setItem(PILOT_STORAGE_KEY, JSON.stringify(pilotLogs));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [pilotLogs]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || !activeState.hasRun) return;
    const timer = window.setInterval(() => {
      setPlaybackTick((prev) => {
        if (prev >= scenario.totalTicks) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeState.hasRun, scenario.totalTicks]);

  const activeSimResult =
    viewMode === 'baseline'
      ? baselineResult
      : activeState.studentResult ?? baselineResult;

  const currentSnapshot =
    activeState.hasRun && playbackTick > 0
      ? activeSimResult.snapshots[
          Math.min(playbackTick - 1, activeSimResult.snapshots.length - 1)
        ] ?? null
      : null;

  const comparison = useMemo(() => {
    if (!activeState.studentResult) return null;
    return compareSimMetrics(
      activeState.studentResult.metrics,
      baselineResult.metrics,
    );
  }, [activeState.studentResult, baselineResult.metrics]);

  const currentStep = !activeState.prediction
    ? activeState.selectedRoadId
      ? 2
      : 1
    : !activeState.hasRun || !comparison?.studentSolved
      ? 3
      : 4;

  const handleSelectRoadOnMap = (edgeId: string) => {
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        selectedRoadId: edgeId,
      },
    }));
    if (!activeState.prediction) {
      setPredictModalOpen(true);
    }
  };

  const handleConfirmPrediction = (roadId: string, mechanismChoice: string) => {
    const initialRun = runSimulation(scenario, activeState.splits);
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        selectedRoadId: roadId,
        prediction: { roadId, mechanismChoice },
        hasRun: true,
        studentResult: initialRun,
      },
    }));
    setPredictModalOpen(false);
    setViewMode('baseline');
    setPlaybackTick(1);
    setIsPlaying(true);
  };

  const handleChangeSplit = (junctionId: string, value: number) => {
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        splits: {
          ...prev[activeScenarioId].splits,
          [junctionId]: value,
        },
      },
    }));
  };

  const handleResetToBaseline = () => {
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        splits: { ...scenario.baselineSplits },
      },
    }));
  };

  const handleRunComparison = () => {
    if (!activeState.prediction) {
      setPredictModalOpen(true);
      return;
    }
    const result = runSimulation(scenario, activeState.splits);
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        hasRun: true,
        studentResult: result,
      },
    }));
    setViewMode('student');
    setPlaybackTick(1);
    setIsPlaying(true);
  };

  const handleSubmitExplanation = (explanationText: string) => {
    if (!activeState.prediction || !activeState.studentResult) return;

    const cmp = compareSimMetrics(
      activeState.studentResult.metrics,
      baselineResult.metrics,
    );

    const entry: PilotLogEntry = {
      sessionId,
      scenarioId: scenario.id,
      predictedBottleneck: activeState.prediction.roadId,
      predictionCorrect:
        activeState.prediction.roadId === scenario.bottleneckEdgeId,
      mechanismChoice: activeState.prediction.mechanismChoice,
      explanationText,
      studentMetrics: activeState.studentResult.metrics,
      baselineMetrics: baselineResult.metrics,
      transferPassed: scenario.id === 'scenario-2' ? cmp.studentSolved : false,
      timestamp: new Date().toISOString(),
    };

    setPilotLogs((prev) => [...prev, entry]);
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: {
        ...prev[activeScenarioId],
        explanationText,
      },
    }));

    if (scenario.id === 'scenario-1') {
      setScenario2Unlocked(true);
    }
    setExplainModalOpen(false);
  };

  const handleSwitchScenario = (id: 'scenario-1' | 'scenario-2') => {
    if (id === 'scenario-2' && !scenario2Unlocked) return;
    setIsPlaying(false);
    setActiveScenarioId(id);
    const targetState = states[id];
    if (targetState.hasRun) {
      setPlaybackTick(targetState.studentResult?.snapshots.length ?? 40);
      setViewMode('student');
    } else {
      setPlaybackTick(0);
      setViewMode('baseline');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            GRIDLOCK
          </a>

          <nav
            aria-label="Learning Loop Steps"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => setViewMode('baseline')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                currentStep === 1 ? 'text-sky-700 font-semibold' : ''
              }`}
            >
              1. Diagnose
            </button>
            <button
              type="button"
              onClick={() => setPredictModalOpen(true)}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                currentStep === 2 ? 'text-sky-700 font-semibold' : ''
              }`}
            >
              2. Predict
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeState.prediction) handleRunComparison();
                else setPredictModalOpen(true);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 ${
                currentStep === 3 ? 'text-sky-700 font-semibold' : ''
              }`}
            >
              3. Intervene
            </button>
            <button
              type="button"
              onClick={() => {
                if (comparison?.studentSolved) setExplainModalOpen(true);
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                comparison?.studentSolved
                  ? 'hover:text-slate-900'
                  : 'text-slate-400 cursor-not-allowed'
              } ${currentStep === 4 ? 'text-emerald-700 font-semibold' : ''}`}
            >
              4. Explain &amp; Transfer
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setPilotModalOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums"
            >
              Pilot Log ({pilotLogs.length})
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6 space-y-5">
        {/* Scenario Toolbar & Explicit AI Teaching Baseline Label */}
        <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-900">
                {scenario.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Seed {scenario.seed}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {scenario.totalTicks} Ticks
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {scenario.hintsEnabled ? 'Hints Enabled' : 'All Hints Disabled'}
              </span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900 text-balance">
              Find the flaw in the AI&apos;s traffic plan—and prove your correction transfers to a new city.
            </h1>
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">
                AI Teaching Baseline (not a state-of-the-art optimizer):
              </span>{' '}
              {scenario.description}
            </p>
          </div>

          {/* Scenario Switcher Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-center shrink-0">
            <button
              type="button"
              onClick={() => handleSwitchScenario('scenario-1')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeScenarioId === 'scenario-1'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Scenario 1: Central Corridor
            </button>
            <button
              type="button"
              disabled={!scenario2Unlocked}
              onClick={() => handleSwitchScenario('scenario-2')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeScenarioId === 'scenario-2'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : scenario2Unlocked
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 cursor-not-allowed'
              }`}
            >
              {scenario2Unlocked ? (
                <Unlock className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>Scenario 2: Unseen City</span>
            </button>
          </div>
        </section>

        {/* Two-Zone Educational Sandbox Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Zone (65% -> 8 cols): Interactive Map + Playback + Comparison */}
          <div className="lg:col-span-8 space-y-5">
            <CityMap
              scenario={scenario}
              snapshot={currentSnapshot}
              selectedRoadId={activeState.selectedRoadId}
              onSelectRoad={handleSelectRoadOnMap}
              viewMode={viewMode}
              isPredictionPhase={!activeState.prediction}
            />

            {/* Playback Controls */}
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!activeState.hasRun}
                  onClick={() => {
                    if (!activeState.hasRun) return;
                    if (playbackTick >= scenario.totalTicks) {
                      setPlaybackTick(1);
                    }
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{playbackTick > 0 ? 'Play' : 'Replay'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!activeState.hasRun || playbackTick >= scenario.totalTicks}
                  onClick={() => {
                    setIsPlaying(false);
                    setPlaybackTick((t) => Math.min(scenario.totalTicks, t + 1));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Step +1</span>
                </button>
              </div>

              <div className="flex-1 min-w-[180px] flex items-center gap-3">
                <label
                  htmlFor="tick-scrubber"
                  className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap"
                >
                  Tick {playbackTick}/{scenario.totalTicks}
                </label>
                <input
                  id="tick-scrubber"
                  type="range"
                  min={0}
                  max={scenario.totalTicks}
                  value={playbackTick}
                  disabled={!activeState.hasRun}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setPlaybackTick(parseInt(e.target.value, 10));
                  }}
                  className="w-full accent-slate-900 cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* View Switcher: AI Baseline vs Student Plan */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                <button
                  type="button"
                  disabled={!activeState.hasRun}
                  onClick={() => setViewMode('baseline')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'baseline'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-50`}
                >
                  AI Baseline
                </button>
                <button
                  type="button"
                  disabled={!activeState.hasRun}
                  onClick={() => setViewMode('student')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'student'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  } disabled:opacity-50`}
                >
                  Your Plan
                </button>
              </div>
            </div>

            {/* Side-by-Side Comparison View (visible after simulation runs) */}
            {activeState.hasRun && activeState.studentResult && (
              <CompareView
                scenario={scenario}
                baselineMetrics={baselineResult.metrics}
                studentMetrics={activeState.studentResult.metrics}
                onOpenExplainModal={() => setExplainModalOpen(true)}
                alreadyExplained={Boolean(activeState.explanationText)}
              />
            )}
          </div>

          {/* Right Zone (35% -> 4 cols): Gated Prediction Status & Signal Controls */}
          <aside className="lg:col-span-4 space-y-5">
            {/* Prediction & Transfer Diagnostic Summary */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Diagnostic Prediction Gate
                </h2>
                {activeState.prediction ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Locked In</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Required</span>
                  </span>
                )}
              </div>

              {activeState.prediction ? (
                <div className="text-xs text-slate-600 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span>Flagged Bottleneck:</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {activeState.prediction.roadId}
                      {activeState.hasRun &&
                        (activeState.prediction.roadId === scenario.bottleneckEdgeId
                          ? ' (Confirmed)'
                          : scenario.hintsEnabled
                            ? ` (Actual: ${scenario.bottleneckEdgeId})`
                            : '')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Mechanism:</span>
                    <span className="font-mono text-slate-800">
                      {activeState.prediction.mechanismChoice}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Click any road segment on the city map (or press Step 2 below) to flag the structural bottleneck before running the simulation.
                </p>
              )}
            </div>

            <ControlPanel
              scenario={scenario}
              splits={activeState.splits}
              onChangeSplit={handleChangeSplit}
              onResetToBaseline={handleResetToBaseline}
              predictionUnlocked={Boolean(activeState.prediction)}
              onOpenPredictModal={() => setPredictModalOpen(true)}
              onRunComparison={handleRunComparison}
            />
          </aside>
        </div>
      </main>

      {/* Modals */}
      <PredictModal
        isOpen={predictModalOpen}
        scenario={scenario}
        selectedRoadId={activeState.selectedRoadId}
        onSelectRoad={(roadId) =>
          setStates((prev) => ({
            ...prev,
            [activeScenarioId]: {
              ...prev[activeScenarioId],
              selectedRoadId: roadId,
            },
          }))
        }
        onConfirmPrediction={handleConfirmPrediction}
        onClose={() => setPredictModalOpen(false)}
      />

      <ExplainModal
        isOpen={explainModalOpen}
        scenario={scenario}
        initialText={activeState.explanationText}
        onSubmitExplanation={handleSubmitExplanation}
        onClose={() => setExplainModalOpen(false)}
      />

      <PilotExport
        isOpen={pilotModalOpen}
        logs={pilotLogs}
        onClose={() => setPilotModalOpen(false)}
        onClearLogs={() => setPilotLogs([])}
      />
    </div>
  );
}

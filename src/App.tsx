import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Pause,
  Play,
  RotateCcw,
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
import type {
  LearningStep,
  PilotLogEntry,
  ScenarioConfig,
  SimulationResult,
  StepDurations,
} from './sim/types';

const PILOT_STORAGE_KEY = 'gridlock_pilot_logs_v1';
const SESSION_STORAGE_KEY = 'gridlock_session_id_v1';
const PROGRESS_STORAGE_KEY = 'gridlock_progress_v1';

type ScenarioKey = 'scenario-1' | 'scenario-2';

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
  /** Accumulated wall-clock ms per learning-loop step for the current attempt. */
  timeSpentMs: StepDurations;
  /** Step currently being timed. Session-only; reset on reload and scenario switch. */
  openStep: { step: number; at: number } | null;
}

const STEP_BUCKETS: Record<number, LearningStep> = {
  1: 'diagnose',
  2: 'predict',
  3: 'intervene',
  4: 'explain',
};

function bucketForStep(step: number): LearningStep {
  return STEP_BUCKETS[step] ?? 'diagnose';
}

function sanitizeStepDurations(value: unknown): StepDurations {
  if (!value || typeof value !== 'object') return {};
  const out: StepDurations = {};
  for (const key of ['diagnose', 'predict', 'intervene', 'explain'] as const) {
    const v = (value as Record<string, unknown>)[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[key] = v;
  }
  return out;
}

/** Bank the elapsed time of the open step into timeSpentMs and close it. */
function bankOpenStep(st: ScenarioState, now: number): ScenarioState {
  if (!st.openStep) return st;
  const bucket = bucketForStep(st.openStep.step);
  const elapsed = Math.max(0, now - st.openStep.at);
  return {
    ...st,
    timeSpentMs: {
      ...st.timeSpentMs,
      [bucket]: (st.timeSpentMs[bucket] ?? 0) + elapsed,
    },
    openStep: null,
  };
}

function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = createSessionId();
    localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return createSessionId();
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

function createSessionId(): string {
  return `sess_${Date.now().toString(36)}`;
}

// Only the student's inputs are saved. Simulation results are deterministic
// (fixed seed), so they are recomputed on load instead of stored.
interface SavedScenarioState {
  splits: Record<string, number>;
  selectedRoadId: string | null;
  prediction: { roadId: string; mechanismChoice: string } | null;
  hasRun: boolean;
  explanationText: string;
  timeSpentMs?: StepDurations;
}

interface SavedProgress {
  sessionId: string;
  activeScenarioId: ScenarioKey;
  scenario2Unlocked: boolean;
  states: Record<ScenarioKey, SavedScenarioState>;
}

function restoreScenarioState(
  scenario: ScenarioConfig,
  saved: Partial<SavedScenarioState> | undefined,
): ScenarioState {
  const fresh = createInitialScenarioState(scenario);
  if (!saved || typeof saved !== 'object') return fresh;

  const splits = { ...fresh.splits };
  if (saved.splits && typeof saved.splits === 'object') {
    for (const key of Object.keys(splits)) {
      const v = saved.splits[key];
      if (typeof v === 'number' && Number.isFinite(v)) splits[key] = v;
    }
  }

  const prediction =
    saved.prediction &&
    typeof saved.prediction.roadId === 'string' &&
    typeof saved.prediction.mechanismChoice === 'string'
      ? saved.prediction
      : null;

  // A run is meaningless without the prediction that unlocked it.
  const hasRun = Boolean(saved.hasRun) && prediction !== null;

  return {
    splits,
    selectedRoadId:
      typeof saved.selectedRoadId === 'string' ? saved.selectedRoadId : null,
    prediction,
    hasRun,
    studentResult: hasRun ? runSimulation(scenario, splits) : null,
    explanationText:
      typeof saved.explanationText === 'string' ? saved.explanationText : '',
    timeSpentMs: sanitizeStepDurations(saved.timeSpentMs),
    openStep: null,
  };
}

function loadProgress(sessionId: string): {
  activeScenarioId: ScenarioKey;
  scenario2Unlocked: boolean;
  states: Record<ScenarioKey, ScenarioState>;
} | null {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<SavedProgress>;
    // Progress belongs to one student session; ignore anything else.
    if (!saved || saved.sessionId !== sessionId) return null;
    const unlocked = Boolean(saved.scenario2Unlocked);
    return {
      activeScenarioId:
        saved.activeScenarioId === 'scenario-2' && unlocked
          ? 'scenario-2'
          : 'scenario-1',
      scenario2Unlocked: unlocked,
      states: {
        'scenario-1': restoreScenarioState(SCENARIO_1, saved.states?.['scenario-1']),
        'scenario-2': restoreScenarioState(SCENARIO_2, saved.states?.['scenario-2']),
      },
    };
  } catch {
    return null;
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
    timeSpentMs: {},
    openStep: null,
  };
}

export default function App() {
  const [sessionId, setSessionId] = useState<string>(() => getOrCreateSessionId());
  const [restored] = useState(() => loadProgress(getOrCreateSessionId()));

  const [activeScenarioId, setActiveScenarioId] = useState<ScenarioKey>(
    restored?.activeScenarioId ?? 'scenario-1',
  );
  const [scenario2Unlocked, setScenario2Unlocked] = useState<boolean>(
    restored?.scenario2Unlocked ?? false,
  );

  const [states, setStates] = useState<Record<ScenarioKey, ScenarioState>>(
    () =>
      restored?.states ?? {
        'scenario-1': createInitialScenarioState(SCENARIO_1),
        'scenario-2': createInitialScenarioState(SCENARIO_2),
      },
  );

  const [pilotLogs, setPilotLogs] = useState<PilotLogEntry[]>(() => loadPilotLogs());

  const restoredActive = restored?.states[restored.activeScenarioId];
  const [viewMode, setViewMode] = useState<'student' | 'baseline'>(
    restoredActive?.hasRun ? 'student' : 'baseline',
  );
  const [playbackTick, setPlaybackTick] = useState<number>(() =>
    restoredActive?.hasRun
      ? (restored!.activeScenarioId === 'scenario-1' ? SCENARIO_1 : SCENARIO_2)
          .totalTicks
      : 0,
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [predictModalOpen, setPredictModalOpen] = useState<boolean>(false);
  const [explainModalOpen, setExplainModalOpen] = useState<boolean>(false);
  const [pilotModalOpen, setPilotModalOpen] = useState<boolean>(false);
  const [confirmRestart, setConfirmRestart] = useState<boolean>(false);
  const [confirmNewStudent, setConfirmNewStudent] = useState<boolean>(false);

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

  // Persist the active student's progress (inputs only; results are recomputed)
  useEffect(() => {
    try {
      const pick = (st: ScenarioState): SavedScenarioState => ({
        splits: st.splits,
        selectedRoadId: st.selectedRoadId,
        prediction: st.prediction,
        hasRun: st.hasRun,
        explanationText: st.explanationText,
        timeSpentMs: st.timeSpentMs,
      });
      const payload: SavedProgress = {
        sessionId,
        activeScenarioId,
        scenario2Unlocked,
        states: {
          'scenario-1': pick(states['scenario-1']),
          'scenario-2': pick(states['scenario-2']),
        },
      };
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [sessionId, activeScenarioId, scenario2Unlocked, states]);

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

  // Track wall-clock time per learning-loop step. When the derived step (or
  // active scenario) changes, bank the elapsed time of the previously open
  // step and start timing the new one. Accumulated durations persist with the
  // rest of the progress; the in-flight step restarts on reload.
  useEffect(() => {
    const now = Date.now();
    setStates((prev) => {
      const st = prev[activeScenarioId];
      if (st.openStep?.step === currentStep) return prev;
      const banked = bankOpenStep(st, now);
      return {
        ...prev,
        [activeScenarioId]: {
          ...banked,
          openStep: { step: currentStep, at: now },
        },
      };
    });
  }, [currentStep, activeScenarioId]);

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

    // Close out the in-flight step so the logged durations cover up to submit.
    const now = Date.now();
    const timeSpentMs: StepDurations = { ...activeState.timeSpentMs };
    if (activeState.openStep) {
      const bucket = bucketForStep(activeState.openStep.step);
      timeSpentMs[bucket] =
        (timeSpentMs[bucket] ?? 0) + Math.max(0, now - activeState.openStep.at);
    }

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
      attempt:
        pilotLogs.filter(
          (l) => l.sessionId === sessionId && l.scenarioId === scenario.id,
        ).length + 1,
      timeSpentMs,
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

  // Restart only the active scenario. Pilot log entries and the Scenario 2
  // unlock are intentionally preserved.
  const handleRestartScenario = () => {
    setIsPlaying(false);
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: createInitialScenarioState(scenario),
    }));
    setPlaybackTick(0);
    setViewMode('baseline');
    setPredictModalOpen(false);
    setExplainModalOpen(false);
    setConfirmRestart(false);
  };

  // Hand the browser to the next student: fresh session ID, all progress
  // cleared. The pilot log is deliberately kept so the teacher's export is
  // complete.
  const handleNewStudent = () => {
    const newId = createSessionId();
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, newId);
      localStorage.removeItem(PROGRESS_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
    setIsPlaying(false);
    setSessionId(newId);
    setActiveScenarioId('scenario-1');
    setScenario2Unlocked(false);
    setStates({
      'scenario-1': createInitialScenarioState(SCENARIO_1),
      'scenario-2': createInitialScenarioState(SCENARIO_2),
    });
    setViewMode('baseline');
    setPlaybackTick(0);
    setPredictModalOpen(false);
    setExplainModalOpen(false);
    setConfirmRestart(false);
    setConfirmNewStudent(false);
  };

  const handleSwitchScenario = (id: 'scenario-1' | 'scenario-2') => {
    if (id === 'scenario-2' && !scenario2Unlocked) return;
    const now = Date.now();
    setStates((prev) => ({
      ...prev,
      [activeScenarioId]: bankOpenStep(prev[activeScenarioId], now),
    }));
    setConfirmRestart(false);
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

          <div className="flex items-center gap-3 shrink-0">
            {confirmNewStudent ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 hidden xl:inline">
                  Clear this student&apos;s progress? The pilot log is kept.
                </span>
                <button
                  type="button"
                  onClick={handleNewStudent}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                >
                  Yes, new student
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmNewStudent(false)}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmNewStudent(true)}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                New student
              </button>
            )}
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
              Find the flaw in the AI&apos;s traffic plan and prove your correction transfers to a new city.
            </h1>
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">
                AI Teaching Baseline (not a state-of-the-art optimizer):
              </span>{' '}
              {scenario.description}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 self-start lg:self-center shrink-0">
          {activeState.prediction && (
            <div className="flex items-center gap-2">
              {confirmRestart ? (
                <>
                  <span className="text-xs text-slate-600">
                    Clear your prediction and results for this scenario?
                  </span>
                  <button
                    type="button"
                    onClick={handleRestartScenario}
                    className="px-3 py-2 text-xs font-semibold rounded-md bg-amber-600 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                  >
                    Yes, restart
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="px-3 py-2 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRestart(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restart this scenario</span>
                </button>
              )}
            </div>
          )}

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
              isPlaying={isPlaying}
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

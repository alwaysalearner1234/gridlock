import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import type { ScenarioConfig } from '../sim/types';

export const CAUSAL_MECHANISMS = [
  {
    id: 'downstream-spillback',
    label: 'Downstream queue reaches max capacity, blocks upstream entry, and spills back to J1.',
  },
  {
    id: 'excess-green-overload',
    label: 'Over-allocating green time upstream feeds more vehicles per tick than the downstream link can drain.',
  },
  {
    id: 'closure-detour-choke',
    label: 'Signal timing ignores a closed or capacity-limited corridor, forcing vehicles into a saturated queue.',
  },
  {
    id: 'random-demand-spike',
    label: 'Random arrival jitter alone causes brief delays without any structural bottleneck.',
  },
];

interface PredictModalProps {
  isOpen: boolean;
  scenario: ScenarioConfig;
  selectedRoadId: string | null;
  onSelectRoad: (edgeId: string) => void;
  onConfirmPrediction: (roadId: string, mechanismChoice: string) => void;
  onClose: () => void;
}

export const PredictModal: React.FC<PredictModalProps> = ({
  isOpen,
  scenario,
  selectedRoadId,
  onSelectRoad,
  onConfirmPrediction,
  onClose,
}) => {
  const [mechanismChoice, setMechanismChoice] = useState<string>('');

  if (!isOpen) return null;

  const selectableEdges = scenario.edges.filter(
    (e) => !(scenario.closedEdgeIds ?? []).includes(e.id) && e.capacityPerTick > 0,
  );

  const canConfirm = Boolean(selectedRoadId && mechanismChoice);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="predict-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sky-700">
              Step 2 · Predict Before Running
            </p>
            <h2
              id="predict-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Diagnose the AI Teaching Baseline
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Back to Map
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-800 space-y-1">
              <p className="font-semibold text-slate-900">
                AI Teaching Baseline (not a state-of-the-art optimizer)
              </p>
              <p className="text-slate-700">
                {scenario.hintsEnabled
                  ? 'Before unlocking the simulation run, inspect road capacities and max queues on the map. Flag which road will saturate first under the AI plan and explain the causal mechanism.'
                  : 'Hints are disabled in this unseen city. Inspect road capacities, closures, and split ratios, then predict the bottleneck and mechanism before running.'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-900">
              1. Which road segment will become the primary bottleneck?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {selectableEdges.map((edge) => {
                const active = selectedRoadId === edge.id;
                return (
                  <button
                    key={edge.id}
                    type="button"
                    onClick={() => onSelectRoad(edge.id)}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-sky-700 bg-sky-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold">
                        {edge.id}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {edge.from}&rarr;{edge.to}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                      Cap {edge.capacityPerTick}/t · Max Q {edge.maxQueue}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-900">
              2. Select the causal mechanism driving network failure:
            </label>
            <div className="space-y-2">
              {CAUSAL_MECHANISMS.map((mech) => {
                const checked = mechanismChoice === mech.id;
                return (
                  <button
                    key={mech.id}
                    type="button"
                    onClick={() => setMechanismChoice(mech.id)}
                    className={`w-full px-4 py-3 rounded-lg border text-left text-sm transition-colors flex items-start gap-3 ${
                      checked
                        ? 'border-sky-700 bg-sky-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        checked ? 'border-sky-700 bg-sky-700' : 'border-slate-300'
                      }`}
                    >
                      {checked && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <span>{mech.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            {canConfirm ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Prediction ready. Simulation run will unlock.</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-slate-500" />
                <span>Select both a road and a causal mechanism to unlock Run.</span>
              </>
            )}
          </div>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => {
              if (selectedRoadId && mechanismChoice) {
                onConfirmPrediction(selectedRoadId, mechanismChoice);
              }
            }}
            className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              canConfirm
                ? 'bg-sky-700 text-white hover:bg-sky-800'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            Lock Prediction &amp; Unlock Simulation
          </button>
        </div>
      </div>
    </div>
  );
};

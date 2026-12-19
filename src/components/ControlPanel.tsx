import React from 'react';
import { Lock, Play, RotateCcw } from 'lucide-react';
import type { ScenarioConfig } from '../sim/types';

interface ControlPanelProps {
  scenario: ScenarioConfig;
  splits: Record<string, number>;
  onChangeSplit: (junctionId: string, value: number) => void;
  onResetToBaseline: () => void;
  predictionUnlocked: boolean;
  onOpenPredictModal: () => void;
  onRunComparison: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  scenario,
  splits,
  onChangeSplit,
  onResetToBaseline,
  predictionUnlocked,
  onOpenPredictModal,
  onRunComparison,
}) => {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Junction Signal Splits
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Adjust green allocation (0.10 to 0.90) at each junction, then compare against the AI Teaching Baseline.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetToBaseline}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset AI Plan</span>
        </button>
      </div>

      <div className="divide-y divide-slate-100">
        {scenario.junctions.map((j) => {
          const rule = scenario.junctionRules?.[j.id];
          const val = splits[j.id] ?? scenario.baselineSplits[j.id] ?? j.greenSplit;
          const baseVal = scenario.baselineSplits[j.id] ?? j.greenSplit;
          const changed = Math.abs(val - baseVal) >= 0.01;

          return (
            <div key={j.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`split-${j.id}`}
                  className="text-sm font-medium text-slate-900 truncate"
                >
                  {rule?.controlLabel ?? j.label}
                </label>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
                  {changed && (
                    <span className="text-slate-400">
                      AI {Math.round(baseVal * 100)}%
                    </span>
                  )}
                  <span className="font-semibold text-sky-700">
                    {Math.round(val * 100)}% ({val.toFixed(2)})
                  </span>
                </div>
              </div>

              <input
                id={`split-${j.id}`}
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={val}
                onChange={(e) => onChangeSplit(j.id, parseFloat(e.target.value))}
                className="w-full accent-sky-700 cursor-pointer"
              />

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>0.10 · {rule?.lowSplitLabel ?? 'Lower'}</span>
                <span>{rule?.highSplitLabel ?? 'Higher'} · 0.90</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-slate-200 space-y-2.5">
        {!predictionUnlocked ? (
          <button
            type="button"
            onClick={onOpenPredictModal}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors"
          >
            <Lock className="w-4 h-4" />
            <span>Step 2: Predict Bottleneck to Unlock Run</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunComparison}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-sky-700 text-white hover:bg-sky-800 transition-colors"
          >
            <Play className="w-4 h-4" />
            <span>Run &amp; Compare vs AI Baseline</span>
          </button>
        )}
      </div>
    </div>
  );
};

import React from 'react';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, XCircle } from 'lucide-react';
import { compareSimMetrics } from '../sim/metrics';
import type { ScenarioConfig, SimMetrics } from '../sim/types';

interface CompareViewProps {
  scenario: ScenarioConfig;
  baselineMetrics: SimMetrics;
  studentMetrics: SimMetrics;
  onOpenExplainModal: () => void;
  alreadyExplained: boolean;
}

interface MetricRowProps {
  label: string;
  unit: string;
  baselineDisplay: string;
  studentDisplay: string;
  deltaDisplay: string;
  improved: boolean;
  neutral?: boolean;
}

const MetricRow: React.FC<MetricRowProps> = ({
  label,
  unit,
  baselineDisplay,
  studentDisplay,
  deltaDisplay,
  improved,
  neutral,
}) => {
  return (
    <tr className="border-t border-slate-100">
      <td className="py-3 pr-4">
        <div className="text-sm font-medium text-slate-900">{label}</div>
        <div className="text-xs text-slate-500">{unit}</div>
      </td>
      <td className="py-3 px-3 text-right font-mono text-sm text-slate-600 tabular-nums">
        {baselineDisplay}
      </td>
      <td className="py-3 px-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
        {studentDisplay}
      </td>
      <td className="py-3 pl-3 text-right font-mono text-xs font-semibold tabular-nums">
        <span
          className={`inline-flex items-center gap-1 ${
            neutral
              ? 'text-slate-500'
              : improved
                ? 'text-emerald-700'
                : 'text-red-700'
          }`}
        >
          {!neutral &&
            (improved ? (
              <ArrowDownRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ))}
          <span>{deltaDisplay}</span>
        </span>
      </td>
    </tr>
  );
};

export const CompareView: React.FC<CompareViewProps> = ({
  scenario,
  baselineMetrics,
  studentMetrics,
  onOpenExplainModal,
  alreadyExplained,
}) => {
  const cmp = compareSimMetrics(studentMetrics, baselineMetrics);

  const emsImproved =
    studentMetrics.emergencyTravelTicks !== null &&
    (baselineMetrics.emergencyTravelTicks === null ||
      studentMetrics.emergencyTravelTicks < baselineMetrics.emergencyTravelTicks);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Matched-Seed Side-by-Side Comparison
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Seed <span className="font-mono">{scenario.seed}</span> ·{' '}
            <span className="font-mono">{scenario.totalTicks}</span> ticks · AI Teaching Baseline (not a state-of-the-art optimizer)
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold">
          {cmp.studentSolved ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Passed: Spillback Eliminated</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <XCircle className="w-4 h-4" />
              <span>Spillback or Delay Remains</span>
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-500 border-b border-slate-200">
              <th className="pb-2.5 pr-4">System Outcome</th>
              <th className="pb-2.5 px-3 text-right">AI Baseline</th>
              <th className="pb-2.5 px-3 text-right">Your Plan</th>
              <th className="pb-2.5 pl-3 text-right">Delta</th>
            </tr>
          </thead>
          <tbody>
            <MetricRow
              label="Spillback Events"
              unit="Blocked edge-ticks (target: 0)"
              baselineDisplay={String(baselineMetrics.spillbackEvents)}
              studentDisplay={String(studentMetrics.spillbackEvents)}
              deltaDisplay={
                cmp.spillbackDelta === 0
                  ? '0'
                  : `${cmp.spillbackDelta > 0 ? '+' : ''}${cmp.spillbackDelta}`
              }
              improved={studentMetrics.spillbackEvents === 0}
            />
            <MetricRow
              label="Average Delay"
              unit="Mean ticks queued per vehicle"
              baselineDisplay={`${baselineMetrics.avgDelayTicks.toFixed(2)} t`}
              studentDisplay={`${studentMetrics.avgDelayTicks.toFixed(2)} t`}
              deltaDisplay={`${cmp.avgDelayDelta > 0 ? '+' : ''}${cmp.avgDelayDelta.toFixed(2)} t`}
              improved={cmp.avgDelayDelta < 0}
              neutral={cmp.avgDelayDelta === 0}
            />
            <MetricRow
              label="Total Throughput"
              unit="Vehicles exited network"
              baselineDisplay={String(baselineMetrics.throughputTotal)}
              studentDisplay={String(studentMetrics.throughputTotal)}
              deltaDisplay={`${cmp.throughputDelta > 0 ? '+' : ''}${cmp.throughputDelta}`}
              improved={cmp.throughputDelta >= 0 && studentMetrics.throughputTotal > baselineMetrics.throughputTotal}
              neutral={cmp.throughputDelta === 0}
            />
            <MetricRow
              label="Emergency Transit"
              unit="Ticks from spawn to exit"
              baselineDisplay={
                baselineMetrics.emergencyTravelTicks !== null
                  ? `${baselineMetrics.emergencyTravelTicks} t`
                  : 'Stalled'
              }
              studentDisplay={
                studentMetrics.emergencyTravelTicks !== null
                  ? `${studentMetrics.emergencyTravelTicks} t`
                  : 'Stalled'
              }
              deltaDisplay={
                cmp.emergencyDelta !== null
                  ? `${cmp.emergencyDelta > 0 ? '+' : ''}${cmp.emergencyDelta} t`
                  : emsImproved
                    ? 'Cleared'
                    : 'No gain'
              }
              improved={emsImproved}
              neutral={cmp.emergencyDelta === 0}
            />
          </tbody>
        </table>
      </div>

      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          {cmp.studentSolved
            ? scenario.id === 'scenario-1'
              ? 'Your plan eliminated spillback and cleared the emergency corridor. Submit a causal explanation to unlock Scenario 2.'
              : 'Your fix generalized to the unseen city layout with zero hints. Record your causal explanation to complete the transfer log.'
            : 'Goal: Achieve 0 spillback events, lower average delay, higher throughput, and faster emergency transit.'}
        </p>

        <button
          type="button"
          disabled={!cmp.studentSolved}
          onClick={onOpenExplainModal}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            cmp.studentSolved
              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
          }`}
        >
          {alreadyExplained
            ? 'Update Causal Explanation'
            : 'Step 4: Explain & Log Result'}
        </button>
      </div>
    </div>
  );
};

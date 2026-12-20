import React from 'react';
import { Download, Trash2, X } from 'lucide-react';
import type { LearningStep, PilotLogEntry, StepDurations } from '../sim/types';

const TIME_COLUMNS: { key: LearningStep; header: string }[] = [
  { key: 'diagnose', header: 'timeSpent_diagnoseMs' },
  { key: 'predict', header: 'timeSpent_predictMs' },
  { key: 'intervene', header: 'timeSpent_interveneMs' },
  { key: 'explain', header: 'timeSpent_explainMs' },
];

function totalTimeMs(durations: StepDurations | undefined): number | null {
  if (!durations) return null;
  const total = Object.values(durations).reduce<number>(
    (sum, v) => sum + (typeof v === 'number' ? v : 0),
    0,
  );
  return total > 0 ? total : null;
}

function formatDuration(ms: number | null): string {
  if (ms === null) return '—';
  const minutes = ms / 60000;
  return minutes >= 10 ? `${minutes.toFixed(0)}m` : `${minutes.toFixed(1)}m`;
}

interface PilotExportProps {
  isOpen: boolean;
  logs: PilotLogEntry[];
  onClose: () => void;
  onClearLogs: () => void;
}

function escapeCsv(value: string | number | boolean | null): string {
  const str = value === null ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildPilotCsv(logs: PilotLogEntry[]): string {
  const headers = [
    'sessionId',
    'timestamp',
    'scenarioId',
    'attempt',
    'timeSpent_totalMs',
    ...TIME_COLUMNS.map((c) => c.header),
    'predictedBottleneck',
    'predictionCorrect',
    'mechanismChoice',
    'transferPassed',
    'explanationText',
    'student_avgDelayTicks',
    'baseline_avgDelayTicks',
    'student_throughputTotal',
    'baseline_throughputTotal',
    'student_emergencyTravelTicks',
    'baseline_emergencyTravelTicks',
    'student_spillbackEvents',
    'baseline_spillbackEvents',
  ];

  const rows = logs.map((entry) =>
    [
      entry.sessionId,
      entry.timestamp,
      entry.scenarioId,
      entry.attempt ?? 1,
      totalTimeMs(entry.timeSpentMs) ?? '',
      ...TIME_COLUMNS.map((c) => entry.timeSpentMs?.[c.key] ?? ''),
      entry.predictedBottleneck,
      entry.predictionCorrect,
      entry.mechanismChoice,
      entry.transferPassed,
      entry.explanationText,
      entry.studentMetrics.avgDelayTicks,
      entry.baselineMetrics.avgDelayTicks,
      entry.studentMetrics.throughputTotal,
      entry.baselineMetrics.throughputTotal,
      entry.studentMetrics.emergencyTravelTicks,
      entry.baselineMetrics.emergencyTravelTicks,
      entry.studentMetrics.spillbackEvents,
      entry.baselineMetrics.spillbackEvents,
    ]
      .map(escapeCsv)
      .join(','),
  );

  return [headers.join(','), ...rows].join('\n');
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const PilotExport: React.FC<PilotExportProps> = ({
  isOpen,
  logs,
  onClose,
  onClearLogs,
}) => {
  if (!isOpen) return null;

  const predictionAccuracy =
    logs.length > 0
      ? Math.round(
          (logs.filter((l) => l.predictionCorrect).length / logs.length) * 100,
        )
      : 0;
  const transferPassCount = logs.filter(
    (l) => l.scenarioId === 'scenario-2' && l.transferPassed,
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-export-title"
    >
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="pilot-export-title"
              className="text-lg font-semibold text-slate-900"
            >
              Pilot Evaluation &amp; Session Export
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Learning Outcomes and System Outcomes are recorded separately for empirical evaluation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pilot Export"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-200 pb-5">
            <div>
              <div className="text-xs text-slate-500">Logged Runs</div>
              <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {logs.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                Pre-Run Prediction Accuracy
              </div>
              <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {predictionAccuracy}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                Unseen Scenario 2 Transfers Passed
              </div>
              <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
                {transferPassCount}
              </div>
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No pilot sessions logged yet. Complete Steps 1–4 in Scenario 1 or Scenario 2 to record an entry.
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  Learning Outcomes (Diagnostic &amp; Transfer)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Scenario</th>
                        <th className="py-2.5 px-3">Attempt</th>
                        <th className="py-2.5 px-3">Predicted Road</th>
                        <th className="py-2.5 px-3">Prediction</th>
                        <th className="py-2.5 px-3">Mechanism</th>
                        <th className="py-2.5 px-3">Transfer</th>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Causal Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((entry, idx) => (
                        <tr key={`${entry.sessionId}-${entry.scenarioId}-${idx}`}>
                          <td className="py-2.5 px-3 font-mono text-slate-900 whitespace-nowrap">
                            {entry.scenarioId}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-900">
                            {entry.attempt ?? 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-900">
                            {entry.predictedBottleneck}
                          </td>
                          <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            <span
                              className={
                                entry.predictionCorrect
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }
                            >
                              {entry.predictionCorrect ? 'Accurate' : 'Missed'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {entry.mechanismChoice}
                          </td>
                          <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                            <span
                              className={
                                entry.transferPassed
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                              }
                            >
                              {entry.transferPassed ? 'Passed' : 'Pending'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-900 whitespace-nowrap">
                            {formatDuration(totalTimeMs(entry.timeSpentMs))}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate">
                            {entry.explanationText}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">
                  System Outcomes (Student Plan vs AI Baseline)
                </h3>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Scenario</th>
                        <th className="py-2.5 px-3 text-right">Avg Delay (You / AI)</th>
                        <th className="py-2.5 px-3 text-right">Throughput (You / AI)</th>
                        <th className="py-2.5 px-3 text-right">EMS Ticks (You / AI)</th>
                        <th className="py-2.5 px-3 text-right">Spillback (You / AI)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {logs.map((entry, idx) => (
                        <tr key={`sys-${entry.sessionId}-${entry.scenarioId}-${idx}`}>
                          <td className="py-2.5 px-3 text-slate-900 whitespace-nowrap">
                            {entry.scenarioId}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-900">
                            {entry.studentMetrics.avgDelayTicks} /{' '}
                            {entry.baselineMetrics.avgDelayTicks}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-900">
                            {entry.studentMetrics.throughputTotal} /{' '}
                            {entry.baselineMetrics.throughputTotal}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-900">
                            {entry.studentMetrics.emergencyTravelTicks ?? '—'} /{' '}
                            {entry.baselineMetrics.emergencyTravelTicks ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-900">
                            {entry.studentMetrics.spillbackEvents} /{' '}
                            {entry.baselineMetrics.spillbackEvents}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={onClearLogs}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg border border-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Session Log</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() =>
                triggerDownload(
                  'gridlock-pilot-logs.csv',
                  buildPilotCsv(logs),
                  'text/csv;charset=utf-8',
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              disabled={logs.length === 0}
              onClick={() =>
                triggerDownload(
                  'gridlock-pilot-logs.json',
                  JSON.stringify(logs, null, 2),
                  'application/json;charset=utf-8',
                )
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

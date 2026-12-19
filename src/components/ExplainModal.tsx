import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { ScenarioConfig } from '../sim/types';

interface ExplainModalProps {
  isOpen: boolean;
  scenario: ScenarioConfig;
  initialText: string;
  onSubmitExplanation: (explanationText: string) => void;
  onClose: () => void;
}

export const ExplainModal: React.FC<ExplainModalProps> = ({
  isOpen,
  scenario,
  initialText,
  onSubmitExplanation,
  onClose,
}) => {
  const [text, setText] = useState(initialText);

  // The modal stays mounted while closed, so re-sync the textarea each time it
  // opens. Otherwise text typed for one scenario leaks into the next one (and
  // survives a scenario restart).
  useEffect(() => {
    if (isOpen) setText(initialText);
  }, [isOpen, initialText]);

  if (!isOpen) return null;

  const trimmedLength = text.trim().length;
  const isValid = trimmedLength >= 20;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="explain-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-emerald-700">
              Step 4 · Causal Explanation Gate
            </p>
            <h2
              id="explain-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Explain Why Your Signal Plan Worked
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700">
            {scenario.id === 'scenario-1'
              ? 'Before unlocking Scenario 2 (an unseen 5-junction city with all hints disabled), write a brief causal explanation of how your split changes stopped queue spillback from blocking J1.'
              : 'Document why your adjustments succeeded on this unseen topology despite the road closure and shifted bottleneck.'}
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="causal-explanation-input"
              className="block text-sm font-semibold text-slate-900"
            >
              Causal Explanation (minimum 20 characters)
            </label>
            <textarea
              id="causal-explanation-input"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Example: Metering J2 below 4 cars/tick kept R2 under its max queue of 6, while shifting J1 sent excess north demand onto the R4-R6 bypass so R1 never backed up into J1."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-700 focus:outline-none"
            />
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
              <span>{trimmedLength} / 20 min characters</span>
              {isValid && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-sans font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Ready to submit</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 rounded-lg border border-slate-200 bg-white transition-colors whitespace-nowrap shrink-0"
          >
            Back
          </button>
          <button
            type="button"
            disabled={!isValid}
            onClick={() => {
              if (isValid) {
                onSubmitExplanation(text.trim());
              }
            }}
            className={`px-5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isValid
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {scenario.id === 'scenario-1'
              ? 'Submit & Unlock Scenario 2'
              : 'Save Transfer Explanation'}
          </button>
        </div>
      </div>
    </div>
  );
};

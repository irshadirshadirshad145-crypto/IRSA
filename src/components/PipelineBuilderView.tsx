import React from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Code2,
  RotateCcw,
} from 'lucide-react';
import {
  CleaningStepConfig,
  Dataset,
  NumericImputeStrategy,
  PipelineExecutionResult,
  TextCasingMode,
  TextImputeStrategy,
} from '../types/data';

interface PipelineBuilderViewProps {
  dataset: Dataset;
  steps: CleaningStepConfig[];
  result: PipelineExecutionResult;
  onUpdateStep: (stepId: string, patch: Partial<CleaningStepConfig>) => void;
  onMoveStep: (index: number, direction: -1 | 1) => void;
  onToggleAll: (enabled: boolean) => void;
  onResetDefaults: () => void;
  onViewReport: () => void;
  onViewCode: () => void;
}

export const PipelineBuilderView: React.FC<PipelineBuilderViewProps> = ({
  dataset,
  steps,
  result,
  onUpdateStep,
  onMoveStep,
  onToggleAll,
  onResetDefaults,
  onViewReport,
  onViewCode,
}) => {
  const enabledCount = steps.filter((s) => s.enabled).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Automated Cleaning Pipeline
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Configure repeatable preprocessing rules. Changes execute deterministically on{' '}
            <span className="font-mono text-slate-800">{dataset.fileName}</span> and immediately sync to your report and Python, Excel, and Power BI scripts.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Rules
          </button>
          <button
            type="button"
            onClick={onViewCode}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <Code2 className="w-3.5 h-3.5" />
            Export Script
          </button>
          <button
            type="button"
            onClick={onViewReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            Open Report
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Execution Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-slate-500 block">Active Steps</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {enabledCount} / {steps.length}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
          <div>
            <span className="text-xs text-slate-500 block">Rows Removed</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {result.totalRowsRemoved}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
          <div>
            <span className="text-xs text-slate-500 block">Cells Repaired</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {result.totalCellsModified}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
          <div>
            <span className="text-xs text-slate-500 block">Output Completeness</span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {result.cleanedProfile.completenessRate.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleAll(true)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
          >
            Enable All
          </button>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={() => onToggleAll(false)}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
          >
            Disable All
          </button>
        </div>
      </div>

      {/* Pipeline Steps List (Flat single-elevation surface separated by hairline dividers) */}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {steps.map((step, index) => {
          const audit = result.auditLog.find((a) => a.stepId === step.id);

          return (
            <div
              key={step.id}
              className={`p-5 transition-colors ${step.enabled ? 'bg-white' : 'bg-slate-50/70'}`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                {/* Step Index, Toggle & Description */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={step.enabled}
                    aria-label={`Toggle ${step.title}`}
                    onClick={() => onUpdateStep(step.id, { enabled: !step.enabled })}
                    className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                      step.enabled
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-slate-300 text-transparent hover:border-slate-400'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <h3
                        className={`text-sm font-semibold ${
                          step.enabled ? 'text-slate-900' : 'text-slate-500'
                        }`}
                      >
                        {step.title}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 max-w-2xl">
                      {step.description}
                    </p>

                    {/* Configurable Step Parameters */}
                    {step.enabled && (
                      <div className="mt-3.5 flex flex-wrap items-center gap-4 text-xs">
                        {step.type === 'remove_duplicates' && (
                          <>
                            <label className="flex items-center gap-2 text-slate-600">
                              <span>Match Mode</span>
                              <select
                                value={step.dedupeMode || 'exact'}
                                onChange={(e) =>
                                  onUpdateStep(step.id, {
                                    dedupeMode: e.target.value as 'exact' | 'key_column',
                                  })
                                }
                                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-700"
                              >
                                <option value="exact">Exact Row Match</option>
                                <option value="key_column">By Key Column</option>
                              </select>
                            </label>

                            {step.dedupeMode === 'key_column' && (
                              <label className="flex items-center gap-2 text-slate-600">
                                <span>Key Column</span>
                                <select
                                  value={step.dedupeKeyColumn || dataset.columns[0]}
                                  onChange={(e) =>
                                    onUpdateStep(step.id, { dedupeKeyColumn: e.target.value })
                                  }
                                  className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-700"
                                >
                                  {dataset.columns.map((col) => (
                                    <option key={col} value={col}>
                                      {col}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </>
                        )}

                        {step.type === 'handle_missing' && (
                          <>
                            <label className="flex items-center gap-2 text-slate-600">
                              <span>Numeric Strategy</span>
                              <select
                                value={step.numericImpute || 'median'}
                                onChange={(e) =>
                                  onUpdateStep(step.id, {
                                    numericImpute: e.target.value as NumericImputeStrategy,
                                  })
                                }
                                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-700"
                              >
                                <option value="median">Fill with Median</option>
                                <option value="mean">Fill with Mean</option>
                                <option value="zero">Fill with Zero (0)</option>
                                <option value="drop">Drop Incomplete Rows</option>
                              </select>
                            </label>

                            <label className="flex items-center gap-2 text-slate-600">
                              <span>Text / Category Strategy</span>
                              <select
                                value={step.textImpute || 'mode'}
                                onChange={(e) =>
                                  onUpdateStep(step.id, {
                                    textImpute: e.target.value as TextImputeStrategy,
                                  })
                                }
                                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-700"
                              >
                                <option value="mode">Fill with Mode (Most Common)</option>
                                <option value="unknown">Fill with "Unknown"</option>
                                <option value="drop">Drop Incomplete Rows</option>
                              </select>
                            </label>
                          </>
                        )}

                        {step.type === 'trim_and_case' && (
                          <label className="flex items-center gap-2 text-slate-600">
                            <span>Casing Format</span>
                            <select
                              value={step.casingMode || 'title'}
                              onChange={(e) =>
                                onUpdateStep(step.id, {
                                  casingMode: e.target.value as TextCasingMode,
                                })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-700"
                            >
                              <option value="title">Title Case (Preserve Acronyms)</option>
                              <option value="trim_only">Trim Whitespace Only</option>
                              <option value="upper">UPPERCASE</option>
                              <option value="lower">lowercase</option>
                            </select>
                          </label>
                        )}

                        {step.type === 'standardize_dates' && (
                          <label className="flex items-center gap-2 text-slate-600">
                            <span>Output Format</span>
                            <select
                              value={step.dateOutputFormat || 'YYYY-MM-DD'}
                              onChange={(e) =>
                                onUpdateStep(step.id, {
                                  dateOutputFormat: e.target.value as 'YYYY-MM-DD' | 'MM/DD/YYYY',
                                })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-700"
                            >
                              <option value="YYYY-MM-DD">ISO 8601 (YYYY-MM-DD)</option>
                              <option value="MM/DD/YYYY">US Standard (MM/DD/YYYY)</option>
                            </select>
                          </label>
                        )}

                        {step.type === 'clean_numbers' && (
                          <label className="flex items-center gap-2 text-slate-600">
                            <span>Decimal Precision</span>
                            <select
                              value={step.roundDecimals ?? 2}
                              onChange={(e) =>
                                onUpdateStep(step.id, { roundDecimals: Number(e.target.value) })
                              }
                              className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-700"
                            >
                              <option value={0}>0 decimals</option>
                              <option value={2}>2 decimals</option>
                              <option value={4}>4 decimals</option>
                            </select>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Impact Readout & Reorder Controls */}
                <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0 pl-8 lg:pl-0">
                  <div className="text-left lg:text-right">
                    <p
                      className={`text-xs font-medium ${
                        !step.enabled
                          ? 'text-slate-400'
                          : audit && (audit.rowsRemoved > 0 || audit.cellsModified > 0)
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {audit?.summary || 'Ready'}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                      {audit ? `${audit.cellsModified} cells · ${audit.rowsRemoved} rows` : '—'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMoveStep(index, -1)}
                      aria-label={`Move ${step.title} up`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === steps.length - 1}
                      onClick={() => onMoveStep(index, 1)}
                      aria-label={`Move ${step.title} down`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

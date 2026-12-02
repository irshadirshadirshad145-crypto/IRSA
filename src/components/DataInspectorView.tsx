import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ColumnProfile,
  Dataset,
  IssueKind,
  PipelineExecutionResult,
} from '../types/data';
import { isMissingValue } from '../utils/dataEngine';

interface DataInspectorViewProps {
  dataset: Dataset;
  result: PipelineExecutionResult;
  onGoToPipeline: () => void;
  onGoToReport: () => void;
}

type TableMode = 'raw' | 'cleaned' | 'diff';
type IssueFilter = 'all' | 'issues' | IssueKind;

export const DataInspectorView: React.FC<DataInspectorViewProps> = ({
  dataset,
  result,
  onGoToPipeline,
  onGoToReport,
}) => {
  const [tableMode, setTableMode] = useState<TableMode>('diff');
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColumn, setSelectedColumn] = useState<string>(dataset.columns[0] || '');

  const activeProfile = tableMode === 'cleaned' ? result.cleanedProfile : result.rawProfile;

  const selectedColProfile: ColumnProfile | undefined = useMemo(() => {
    return (
      activeProfile.columns.find((c) => c.name === selectedColumn) || activeProfile.columns[0]
    );
  }, [activeProfile.columns, selectedColumn]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    if (tableMode === 'cleaned') {
      return result.cleanedRows
        .map((row, idx) => ({
          displayIndex: idx + 1,
          sourceIndex: result.cleanedSourceIndices[idx],
          row,
          diag: result.cleanedProfile.rowDiagnostics[idx],
          removed: false,
        }))
        .filter((entry) => {
          if (issueFilter === 'issues' && entry.diag.issueKinds.length === 0) return false;
          if (
            (issueFilter === 'missing' || issueFilter === 'duplicate' || issueFilter === 'inconsistent') &&
            !entry.diag.issueKinds.includes(issueFilter)
          ) {
            return false;
          }
          if (!q) return true;
          return dataset.columns.some((col) =>
            String(entry.row[col] ?? '')
              .toLowerCase()
              .includes(q)
          );
        });
    }

    // Raw or Diff mode iterates over original raw rows so removed duplicates & cell diffs remain visible
    return dataset.rows
      .map((row, idx) => ({
        displayIndex: idx + 1,
        sourceIndex: idx,
        row,
        diag: result.rawProfile.rowDiagnostics[idx],
        removed: result.removedSourceRowIndices.has(idx),
      }))
      .filter((entry) => {
        if (issueFilter === 'issues' && entry.diag.issueKinds.length === 0) return false;
        if (
          (issueFilter === 'missing' || issueFilter === 'duplicate' || issueFilter === 'inconsistent') &&
          !entry.diag.issueKinds.includes(issueFilter)
        ) {
          return false;
        }
        if (!q) return true;
        return dataset.columns.some((col) => {
          const rawStr = String(entry.row[col] ?? '').toLowerCase();
          const change = result.cellChangesBySourceRow[entry.sourceIndex]?.[col];
          const afterStr = change ? String(change.after ?? '').toLowerCase() : '';
          return rawStr.includes(q) || afterStr.includes(q);
        });
      });
  }, [dataset.columns, dataset.rows, issueFilter, result, searchQuery, tableMode]);

  const rawTotalIssues =
    result.rawProfile.missingCells +
    result.rawProfile.duplicateRows +
    result.rawProfile.inconsistentCells;

  const remainingIssues =
    result.cleanedProfile.missingCells +
    result.cleanedProfile.duplicateRows +
    result.cleanedProfile.inconsistentCells;

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {dataset.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            {dataset.description}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onGoToPipeline}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Configure Pipeline
          </button>
          <button
            type="button"
            onClick={onGoToReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
          >
            View Summary Report
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4-Column Quality Overview Strip (Flat container with hairline dividers, no nested cards) */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Records (Raw → Clean)</p>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {result.cleanedProfile.rowCount}
            </span>
            <span className="text-xs text-slate-500">
              from {result.rawProfile.rowCount}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {result.totalRowsRemoved} duplicate or invalid rows removed
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Missing Values Detected</p>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {result.rawProfile.missingCells}
            </span>
            <span className="text-xs text-emerald-700 font-medium">
              {result.cleanedProfile.missingCells} remaining
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Completeness {result.rawProfile.completenessRate.toFixed(1)}% → {result.cleanedProfile.completenessRate.toFixed(1)}%
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Duplicate Records</p>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {result.rawProfile.duplicateRows}
            </span>
            <span className="text-xs text-emerald-700 font-medium">
              {result.cleanedProfile.duplicateRows} remaining
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Exact and key-matched duplicates audited
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Inconsistent Formats</p>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-slate-900">
              {result.rawProfile.inconsistentCells}
            </span>
            <span className="text-xs text-emerald-700 font-medium">
              {result.cleanedProfile.inconsistentCells} remaining
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Dates, currencies, whitespace & casing fixed
          </p>
        </div>
      </div>

      {/* Main Inspector Workspace: Dense Grid + Right Column Profiler */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Data Grid Panel */}
        <div className="xl:col-span-9 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Grid Controls Toolbar */}
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* View Mode Segmented Control */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Dataset View Mode"
                className="inline-flex items-center p-0.5 bg-slate-100 rounded-md"
              >
                {(
                  [
                    { id: 'diff', label: 'Before / After Diff' },
                    { id: 'raw', label: 'Raw Input' },
                    { id: 'cleaned', label: 'Cleaned Output' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={tableMode === mode.id}
                    onClick={() => setTableMode(mode.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                      tableMode === mode.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {/* Issue Filter Segmented Control */}
              <div className="inline-flex items-center gap-1 text-xs">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'issues', label: `Issues (${rawTotalIssues})` },
                    { id: 'missing', label: 'Missing' },
                    { id: 'duplicate', label: 'Duplicates' },
                    { id: 'inconsistent', label: 'Inconsistent' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setIssueFilter(f.id)}
                    className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                      issueFilter === f.id
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-56 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rows..."
                aria-label="Filter table rows"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
              />
            </div>
          </div>

          {/* Legend Strip */}
          <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                Inconsistent / Missing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Copy className="w-3.5 h-3.5 text-red-600" />
                Duplicate Row Removed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Cleaned Transformation
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-500">
              Showing {filteredEntries.length} of {tableMode === 'cleaned' ? result.cleanedRows.length : dataset.rows.length} rows
            </span>
          </div>

          {/* Data Table */}
          {filteredEntries.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-slate-900">
                No rows match your current filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {tableMode === 'cleaned' && issueFilter !== 'all'
                  ? `Your cleaning pipeline resolved anomalies — ${remainingIssues} issues remain.`
                  : 'Try clearing the search query or switching back to All rows.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIssueFilter('all');
                  setSearchQuery('');
                }}
                className="mt-4 px-3.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-xs font-semibold text-slate-500 font-mono tabular-nums w-12">
                      #
                    </th>
                    {dataset.columns.map((col) => {
                      const colProf = activeProfile.columns.find((c) => c.name === col);
                      const isNumeric =
                        colProf?.semanticType === 'number' || colProf?.semanticType === 'currency';
                      const isSelected = selectedColProfile?.name === col;
                      return (
                        <th
                          key={col}
                          onClick={() => setSelectedColumn(col)}
                          className={`py-2.5 px-3 text-xs font-semibold cursor-pointer select-none whitespace-nowrap transition-colors ${
                            isNumeric ? 'text-right' : 'text-left'
                          } ${
                            isSelected
                              ? 'text-blue-800 bg-blue-50/70'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className={`flex items-center gap-1.5 ${isNumeric ? 'justify-end' : 'justify-start'}`}>
                            <span>{col}</span>
                            {colProf && colProf.missingCount + colProf.inconsistentCount > 0 && (
                              <span className="text-[11px] font-mono font-normal text-amber-700">
                                ({colProf.missingCount + colProf.inconsistentCount})
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {filteredEntries.map((entry) => {
                    const isRemoved = tableMode === 'diff' && entry.removed;
                    const rowChanges = result.cellChangesBySourceRow[entry.sourceIndex] || {};

                    return (
                      <tr
                        key={`${tableMode}-${entry.sourceIndex}-${entry.displayIndex}`}
                        className={`transition-colors ${
                          isRemoved
                            ? 'bg-red-50/60 text-slate-500'
                            : entry.diag.isDuplicate && tableMode === 'raw'
                              ? 'bg-red-50/40'
                              : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <span>{entry.displayIndex}</span>
                            {isRemoved && (
                              <span className="text-[10px] font-sans font-semibold text-red-700">
                                DEL
                              </span>
                            )}
                          </div>
                        </td>

                        {dataset.columns.map((col) => {
                          const colProf = activeProfile.columns.find((c) => c.name === col);
                          const isNumeric =
                            colProf?.semanticType === 'number' || colProf?.semanticType === 'currency';
                          const rawVal = entry.row[col];
                          const change = rowChanges[col];
                          const cellIssue = entry.diag.cellIssues[col];

                          if (tableMode === 'diff' && !isRemoved && change) {
                            return (
                              <td
                                key={col}
                                onClick={() => setSelectedColumn(col)}
                                title={`${change.stepTitle}: "${change.before ?? 'empty'}" → "${change.after ?? ''}"`}
                                className={`py-2 px-3 whitespace-nowrap cursor-pointer bg-emerald-50/50 ${
                                  isNumeric ? 'text-right font-mono tabular-nums' : ''
                                }`}
                              >
                                <div className={`flex flex-col ${isNumeric ? 'items-end' : 'items-start'}`}>
                                  <span className="text-[11px] line-through text-slate-400 font-mono">
                                    {isMissingValue(change.before) ? 'empty' : String(change.before)}
                                  </span>
                                  <span className="text-emerald-800 font-medium">
                                    {typeof change.after === 'number' && colProf?.semanticType === 'currency'
                                      ? change.after.toLocaleString('en-US', {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })
                                      : String(change.after ?? '')}
                                  </span>
                                </div>
                              </td>
                            );
                          }

                          const missing = isMissingValue(rawVal);
                          const showWarn = !isRemoved && Boolean(cellIssue);

                          return (
                            <td
                              key={col}
                              onClick={() => setSelectedColumn(col)}
                              title={cellIssue ? cellIssue.detail : undefined}
                              className={`py-2.5 px-3 whitespace-nowrap cursor-pointer ${
                                isNumeric ? 'text-right font-mono tabular-nums' : ''
                              } ${isRemoved ? 'line-through text-red-700/70' : ''} ${
                                showWarn && !isRemoved
                                  ? cellIssue.kind === 'missing'
                                    ? 'bg-red-50/60 text-red-700'
                                    : 'bg-amber-50/60 text-amber-900'
                                  : 'text-slate-800'
                              }`}
                            >
                              {missing ? (
                                <span className="text-xs font-mono text-red-700">
                                  {rawVal === '' || rawVal === null ? 'NULL' : String(rawVal)}
                                </span>
                              ) : typeof rawVal === 'number' && colProf?.semanticType === 'currency' ? (
                                rawVal.toLocaleString('en-US', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })
                              ) : (
                                String(rawVal)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column Profiler Inspector (Single Flat Surface) */}
        <aside className="xl:col-span-3 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500">Column Profile</p>
            <h2 className="mt-1 text-base font-bold text-slate-900 truncate">
              {selectedColProfile?.name || 'Select a column'}
            </h2>
            {selectedColProfile && (
              <p className="mt-0.5 text-xs text-slate-500">
                Type: <span className="text-slate-800 font-medium capitalize">{selectedColProfile.semanticType}</span>
                <span aria-hidden="true"> · </span>
                View: <span className="text-slate-800 font-medium">{tableMode === 'cleaned' ? 'Cleaned' : 'Raw'}</span>
              </p>
            )}
          </div>

          {selectedColProfile && (
            <>
              <div className="border-t border-slate-200 pt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Completeness</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {selectedColProfile.completenessRate.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-700 rounded-full transition-transform duration-200"
                    style={{ width: `${selectedColProfile.completenessRate}%` }}
                  />
                </div>

                <div className="pt-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Missing Cells</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        selectedColProfile.missingCount > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedColProfile.missingCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Format Anomalies</span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        selectedColProfile.inconsistentCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {selectedColProfile.inconsistentCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Unique Values</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {selectedColProfile.uniqueCount}
                    </span>
                  </div>
                  {selectedColProfile.mode && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Most Frequent</span>
                      <span className="font-mono text-slate-900 truncate">
                        {selectedColProfile.mode}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {selectedColProfile.mean !== undefined && (
                <div className="border-t border-slate-200 pt-4 space-y-2 text-xs">
                  <p className="font-medium text-slate-700">Numeric Distribution</p>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Mean</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {selectedColProfile.mean.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Median</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {selectedColProfile.median?.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Min / Max</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {selectedColProfile.min?.toLocaleString('en-US', { maximumFractionDigits: 0 })} /{' '}
                      {selectedColProfile.max?.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs font-medium text-slate-700 mb-2">Column Quick Switch</p>
                <div className="space-y-1">
                  {activeProfile.columns.map((c) => {
                    const issues = c.missingCount + c.inconsistentCount;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedColumn(c.name)}
                        className={`w-full flex items-center justify-between px-2 py-1.5 text-xs rounded transition-colors ${
                          selectedColProfile.name === c.name
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{c.name}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            selectedColProfile.name === c.name
                              ? 'text-slate-300'
                              : issues > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {issues > 0 ? `${issues} issues` : 'Clean'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};

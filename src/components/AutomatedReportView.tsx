import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import { Dataset, PipelineExecutionResult } from '../types/data';
import {
  exportCleanedCsv,
  exportExcelReport,
  parseFlexibleDate,
  parseNumericValue,
} from '../utils/dataEngine';

interface AutomatedReportViewProps {
  dataset: Dataset;
  result: PipelineExecutionResult;
}

export const AutomatedReportView: React.FC<AutomatedReportViewProps> = ({
  dataset,
  result,
}) => {
  const numericCols = useMemo(
    () =>
      result.cleanedProfile.columns
        .filter((c) => c.semanticType === 'currency' || c.semanticType === 'number')
        .map((c) => c.name),
    [result.cleanedProfile.columns]
  );

  const categoryCols = useMemo(
    () =>
      result.cleanedProfile.columns
        .filter((c) => c.semanticType === 'category' || c.semanticType === 'text')
        .map((c) => c.name),
    [result.cleanedProfile.columns]
  );

  const [selectedMetric, setSelectedMetric] = useState<string>(
    dataset.primaryMetricColumn || numericCols[0] || ''
  );
  const [selectedCategory, setSelectedCategory] = useState<string>(
    dataset.primaryCategoryColumn || categoryCols[0] || ''
  );
  const [compareRaw, setCompareRaw] = useState<boolean>(false);

  const metricCol = numericCols.includes(selectedMetric)
    ? selectedMetric
    : dataset.primaryMetricColumn || numericCols[0] || '';
  const categoryCol = categoryCols.includes(selectedCategory)
    ? selectedCategory
    : dataset.primaryCategoryColumn || categoryCols[0] || '';
  const dateCol =
    dataset.primaryDateColumn ||
    result.cleanedProfile.columns.find((c) => c.semanticType === 'date')?.name ||
    '';

  const isCurrency =
    result.cleanedProfile.columns.find((c) => c.name === metricCol)?.semanticType === 'currency';

  const formatMetric = (val: number) => {
    if (isCurrency) {
      return `$${val.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    }
    return val.toLocaleString('en-US', { maximumFractionDigits: 1 });
  };

  const kpis = useMemo(() => {
    const cleanedVals = metricCol
      ? result.cleanedRows
          .map((r) => parseNumericValue(r[metricCol]))
          .filter((v): v is number => v !== null)
      : [];
    const rawVals = metricCol
      ? dataset.rows
          .map((r) => parseNumericValue(r[metricCol]))
          .filter((v): v is number => v !== null)
      : [];

    const cleanedTotal = cleanedVals.reduce((s, v) => s + v, 0);
    const rawTotal = rawVals.reduce((s, v) => s + v, 0);
    const cleanedAvg = cleanedVals.length > 0 ? cleanedTotal / cleanedVals.length : 0;
    const totalDelta = cleanedTotal - rawTotal;

    return {
      cleanedTotal,
      rawTotal,
      cleanedAvg,
      totalDelta,
    };
  }, [dataset.rows, metricCol, result.cleanedRows]);

  // Category aggregation (Cleaned + optional Raw comparison)
  const categoryChartData = useMemo(() => {
    if (!categoryCol || !metricCol) return [];
    const map = new Map<string, { category: string; cleaned: number; raw: number; records: number }>();

    for (const row of result.cleanedRows) {
      const cat = String(row[categoryCol] ?? 'Unknown').trim() || 'Unknown';
      const val = parseNumericValue(row[metricCol]) || 0;
      const cur = map.get(cat) || { category: cat, cleaned: 0, raw: 0, records: 0 };
      cur.cleaned += val;
      cur.records += 1;
      map.set(cat, cur);
    }

    if (compareRaw) {
      for (const row of dataset.rows) {
        const rawCat = String(row[categoryCol] ?? 'Missing').trim() || 'Missing';
        const val = parseNumericValue(row[metricCol]) || 0;
        const cur = map.get(rawCat) || { category: rawCat, cleaned: 0, raw: 0, records: 0 };
        cur.raw += val;
        map.set(rawCat, cur);
      }
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        cleaned: Math.round(item.cleaned * 100) / 100,
        raw: Math.round(item.raw * 100) / 100,
      }))
      .sort((a, b) => b.cleaned - a.cleaned)
      .slice(0, 8);
  }, [categoryCol, compareRaw, dataset.rows, metricCol, result.cleanedRows]);

  // Time series trend by month or chronological date buckets
  const timeSeriesData = useMemo(() => {
    if (!dateCol || !metricCol) return [];
    const buckets = new Map<string, { period: string; total: number; records: number }>();

    for (const row of result.cleanedRows) {
      const iso = parseFlexibleDate(row[dateCol]);
      if (!iso) continue;
      // Group by YYYY-MM-DD or YYYY-MM if many distinct dates
      const key = result.cleanedRows.length > 40 ? iso.slice(0, 7) : iso;
      const val = parseNumericValue(row[metricCol]) || 0;
      const cur = buckets.get(key) || { period: key, total: 0, records: 0 };
      cur.total += val;
      cur.records += 1;
      buckets.set(key, cur);
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((item) => ({
        ...item,
        label: item.period.length === 10 ? item.period.slice(5) : item.period,
        total: Math.round(item.total * 100) / 100,
      }));
  }, [dateCol, metricCol, result.cleanedRows]);

  // Column data quality audit chart
  const qualityByColumn = useMemo(() => {
    return result.rawProfile.columns.map((rawCol) => {
      const cleanCol = result.cleanedProfile.columns.find((c) => c.name === rawCol.name);
      const rawIssues = rawCol.missingCount + rawCol.inconsistentCount;
      const remainingIssues = cleanCol ? cleanCol.missingCount + cleanCol.inconsistentCount : 0;
      return {
        column: rawCol.name,
        resolved: Math.max(0, rawIssues - remainingIssues),
        remaining: remainingIssues,
      };
    });
  }, [result.cleanedProfile.columns, result.rawProfile.columns]);

  const topSegment = categoryChartData[0];

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Automated Executive Summary · {dataset.fileName}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {dataset.name} Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generated from {result.cleanedProfile.rowCount} validated records after removing{' '}
            {result.totalRowsRemoved} duplicates/invalid rows and repairing {result.totalCellsModified} cells.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => exportCleanedCsv(result.cleanedRows, dataset.columns, dataset.fileName)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <Download className="w-3.5 h-3.5" />
            Cleaned CSV
          </button>
          <button
            type="button"
            onClick={() => exportExcelReport(dataset, result)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Dimension & Metric Controls */}
      {(numericCols.length > 0 || categoryCols.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {metricCol && (
              <label className="flex items-center gap-2 text-slate-600">
                <span className="font-medium">Primary Metric</span>
                <select
                  value={metricCol}
                  onChange={(e) => setSelectedMetric(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {numericCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {categoryCol && (
              <label className="flex items-center gap-2 text-slate-600">
                <span className="font-medium">Group Dimension</span>
                <select
                  value={categoryCol}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  {categoryCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCompareRaw((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              compareRaw
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {compareRaw ? 'Showing Raw vs. Cleaned' : 'Compare Against Raw Data'}
          </button>
        </div>
      )}

      {/* 4-Column Executive KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {metricCol ? `Cleaned Total ${metricCol}` : 'Validated Records'}
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metricCol ? formatMetric(kpis.cleanedTotal) : result.cleanedProfile.rowCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {metricCol
              ? `Raw total was ${formatMetric(kpis.rawTotal)} (${kpis.totalDelta >= 0 ? '+' : ''}${formatMetric(kpis.totalDelta)} adj.)`
              : `${result.totalRowsRemoved} duplicates removed`}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            {metricCol ? `Mean ${metricCol} / Record` : 'Unique Columns'}
          </p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {metricCol ? formatMetric(kpis.cleanedAvg) : dataset.columns.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {result.cleanedProfile.rowCount} deduplicated entries
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Data Completeness</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {result.cleanedProfile.completenessRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Up from {result.rawProfile.completenessRate.toFixed(1)}% raw input
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Anomalies Resolved</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {result.totalCellsModified + result.totalRowsRemoved}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {result.totalCellsModified} cells · {result.totalRowsRemoved} rows
          </p>
        </div>
      </div>

      {/* Primary Visual Charts Grid (2-column balanced) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Performance Chart */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {metricCol && categoryCol
                  ? `${metricCol} by ${categoryCol}`
                  : 'Category Distribution'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {compareRaw
                  ? 'Comparing uncleaned raw sums (amber) vs. standardized totals (cobalt)'
                  : 'Aggregated from standardized, deduplicated records'}
              </p>
            </div>
          </div>

          {categoryChartData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 24 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    interval={0}
                    angle={categoryChartData.length > 5 ? -20 : 0}
                    textAnchor={categoryChartData.length > 5 ? 'end' : 'middle'}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      v >= 1000 ? `${isCurrency ? '$' : ''}${(v / 1000).toFixed(0)}k` : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatMetric(Number(val) || 0),
                      name === 'raw' ? 'Raw Uncleaned' : 'Cleaned Total',
                    ]}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                  />
                  {compareRaw && (
                    <Bar dataKey="raw" name="raw" fill="#D97706" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  )}
                  <Bar dataKey="cleaned" name="cleaned" fill="#1D4ED8" radius={[3, 3, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-slate-500">
              Select a numeric metric and category column to render this chart.
            </div>
          )}
        </div>

        {/* Time Series Trend Chart */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              {dateCol && metricCol
                ? `${metricCol} Chronological Trend (${dateCol})`
                : 'Temporal Trend'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enabled by standardizing mixed source dates to ISO 8601 format
            </p>
          </div>

          {timeSeriesData.length > 1 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeSeriesData} margin={{ top: 8, right: 12, left: 4, bottom: 24 }}>
                  <defs>
                    <linearGradient id="cleanflowAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      v >= 1000 ? `${isCurrency ? '$' : ''}${(v / 1000).toFixed(0)}k` : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(val: unknown) => [formatMetric(Number(val) || 0), metricCol]}
                    labelFormatter={(label) => `Date: ${label}`}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono, monospace',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="#1D4ED8"
                    strokeWidth={2}
                    fill="url(#cleanflowAreaGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-xs text-slate-500">
              No chronological date column with multiple periods detected in this dataset.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Data Quality Resolution Breakdown + Automated Findings & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Data Quality Issues Resolved by Column
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Comparison of cells repaired (green) vs. unresolved anomalies (amber)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={qualityByColumn}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="column"
                  width={108}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                />
                <Bar dataKey="resolved" name="Resolved Cells" stackId="a" fill="#16A34A" barSize={16} />
                <Bar dataKey="remaining" name="Remaining Issues" stackId="a" fill="#D97706" barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Automated Summary Findings & Audit Trail
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deterministic narrative computed directly from the cleaned dataset
            </p>

            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              {topSegment && metricCol && (
                <li className="leading-relaxed">
                  <span className="font-semibold text-slate-900">Top Segment:</span>{' '}
                  {topSegment.category} leads all {categoryCol} groups with{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMetric(topSegment.cleaned)}
                  </span>{' '}
                  across {topSegment.records} validated records.
                </li>
              )}
              <li className="leading-relaxed">
                <span className="font-semibold text-slate-900">Accuracy Protection:</span>{' '}
                Removing {result.totalRowsRemoved} duplicate or invalid rows and imputing{' '}
                {result.rawProfile.missingCells - result.cleanedProfile.missingCells} missing values
                lifted completeness from{' '}
                <span className="font-mono tabular-nums">
                  {result.rawProfile.completenessRate.toFixed(1)}%
                </span>{' '}
                to{' '}
                <span className="font-mono tabular-nums font-medium text-emerald-700">
                  {result.cleanedProfile.completenessRate.toFixed(1)}%
                </span>
                .
              </li>
              {metricCol && Math.abs(kpis.totalDelta) > 0.01 && (
                <li className="leading-relaxed">
                  <span className="font-semibold text-slate-900">Reporting Variance Prevented:</span>{' '}
                  Raw aggregation would have misreported {metricCol} by{' '}
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMetric(Math.abs(kpis.totalDelta))}
                  </span>{' '}
                  due to duplicated rows and missing/unparsed values.
                </li>
              )}
            </ul>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200">
                  <th className="pb-2 font-medium">Pipeline Step</th>
                  <th className="pb-2 font-medium text-right">Rows Removed</th>
                  <th className="pb-2 font-medium text-right">Cells Repaired</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.auditLog.map((item) => (
                  <tr key={item.stepId}>
                    <td className={`py-2 ${item.enabled ? 'text-slate-800' : 'text-slate-400 line-through'}`}>
                      {item.stepTitle}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-700">
                      {item.rowsRemoved}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {item.cellsModified}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

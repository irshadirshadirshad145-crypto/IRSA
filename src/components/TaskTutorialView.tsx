import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { ActiveView } from '../types/data';

interface TaskTutorialViewProps {
  onJumpToView: (view: ActiveView) => void;
  completedMilestones: Record<string, boolean>;
  onMarkMilestone: (id: string) => void;
}

interface TutorialChapter {
  id: string;
  number: string;
  title: string;
  durationSec: number;
  summary: string;
  concept: string;
  exampleBefore: { label: string; rows: string[][] };
  exampleAfter: { label: string; rows: string[][] };
  toolNote: string;
  targetView: ActiveView;
  actionLabel: string;
}

const CHAPTERS: TutorialChapter[] = [
  {
    id: 'profile',
    number: '01',
    title: 'Profile Raw Data & Diagnose Anomalies',
    durationSec: 12,
    summary:
      'Before writing any transformation, audit column types, missing sentinels ("", "N/A", "-"), duplicate rows, and inconsistent formats.',
    concept:
      'Unprofiled raw exports silently break sums and group-by reports. Automated profiling pinpoints exact columns causing completeness drops.',
    exampleBefore: {
      label: 'Raw Input Scan',
      rows: [
        ['ORD-1002', '10/04/2026', 'north america ', '1840'],
        ['ORD-1002', '10/04/2026', 'north america ', '1840'],
        ['ORD-1004', '2026.10.11', 'emea', 'N/A'],
      ],
    },
    exampleAfter: {
      label: 'Diagnostic Findings',
      rows: [
        ['Duplicate', 'Row 2 matches Row 1 (Exact)'],
        ['Missing', 'Row 3 Revenue = "N/A" sentinel'],
        ['Format', 'Mixed dates + unparsed text spacing'],
      ],
    },
    toolNote: 'In Python: df.info(), df.isna().sum(), df.duplicated().sum(). In Power BI: Column Quality & Column Profile view.',
    targetView: 'inspector',
    actionLabel: 'Inspect Live Dataset',
  },
  {
    id: 'dedupe_impute',
    number: '02',
    title: 'Eliminate Duplicates & Handle Missing Values',
    durationSec: 14,
    summary:
      'Deduplicate records first so statistical imputations (mean, median, mode) are never skewed by double-counted rows.',
    concept:
      'Use Median for skewed financial/revenue columns to resist outlier distortion, Mode for categorical gaps, or drop rows when key IDs are absent.',
    exampleBefore: {
      label: 'Before Cleaning',
      rows: [
        ['ORD-1008', 'Hannah Brooks', '$6,900.00'],
        ['ORD-1008', 'Hannah Brooks', '$6,900.00'],
        ['ORD-1010', 'Claire Dubois', '-'],
      ],
    },
    exampleAfter: {
      label: 'After Dedupe + Median Fill',
      rows: [
        ['ORD-1008', 'Hannah Brooks', '6900.00 (Kept 1st)'],
        ['ORD-1008', 'Removed duplicate', 'Prevents +$6,900 inflation'],
        ['ORD-1010', 'Claire Dubois', '3350.00 (Median imputed)'],
      ],
    },
    toolNote: 'In Python: df.drop_duplicates() then df["Revenue"].fillna(df["Revenue"].median()). In Excel Power Query: Table.Distinct().',
    targetView: 'pipeline',
    actionLabel: 'Configure Cleaning Rules',
  },
  {
    id: 'standardize',
    number: '03',
    title: 'Standardize Dates, Currencies & Category Labels',
    durationSec: 14,
    summary:
      'Unify mixed date strings into ISO 8601 (YYYY-MM-DD), strip currency punctuation into floats, and map shorthand aliases to canonical categories.',
    concept:
      'Without canonical naming, "us", "N. America", and "North America " split into three broken bars on executive charts.',
    exampleBefore: {
      label: 'Inconsistent Formats',
      rows: [
        ['Oct 07, 2026', 'N. America', '$3,120.50'],
        ['2026.10.11', 'emea', '2750.00'],
        ['10/18/2026', 'asia-pacific', '$2,250'],
      ],
    },
    exampleAfter: {
      label: 'Standardized Schema',
      rows: [
        ['2026-10-07', 'North America', '3120.50'],
        ['2026-10-11', 'EMEA', '2750.00'],
        ['2026-10-18', 'APAC', '2250.00'],
      ],
    },
    toolNote: 'In Python: pd.to_datetime(..., format="mixed") & Series.replace(). In Power BI: Transform > Format > Trim & Replace Values.',
    targetView: 'pipeline',
    actionLabel: 'Test Format Rules Live',
  },
  {
    id: 'automate',
    number: '04',
    title: 'Automate Across Python, Excel & Power BI',
    durationSec: 12,
    summary:
      'Replace repetitive manual spreadsheet edits with repeatable code or Power Query M scripts that run identically every week.',
    concept:
      'Python scales to millions of rows via scheduled batch jobs; Excel Power Query & VBA streamline desktop finance workbooks; Power BI powers live executive dashboards.',
    exampleBefore: {
      label: 'Manual Spreadsheet Work',
      rows: [
        ['Find & Replace', '45 mins/week · error-prone'],
        ['Copy-Paste Charts', '30 mins/week · stale links'],
        ['Audit Trail', 'None — undocumented edits'],
      ],
    },
    exampleAfter: {
      label: 'Automated Script Pipeline',
      rows: [
        ['Python / Power Query', '< 2 seconds execution'],
        ['Excel / Power BI Refresh', '1-click or scheduled'],
        ['Audit Trail', '100% deterministic & repeatable'],
      ],
    },
    toolNote: 'Visit Automation Scripts to copy or download runnable Python, Excel M/VBA, and Power BI DAX code synced to your current dataset.',
    targetView: 'code',
    actionLabel: 'Open Automation Scripts',
  },
  {
    id: 'report',
    number: '05',
    title: 'Generate Automated Visual Reports & Measure ROI',
    durationSec: 12,
    summary:
      'Automatically produce executive KPIs, grouped comparisons, time-series trends, and multi-sheet Excel workbooks straight from cleaned tables.',
    concept:
      'Automated reporting eliminates copy-paste variance and lets analysts spend time interpreting trends rather than scrubbing cells.',
    exampleBefore: {
      label: 'Uncleaned Reporting Risk',
      rows: [
        ['Completeness', '89.2% (gaps distort averages)'],
        ['Revenue Sum', 'Inflated by duplicate rows'],
        ['Time Trend', 'Broken by mixed date strings'],
      ],
    },
    exampleAfter: {
      label: 'Validated Automated Output',
      rows: [
        ['Completeness', '100.0% verified & audited'],
        ['Multi-Sheet Excel', 'Cleaned_Data + Summary + Log'],
        ['Visual Summary', 'Instant category & date charts'],
      ],
    },
    toolNote: 'Use Automated Report to inspect live charts and export a multi-sheet .xlsx workbook containing Cleaned_Data, Executive_Summary, and Cleaning_Audit_Log.',
    targetView: 'report',
    actionLabel: 'Generate Automated Report',
  },
];

export const TaskTutorialView: React.FC<TaskTutorialViewProps> = ({
  onJumpToView,
  completedMilestones,
  onMarkMilestone,
}) => {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  // Interactive Reporting Efficiency Calculator state
  const [reportsPerWeek, setReportsPerWeek] = useState(4);
  const [manualMinutesPerReport, setManualMinutesPerReport] = useState(55);
  const [automatedMinutesPerReport, setAutomatedMinutesPerReport] = useState(3);

  const chapter = CHAPTERS[chapterIdx];

  useEffect(() => {
    if (!isPlaying) return;
    const tickMs = 200;
    const stepIncrement = (tickMs / (chapter.durationSec * 1000)) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + stepIncrement >= 100) {
          if (chapterIdx < CHAPTERS.length - 1) {
            setChapterIdx((c) => c + 1);
            return 0;
          }
          setIsPlaying(false);
          return 100;
        }
        return prev + stepIncrement;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [chapter.durationSec, chapterIdx, isPlaying]);

  const handleSelectChapter = (idx: number) => {
    setChapterIdx(idx);
    setProgress(0);
    onMarkMilestone(CHAPTERS[idx].id);
  };

  const weeklyManualHours = (reportsPerWeek * manualMinutesPerReport) / 60;
  const weeklyAutoHours = (reportsPerWeek * automatedMinutesPerReport) / 60;
  const annualHoursSaved = Math.max(0, (weeklyManualHours - weeklyAutoHours) * 52);
  const efficiencyGainPct =
    manualMinutesPerReport > 0
      ? Math.max(
          0,
          ((manualMinutesPerReport - automatedMinutesPerReport) / manualMinutesPerReport) * 100
        )
      : 0;

  const milestonesList = [
    { id: 'profile', label: 'Audited raw dataset anomalies in Data Inspector' },
    { id: 'dedupe_impute', label: 'Configured duplicate & missing value rules' },
    { id: 'standardize', label: 'Reviewed date, currency & category normalization' },
    { id: 'automate', label: 'Generated Python, Excel, or Power BI automation code' },
    { id: 'report', label: 'Exported or inspected an Automated Visual Report' },
  ];

  const completedCount = milestonesList.filter((m) => completedMilestones[m.id]).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Data Cleaning & Reporting Task Tutorial
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Interactive 5-chapter walkthrough covering data preprocessing, duplicate & missing-value resolution, Python/Excel/Power BI automation, and reporting efficiency.
          </p>
        </div>

        <div className="text-xs text-slate-600 font-mono tabular-nums shrink-0">
          Progress: <span className="font-semibold text-slate-900">{completedCount} / {milestonesList.length}</span> chapters explored
        </div>
      </div>

      {/* Interactive Tutorial Player */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Walkthrough Stage */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Dark Analytical Stage */}
          <div className="bg-slate-950 text-white p-6 sm:p-7">
            <div className="flex items-center justify-between gap-4 text-xs text-slate-400">
              <span className="font-mono">
                Chapter {chapter.number} of 0{CHAPTERS.length}
              </span>
              <span className="font-mono tabular-nums">
                {chapter.durationSec}s walkthrough
              </span>
            </div>

            <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-white">
              {chapter.title}
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-2xl">
              {chapter.summary}
            </p>

            {/* Side-by-Side Live Before / After Concept Diagram */}
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-md p-4">
                <p className="text-xs font-medium text-amber-400 mb-2.5">
                  {chapter.exampleBefore.label}
                </p>
                <div className="space-y-1.5 font-mono text-xs">
                  {chapter.exampleBefore.rows.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-800 last:border-0 text-slate-300"
                    >
                      {r.map((cell, j) => (
                        <span key={j} className="truncate">
                          {cell}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-md p-4">
                <p className="text-xs font-medium text-emerald-400 mb-2.5">
                  {chapter.exampleAfter.label}
                </p>
                <div className="space-y-1.5 font-mono text-xs">
                  {chapter.exampleAfter.rows.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 py-1 border-b border-slate-800 last:border-0 text-slate-100"
                    >
                      {r.map((cell, j) => (
                        <span key={j} className="truncate">
                          {cell}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Scrubber & Playback Controls */}
            <div className="mt-6 pt-4 border-t border-slate-800 space-y-3">
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-150"
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectChapter(Math.max(0, chapterIdx - 1))}
                    disabled={chapterIdx === 0}
                    aria-label="Previous chapter"
                    className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-30 transition-colors"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (progress >= 100) setProgress(0);
                      onMarkMilestone(chapter.id);
                      setIsPlaying((p) => !p);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-600 rounded-md transition-colors whitespace-nowrap"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause Tutorial' : 'Play Walkthrough'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectChapter(Math.min(CHAPTERS.length - 1, chapterIdx + 1))
                    }
                    disabled={chapterIdx === CHAPTERS.length - 1}
                    aria-label="Next chapter"
                    className="p-2 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-30 transition-colors"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onMarkMilestone(chapter.id);
                    onJumpToView(chapter.targetView);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
                >
                  {chapter.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Chapter Takeaway & Tool Reference */}
          <div className="p-5 sm:p-6 space-y-3 bg-white">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Key Principle</h3>
              <p className="mt-1 text-sm text-slate-700 leading-relaxed">{chapter.concept}</p>
            </div>
            <div className="pt-3 border-t border-slate-200">
              <h3 className="text-xs font-semibold text-slate-900">
                Python / Excel / Power BI Implementation
              </h3>
              <p className="mt-1 text-xs font-mono text-slate-600 leading-relaxed">
                {chapter.toolNote}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Chapter Playlist + Outcome Checklist */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Tutorial Chapters</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {CHAPTERS.map((ch, idx) => {
                const active = idx === chapterIdx;
                const done = Boolean(completedMilestones[ch.id]);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSelectChapter(idx)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                      active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`font-mono text-xs mt-0.5 shrink-0 ${
                        active ? 'text-blue-700 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {ch.number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-medium leading-snug ${
                          active ? 'text-blue-900' : 'text-slate-800'
                        }`}
                      >
                        {ch.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-500">
                        {ch.durationSec}s · {done ? 'Completed' : 'Interactive'}
                      </p>
                    </div>
                    {done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Expected Outcome Checklist
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Complete these hands-on steps in CleanFlow Studio to practice end-to-end reporting automation.
            </p>
            <ul className="mt-3.5 space-y-2.5">
              {milestonesList.map((m) => {
                const checked = Boolean(completedMilestones[m.id]);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => onMarkMilestone(m.id)}
                      className="w-full text-left flex items-start gap-2.5 text-xs text-slate-700 hover:text-slate-900"
                    >
                      {checked ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                      )}
                      <span className={checked ? 'text-slate-900 font-medium' : 'text-slate-600'}>
                        {m.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Reporting Efficiency & ROI Calculator */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Reporting Automation Efficiency Estimator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Quantify how much time repeatable Python, Excel Power Query, or Power BI workflows recover each year.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="slider-reports" className="font-medium text-slate-700">
                  Recurring Reports per Week
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {reportsPerWeek} reports / wk
                </span>
              </div>
              <input
                id="slider-reports"
                type="range"
                min={1}
                max={20}
                value={reportsPerWeek}
                onChange={(e) => setReportsPerWeek(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="slider-manual" className="font-medium text-slate-700">
                  Manual Cleaning & Formatting Time per Report
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {manualMinutesPerReport} mins
                </span>
              </div>
              <input
                id="slider-manual"
                type="range"
                min={10}
                max={180}
                step={5}
                value={manualMinutesPerReport}
                onChange={(e) => setManualMinutesPerReport(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="slider-auto" className="font-medium text-slate-700">
                  Automated Pipeline Run & Verification Time
                </label>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {automatedMinutesPerReport} mins
                </span>
              </div>
              <input
                id="slider-auto"
                type="range"
                min={1}
                max={20}
                value={automatedMinutesPerReport}
                onChange={(e) => setAutomatedMinutesPerReport(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 divide-x divide-slate-200 border border-slate-200 rounded-lg bg-slate-50/70">
            <div className="p-4">
              <p className="text-xs text-slate-500">Annual Hours Saved</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
                {annualHoursSaved.toFixed(0)} hrs
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                {(annualHoursSaved / 8).toFixed(1)} workdays/yr
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500">Cycle Time Reduction</p>
              <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                {efficiencyGainPct.toFixed(0)}%
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                {weeklyManualHours.toFixed(1)}h → {weeklyAutoHours.toFixed(1)}h / wk
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

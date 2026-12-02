import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  AutomationPlatform,
  CleaningStepConfig,
  Dataset,
  PipelineExecutionResult,
} from '../types/data';
import {
  generateExcelPowerQuery,
  generatePowerBIScript,
  generatePythonScript,
} from '../utils/codeGenerators';

interface AutomationCodeViewProps {
  dataset: Dataset;
  steps: CleaningStepConfig[];
  result: PipelineExecutionResult;
}

export const AutomationCodeView: React.FC<AutomationCodeViewProps> = ({
  dataset,
  steps,
  result,
}) => {
  const [platform, setPlatform] = useState<AutomationPlatform>('python');
  const [excelSubTab, setExcelSubTab] = useState<'powerquery' | 'vba'>('powerquery');
  const [pbiSubTab, setPbiSubTab] = useState<'m' | 'dax'>('m');
  const [copied, setCopied] = useState(false);

  const pythonCode = useMemo(
    () => generatePythonScript(dataset, steps, result),
    [dataset, result, steps]
  );

  const excelScripts = useMemo(
    () => generateExcelPowerQuery(dataset, steps, result),
    [dataset, result, steps]
  );

  const powerBiScripts = useMemo(
    () => generatePowerBIScript(dataset, steps, result),
    [dataset, result, steps]
  );

  const activeSnippet = useMemo(() => {
    const stem = dataset.fileName.replace(/\.(csv|xlsx|xls|tsv)$/i, '');
    if (platform === 'python') {
      return {
        code: pythonCode,
        fileName: `clean_and_report_${stem}.py`,
        languageLabel: 'Python 3 · pandas + openpyxl + matplotlib',
        setupSteps: [
          'Install dependencies once: pip install pandas openpyxl matplotlib',
          `Place ${dataset.fileName} in the same project directory as the script.`,
          `Run python clean_and_report_${stem}.py or schedule it with cron / Task Scheduler.`,
          'Outputs a clean multi-sheet Excel workbook and a summary PNG chart automatically.',
        ],
      };
    }
    if (platform === 'excel') {
      if (excelSubTab === 'powerquery') {
        return {
          code: excelScripts.powerQuery,
          fileName: `${stem}_power_query.pq`,
          languageLabel: 'Excel Power Query M Language',
          setupSteps: [
            'Open Microsoft Excel and go to Data > Get Data > From Other Sources > Blank Query.',
            'Click Advanced Editor on the Home ribbon and paste this M script.',
            'Update the local file path in File.Contents(...) and click Close & Load to table "Cleaned_Data".',
            'Click Data > Refresh All whenever new raw exports arrive to re-clean in seconds.',
          ],
        };
      }
      return {
        code: excelScripts.vbaMacro,
        fileName: `${stem}_automation_macro.bas`,
        languageLabel: 'Excel VBA Automation Macro',
        setupSteps: [
          'Press Alt + F11 in Excel to open the Visual Basic Editor.',
          'Insert > Module and paste the macro alongside your "Cleaned_Data" Power Query table.',
          'Run RunAutomatedCleaningAndReport() or assign it to a worksheet button.',
          'Refreshes Power Query and rebuilds the Executive Summary PivotTable in one click.',
        ],
      };
    }
    if (pbiSubTab === 'm') {
      return {
        code: powerBiScripts.powerQueryM,
        fileName: `${stem}_powerbi_transform.pq`,
        languageLabel: 'Power BI Power Query M',
        setupSteps: [
          'Open Power BI Desktop and select Home > Transform Data to launch Power Query Editor.',
          'Choose New Source > Blank Query, open Advanced Editor, and paste this script.',
          'Click Close & Apply to load the deduplicated, typed table into your semantic model.',
          'Configure Scheduled Refresh in Power BI Service for hands-free daily updates.',
        ],
      };
    }
    return {
      code: powerBiScripts.daxMeasures,
      fileName: `${stem}_powerbi_measures.dax`,
      languageLabel: 'Power BI DAX Measures',
      setupSteps: [
        'In Power BI Desktop Report View, click Modeling > New Measure.',
        'Paste each measure definition to power KPI cards, trend visuals, and completeness monitors.',
        'Bind Category and standardized Date columns to Bar and Area charts on your report canvas.',
      ],
    };
  }, [dataset.fileName, excelScripts, excelSubTab, pbiSubTab, platform, powerBiScripts, pythonCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadScript = () => {
    const blob = new Blob([activeSnippet.code], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeSnippet.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const lines = activeSnippet.code.split('\n');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Workflow Automation Scripts
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Production-ready automation code dynamically generated from your active pipeline rules on{' '}
            <span className="font-mono text-slate-800">{dataset.fileName}</span>. Switch between Python, Excel, and Power BI.
          </p>
        </div>

        {/* Platform Segmented Selector */}
        <div
          role="tablist"
          aria-label="Automation Platform"
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto"
        >
          {(
            [
              { id: 'python', label: 'Python (pandas)' },
              { id: 'excel', label: 'Excel (M / VBA)' },
              { id: 'powerbi', label: 'Power BI (M / DAX)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={platform === tab.id}
              onClick={() => setPlatform(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                platform === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Code Editor + Deployment Guide */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          {/* Code Bar */}
          <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-mono text-slate-200 truncate">
                {activeSnippet.fileName}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-400 hidden sm:inline whitespace-nowrap">
                {activeSnippet.languageLabel}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {platform === 'excel' && (
                <div className="inline-flex items-center bg-slate-800 rounded p-0.5 mr-1">
                  <button
                    type="button"
                    onClick={() => setExcelSubTab('powerquery')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      excelSubTab === 'powerquery'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Power Query M
                  </button>
                  <button
                    type="button"
                    onClick={() => setExcelSubTab('vba')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      excelSubTab === 'vba'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    VBA Macro
                  </button>
                </div>
              )}

              {platform === 'powerbi' && (
                <div className="inline-flex items-center bg-slate-800 rounded p-0.5 mr-1">
                  <button
                    type="button"
                    onClick={() => setPbiSubTab('m')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      pbiSubTab === 'm'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Power Query M
                  </button>
                  <button
                    type="button"
                    onClick={() => setPbiSubTab('dax')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      pbiSubTab === 'dax'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    DAX Measures
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadScript}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-600 rounded transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          {/* Code Listing */}
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto p-4 font-mono text-xs leading-6 text-slate-100">
            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line, i) => {
                  const isComment =
                    line.trim().startsWith('#') ||
                    line.trim().startsWith('//') ||
                    line.trim().startsWith("'");
                  return (
                    <tr key={i} className="hover:bg-slate-800/40">
                      <td className="select-none pr-4 text-right text-slate-500 tabular-nums w-10 align-top">
                        {i + 1}
                      </td>
                      <td
                        className={`whitespace-pre ${
                          isComment ? 'text-slate-400' : 'text-slate-100'
                        }`}
                      >
                        {line || ' '}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Setup Instructions & Active Rules Mapping */}
        <div className="xl:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              How to Automate This Workflow
            </h2>
            <ol className="mt-3.5 space-y-3 text-xs text-slate-600 leading-relaxed">
              {activeSnippet.setupSteps.map((instruction, idx) => (
                <li key={idx} className="flex gap-2.5">
                  <span className="font-mono font-semibold text-slate-400 shrink-0">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{instruction}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Synced Pipeline Rules
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Toggle steps in the Cleaning Pipeline tab to add or remove corresponding code blocks automatically.
            </p>
            <div className="mt-3.5 divide-y divide-slate-100 text-xs">
              {steps.map((s) => (
                <div key={s.id} className="py-2 flex items-center justify-between gap-2">
                  <span className={s.enabled ? 'text-slate-800 font-medium' : 'text-slate-400 line-through'}>
                    {s.title}
                  </span>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      s.enabled ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {s.enabled ? 'Included' : 'Omitted'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

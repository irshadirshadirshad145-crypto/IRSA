import React from 'react';
import { Download, Menu, Play } from 'lucide-react';
import { ActiveView } from '../types/data';

interface TopBarProps {
  activeView: ActiveView;
  datasetFileName: string;
  onOpenMobileMenu: () => void;
  onRunAndViewReport: () => void;
  onExportExcel: () => void;
  onOpenTutorial: () => void;
}

const VIEW_LABELS: Record<ActiveView, string> = {
  inspector: 'Data Inspector',
  pipeline: 'Cleaning Pipeline',
  report: 'Automated Report',
  code: 'Automation Scripts',
  tutorial: 'Task Tutorial',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  datasetFileName,
  onOpenMobileMenu,
  onRunAndViewReport,
  onExportExcel,
  onOpenTutorial,
}) => {
  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6 no-print">
      {/* Left: Mobile Trigger + Contextual Breadcrumb Trail */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open workspace menu"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
            Workspace
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
            {VIEW_LABELS[activeView]}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <span className="text-slate-500 font-mono text-xs truncate max-w-[160px] sm:max-w-[260px]">
            {datasetFileName}
          </span>
        </nav>
      </div>

      {/* Right: At most 2 single-line primary actions */}
      <div className="flex items-center gap-3 shrink-0">
        {activeView !== 'tutorial' && (
          <button
            type="button"
            onClick={onOpenTutorial}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
          >
            <Play className="w-3.5 h-3.5 text-blue-700" />
            Watch Tutorial
          </button>
        )}

        {activeView === 'report' ? (
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel Report
          </button>
        ) : (
          <button
            type="button"
            onClick={onRunAndViewReport}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            Generate Report
          </button>
        )}
      </div>
    </header>
  );
};

import React, { useRef } from 'react';
import {
  BarChart3,
  BookOpen,
  Code2,
  Database,
  Play,
  SlidersHorizontal,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { ActiveView, Dataset } from '../types/data';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  datasets: Dataset[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onUploadFile: (file: File) => void;
  uploadError: string | null;
  rawIssueCount: number;
  enabledStepCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'inspector', label: 'Data Inspector', icon: Table2 },
  { id: 'pipeline', label: 'Cleaning Pipeline', icon: SlidersHorizontal },
  { id: 'report', label: 'Automated Report', icon: BarChart3 },
  { id: 'code', label: 'Automation Scripts', icon: Code2 },
  { id: 'tutorial', label: 'Task Tutorial', icon: BookOpen },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUploadFile,
  uploadError,
  rawIssueCount,
  enabledStepCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand Zone */}
      <div className="flex items-center justify-between h-14 px-5 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('inspector');
            onCloseMobile();
          }}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        >
          CleanFlow Studio
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Workflow Navigation */}
      <nav aria-label="Primary Workspace Navigation" className="px-3 py-4 space-y-1">
        <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500">Workflow</p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'inspector' && rawIssueCount > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {rawIssueCount}
                </span>
              )}
              {item.id === 'pipeline' && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {enabledStepCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Hairline Divider */}
      <div className="mx-5 border-t border-slate-200" />

      {/* Datasets List */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className="flex items-center justify-between px-2.5 pb-2">
          <span className="text-xs font-medium text-slate-500">Datasets</span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.tsv"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload CSV or Excel dataset"
        />

        {uploadError && (
          <p className="mx-2.5 mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-2">
            {uploadError}
          </p>
        )}

        <div className="space-y-1">
          {datasets.map((ds) => {
            const selected = ds.id === activeDatasetId;
            return (
              <button
                key={ds.id}
                type="button"
                onClick={() => {
                  onSelectDataset(ds.id);
                  onCloseMobile();
                }}
                className={`w-full text-left px-2.5 py-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  selected
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Database className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-blue-700' : 'text-slate-400'}`} />
                  <span className="text-sm font-medium truncate">{ds.name}</span>
                </div>
                <div className="pl-5.5 mt-0.5 text-xs text-slate-500 font-mono tabular-nums truncate">
                  {ds.rows.length} rows · {ds.columns.length} cols
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Guided Tutorial Shortcut */}
      <div className="p-4 border-t border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('tutorial');
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          <Play className="w-3.5 h-3.5 text-blue-700" />
          Watch Task Tutorial
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

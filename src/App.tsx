import { useMemo, useState } from 'react';
import { SAMPLE_DATASETS } from './data/sampleDatasets';
import {
  ActiveView,
  CleaningStepConfig,
  Dataset,
} from './types/data';
import {
  createDefaultPipelineSteps,
  exportExcelReport,
  parseUploadedFile,
  runCleaningPipeline,
} from './utils/dataEngine';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DataInspectorView } from './components/DataInspectorView';
import { PipelineBuilderView } from './components/PipelineBuilderView';
import { AutomatedReportView } from './components/AutomatedReportView';
import { AutomationCodeView } from './components/AutomationCodeView';
import { TaskTutorialView } from './components/TaskTutorialView';

export default function App() {
  const [datasets, setDatasets] = useState<Dataset[]>(SAMPLE_DATASETS);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(SAMPLE_DATASETS[0].id);
  const [activeView, setActiveView] = useState<ActiveView>('inspector');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Store pipeline rules per dataset so switching datasets preserves configurations
  const [stepsByDataset, setStepsByDataset] = useState<Record<string, CleaningStepConfig[]>>(() => {
    const initial: Record<string, CleaningStepConfig[]> = {};
    for (const ds of SAMPLE_DATASETS) {
      initial[ds.id] = createDefaultPipelineSteps(ds);
    }
    return initial;
  });

  const [completedMilestones, setCompletedMilestones] = useState<Record<string, boolean>>({
    profile: true,
  });

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) || datasets[0],
    [activeDatasetId, datasets]
  );

  const activeSteps = useMemo(
    () => stepsByDataset[activeDataset.id] || createDefaultPipelineSteps(activeDataset),
    [activeDataset, stepsByDataset]
  );

  const pipelineResult = useMemo(
    () => runCleaningPipeline(activeDataset.rows, activeDataset.columns, activeSteps),
    [activeDataset.columns, activeDataset.rows, activeSteps]
  );

  const markMilestone = (id: string) => {
    setCompletedMilestones((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const handleSelectView = (view: ActiveView) => {
    setActiveView(view);
    if (view === 'inspector') markMilestone('profile');
    if (view === 'pipeline') markMilestone('dedupe_impute');
    if (view === 'code') markMilestone('automate');
    if (view === 'report') markMilestone('report');
  };

  const handleSelectDataset = (id: string) => {
    setActiveDatasetId(id);
    setUploadError(null);
  };

  const handleUploadFile = async (file: File) => {
    setUploadError(null);
    try {
      const parsed = await parseUploadedFile(file);
      setDatasets((prev) => [parsed, ...prev]);
      setStepsByDataset((prev) => ({
        ...prev,
        [parsed.id]: createDefaultPipelineSteps(parsed),
      }));
      setActiveDatasetId(parsed.id);
      setActiveView('inspector');
      markMilestone('profile');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse the selected file.');
    }
  };

  const handleUpdateStep = (stepId: string, patch: Partial<CleaningStepConfig>) => {
    setStepsByDataset((prev) => {
      const current = prev[activeDataset.id] || createDefaultPipelineSteps(activeDataset);
      return {
        ...prev,
        [activeDataset.id]: current.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
      };
    });
    markMilestone('dedupe_impute');
    markMilestone('standardize');
  };

  const handleMoveStep = (index: number, direction: -1 | 1) => {
    setStepsByDataset((prev) => {
      const current = [...(prev[activeDataset.id] || createDefaultPipelineSteps(activeDataset))];
      const target = index + direction;
      if (target < 0 || target >= current.length) return prev;
      const [moved] = current.splice(index, 1);
      current.splice(target, 0, moved);
      return {
        ...prev,
        [activeDataset.id]: current,
      };
    });
  };

  const handleToggleAllSteps = (enabled: boolean) => {
    setStepsByDataset((prev) => {
      const current = prev[activeDataset.id] || createDefaultPipelineSteps(activeDataset);
      return {
        ...prev,
        [activeDataset.id]: current.map((s) => ({ ...s, enabled })),
      };
    });
  };

  const handleResetDefaults = () => {
    setStepsByDataset((prev) => ({
      ...prev,
      [activeDataset.id]: createDefaultPipelineSteps(activeDataset),
    }));
  };

  const rawIssueCount =
    pipelineResult.rawProfile.missingCells +
    pipelineResult.rawProfile.duplicateRows +
    pipelineResult.rawProfile.inconsistentCells;

  const enabledStepCount = activeSteps.filter((s) => s.enabled).length;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onSelectView={handleSelectView}
        datasets={datasets}
        activeDatasetId={activeDataset.id}
        onSelectDataset={handleSelectDataset}
        onUploadFile={handleUploadFile}
        uploadError={uploadError}
        rawIssueCount={rawIssueCount}
        enabledStepCount={enabledStepCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeView={activeView}
          datasetFileName={activeDataset.fileName}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRunAndViewReport={() => handleSelectView('report')}
          onExportExcel={() => {
            exportExcelReport(activeDataset, pipelineResult);
            markMilestone('report');
          }}
          onOpenTutorial={() => handleSelectView('tutorial')}
        />

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeView === 'inspector' && (
            <DataInspectorView
              dataset={activeDataset}
              result={pipelineResult}
              onGoToPipeline={() => handleSelectView('pipeline')}
              onGoToReport={() => handleSelectView('report')}
            />
          )}

          {activeView === 'pipeline' && (
            <PipelineBuilderView
              dataset={activeDataset}
              steps={activeSteps}
              result={pipelineResult}
              onUpdateStep={handleUpdateStep}
              onMoveStep={handleMoveStep}
              onToggleAll={handleToggleAllSteps}
              onResetDefaults={handleResetDefaults}
              onViewReport={() => handleSelectView('report')}
              onViewCode={() => handleSelectView('code')}
            />
          )}

          {activeView === 'report' && (
            <AutomatedReportView dataset={activeDataset} result={pipelineResult} />
          )}

          {activeView === 'code' && (
            <AutomationCodeView
              dataset={activeDataset}
              steps={activeSteps}
              result={pipelineResult}
            />
          )}

          {activeView === 'tutorial' && (
            <TaskTutorialView
              onJumpToView={handleSelectView}
              completedMilestones={completedMilestones}
              onMarkMilestone={markMilestone}
            />
          )}
        </main>
      </div>
    </div>
  );
}

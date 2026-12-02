export type CellValue = string | number | null;

export type DataRow = Record<string, CellValue>;

export type ColumnSemanticType = 'id' | 'date' | 'currency' | 'number' | 'category' | 'text';

export interface Dataset {
  id: string;
  name: string;
  fileName: string;
  description: string;
  columns: string[];
  rows: DataRow[];
  primaryMetricColumn?: string;
  primaryCategoryColumn?: string;
  primaryDateColumn?: string;
  keyColumn?: string;
  isUploaded?: boolean;
}

export interface ColumnProfile {
  name: string;
  semanticType: ColumnSemanticType;
  totalCount: number;
  missingCount: number;
  uniqueCount: number;
  inconsistentCount: number;
  completenessRate: number;
  sampleValues: string[];
  mean?: number;
  median?: number;
  mode?: string;
  min?: number;
  max?: number;
}

export type IssueKind = 'missing' | 'duplicate' | 'inconsistent';

export interface CellIssue {
  column: string;
  kind: IssueKind;
  detail: string;
}

export interface RowDiagnostics {
  rowIndex: number;
  isDuplicate: boolean;
  duplicateOfRow?: number;
  cellIssues: Record<string, CellIssue>;
  issueKinds: IssueKind[];
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  totalCells: number;
  missingCells: number;
  duplicateRows: number;
  inconsistentCells: number;
  completenessRate: number;
  columns: ColumnProfile[];
  rowDiagnostics: RowDiagnostics[];
}

export type CleaningStepType =
  | 'remove_duplicates'
  | 'handle_missing'
  | 'trim_and_case'
  | 'standardize_categories'
  | 'standardize_dates'
  | 'clean_numbers';

export type NumericImputeStrategy = 'median' | 'mean' | 'zero' | 'drop';
export type TextImputeStrategy = 'mode' | 'unknown' | 'drop';
export type TextCasingMode = 'title' | 'trim_only' | 'upper' | 'lower';

export interface CleaningStepConfig {
  id: string;
  type: CleaningStepType;
  title: string;
  description: string;
  enabled: boolean;
  // Step-specific parameters
  dedupeMode?: 'exact' | 'key_column';
  dedupeKeyColumn?: string;
  numericImpute?: NumericImputeStrategy;
  textImpute?: TextImputeStrategy;
  casingMode?: TextCasingMode;
  dateOutputFormat?: 'YYYY-MM-DD' | 'MM/DD/YYYY';
  roundDecimals?: number;
}

export interface StepAuditRecord {
  stepId: string;
  stepType: CleaningStepType;
  stepTitle: string;
  enabled: boolean;
  rowsRemoved: number;
  cellsModified: number;
  summary: string;
}

export interface CellChange {
  before: CellValue;
  after: CellValue;
  stepTitle: string;
}

export interface PipelineExecutionResult {
  rawProfile: DatasetProfile;
  cleanedRows: DataRow[];
  cleanedProfile: DatasetProfile;
  auditLog: StepAuditRecord[];
  // Map original row index (preserved via _sourceIndex) -> column -> change
  cellChangesBySourceRow: Record<number, Record<string, CellChange>>;
  removedSourceRowIndices: Set<number>;
  cleanedSourceIndices: number[];
  totalCellsModified: number;
  totalRowsRemoved: number;
  executionTimeMs: number;
}

export type ActiveView = 'inspector' | 'pipeline' | 'report' | 'code' | 'tutorial';

export type AutomationPlatform = 'python' | 'excel' | 'powerbi';

import * as XLSX from 'xlsx';
import {
  CellChange,
  CellIssue,
  CellValue,
  CleaningStepConfig,
  ColumnProfile,
  ColumnSemanticType,
  DataRow,
  Dataset,
  DatasetProfile,
  IssueKind,
  PipelineExecutionResult,
  RowDiagnostics,
  StepAuditRecord,
} from '../types/data';

const MISSING_SENTINELS = new Set(['', 'n/a', 'na', 'null', 'none', 'nan', '-', '--', 'undefined']);

const CATEGORY_ALIASES: Record<string, string> = {
  us: 'United States',
  usa: 'United States',
  'u.s.a.': 'United States',
  'u.s.': 'United States',
  'united states': 'United States',
  uk: 'United Kingdom',
  'u.k.': 'United Kingdom',
  'united kingdom': 'United Kingdom',
  'n. america': 'North America',
  'north america': 'North America',
  na: 'North America',
  europe: 'EMEA',
  emea: 'EMEA',
  'asia-pacific': 'APAC',
  'asia pacific': 'APAC',
  apac: 'APAC',
  latam: 'LATAM',
  'latin america': 'LATAM',
};

export function isMissingValue(val: CellValue | undefined): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  return MISSING_SENTINELS.has(String(val).trim().toLowerCase());
}

export function parseNumericValue(val: CellValue | undefined): number | null {
  if (isMissingValue(val)) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val)
    .trim()
    .replace(/^[$€£¥]/, '')
    .replace(/,/g, '')
    .replace(/%$/, '')
    .trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function isIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export function parseFlexibleDate(val: CellValue | undefined): string | null {
  if (isMissingValue(val)) return null;
  const raw = String(val).trim();

  // YYYY-MM-DD
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // YYYY.MM.DD or YYYY/MM/DD
  const dotMatch = raw.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/);
  if (dotMatch) {
    const [, y, m, d] = dotMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // MM/DD/YYYY or MM-DD-YYYY
  const usMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (usMatch) {
    const [, m, d, y] = usMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Natural month e.g. "Oct 07, 2026"
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime()) && raw.length >= 6 && /[a-zA-Z]/.test(raw)) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

export function formatDateOutput(iso: string, fmt: 'YYYY-MM-DD' | 'MM/DD/YYYY'): string {
  if (fmt === 'YYYY-MM-DD') return iso;
  const [y, m, d] = iso.split('-');
  return `${m}/${d}/${y}`;
}

export function toTitleCase(input: string): string {
  const preserveUpper = new Set(['EMEA', 'APAC', 'LATAM', 'USA', 'UK', 'BI', 'PLC', 'DC', 'SKU', 'CRM', 'IT', 'HR', 'AS']);
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      if (!word) return word;
      const upper = word.toUpperCase();
      if (preserveUpper.has(upper)) return upper;
      if (/^[A-Z]{2,4}-\d+$/.test(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function inferColumnSemanticType(colName: string, rows: DataRow[]): ColumnSemanticType {
  const lower = colName.toLowerCase();
  if (lower.includes('id') || lower.includes('sku') || lower.includes('code')) return 'id';
  if (lower.includes('date') || lower.includes('time')) return 'date';
  if (
    lower.includes('revenue') ||
    lower.includes('cost') ||
    lower.includes('price') ||
    lower.includes('value') ||
    lower.includes('amount') ||
    lower.includes('sales')
  ) {
    return 'currency';
  }

  const nonMissing = rows.map((r) => r[colName]).filter((v) => !isMissingValue(v));
  if (nonMissing.length === 0) return 'text';

  let dateHits = 0;
  let currencyHits = 0;
  let numericHits = 0;

  for (const val of nonMissing) {
    const s = String(val).trim();
    if (/^[$€£¥]/.test(s)) currencyHits++;
    if (parseNumericValue(val) !== null) numericHits++;
    if (parseFlexibleDate(val) !== null) dateHits++;
  }

  const ratio = nonMissing.length;
  if (dateHits / ratio >= 0.7) return 'date';
  if (currencyHits / ratio >= 0.3 && numericHits / ratio >= 0.7) return 'currency';
  if (numericHits / ratio >= 0.8) return 'number';

  const uniqueLower = new Set(nonMissing.map((v) => String(v).trim().toLowerCase()));
  if (uniqueLower.size <= Math.max(10, Math.floor(rows.length * 0.45))) {
    return 'category';
  }

  return 'text';
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function computeMode(values: string[]): string {
  if (values.length === 0) return 'Unknown';
  const counts = new Map<string, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  let best = values[0];
  let maxCount = 0;
  for (const [k, c] of counts.entries()) {
    if (c > maxCount) {
      maxCount = c;
      best = k;
    }
  }
  return best;
}

export function profileDataset(rows: DataRow[], columns: string[]): DatasetProfile {
  const rowCount = rows.length;
  const columnCount = columns.length;
  const totalCells = rowCount * columnCount;

  const semanticTypes: Record<string, ColumnSemanticType> = {};
  for (const col of columns) {
    semanticTypes[col] = inferColumnSemanticType(col, rows);
  }

  const rowSignatures = new Map<string, number>();
  const rowDiagnostics: RowDiagnostics[] = [];
  let duplicateRows = 0;
  let missingCells = 0;
  let inconsistentCells = 0;

  const colMissing: Record<string, number> = {};
  const colInconsistent: Record<string, number> = {};
  const colNumerics: Record<string, number[]> = {};
  const colStrings: Record<string, string[]> = {};
  const colUniques: Record<string, Set<string>> = {};

  for (const col of columns) {
    colMissing[col] = 0;
    colInconsistent[col] = 0;
    colNumerics[col] = [];
    colStrings[col] = [];
    colUniques[col] = new Set();
  }

  rows.forEach((row, idx) => {
    const signature = columns.map((c) => String(row[c] ?? '').trim().toLowerCase()).join('||');
    let isDuplicate = false;
    let duplicateOfRow: number | undefined;
    if (rowSignatures.has(signature)) {
      isDuplicate = true;
      duplicateOfRow = rowSignatures.get(signature);
      duplicateRows++;
    } else {
      rowSignatures.set(signature, idx);
    }

    const cellIssues: Record<string, CellIssue> = {};
    const kinds = new Set<IssueKind>();
    if (isDuplicate) kinds.add('duplicate');

    for (const col of columns) {
      const val = row[col];
      const type = semanticTypes[col];

      if (isMissingValue(val)) {
        missingCells++;
        colMissing[col]++;
        kinds.add('missing');
        cellIssues[col] = {
          column: col,
          kind: 'missing',
          detail: 'Missing or sentinel placeholder value',
        };
        continue;
      }

      const strVal = String(val);
      colUniques[col].add(strVal.trim());
      colStrings[col].push(strVal.trim());

      if (type === 'number' || type === 'currency') {
        const parsed = parseNumericValue(val);
        if (parsed !== null) {
          colNumerics[col].push(parsed);
        }
        if (typeof val === 'string' && (/[$€£¥,]/.test(strVal) || strVal !== strVal.trim())) {
          inconsistentCells++;
          colInconsistent[col]++;
          kinds.add('inconsistent');
          cellIssues[col] = {
            column: col,
            kind: 'inconsistent',
            detail: 'Contains currency symbol, comma, or text formatting',
          };
        }
      } else if (type === 'date') {
        if (!isIsoDate(strVal)) {
          inconsistentCells++;
          colInconsistent[col]++;
          kinds.add('inconsistent');
          cellIssues[col] = {
            column: col,
            kind: 'inconsistent',
            detail: 'Non-ISO date format',
          };
        }
      } else if (type === 'category' || type === 'text') {
        const trimmed = strVal.trim();
        const lower = trimmed.toLowerCase();
        const hasExtraSpace = strVal !== trimmed || /\s{2,}/.test(strVal);
        const hasAlias = type === 'category' && Boolean(CATEGORY_ALIASES[lower]) && CATEGORY_ALIASES[lower] !== trimmed;
        const badCase =
          (trimmed === lower && /[a-z]/.test(trimmed)) ||
          (trimmed === trimmed.toUpperCase() && trimmed.length > 5);

        if (hasExtraSpace || hasAlias || badCase) {
          inconsistentCells++;
          colInconsistent[col]++;
          kinds.add('inconsistent');
          cellIssues[col] = {
            column: col,
            kind: 'inconsistent',
            detail: hasAlias
              ? `Synonym variant (standard: "${CATEGORY_ALIASES[lower]}")`
              : hasExtraSpace
                ? 'Leading, trailing, or repeated whitespace'
                : 'Inconsistent letter casing',
          };
        }
      }
    }

    rowDiagnostics.push({
      rowIndex: idx,
      isDuplicate,
      duplicateOfRow,
      cellIssues,
      issueKinds: Array.from(kinds),
    });
  });

  const columnProfiles: ColumnProfile[] = columns.map((col) => {
    const nums = colNumerics[col];
    const strs = colStrings[col];
    const missingCount = colMissing[col];
    const completenessRate = rowCount > 0 ? ((rowCount - missingCount) / rowCount) * 100 : 100;
    const mean = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : undefined;
    const median = nums.length > 0 ? computeMedian(nums) : undefined;
    const min = nums.length > 0 ? Math.min(...nums) : undefined;
    const max = nums.length > 0 ? Math.max(...nums) : undefined;

    return {
      name: col,
      semanticType: semanticTypes[col],
      totalCount: rowCount,
      missingCount,
      uniqueCount: colUniques[col].size,
      inconsistentCount: colInconsistent[col],
      completenessRate,
      sampleValues: Array.from(colUniques[col]).slice(0, 4),
      mean,
      median,
      mode: strs.length > 0 ? computeMode(strs) : undefined,
      min,
      max,
    };
  });

  const completenessRate = totalCells > 0 ? ((totalCells - missingCells) / totalCells) * 100 : 100;

  return {
    rowCount,
    columnCount,
    totalCells,
    missingCells,
    duplicateRows,
    inconsistentCells,
    completenessRate,
    columns: columnProfiles,
    rowDiagnostics,
  };
}

export function createDefaultPipelineSteps(dataset: Dataset): CleaningStepConfig[] {
  return [
    {
      id: 'step_dedupe',
      type: 'remove_duplicates',
      title: 'Remove Duplicate Records',
      description: 'Detect and eliminate repeated rows so totals and counts are never inflated.',
      enabled: true,
      dedupeMode: 'exact',
      dedupeKeyColumn: dataset.keyColumn || dataset.columns[0],
    },
    {
      id: 'step_clean_numbers',
      type: 'clean_numbers',
      title: 'Parse Numeric & Currency Fields',
      description: 'Strip currency symbols, commas, and coerce numeric strings into clean numbers.',
      enabled: true,
      roundDecimals: 2,
    },
    {
      id: 'step_trim_case',
      type: 'trim_and_case',
      title: 'Trim Whitespace & Standardize Casing',
      description: 'Remove leading/trailing spaces and unify inconsistent text capitalization.',
      enabled: true,
      casingMode: 'title',
    },
    {
      id: 'step_categories',
      type: 'standardize_categories',
      title: 'Normalize Category & Region Aliases',
      description: 'Map shorthand synonyms (e.g., "us", "N. America", "asia-pacific") to canonical labels.',
      enabled: true,
    },
    {
      id: 'step_dates',
      type: 'standardize_dates',
      title: 'Standardize Date Formats',
      description: 'Convert mixed locale dates (MM/DD/YYYY, YYYY.MM.DD, text dates) to uniform ISO dates.',
      enabled: true,
      dateOutputFormat: 'YYYY-MM-DD',
    },
    {
      id: 'step_missing',
      type: 'handle_missing',
      title: 'Handle Missing Values',
      description: 'Impute missing numeric cells (median/mean/zero) and categorical gaps (mode/constant) or drop incomplete rows.',
      enabled: true,
      numericImpute: 'median',
      textImpute: 'mode',
    },
  ];
}

export function runCleaningPipeline(
  rawRows: DataRow[],
  columns: string[],
  steps: CleaningStepConfig[]
): PipelineExecutionResult {
  const start = performance.now();
  const rawProfile = profileDataset(rawRows, columns);

  const semanticMap: Record<string, ColumnSemanticType> = {};
  rawProfile.columns.forEach((c) => {
    semanticMap[c.name] = c.semanticType;
  });

  // Track original row index alongside working copies
  let working = rawRows.map((row, index) => ({
    sourceIndex: index,
    data: { ...row },
  }));

  const cellChangesBySourceRow: Record<number, Record<string, CellChange>> = {};
  const removedSourceRowIndices = new Set<number>();
  const auditLog: StepAuditRecord[] = [];
  let totalCellsModified = 0;
  let totalRowsRemoved = 0;

  const recordChange = (sourceIndex: number, col: string, before: CellValue, after: CellValue, stepTitle: string) => {
    if (String(before ?? '') === String(after ?? '')) return false;
    if (!cellChangesBySourceRow[sourceIndex]) {
      cellChangesBySourceRow[sourceIndex] = {};
    }
    const existing = cellChangesBySourceRow[sourceIndex][col];
    cellChangesBySourceRow[sourceIndex][col] = {
      before: existing ? existing.before : before,
      after,
      stepTitle,
    };
    return true;
  };

  for (const step of steps) {
    if (!step.enabled) {
      auditLog.push({
        stepId: step.id,
        stepType: step.type,
        stepTitle: step.title,
        enabled: false,
        rowsRemoved: 0,
        cellsModified: 0,
        summary: 'Skipped (step disabled)',
      });
      continue;
    }

    let stepRowsRemoved = 0;
    let stepCellsModified = 0;
    let summary = 'No changes required';

    if (step.type === 'remove_duplicates') {
      const seen = new Set<string>();
      const nextWorking: typeof working = [];
      for (const item of working) {
        const key =
          step.dedupeMode === 'key_column' && step.dedupeKeyColumn && columns.includes(step.dedupeKeyColumn)
            ? String(item.data[step.dedupeKeyColumn] ?? '').trim().toLowerCase()
            : columns.map((c) => String(item.data[c] ?? '').trim().toLowerCase()).join('||');

        if (key && seen.has(key)) {
          stepRowsRemoved++;
          removedSourceRowIndices.add(item.sourceIndex);
        } else {
          if (key) seen.add(key);
          nextWorking.push(item);
        }
      }
      working = nextWorking;
      summary =
        stepRowsRemoved > 0
          ? `Removed ${stepRowsRemoved} duplicate ${stepRowsRemoved === 1 ? 'row' : 'rows'} (${step.dedupeMode === 'key_column' ? `by ${step.dedupeKeyColumn}` : 'exact match'})`
          : 'No duplicate rows detected';
    } else if (step.type === 'clean_numbers') {
      const decimals = step.roundDecimals ?? 2;
      const factor = Math.pow(10, decimals);
      for (const item of working) {
        for (const col of columns) {
          const type = semanticMap[col];
          if (type !== 'currency' && type !== 'number') continue;
          const val = item.data[col];
          if (isMissingValue(val)) continue;
          const parsed = parseNumericValue(val);
          if (parsed !== null) {
            const rounded = Math.round(parsed * factor) / factor;
            if (typeof val !== 'number' || val !== rounded) {
              if (recordChange(item.sourceIndex, col, val, rounded, step.title)) {
                stepCellsModified++;
              }
              item.data[col] = rounded;
            }
          }
        }
      }
      summary =
        stepCellsModified > 0
          ? `Parsed ${stepCellsModified} currency/numeric cells into clean floats`
          : 'All numeric columns already cleanly typed';
    } else if (step.type === 'trim_and_case') {
      const mode = step.casingMode || 'title';
      for (const item of working) {
        for (const col of columns) {
          const type = semanticMap[col];
          if (type !== 'text' && type !== 'category') continue;
          const val = item.data[col];
          if (isMissingValue(val)) continue;
          const rawStr = String(val);
          let next = rawStr.trim().replace(/\s+/g, ' ');
          if (mode === 'title') next = toTitleCase(next);
          else if (mode === 'upper') next = next.toUpperCase();
          else if (mode === 'lower') next = next.toLowerCase();

          if (next !== rawStr) {
            if (recordChange(item.sourceIndex, col, val, next, step.title)) {
              stepCellsModified++;
            }
            item.data[col] = next;
          }
        }
      }
      summary =
        stepCellsModified > 0
          ? `Trimmed and normalized casing on ${stepCellsModified} text cells`
          : 'Text casing and spacing already consistent';
    } else if (step.type === 'standardize_categories') {
      for (const item of working) {
        for (const col of columns) {
          const type = semanticMap[col];
          if (type !== 'category') continue;
          const val = item.data[col];
          if (isMissingValue(val)) continue;
          const rawStr = String(val);
          const lookup = rawStr.trim().toLowerCase();
          const canonical = CATEGORY_ALIASES[lookup];
          if (canonical && canonical !== rawStr) {
            if (recordChange(item.sourceIndex, col, val, canonical, step.title)) {
              stepCellsModified++;
            }
            item.data[col] = canonical;
          }
        }
      }
      summary =
        stepCellsModified > 0
          ? `Mapped ${stepCellsModified} category variants to canonical labels`
          : 'No alias discrepancies found';
    } else if (step.type === 'standardize_dates') {
      const fmt = step.dateOutputFormat || 'YYYY-MM-DD';
      for (const item of working) {
        for (const col of columns) {
          if (semanticMap[col] !== 'date') continue;
          const val = item.data[col];
          if (isMissingValue(val)) continue;
          const iso = parseFlexibleDate(val);
          if (iso) {
            const formatted = formatDateOutput(iso, fmt);
            if (String(val) !== formatted) {
              if (recordChange(item.sourceIndex, col, val, formatted, step.title)) {
                stepCellsModified++;
              }
              item.data[col] = formatted;
            }
          }
        }
      }
      summary =
        stepCellsModified > 0
          ? `Standardized ${stepCellsModified} date entries to ${fmt}`
          : `All dates already conform to ${fmt}`;
    } else if (step.type === 'handle_missing') {
      const numStrategy = step.numericImpute || 'median';
      const textStrategy = step.textImpute || 'mode';

      // Precompute column fill values from currently valid working rows
      const colFillNumber: Record<string, number> = {};
      const colFillText: Record<string, string> = {};

      for (const col of columns) {
        const type = semanticMap[col];
        if (type === 'number' || type === 'currency') {
          const nums = working
            .map((w) => parseNumericValue(w.data[col]))
            .filter((n): n is number => n !== null);
          if (numStrategy === 'mean') {
            const avg = nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
            colFillNumber[col] = Math.round(avg * 100) / 100;
          } else if (numStrategy === 'median') {
            colFillNumber[col] = Math.round(computeMedian(nums) * 100) / 100;
          } else {
            colFillNumber[col] = 0;
          }
        } else {
          const vals = working
            .map((w) => w.data[col])
            .filter((v) => !isMissingValue(v))
            .map((v) => String(v).trim());
          colFillText[col] = textStrategy === 'mode' && vals.length > 0 ? computeMode(vals) : 'Unknown';
        }
      }

      const nextWorking: typeof working = [];
      for (const item of working) {
        let shouldDrop = false;
        for (const col of columns) {
          if (!isMissingValue(item.data[col])) continue;
          const type = semanticMap[col];
          const isNum = type === 'number' || type === 'currency';
          if ((isNum && numStrategy === 'drop') || (!isNum && textStrategy === 'drop')) {
            shouldDrop = true;
            break;
          }
        }

        if (shouldDrop) {
          stepRowsRemoved++;
          removedSourceRowIndices.add(item.sourceIndex);
          continue;
        }

        for (const col of columns) {
          if (!isMissingValue(item.data[col])) continue;
          const type = semanticMap[col];
          const before = item.data[col];
          const fillVal: CellValue =
            type === 'number' || type === 'currency' ? colFillNumber[col] : colFillText[col];
          if (recordChange(item.sourceIndex, col, before, fillVal, step.title)) {
            stepCellsModified++;
          }
          item.data[col] = fillVal;
        }
        nextWorking.push(item);
      }

      working = nextWorking;
      const parts: string[] = [];
      if (stepCellsModified > 0) parts.push(`Imputed ${stepCellsModified} missing cells`);
      if (stepRowsRemoved > 0) parts.push(`Dropped ${stepRowsRemoved} incomplete rows`);
      summary = parts.length > 0 ? parts.join(' · ') : 'Zero missing values remaining';
    }

    totalRowsRemoved += stepRowsRemoved;
    totalCellsModified += stepCellsModified;

    auditLog.push({
      stepId: step.id,
      stepType: step.type,
      stepTitle: step.title,
      enabled: true,
      rowsRemoved: stepRowsRemoved,
      cellsModified: stepCellsModified,
      summary,
    });
  }

  const cleanedRows = working.map((w) => w.data);
  const cleanedSourceIndices = working.map((w) => w.sourceIndex);
  const cleanedProfile = profileDataset(cleanedRows, columns);
  const executionTimeMs = Math.max(1, Math.round((performance.now() - start) * 10) / 10);

  return {
    rawProfile,
    cleanedRows,
    cleanedProfile,
    auditLog,
    cellChangesBySourceRow,
    removedSourceRowIndices,
    cleanedSourceIndices,
    totalCellsModified,
    totalRowsRemoved,
    executionTimeMs,
  };
}

export async function parseUploadedFile(file: File): Promise<Dataset> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook does not contain any readable sheets.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: '',
    raw: false,
  });

  if (rawObjects.length === 0) {
    throw new Error('The uploaded file appears empty. Please upload a CSV or Excel sheet with headers and rows.');
  }

  const columns = Object.keys(rawObjects[0]);
  const rows: DataRow[] = rawObjects.slice(0, 1500).map((obj) => {
    const cleanRow: DataRow = {};
    for (const col of columns) {
      const val = obj[col];
      if (val === undefined || val === null) {
        cleanRow[col] = '';
      } else if (typeof val === 'number') {
        cleanRow[col] = val;
      } else {
        cleanRow[col] = String(val);
      }
    }
    return cleanRow;
  });

  const profile = profileDataset(rows, columns);
  const primaryMetricColumn =
    profile.columns.find((c) => c.semanticType === 'currency')?.name ||
    profile.columns.find((c) => c.semanticType === 'number')?.name;
  const primaryCategoryColumn = profile.columns.find((c) => c.semanticType === 'category')?.name;
  const primaryDateColumn = profile.columns.find((c) => c.semanticType === 'date')?.name;
  const keyColumn = profile.columns.find((c) => c.semanticType === 'id')?.name || columns[0];

  const cleanName = file.name.replace(/\.(csv|xlsx|xls|tsv)$/i, '').replace(/[_-]+/g, ' ');

  return {
    id: `upload_${Date.now()}`,
    name: toTitleCase(cleanName),
    fileName: file.name,
    description: `Uploaded local dataset (${rows.length.toLocaleString()} rows × ${columns.length} columns).`,
    columns,
    rows,
    primaryMetricColumn,
    primaryCategoryColumn,
    primaryDateColumn,
    keyColumn,
    isUploaded: true,
  };
}

export function exportCleanedCsv(rows: DataRow[], columns: string[], baseFileName: string): void {
  const escapeCsv = (val: CellValue) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = columns.map(escapeCsv).join(',');
  const body = rows.map((r) => columns.map((c) => escapeCsv(r[c])).join(',')).join('\n');
  const csvContent = `${header}\n${body}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stem = baseFileName.replace(/\.(csv|xlsx|xls|tsv)$/i, '');
  link.href = url;
  link.download = `${stem}_cleaned.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportExcelReport(dataset: Dataset, result: PipelineExecutionResult): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Cleaned Data
  const cleanedSheet = XLSX.utils.json_to_sheet(result.cleanedRows, { header: dataset.columns });
  XLSX.utils.book_append_sheet(wb, cleanedSheet, 'Cleaned_Data');

  // Sheet 2: Executive KPI Summary
  const metricCol =
    dataset.primaryMetricColumn ||
    result.cleanedProfile.columns.find((c) => c.semanticType === 'currency' || c.semanticType === 'number')?.name;

  const cleanedTotal = metricCol
    ? result.cleanedRows.reduce((sum, r) => sum + (parseNumericValue(r[metricCol]) || 0), 0)
    : 0;
  const rawTotal = metricCol
    ? dataset.rows.reduce((sum, r) => sum + (parseNumericValue(r[metricCol]) || 0), 0)
    : 0;

  const summaryRows = [
    { Metric: 'Source File', Value: dataset.fileName },
    { Metric: 'Generated At', Value: new Date().toISOString().slice(0, 19).replace('T', ' ') },
    { Metric: 'Raw Row Count', Value: result.rawProfile.rowCount },
    { Metric: 'Cleaned Row Count', Value: result.cleanedProfile.rowCount },
    { Metric: 'Duplicate / Dropped Rows Removed', Value: result.totalRowsRemoved },
    { Metric: 'Cells Repaired / Standardized', Value: result.totalCellsModified },
    { Metric: 'Completeness Before (%)', Value: Number(result.rawProfile.completenessRate.toFixed(1)) },
    { Metric: 'Completeness After (%)', Value: Number(result.cleanedProfile.completenessRate.toFixed(1)) },
    ...(metricCol
      ? [
          { Metric: `Raw ${metricCol} Total (Unverified)`, Value: Number(rawTotal.toFixed(2)) },
          { Metric: `Cleaned ${metricCol} Total`, Value: Number(cleanedTotal.toFixed(2)) },
        ]
      : []),
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Executive_Summary');

  // Sheet 3: Cleaning Audit Log
  const auditRows = result.auditLog.map((step, i) => ({
    Order: i + 1,
    Step: step.stepTitle,
    Status: step.enabled ? 'Applied' : 'Skipped',
    Rows_Removed: step.rowsRemoved,
    Cells_Modified: step.cellsModified,
    Details: step.summary,
  }));
  const auditSheet = XLSX.utils.json_to_sheet(auditRows);
  XLSX.utils.book_append_sheet(wb, auditSheet, 'Cleaning_Audit_Log');

  // Sheet 4: Category Breakdown (if available)
  const catCol =
    dataset.primaryCategoryColumn ||
    result.cleanedProfile.columns.find((c) => c.semanticType === 'category')?.name;
  if (catCol && metricCol) {
    const grouped = new Map<string, { count: number; total: number }>();
    for (const row of result.cleanedRows) {
      const key = String(row[catCol] ?? 'Unknown');
      const val = parseNumericValue(row[metricCol]) || 0;
      const cur = grouped.get(key) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += val;
      grouped.set(key, cur);
    }
    const breakdownRows = Array.from(grouped.entries())
      .map(([category, stats]) => ({
        [catCol]: category,
        Records: stats.count,
        [`Total_${metricCol}`]: Number(stats.total.toFixed(2)),
        [`Average_${metricCol}`]: Number((stats.total / Math.max(1, stats.count)).toFixed(2)),
      }))
      .sort((a, b) => Number(b[`Total_${metricCol}`]) - Number(a[`Total_${metricCol}`]));

    const breakdownSheet = XLSX.utils.json_to_sheet(breakdownRows);
    XLSX.utils.book_append_sheet(wb, breakdownSheet, 'Category_Summary');
  }

  const stem = dataset.fileName.replace(/\.(csv|xlsx|xls|tsv)$/i, '');
  XLSX.writeFile(wb, `${stem}_automated_report.xlsx`);
}

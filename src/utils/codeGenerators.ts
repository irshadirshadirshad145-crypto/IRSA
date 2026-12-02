import { CleaningStepConfig, Dataset, PipelineExecutionResult } from '../types/data';

export function generatePythonScript(
  dataset: Dataset,
  steps: CleaningStepConfig[],
  result: PipelineExecutionResult
): string {
  const numCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'currency' || c.semanticType === 'number')
    .map((c) => c.name);
  const dateCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'date')
    .map((c) => c.name);
  const textCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'text' || c.semanticType === 'category')
    .map((c) => c.name);
  const catCol =
    dataset.primaryCategoryColumn ||
    result.rawProfile.columns.find((c) => c.semanticType === 'category')?.name ||
    dataset.columns[0];
  const metricCol =
    dataset.primaryMetricColumn ||
    numCols[0] ||
    dataset.columns[dataset.columns.length - 1];

  const isExcelInput = /\.xlsx?$/i.test(dataset.fileName);
  const loadLine = isExcelInput
    ? `df = pd.read_excel("${dataset.fileName}", na_values=["", "N/A", "NA", "null", "-"])`
    : `df = pd.read_csv("${dataset.fileName}", na_values=["", "N/A", "NA", "null", "-"])`;

  const blocks: string[] = [
    `"""`,
    `Automated Data Cleaning & Executive Reporting Workflow`,
    `Source Dataset: ${dataset.fileName}`,
    `Generated Pipeline Steps: ${steps.filter((s) => s.enabled).length} active rules`,
    `"""`,
    ``,
    `import pandas as pd`,
    `import matplotlib.pyplot as plt`,
    ``,
    `# 1. Load Raw Dataset`,
    loadLine,
    `raw_row_count = len(df)`,
    `print(f"Loaded {raw_row_count:,} raw records across {df.shape[1]} columns.")`,
    ``,
  ];

  for (const step of steps) {
    if (!step.enabled) continue;

    if (step.type === 'remove_duplicates') {
      if (step.dedupeMode === 'key_column' && step.dedupeKeyColumn) {
        blocks.push(`# Step: ${step.title} (Key Column: ${step.dedupeKeyColumn})`);
        blocks.push(`df = df.drop_duplicates(subset=["${step.dedupeKeyColumn}"], keep="first").copy()`);
      } else {
        blocks.push(`# Step: ${step.title} (Exact Row Match)`);
        blocks.push(`df = df.drop_duplicates(keep="first").copy()`);
      }
      blocks.push(``);
    }

    if (step.type === 'clean_numbers' && numCols.length > 0) {
      const decimals = step.roundDecimals ?? 2;
      blocks.push(`# Step: ${step.title}`);
      blocks.push(`numeric_columns = ${JSON.stringify(numCols)}`);
      blocks.push(`for col in numeric_columns:`);
      blocks.push(`    df[col] = (`);
      blocks.push(`        df[col].astype(str)`);
      blocks.push(`        .str.replace(r"[$€£¥,%]", "", regex=True)`);
      blocks.push(`        .str.strip()`);
      blocks.push(`    )`);
      blocks.push(`    df[col] = pd.to_numeric(df[col], errors="coerce").round(${decimals})`);
      blocks.push(``);
    }

    if (step.type === 'trim_and_case' && textCols.length > 0) {
      const mode = step.casingMode || 'title';
      const caseExpr =
        mode === 'upper'
          ? '.str.upper()'
          : mode === 'lower'
            ? '.str.lower()'
            : mode === 'title'
              ? '.str.title()'
              : '';
      blocks.push(`# Step: ${step.title}`);
      blocks.push(`text_columns = ${JSON.stringify(textCols)}`);
      blocks.push(`for col in text_columns:`);
      blocks.push(`    df[col] = df[col].astype("string").str.strip().str.replace(r"\\s+", " ", regex=True)${caseExpr}`);
      blocks.push(``);
    }

    if (step.type === 'standardize_categories') {
      blocks.push(`# Step: ${step.title}`);
      blocks.push(`CATEGORY_MAP = {`);
      blocks.push(`    "us": "United States", "usa": "United States", "u.s.a.": "United States",`);
      blocks.push(`    "uk": "United Kingdom", "n. america": "North America",`);
      blocks.push(`    "europe": "EMEA", "emea": "EMEA", "asia-pacific": "APAC",`);
      blocks.push(`    "apac": "APAC", "latam": "LATAM"`);
      blocks.push(`}`);
      blocks.push(`if "${catCol}" in df.columns:`);
      blocks.push(`    df["${catCol}"] = df["${catCol}"].apply(`);
      blocks.push(`        lambda v: CATEGORY_MAP.get(str(v).strip().lower(), v) if pd.notna(v) else v`);
      blocks.push(`    )`);
      blocks.push(``);
    }

    if (step.type === 'standardize_dates' && dateCols.length > 0) {
      const strftimeFmt = step.dateOutputFormat === 'MM/DD/YYYY' ? '%m/%d/%Y' : '%Y-%m-%d';
      blocks.push(`# Step: ${step.title}`);
      blocks.push(`date_columns = ${JSON.stringify(dateCols)}`);
      blocks.push(`for col in date_columns:`);
      blocks.push(`    df[col] = pd.to_datetime(df[col], format="mixed", errors="coerce").dt.strftime("${strftimeFmt}")`);
      blocks.push(``);
    }

    if (step.type === 'handle_missing') {
      const numStrat = step.numericImpute || 'median';
      const txtStrat = step.textImpute || 'mode';
      blocks.push(`# Step: ${step.title}`);
      if (numStrat === 'drop') {
        blocks.push(`df = df.dropna(subset=${JSON.stringify(numCols)})`);
      } else if (numCols.length > 0) {
        blocks.push(`for col in ${JSON.stringify(numCols)}:`);
        if (numStrat === 'median') {
          blocks.push(`    df[col] = df[col].fillna(df[col].median())`);
        } else if (numStrat === 'mean') {
          blocks.push(`    df[col] = df[col].fillna(df[col].mean().round(2))`);
        } else {
          blocks.push(`    df[col] = df[col].fillna(0)`);
        }
      }
      if (txtStrat === 'drop') {
        blocks.push(`df = df.dropna(subset=${JSON.stringify(textCols)})`);
      } else if (textCols.length > 0) {
        blocks.push(`for col in ${JSON.stringify(textCols)}:`);
        if (txtStrat === 'mode') {
          blocks.push(`    mode_val = df[col].mode().iloc[0] if not df[col].mode().empty else "Unknown"`);
          blocks.push(`    df[col] = df[col].fillna(mode_val)`);
        } else {
          blocks.push(`    df[col] = df[col].fillna("Unknown")`);
        }
      }
      blocks.push(``);
    }
  }

  const stem = dataset.fileName.replace(/\.(csv|xlsx|xls|tsv)$/i, '');

  blocks.push(`# 2. Generate Automated Summary & Visual Report`);
  blocks.push(`summary = (`);
  blocks.push(`    df.groupby("${catCol}", dropna=False)["${metricCol}"]`);
  blocks.push(`    .agg(Records="count", Total="sum", Average="mean")`);
  blocks.push(`    .sort_values("Total", ascending=False)`);
  blocks.push(`    .reset_index()`);
  blocks.push(`)`);
  blocks.push(``);
  blocks.push(`# Export multi-sheet Excel report`);
  blocks.push(`output_excel = "${stem}_automated_report.xlsx"`);
  blocks.push(`with pd.ExcelWriter(output_excel, engine="openpyxl") as writer:`);
  blocks.push(`    df.to_excel(writer, sheet_name="Cleaned_Data", index=False)`);
  blocks.push(`    summary.to_excel(writer, sheet_name="Executive_Summary", index=False)`);
  blocks.push(``);
  blocks.push(`# Save executive summary bar chart`);
  blocks.push(`ax = summary.plot(kind="bar", x="${catCol}", y="Total", color="#1D4ED8", legend=False, figsize=(9, 4.5))`);
  blocks.push(`ax.set_title("Automated Summary: ${metricCol} by ${catCol}")`);
  blocks.push(`ax.set_ylabel("${metricCol}")`);
  blocks.push(`plt.tight_layout()`);
  blocks.push(`plt.savefig("${stem}_summary_chart.png", dpi=150)`);
  blocks.push(`print(f"Pipeline complete: {len(df):,} clean rows exported to {output_excel}")`);

  return blocks.join('\n');
}

export function generateExcelPowerQuery(
  dataset: Dataset,
  steps: CleaningStepConfig[],
  result: PipelineExecutionResult
): { powerQuery: string; vbaMacro: string } {
  const numCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'currency' || c.semanticType === 'number')
    .map((c) => c.name);
  const dateCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'date')
    .map((c) => c.name);
  const textCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'text' || c.semanticType === 'category')
    .map((c) => c.name);

  const lines: string[] = [
    `// Excel Power Query M Script — Paste into Data > Get Data > Blank Query > Advanced Editor`,
    `let`,
    `    Source = Csv.Document(File.Contents("C:\\Data\\${dataset.fileName}"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),`,
    `    PromotedHeaders = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),`,
    `    NormalizeSentinels = Table.ReplaceValue(PromotedHeaders, "N/A", null, Replacer.ReplaceValue, Table.ColumnNames(PromotedHeaders)),`,
    `    NormalizeDashes = Table.ReplaceValue(NormalizeSentinels, "-", null, Replacer.ReplaceValue, Table.ColumnNames(NormalizeSentinels)),`,
  ];

  let prevStep = 'NormalizeDashes';

  for (const step of steps) {
    if (!step.enabled) continue;

    if (step.type === 'remove_duplicates') {
      if (step.dedupeMode === 'key_column' && step.dedupeKeyColumn) {
        lines.push(`    RemovedDuplicates = Table.Distinct(${prevStep}, {"${step.dedupeKeyColumn}"}),`);
      } else {
        lines.push(`    RemovedDuplicates = Table.Distinct(${prevStep}),`);
      }
      prevStep = 'RemovedDuplicates';
    }

    if (step.type === 'trim_and_case' && textCols.length > 0) {
      const fn =
        step.casingMode === 'upper'
          ? 'Text.Upper'
          : step.casingMode === 'lower'
            ? 'Text.Lower'
            : step.casingMode === 'title'
              ? 'Text.Proper'
              : 'Text.Trim';
      const transforms = textCols
        .map((c) => `{"${c}", each if _ = null then null else ${fn}(Text.Trim(Text.Clean(_))), type text}`)
        .join(', ');
      lines.push(`    NormalizedText = Table.TransformColumns(${prevStep}, {${transforms}}),`);
      prevStep = 'NormalizedText';
    }

    if (step.type === 'clean_numbers' && numCols.length > 0) {
      const transforms = numCols
        .map(
          (c) =>
            `{"${c}", each try Number.From(Text.Select(Text.From(_), {"0".."9", ".", "-"})) otherwise null, type number}`
        )
        .join(', ');
      lines.push(`    CleanedNumbers = Table.TransformColumns(${prevStep}, {${transforms}}),`);
      prevStep = 'CleanedNumbers';
    }

    if (step.type === 'standardize_dates' && dateCols.length > 0) {
      const transforms = dateCols
        .map((c) => `{"${c}", each try Date.FromText(Text.Replace(Text.From(_), ".", "-")) otherwise null, type date}`)
        .join(', ');
      lines.push(`    StandardizedDates = Table.TransformColumns(${prevStep}, {${transforms}}),`);
      prevStep = 'StandardizedDates';
    }

    if (step.type === 'handle_missing') {
      if (numCols.length > 0 && step.numericImpute !== 'drop') {
        const aggFn = step.numericImpute === 'mean' ? 'List.Average' : step.numericImpute === 'zero' ? null : 'List.Median';
        const col = numCols[0];
        if (aggFn) {
          lines.push(`    NumericFillVal = ${aggFn}(List.RemoveNulls(Table.Column(${prevStep}, "${col}"))),`);
          lines.push(`    ImputedNumeric = Table.ReplaceValue(${prevStep}, null, NumericFillVal, Replacer.ReplaceValue, {"${col}"}),`);
        } else {
          lines.push(`    ImputedNumeric = Table.ReplaceValue(${prevStep}, null, 0, Replacer.ReplaceValue, ${JSON.stringify(numCols).replace('[', '{').replace(']', '}')}),`);
        }
        prevStep = 'ImputedNumeric';
      }
      if (textCols.length > 0 && step.textImpute !== 'drop') {
        const listLiteral = `{${textCols.map((c) => `"${c}"`).join(', ')}}`;
        lines.push(`    ImputedText = Table.ReplaceValue(${prevStep}, null, "Unknown", Replacer.ReplaceValue, ${listLiteral}),`);
        prevStep = 'ImputedText';
      }
    }
  }

  lines.push(`    FinalOutput = ${prevStep}`);
  lines.push(`in`);
  lines.push(`    FinalOutput`);

  const catCol =
    dataset.primaryCategoryColumn ||
    result.rawProfile.columns.find((c) => c.semanticType === 'category')?.name ||
    dataset.columns[0];
  const metricCol = dataset.primaryMetricColumn || numCols[0] || dataset.columns[dataset.columns.length - 1];

  const vbaMacro = `' Excel VBA Automation Macro — One-Click Refresh & Automated Summary Sheet
Sub RunAutomatedCleaningAndReport()
    Dim wsData As Worksheet
    Dim wsSummary As Worksheet
    Dim pc As PivotCache
    Dim pt As PivotTable

    Application.ScreenUpdating = False

    ' 1. Refresh Power Query cleaning connections
    ThisWorkbook.RefreshAll
    Application.CalculateUntilAsyncQueriesDone

    ' 2. Rebuild Executive Summary Pivot Sheet
    Set wsData = ThisWorkbook.Sheets("Cleaned_Data")
    On Error Resume Next
    Application.DisplayAlerts = False
    ThisWorkbook.Sheets("Executive_Summary").Delete
    Application.DisplayAlerts = True
    On Error GoTo 0

    Set wsSummary = ThisWorkbook.Sheets.Add(After:=wsData)
    wsSummary.Name = "Executive_Summary"

    Set pc = ThisWorkbook.PivotCaches.Create( _
        SourceType:=xlDatabase, _
        SourceData:=wsData.UsedRange)

    Set pt = pc.CreatePivotTable( _
        TableDestination:=wsSummary.Range("B3"), _
        TableName:="AutomatedSummaryPivot")

    With pt
        .PivotFields("${catCol}").Orientation = xlRowField
        .AddDataField .PivotFields("${metricCol}"), "Total ${metricCol}", xlSum
        .PivotFields("Total ${metricCol}").NumberFormat = "$#,##0.00"
    End With

    wsSummary.Columns.AutoFit
    Application.ScreenUpdating = True
    MsgBox "Data cleaning & automated report refresh complete.", vbInformation, "CleanFlow Automation"
End Sub`;

  return {
    powerQuery: lines.join('\n'),
    vbaMacro,
  };
}

export function generatePowerBIScript(
  dataset: Dataset,
  steps: CleaningStepConfig[],
  result: PipelineExecutionResult
): { daxMeasures: string; powerQueryM: string } {
  const { powerQuery } = generateExcelPowerQuery(dataset, steps, result);
  const numCols = result.rawProfile.columns
    .filter((c) => c.semanticType === 'currency' || c.semanticType === 'number')
    .map((c) => c.name);
  const metricCol = dataset.primaryMetricColumn || numCols[0] || dataset.columns[dataset.columns.length - 1];
  const keyCol = dataset.keyColumn || dataset.columns[0];
  const dateCol = dataset.primaryDateColumn || result.rawProfile.columns.find((c) => c.semanticType === 'date')?.name;
  const tableName = dataset.name.replace(/[^a-zA-Z0-9]/g, '_');

  const daxMeasures = `// Power BI DAX Measures — Paste into Modeling > New Measure
// Table Name: '${tableName}'

Total ${metricCol} =
SUM ( '${tableName}'[${metricCol}] )

Average ${metricCol} =
AVERAGE ( '${tableName}'[${metricCol}] )

Clean Record Count =
COUNTROWS ( '${tableName}' )

Distinct ${keyCol} Count =
DISTINCTCOUNT ( '${tableName}'[${keyCol}] )

Data Completeness % =
VAR TotalRows = COUNTROWS ( '${tableName}' )
VAR NonBlankMetric = COUNT ( '${tableName}'[${metricCol}] )
RETURN
DIVIDE ( NonBlankMetric, TotalRows, 0 )
${
  dateCol
    ? `
Running ${metricCol} (Cumulative) =
CALCULATE (
    [Total ${metricCol}],
    FILTER (
        ALLSELECTED ( '${tableName}'[${dateCol}] ),
        '${tableName}'[${dateCol}] <= MAX ( '${tableName}'[${dateCol}] )
    )
)`
    : ''
}`;

  return {
    daxMeasures,
    powerQueryM: powerQuery.replace(
      '// Excel Power Query M Script — Paste into Data > Get Data > Blank Query > Advanced Editor',
      '// Power BI Power Query M Script — Paste into Transform Data > Advanced Editor'
    ),
  };
}

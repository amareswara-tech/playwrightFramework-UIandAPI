import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

interface ApiExecutionReportOptions {
  outputDirectory: string;
  standardReportDirectoryName: string;
  suite: string;
  environment: string;
  startedAt: string;
  reportRetention: number;
}

type DisplayResult = 'Passed' | 'Failed' | 'Flaky' | 'Skipped' | 'Blocked' | 'Timed out' | 'Interrupted';

interface ExecutionRow {
  describe: string;
  name: string;
  expectedStatus: string;
  actualStatus: string;
  result: DisplayResult;
  testId: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

function annotationsFor(result: TestResult | undefined, type: string): string {
  if (!result) return '';
  return result.annotations
    .filter(annotation => annotation.type === type)
    .map(annotation => annotation.description ?? '')
    .filter(Boolean)
    .join('; ');
}

function displayResult(test: TestCase, result: TestResult | undefined): DisplayResult {
  if (!result) return 'Blocked';
  if (test.outcome() === 'flaky') return 'Flaky';
  switch (result.status) {
    case 'passed': return 'Passed';
    case 'failed': return 'Failed';
    case 'timedOut': return 'Timed out';
    case 'interrupted': return 'Interrupted';
    case 'skipped': return 'Skipped';
  }
}

function executionRows(tests: TestCase[]): ExecutionRow[] {
  return tests.map(test => {
    const titles = test.titlePath();
    if (titles[0] === path.basename(test.location.file)) titles.shift();
    const name = titles.pop() ?? test.title;
    const latestResult = test.results.at(-1);
    return {
      describe: titles.at(-1) ?? '—',
      name,
      expectedStatus: annotationsFor(latestResult, 'api-expected-status') || 'Not captured',
      actualStatus: annotationsFor(latestResult, 'api-actual-status') || 'No response',
      result: displayResult(test, latestResult),
      testId: test.id,
    };
  });
}

function countResult(rows: ExecutionRow[], result: DisplayResult): number {
  return rows.filter(row => row.result === result).length;
}

function renderReport(rows: ExecutionRow[], options: ApiExecutionReportOptions, finishedAt: Date): string {
  const startedAt = new Date(options.startedAt);
  const elapsedMs = Math.max(0, finishedAt.getTime() - startedAt.getTime());
  const counts: Array<[string, number]> = [
    ['Total test cases', rows.length],
    ['Executed', rows.filter(row => row.result !== 'Blocked').length],
    ['Passed', countResult(rows, 'Passed')],
    ['Failed', countResult(rows, 'Failed')],
    ['Flaky', countResult(rows, 'Flaky')],
    ['Blocked', countResult(rows, 'Blocked')],
    ['Skipped', countResult(rows, 'Skipped')],
    ['Timed out', countResult(rows, 'Timed out')],
    ['Interrupted', countResult(rows, 'Interrupted')],
  ];
  const standardReportUrl = `${encodeURIComponent(options.standardReportDirectoryName)}/index.html#?testId=`;
  const tableRows = rows.map(row => {
    const href = `${standardReportUrl}${encodeURIComponent(row.testId)}`;
    return `<tr>
      <td>${escapeHtml(row.describe)}</td>
      <td><a href="${escapeHtml(href)}">${escapeHtml(row.name)}</a></td>
      <td>${escapeHtml(row.expectedStatus)}</td>
      <td>${escapeHtml(row.actualStatus)}</td>
      <td><span class="result result-${row.result.toLowerCase().replaceAll(' ', '-')}">${escapeHtml(row.result)}</span></td>
    </tr>`;
  }).join('\n');
  const metricCards = counts.map(([label, count]) => `<div class="metric"><span>${escapeHtml(label)}</span><strong>${count}</strong></div>`).join('\n');
  const startedLabel = startedAt.toLocaleString();
  const finishedLabel = finishedAt.toLocaleString();
  const durationLabel = `${(elapsedMs / 1000).toFixed(2)} sec`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.suite)} — API Execution Report</title>
  <style>
    :root { color-scheme: light; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1d2939; background: #f4f7fb; }
    body { margin: 0; padding: 32px; }
    main { max-width: 1320px; margin: 0 auto; }
    h1 { margin: 0 0 6px; font-size: 28px; }
    h2 { margin: 0 0 18px; font-size: 20px; }
    .subhead { color: #667085; margin: 0 0 28px; }
    section { background: #fff; border: 1px solid #e4e7ec; border-radius: 12px; padding: 24px; margin: 0 0 22px; box-shadow: 0 2px 6px #1018280a; }
    .summary-meta { display: flex; flex-wrap: wrap; gap: 24px; margin: 0 0 20px; color: #475467; }
    .summary-meta strong { color: #101828; }
    .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 12px; }
    .metric { border: 1px solid #eaecf0; border-radius: 9px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .metric span { font-size: 12px; color: #667085; }
    .metric strong { font-size: 24px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; min-width: 850px; }
    th, td { border-bottom: 1px solid #eaecf0; text-align: left; padding: 12px 10px; vertical-align: top; }
    th { color: #475467; background: #f9fafb; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; }
    td { font-size: 14px; }
    a { color: #175cd3; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .result { display: inline-block; padding: 4px 8px; border-radius: 999px; font-size: 12px; font-weight: 650; background: #f2f4f7; color: #344054; }
    .result-passed { background: #dcfae6; color: #067647; }
    .result-failed, .result-timed-out, .result-interrupted { background: #fee4e2; color: #b42318; }
    .result-flaky { background: #fef0c7; color: #b54708; }
    .result-blocked, .result-skipped { background: #f2f4f7; color: #475467; }
    @media (max-width: 700px) { body { padding: 16px; } section { padding: 16px; } }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(options.suite)} Execution Report</h1>
    <p class="subhead">${escapeHtml(options.environment)} · Generated ${escapeHtml(finishedLabel)}</p>
    <section aria-labelledby="summary-title">
      <h2 id="summary-title">Summary</h2>
      <div class="summary-meta">
        <span>Environment: <strong>${escapeHtml(options.environment)}</strong></span>
        <span>Started: <strong>${escapeHtml(startedLabel)}</strong></span>
        <span>Finished: <strong>${escapeHtml(finishedLabel)}</strong></span>
        <span>Execution time: <strong>${escapeHtml(durationLabel)}</strong></span>
      </div>
      <div class="metrics">${metricCards}</div>
    </section>
    <section aria-labelledby="details-title">
      <h2 id="details-title">Execution details</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Test Describe</th><th>Test Name</th><th>Expected Status</th><th>Actual Status</th><th>Result</th></tr></thead>
          <tbody>${tableRows || '<tr><td colspan="5">No test cases were selected for this run.</td></tr>'}</tbody>
        </table>
      </div>
    </section>
  </main>
</body>
</html>`;
}

export default class ApiExecutionReportReporter implements Reporter {
  private readonly options: ApiExecutionReportOptions;
  private tests: TestCase[] = [];
  private finishedAt = new Date();

  constructor(options: ApiExecutionReportOptions) {
    this.options = options;
  }

  onBegin(_config: FullConfig, suite: Suite): void {
    this.tests = suite.allTests();
  }

  onEnd(_result: FullResult): void {
    this.finishedAt = new Date();
  }

  async onExit(): Promise<void> {
    await fs.mkdir(this.options.outputDirectory, { recursive: true });
    const rows = executionRows(this.tests);
    await fs.writeFile(
      path.join(this.options.outputDirectory, 'index.html'),
      renderReport(rows, this.options, this.finishedAt),
      'utf8',
    );
    await this.pruneOldReports();
  }

  private async pruneOldReports(): Promise<void> {
    const parent = path.dirname(this.options.outputDirectory);
    const entries = await fs.readdir(parent, { withFileTypes: true });
    const reports = await Promise.all(entries
      .filter(entry => entry.isDirectory())
      .map(async entry => ({
        fullPath: path.join(parent, entry.name),
        modifiedAt: (await fs.stat(path.join(parent, entry.name))).mtimeMs,
      })));
    reports.sort((left, right) => right.modifiedAt - left.modifiedAt);
    const remove = reports.slice(this.options.reportRetention);
    await Promise.all(remove.map(report => fs.rm(report.fullPath, { recursive: true, force: true })));
  }
}

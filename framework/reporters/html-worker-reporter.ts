import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import * as fs from 'fs';
import * as path from 'path';
import ExcelJS from 'exceljs';
import { readWorkbook } from '../adapters/excel/read-workbook.js';

interface WorkerTestEntry {
  title: string;
  file: string;
  status: string;
  duration: string;
  error: string | null;
}

interface HtmlWorkerReporterOptions {
  reportDir: string;
  suiteMatrixPath: string;
  suiteName: string;
  environment: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeFileName(value: string): string {
  return value.replace(/\\/g, '/').split('/').pop()?.toLowerCase() ?? '';
}

function normalizeRunStatus(value: string): string {
  if (value === 'passed') return 'PASSED';
  if (value === 'skipped') return 'SKIPPED';
  if (value === 'timedOut') return 'TIMED OUT';
  if (value === 'interrupted') return 'INTERRUPTED';
  return 'FAILED';
}

class HtmlWorkerReporter implements Reporter {
  private readonly options: HtmlWorkerReporterOptions;
  private workerResults: Record<string, Record<string, WorkerTestEntry>> = {};

  constructor(options: HtmlWorkerReporterOptions) {
    this.options = options;
  }

  private workerNameFor(test: TestCase): string {
    const projectName = test.parent?.project()?.name ?? '';
    if (projectName.startsWith('Worker_')) {
      const workerNumber = projectName.split('_')[1];
      if (workerNumber) return `Excel Worker ${workerNumber}`;
    }
    return 'General Workspace';
  }

  onBegin(_config: FullConfig, suite: Suite) {
    // Seed all selected tests as skipped so tests Playwright does not start
    // (for example, because a prior ordered step failed) remain in summaries.
    for (const test of suite.allTests()) {
      const workerName = this.workerNameFor(test);
      this.workerResults[workerName] ??= {};
      this.workerResults[workerName]![test.id] = {
        title: test.title,
        file: path.basename(test.location.file),
        status: 'skipped',
        duration: '0.00s',
        error: null,
      };
    }
  }

  onTestEnd(test: TestCase, result: TestResult) {
    const workerName = this.workerNameFor(test);

    if (!this.workerResults[workerName]) {
      this.workerResults[workerName] = {};
    }

    const errorMessage = result && result.error && result.error.message ? result.error.message : null;

    const cleanTitle = test.title || 'Untitled Test Scenario';

    this.workerResults[workerName]![test.id] = {
      title: cleanTitle,
      file: test.location && test.location.file ? path.basename(test.location.file) : 'unknown.spec.ts',
      status: result ? result.status : 'skipped',
      duration: result ? (result.duration / 1000).toFixed(2) + 's' : '0.00s',
      error: errorMessage
    };
  }

  async onEnd() {
    const { reportDir, suiteMatrixPath, suiteName, environment } = this.options;

    fs.mkdirSync(reportDir, { recursive: true });

    // 🔴 1. GENERATE DYNAMIC TIMESTAMP FILENAME FORMAT (YYYY-MM-DD_HH-MM-SS)
    const now = new Date();
    const timestamp = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0') + '_' +
      String(now.getHours()).padStart(2, '0') + '-' +
      String(now.getMinutes()).padStart(2, '0') + '-' +
      String(now.getSeconds()).padStart(2, '0');

    const reportPath = path.resolve(reportDir, `worker-summary_${suiteName}_${environment}_${timestamp}.html`);
    const reportTitle = `${suiteName} (${environment}) Execution Summary`;
    const allResults = Object.values(this.workerResults).flatMap(worker => Object.values(worker));
    const totals = allResults.reduce((counts, test) => {
      if (test.status === 'passed') counts.passed += 1;
      else if (test.status === 'skipped') counts.skipped += 1;
      else counts.failed += 1;
      return counts;
    }, { passed: 0, failed: 0, skipped: 0 });

    // Build plain, valid standard HTML structure strings safely
    let html = '';
    html += '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="UTF-8">\n';
    html += '<title>' + escapeHtml(reportTitle) + '</title>\n';
    html += '<style>\n';
    html += 'body { font-family: "Segoe UI", Tahoma, sans-serif; margin: 30px; background: #f8f9fa; color: #333; }\n';
    html += 'h1 { color: #2c3e50; border-bottom: 2px solid #ecf0f1; padding-bottom: 10px; }\n';
    html += '.worker-section { background: white; margin-bottom: 25px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); padding: 20px; border-left: 5px solid #3498db; }\n';
    html += '.worker-title { font-size: 20px; font-weight: bold; margin-bottom: 15px; color: #2980b9; }\n';
    html += 'table { width: 100%; border-collapse: collapse; margin-top: 10px; }\n';
    html += 'th, td { text-align: left; padding: 12px; border-bottom: 1px solid #edf2f7; }\n';
    html += 'th { background-color: #f7fafc; color: #4a5568; font-weight: 600; }\n';
    html += '.status-passed { color: #2f855a; font-weight: bold; background: #c6f6d5; padding: 4px 8px; border-radius: 4px; }\n';
    html += '.status-failed { color: #9b2c2c; font-weight: bold; background: #fed7d7; padding: 4px 8px; border-radius: 4px; }\n';
    html += '.status-skipped { color: #718096; font-weight: bold; background: #edf2f7; padding: 4px 8px; border-radius: 4px; }\n';
    html += '.execution-summary { display: flex; gap: 12px; margin: 20px 0 28px; flex-wrap: wrap; }\n';
    html += '.summary-card { background: white; min-width: 110px; padding: 14px 18px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }\n';
    html += '.summary-card strong { display: block; font-size: 24px; margin-top: 4px; }\n';
    html += '.error-log { background: #1a202c; color: #f56565; padding: 10px; font-family: monospace; font-size: 13px; border-radius: 4px; margin-top: 5px; white-space: pre-wrap; }\n';
    html += '</style>\n</head>\n<body>\n';
    html += '<h1>' + escapeHtml(reportTitle) + '</h1>\n';
    html += '<p>Generated dynamically on: <strong>' + escapeHtml(now.toLocaleString()) + '</strong></p>\n';
    html += '<section class="execution-summary" aria-label="Execution summary">\n';
    html += '<div class="summary-card">Total Tests<strong>' + allResults.length + '</strong></div>\n';
    html += '<div class="summary-card">Passed<strong>' + totals.passed + '</strong></div>\n';
    html += '<div class="summary-card">Failed<strong>' + totals.failed + '</strong></div>\n';
    html += '<div class="summary-card">Skipped<strong>' + totals.skipped + '</strong></div>\n';
    html += '</section>\n';

    Object.keys(this.workerResults).forEach(workerKey => {
      html += '<div class="worker-section">\n';
      html += '<div class="worker-title">Worker Channel: ' + escapeHtml(workerKey) + '</div>\n';
      html += '<table>\n<thead>\n<tr>\n<th>Test Scenario Title</th>\n<th>Spec File</th>\n<th>Duration</th>\n<th>Execution Status</th>\n</tr>\n</thead>\n<tbody>\n';

      const resultsForWorker = Object.values(this.workerResults[workerKey] ?? {});
      if (resultsForWorker) {
        resultsForWorker.forEach(t => {
          const statusClass = t.status === 'passed'
            ? 'status-passed'
            : t.status === 'skipped' ? 'status-skipped' : 'status-failed';
          let errLog = '';
          if (t.error) {
            const safeErr = escapeHtml(t.error);
            errLog = '<div class="error-log">' + safeErr + '</div>';
          }
          
          html += '<tr>\n';
          html += '<td><strong>' + escapeHtml(t.title) + '</strong>' + errLog + '</td>\n';
          html += '<td><code>' + escapeHtml(t.file) + '</code></td>\n';
          html += '<td>' + escapeHtml(t.duration) + '</td>\n';
          html += '<td><span class="' + statusClass + '">' + escapeHtml(t.status.toUpperCase()) + '</span></td>\n';
          html += '</tr>\n';
        });
      }
      html += '</tbody>\n</table>\n</div>\n';
    });

    html += '</body>\n</html>';
    
    fs.writeFileSync(reportPath, html, { encoding: 'utf8' });
    console.log(`\n✨ Custom HTML Worker Report successfully written to: ${reportPath}`);

    // 🔴 2. AUTOMATED CLEANUP ENGINE: ONLY KEEPS THE LAST 30 REPORTS
    try {
      const files = fs.readdirSync(reportDir);
      
      // Filter for our specific worker-summary HTML report files
      const summaryFiles = files
        .filter(f => f.startsWith('worker-summary_') && f.endsWith('.html'))
        .map(f => ({
          name: f,
          path: path.resolve(reportDir, f),
          time: fs.statSync(path.resolve(reportDir, f)).mtime.getTime()
        }));

      // Sort files by modified time in descending order (newest first)
      summaryFiles.sort((a, b) => b.time - a.time);

      // If total history files count exceeds 30, delete the older excess files
      if (summaryFiles.length > 30) {
        const excessFiles = summaryFiles.slice(30);
        excessFiles.forEach(oldFile => {
          try {
            fs.unlinkSync(oldFile.path);
            console.log(`🧹 Cleaned up old report archive file: ${oldFile.name}`);
          } catch (deleteError) {
            const errorCode = deleteError && typeof deleteError === 'object' && 'code' in deleteError
              ? deleteError.code
              : undefined;
            if (errorCode !== 'ENOENT') throw deleteError;
          }
        });
      }
    } catch (cleanupError) {
      console.error('⚠️ Cleanup engine encountered an issue tracking report folder history:', cleanupError);
    }

    // DYNAMIC EXCEL UPDATE AND LOGGING ENGINE
    const excelPath = suiteMatrixPath;
    console.log(`⚙️  Reporter Excel Update: Resolving target file at path -> "${excelPath}"`);

    if (fs.existsSync(excelPath)) {
      try {
        const workbook = new ExcelJS.Workbook();
        await readWorkbook(workbook, excelPath);
        
        const targetSuite = suiteName;
        const worksheet = workbook.getWorksheet(targetSuite);
        
        if (worksheet && allResults.length > 0) {
          const headerColumns = new Map<string, number>();
          worksheet.getRow(1).eachCell((cell, columnNumber) => {
            headerColumns.set(cell.text.trim().toLowerCase(), columnNumber);
          });
          const testNameColumn = headerColumns.get('test name') ?? 1;
          const filePathColumn = headerColumns.get('file path') ?? 2;
          const resultColumn = headerColumns.get('last run result') ?? worksheet.columnCount + 1;
          const environmentColumn = headerColumns.get('last run environment') ?? Math.max(worksheet.columnCount, resultColumn) + 1;
          worksheet.getCell(1, resultColumn).value = 'Last Run Result';
          worksheet.getCell(1, resultColumn).font = { bold: true };
          worksheet.getCell(1, environmentColumn).value = 'Last Run Environment';
          worksheet.getCell(1, environmentColumn).font = { bold: true };

          const flatResults = new Map<string, string>();
          
          allResults.forEach(t => {
            if (t && t.title) {
              const cleanKey = `${normalizeFileName(t.file)}::${normalizeTitle(t.title)}`;
              flatResults.set(cleanKey, normalizeRunStatus(t.status));
            }
          });

          worksheet.eachRow((row, rowNumber) => {
            if (rowNumber === 1) return; 
            
            const testNameValue = row.getCell(testNameColumn).text;
            const filePathValue = row.getCell(filePathColumn).text;
            if (testNameValue && filePathValue) {
              const resultKey = `${normalizeFileName(filePathValue)}::${normalizeTitle(testNameValue)}`;
              const testStatusResult = flatResults.get(resultKey);

              if (testStatusResult) {
                const cell = row.getCell(resultColumn);
                cell.value = testStatusResult;
                row.getCell(environmentColumn).value = environment;
                
                cell.fill = {
                  type: 'pattern',
                  pattern: 'solid',
                  fgColor: {
                    argb: testStatusResult === 'PASSED'
                      ? 'FFC6F6D5'
                      : testStatusResult === 'SKIPPED' ? 'FFE2E8F0' : 'FFFED7D7'
                  }
                };
              }
            }
          });
          
          await workbook.xlsx.writeFile(excelPath);
          console.log(`📝 Spreadsheet updated successfully! Results logged into 'Last Run Result' column.`);
        }
      } catch (excelError) {
        console.error('⚠️ Failed updating back execution status into Excel (Make sure file is closed):', excelError);
      }
    } else {
      console.log(`❌ Spreadsheet Update Error: File not found at target path -> "${excelPath}"`);
    }
  }
}

export default HtmlWorkerReporter;

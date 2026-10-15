import * as fs from 'node:fs';
import * as path from 'node:path';
import { read, set_fs, utils } from 'xlsx';
import { devices, type Project } from '@playwright/test';

set_fs(fs);

interface SuiteRow {
  'Test Name'?: unknown;
  'Execution Status'?: unknown;
  'Worker Designation'?: unknown;
  'Execution Mode'?: unknown;
  'File Path'?: unknown;
}

export interface SuiteMatrixOptions {
  suite: string;
  repositoryRoot: string;
  testDir: string;
  matrixPath: string;
}

export function generateExcelProjects({ suite, repositoryRoot, testDir, matrixPath }: SuiteMatrixOptions): Project[] {
  if (!fs.existsSync(matrixPath)) {
    throw new Error(`Suite matrix not found at ${matrixPath}. Generate it with "npm run matrix:generate".`);
  }

  const workbook = read(fs.readFileSync(matrixPath), { type: 'buffer' });
  const sheetName = workbook.SheetNames.find(name => name.toLowerCase() === suite.toLowerCase());
  if (!sheetName) {
    throw new Error(`Suite "${suite}" is missing from ${matrixPath}. Available sheets: ${workbook.SheetNames.join(', ')}.`);
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) throw new Error(`Unable to read the "${sheetName}" worksheet in ${matrixPath}.`);

  const headerRows = utils.sheet_to_json<unknown[]>(worksheet, { header: 1, range: 0, blankrows: false });
  const headers = (headerRows[0] ?? []).map(value => String(value ?? '').trim());
  const requiredHeaders = ['Test Name', 'File Path', 'Execution Status', 'Worker Designation', 'Execution Mode'];
  const missingHeaders = requiredHeaders.filter(header => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new Error(`The "${sheetName}" worksheet is missing required column(s): ${missingHeaders.join(', ')}.`);
  }

  const rows = utils.sheet_to_json<SuiteRow>(worksheet, { defval: '' });
  if (rows.length === 0) throw new Error(`The "${sheetName}" worksheet has no test rows.`);

  const workerGroups: Record<number, string[]> = {};
  const seenFiles = new Set<string>();
  const seenTestNames = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const testName = String(row['Test Name'] ?? '').trim();
    const status = String(row['Execution Status'] ?? '').trim().toLowerCase();
    const workerRaw = String(row['Worker Designation'] ?? '').trim();
    const mode = String(row['Execution Mode'] ?? '').trim().toLowerCase();
    const filePath = String(row['File Path'] ?? '').trim();

    if (!testName) throw new Error(`Row ${rowNumber} in "${sheetName}" has an empty Test Name.`);
    const normalizedTestName = testName.toLowerCase();
    if (seenTestNames.has(normalizedTestName)) {
      throw new Error(`The "${sheetName}" worksheet contains duplicate Test Name "${testName}".`);
    }
    seenTestNames.add(normalizedTestName);
    if (!['yes', 'no'].includes(status)) {
      throw new Error(`Row ${rowNumber} ("${testName}") has invalid Execution Status "${status}"; use Yes or No.`);
    }
    if (!filePath) throw new Error(`Row ${rowNumber} ("${testName}") has an empty File Path.`);
    if (!['parallel', 'serial'].includes(mode)) {
      throw new Error(`Row ${rowNumber} ("${testName}") has invalid Execution Mode "${mode}"; use Parallel or Serial.`);
    }
    if (status === 'no') return;

    if (!/^\d+$/.test(workerRaw) || Number(workerRaw) < 1 || Number(workerRaw) > 10) {
      throw new Error(`Row ${rowNumber} ("${testName}") has invalid Worker Designation "${workerRaw}"; use an integer from 1 to 10.`);
    }

    const absoluteTestPath = path.resolve(repositoryRoot, filePath);
    const relativeTestPath = path.relative(testDir, absoluteTestPath);
    if (!relativeTestPath || relativeTestPath.startsWith(`..${path.sep}`) || relativeTestPath === '..' || path.isAbsolute(relativeTestPath)) {
      throw new Error(`Row ${rowNumber} ("${testName}") has a File Path outside the application test directory: ${filePath}`);
    }
    if (!/\.(spec|test)\.(ts|js)$/.test(absoluteTestPath)) {
      throw new Error(`Row ${rowNumber} ("${testName}") must reference a .spec or .test TypeScript/JavaScript file: ${filePath}`);
    }
    if (!fs.existsSync(absoluteTestPath) || !fs.statSync(absoluteTestPath).isFile()) {
      throw new Error(`Row ${rowNumber} ("${testName}") references a test file that does not exist: ${filePath}`);
    }
    if (seenFiles.has(absoluteTestPath)) {
      throw new Error(`The "${sheetName}" worksheet lists the test file more than once: ${filePath}`);
    }
    seenFiles.add(absoluteTestPath);

    const workerNumber = Number(workerRaw);
    workerGroups[workerNumber] ??= [];
    workerGroups[workerNumber]?.push(relativeTestPath.split(path.sep).join('/'));
  });

  const projects: Project[] = [];
  Object.entries(workerGroups).forEach(([workerKey, unsortedFiles]) => {
    const workerNumber = Number(workerKey);
    const files = unsortedFiles.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    files.forEach((file, index) => {
      const project: Project = {
        name: `Worker_${workerNumber}_Step_${index + 1}`,
        testDir,
        testMatch: file,
        use: { ...devices['Desktop Chrome'] },
      };
      if (index > 0) project.dependencies = [`Worker_${workerNumber}_Step_${index}`];
      projects.push(project);
    });
  });

  if (projects.length === 0) {
    throw new Error(`The "${sheetName}" worksheet contains no enabled tests (Execution Status must be Yes).`);
  }
  return projects;
}

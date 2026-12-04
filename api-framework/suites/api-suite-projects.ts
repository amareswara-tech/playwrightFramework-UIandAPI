import * as fs from 'node:fs';
import * as path from 'node:path';
import { read, set_fs, utils } from 'xlsx';
import type { Project } from '@playwright/test';

set_fs(fs);

interface ApiSuiteRow {
  testName: string;
  filePath: string;
  status: string;
  worker: string;
  executionOrder: string;
  vm: string;
  testFilter: string;
}

interface ApiSuiteData {
  rows: ApiSuiteRow[];
  hasVmColumn: boolean;
}

export interface ApiSuiteProjectOptions {
  suite: string;
  applicationRoot: string;
  testDir: string;
  matrixPath: string;
  workerChannels?: string;
  vmSlot?: string;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function cellText(row: unknown[], column: number): string {
  return column < 0 ? '' : String(row[column] ?? '').trim();
}

function parseChannels(value?: string): number[] | undefined {
  if (!value?.trim()) return undefined;
  const channels = value.split(',').map(item => Number(item.trim()));
  if (channels.some(channel => !Number.isInteger(channel) || channel < 1 || channel > 10)) {
    throw new Error(`Invalid API worker channels "${value}". Use comma-separated values from 1 to 10.`);
  }
  if (new Set(channels).size !== channels.length) throw new Error(`Duplicate API worker channel in "${value}".`);
  return channels;
}

function safeTestPath(root: string, testDir: string, filePath: string): string {
  if (!filePath.trim() || path.isAbsolute(filePath)) throw new Error('API suite test file paths must be non-empty and relative.');
  const absolutePath = path.resolve(root, filePath);
  const appRelative = path.relative(root, absolutePath);
  if (appRelative === '..' || appRelative.startsWith(`..${path.sep}`) || path.isAbsolute(appRelative)) {
    throw new Error(`API suite test file must remain inside its application: ${filePath}`);
  }
  const testRelative = path.relative(testDir, absolutePath);
  if (testRelative === '..' || testRelative.startsWith(`..${path.sep}`) || path.isAbsolute(testRelative)) {
    throw new Error(`API suite test file must remain inside the configured tests folder: ${filePath}`);
  }
  if (!/\.(spec|test)\.(ts|js)$/.test(absolutePath)) throw new Error(`API suite path must target a .spec or .test TypeScript/JavaScript file: ${filePath}`);
  return absolutePath;
}

function readSuiteRows(matrixPath: string, suite: string): ApiSuiteData {
  if (!fs.existsSync(matrixPath)) throw new Error(`API suite workbook not found at ${matrixPath}.`);
  const workbook = read(fs.readFileSync(matrixPath), { type: 'buffer' });
  const sheetName = workbook.SheetNames.find(name => name.toLowerCase() === suite.toLowerCase());
  if (!sheetName) throw new Error(`API suite worksheet "${suite}" is missing. Available: ${workbook.SheetNames.join(', ')}.`);
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) throw new Error(`Unable to read API suite worksheet "${sheetName}".`);

  const rows = utils.sheet_to_json<unknown[]>(worksheet, { header: 1, range: 0, defval: '', blankrows: false });
  const headerIndex = rows.findIndex(row => row.some(value => normalizeHeader(value) === 'test name'));
  if (headerIndex < 0) throw new Error(`Worksheet "${sheetName}" has no Test Name header.`);
  const headers = (rows[headerIndex] ?? []).map(normalizeHeader);
  const column = (name: string) => headers.indexOf(name.toLowerCase());
  const testNameColumn = column('test name');
  const filePathColumn = column('file path');
  const statusColumn = column('execution status');
  const workerColumn = column('worker') >= 0 ? column('worker') : column('worker designation');
  const orderColumn = column('execution order');
  const vmColumn = column('vm');
  const testFilterColumn = column('test filter');

  const requiredHeaders: Array<{ name: string; index: number }> = [
    { name: 'Test Name', index: testNameColumn },
    { name: 'File Path', index: filePathColumn },
    { name: 'Execution Status', index: statusColumn },
    { name: 'Worker', index: workerColumn },
    { name: 'Execution Order', index: orderColumn },
  ];
  const required = requiredHeaders.filter(header => header.index < 0).map(header => header.name);
  if (required.length) throw new Error(`Worksheet "${sheetName}" is missing column(s): ${required.join(', ')}.`);

  return {
    hasVmColumn: vmColumn >= 0,
    rows: rows.slice(headerIndex + 1)
    .map(row => ({
      testName: cellText(row, testNameColumn),
      filePath: cellText(row, filePathColumn),
      status: cellText(row, statusColumn),
      worker: cellText(row, workerColumn),
      executionOrder: cellText(row, orderColumn),
      vm: cellText(row, vmColumn),
      testFilter: cellText(row, testFilterColumn),
    }))
      .filter(row => row.testName || row.filePath || row.status || row.worker || row.executionOrder || row.vm || row.testFilter),
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function generateApiSuiteProjects({
  suite,
  applicationRoot,
  testDir,
  matrixPath,
  workerChannels,
  vmSlot,
}: ApiSuiteProjectOptions): Project[] {
  const suiteData = readSuiteRows(matrixPath, suite);
  const { rows } = suiteData;
  if (rows.length === 0) throw new Error(`API suite "${suite}" has no rows in ${matrixPath}.`);

  const channels = parseChannels(workerChannels);
  const normalizedVm = vmSlot?.trim().toLocaleLowerCase();
  if (normalizedVm && !suiteData.hasVmColumn) throw new Error(`Worksheet "${suite}" has no VM column; add assignments before using --vm-slot.`);
  const names = new Set<string>();
  const filtersByFile = new Map<string, Set<string>>();
  const orders = new Map<number, Set<number>>();
  const groups = new Map<number, { filePath: string; executionOrder: number; testFilter: string }[]>();
  const vmByWorker = new Map<number, string>();

  rows.forEach((row, index) => {
    const rowNo = index + 1;
    const name = row.testName;
    if (!name) throw new Error(`Row ${rowNo} in "${suite}" has an empty Test Name.`);
    if (names.has(name.toLowerCase())) throw new Error(`API suite "${suite}" has duplicate Test Name "${name}".`);
    names.add(name.toLowerCase());
    const status = row.status.toLowerCase();
    if (!['yes', 'no'].includes(status)) throw new Error(`Row ${rowNo} ("${name}") has invalid Execution Status "${row.status}"; use Yes or No.`);
    if (!row.filePath) throw new Error(`Row ${rowNo} ("${name}") has an empty File Path.`);
    if (status === 'no') return;

    const worker = Number(row.worker);
    if (!Number.isInteger(worker) || worker < 1 || worker > 10) throw new Error(`Row ${rowNo} ("${name}") has invalid Worker "${row.worker}"; use 1 through 10.`);
    const executionOrder = Number(row.executionOrder);
    if (!Number.isInteger(executionOrder) || executionOrder < 1) throw new Error(`Row ${rowNo} ("${name}") has invalid Execution Order "${row.executionOrder}"; use a positive integer.`);
    const orderSet = orders.get(worker) ?? new Set<number>();
    if (orderSet.has(executionOrder)) throw new Error(`Worker ${worker} has duplicate Execution Order ${executionOrder} in "${suite}".`);
    orderSet.add(executionOrder);
    orders.set(worker, orderSet);

    const filePath = safeTestPath(applicationRoot, testDir, row.filePath);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) throw new Error(`API test file does not exist: ${row.filePath}`);
    const fileFilters = filtersByFile.get(filePath) ?? new Set<string>();
    const filterKey = row.testFilter.toLocaleLowerCase();
    const overlaps = [...fileFilters].some(existing => !filterKey || !existing || existing.includes(filterKey) || filterKey.includes(existing));
    if (overlaps) {
      throw new Error(`API suite "${suite}" has overlapping or missing Test Filter values for repeated test file: ${row.filePath}`);
    }
    fileFilters.add(filterKey);
    filtersByFile.set(filePath, fileFilters);

    if (normalizedVm) {
      if (!row.vm) throw new Error(`Row ${rowNo} ("${name}") needs a VM assignment when --vm-slot is used.`);
      const existingVm = vmByWorker.get(worker);
      if (existingVm && existingVm.toLowerCase() !== row.vm.toLowerCase()) throw new Error(`Worker ${worker} is assigned to multiple VM slots.`);
      vmByWorker.set(worker, row.vm);
    }
    if (normalizedVm && row.vm.toLowerCase() !== normalizedVm) return;
    const group = groups.get(worker) ?? [];
    group.push({ filePath, executionOrder, testFilter: row.testFilter });
    groups.set(worker, group);
  });

  if (normalizedVm && ![...groups.values()].some(group => group.length > 0)) {
    throw new Error(`API VM slot "${vmSlot}" has no enabled tests in suite "${suite}".`);
  }
  const selectedWorkers = new Set(groups.keys());
  if (channels) {
    const missing = channels.filter(channel => !selectedWorkers.has(channel));
    if (missing.length) throw new Error(`API worker channel(s) ${missing.join(', ')} have no enabled tests in suite "${suite}".`);
  }

  const projects: Project[] = [];
  [...groups.entries()]
    .filter(([worker, group]) => group.length > 0 && (!channels || channels.includes(worker)))
    .sort(([a], [b]) => a - b)
    .forEach(([worker, tests]) => {
      tests.sort((a, b) => a.executionOrder - b.executionOrder);
      tests.forEach(({ filePath, testFilter }, index) => {
        const project: Project = {
          name: `ApiWorker_${worker}_Step_${index + 1}`,
          testMatch: path.relative(testDir, filePath).split(path.sep).join('/'),
        };
        if (testFilter) project.grep = new RegExp(escapeRegex(testFilter));
        if (index > 0) project.dependencies = [`ApiWorker_${worker}_Step_${index}`];
        projects.push(project);
      });
    });
  if (projects.length === 0) throw new Error(`API suite "${suite}" has no enabled tests (Execution Status must be Yes).`);
  return projects;
}

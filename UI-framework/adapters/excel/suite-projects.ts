import * as fs from 'node:fs';
import * as path from 'node:path';
import { read, set_fs, utils } from 'xlsx';
import { devices, type Project } from '@playwright/test';

set_fs(fs);

interface SuiteTestRow {
  testName: string;
  filePath: string;
  worker: number;
  executionOrder?: number;
  vmSlot: string;
}

interface OrderedTest {
  relativePath: string;
  executionOrder?: number;
}

export interface SuiteMatrixOptions {
  suite: string;
  repositoryRoot: string;
  testDir: string;
  matrixPath: string;
  workerChannels?: string | undefined;
  vmSlot?: string | undefined;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function parseWorkerChannels(value?: string): number[] | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;

  const values = raw.split(',').map(channel => channel.trim());
  if (values.some(channel => !/^\d+$/.test(channel))) {
    throw new Error(`Invalid WORKER_CHANNELS "${raw}"; provide comma-separated integers from 1 to 10.`);
  }

  const channels = values.map(Number);
  if (channels.some(channel => channel < 1 || channel > 10)) {
    throw new Error(`Invalid WORKER_CHANNELS "${raw}"; Worker values must be from 1 to 10.`);
  }
  if (new Set(channels).size !== channels.length) {
    throw new Error(`Invalid WORKER_CHANNELS "${raw}"; each Worker may be listed only once.`);
  }

  return channels;
}

function cellText(row: unknown[], column: number): string {
  return column < 0 ? '' : String(row[column] ?? '').trim();
}

function normalizeVmSlot(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function generateExcelProjects({
  suite,
  repositoryRoot,
  testDir,
  matrixPath,
  workerChannels: workerChannelsValue,
  vmSlot: vmSlotValue,
}: SuiteMatrixOptions): Project[] {
  const requestedChannels = parseWorkerChannels(workerChannelsValue);
  const requestedVmSlot = vmSlotValue?.trim() || undefined;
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

  const matrixRows = utils.sheet_to_json<unknown[]>(worksheet, { header: 1, range: 0, defval: '', blankrows: false });
  const headers = (matrixRows[0] ?? []).map(normalizeHeader);
  const column = (name: string) => headers.indexOf(name.toLowerCase());
  const testNameColumn = column('test name');
  const filePathColumn = column('file path');
  const statusColumn = column('execution status');
  const workerColumn = column('worker') >= 0 ? column('worker') : column('worker designation');
  const orderColumn = column('execution order');
  const vmColumn = column('vm');
  const modeColumn = column('execution mode');

  const missingHeaders = [
    { name: 'Test Name', index: testNameColumn },
    { name: 'File Path', index: filePathColumn },
    { name: 'Execution Status', index: statusColumn },
    { name: 'Worker', index: workerColumn },
    { name: 'Execution Mode', index: modeColumn },
  ].filter(item => item.index < 0).map(item => item.name);
  if (missingHeaders.length > 0) {
    throw new Error(`The "${sheetName}" worksheet is missing required column(s): ${missingHeaders.join(', ')}.`);
  }
  if (requestedVmSlot && vmColumn < 0) {
    throw new Error(`The "${sheetName}" worksheet has no VM column. Add a VM slot for each enabled test before using --vm-slot.`);
  }

  const rawRows = matrixRows.slice(1);
  if (rawRows.length === 0) throw new Error(`The "${sheetName}" worksheet has no test rows.`);

  const seenFiles = new Set<string>();
  const seenTestNames = new Set<string>();
  const executionOrdersByWorker = new Map<number, Set<number>>();
  const vmSlotsByWorker = new Map<number, string>();
  const enabledRows: SuiteTestRow[] = [];

  rawRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const testName = cellText(row, testNameColumn);
    const status = cellText(row, statusColumn).toLowerCase();
    const workerRaw = cellText(row, workerColumn);
    const mode = cellText(row, modeColumn).toLowerCase();
    const filePath = cellText(row, filePathColumn);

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
      throw new Error(`Row ${rowNumber} ("${testName}") has invalid Worker "${workerRaw}"; use an integer from 1 to 10.`);
    }
    const worker = Number(workerRaw);

    let executionOrder: number | undefined;
    if (orderColumn >= 0) {
      const orderRaw = cellText(row, orderColumn);
      if (!/^\d+$/.test(orderRaw) || Number(orderRaw) < 1) {
        throw new Error(`Row ${rowNumber} ("${testName}") has invalid Execution Order "${orderRaw}"; use a positive integer.`);
      }
      executionOrder = Number(orderRaw);
      const orders = executionOrdersByWorker.get(worker) ?? new Set<number>();
      if (orders.has(executionOrder)) {
        throw new Error(`Worker ${worker} has duplicate Execution Order ${executionOrder} in the "${sheetName}" worksheet.`);
      }
      orders.add(executionOrder);
      executionOrdersByWorker.set(worker, orders);
    }

    const vmSlot = cellText(row, vmColumn);
    if (requestedVmSlot) {
      if (!vmSlot) {
        throw new Error(`Row ${rowNumber} ("${testName}") has no VM assignment; fill the VM column for all enabled tests before using --vm-slot.`);
      }
      const previousSlot = vmSlotsByWorker.get(worker);
      if (previousSlot && normalizeVmSlot(previousSlot) !== normalizeVmSlot(vmSlot)) {
        throw new Error(`Worker ${worker} is assigned to multiple VM slots ("${previousSlot}" and "${vmSlot}"). Assign each Worker to exactly one VM.`);
      }
      vmSlotsByWorker.set(worker, vmSlot);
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

    const testRow: SuiteTestRow = { testName, filePath, worker, vmSlot };
    if (executionOrder !== undefined) testRow.executionOrder = executionOrder;
    enabledRows.push(testRow);
  });

  const vmFilteredRows = requestedVmSlot
    ? enabledRows.filter(row => normalizeVmSlot(row.vmSlot) === normalizeVmSlot(requestedVmSlot))
    : enabledRows;
  if (requestedVmSlot && vmFilteredRows.length === 0) {
    throw new Error(`VM slot "${requestedVmSlot}" has no enabled tests in the "${sheetName}" worksheet.`);
  }

  const workerGroups = new Map<number, OrderedTest[]>();
  vmFilteredRows.forEach(row => {
    const tests = workerGroups.get(row.worker) ?? [];
    const absoluteTestPath = path.resolve(repositoryRoot, row.filePath);
    const orderedTest: OrderedTest = {
      relativePath: path.relative(testDir, absoluteTestPath).split(path.sep).join('/'),
    };
    if (row.executionOrder !== undefined) orderedTest.executionOrder = row.executionOrder;
    tests.push(orderedTest);
    workerGroups.set(row.worker, tests);
  });

  if (requestedChannels) {
    const missingChannels = requestedChannels.filter(channel => !workerGroups.get(channel)?.length);
    if (missingChannels.length > 0) {
      const vmDescription = requestedVmSlot ? ` for VM slot "${requestedVmSlot}"` : '';
      throw new Error(`Worker channel(s) ${missingChannels.join(', ')} have no enabled tests${vmDescription} in the "${sheetName}" worksheet.`);
    }
  }

  const projects: Project[] = [];
  [...workerGroups.entries()]
    .filter(([worker]) => !requestedChannels || requestedChannels.includes(worker))
    .sort(([first], [second]) => first - second)
    .forEach(([worker, tests]) => {
      tests.sort((first, second) => {
        if (first.executionOrder !== undefined && second.executionOrder !== undefined) {
          return first.executionOrder - second.executionOrder;
        }
        return first.relativePath.localeCompare(second.relativePath, undefined, { numeric: true });
      });

      tests.forEach(({ relativePath }, index) => {
        const project: Project = {
          name: `Worker_${worker}_Step_${index + 1}`,
          testDir,
          testMatch: relativePath,
          use: { ...devices['Desktop Chrome'] },
        };
        if (index > 0) project.dependencies = [`Worker_${worker}_Step_${index}`];
        projects.push(project);
      });
    });

  if (projects.length === 0) {
    throw new Error(`The "${sheetName}" worksheet contains no enabled tests${requestedVmSlot ? ` for VM slot "${requestedVmSlot}"` : ''} (Execution Status must be Yes).`);
  }
  return projects;
}

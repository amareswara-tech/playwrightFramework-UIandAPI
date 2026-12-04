import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { loadApplicationConfig } from '../core/config/load-application-config.js';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');
let applicationId = process.env.APPLICATION;
const argumentsList = process.argv.slice(2);
for (let index = 0; index < argumentsList.length; index += 1) {
  const argument = argumentsList[index];
  const [key, inlineValue] = argument.split('=', 2);
  if (argument === '--help' || argument === '-h') {
    console.log('Usage: npm run matrix:generate -- [--application <id>]');
    process.exit(0);
  }
  if (['--application', '--app'].includes(key)) {
    const value = inlineValue ?? argumentsList[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`${key} requires an application id.`);
    applicationId = value;
    if (inlineValue === undefined) index += 1;
    continue;
  }
  throw new Error(`Unknown option "${argument}". Use --help for usage.`);
}
const application = loadApplicationConfig({ applicationId, repositoryRoot });

function getFilesRecursively(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return getFilesRecursively(fullPath);
    return /\.(spec|test)\.(ts|js)$/.test(entry.name) ? [fullPath] : [];
  });
}

async function generateSuiteMatrix() {
  if (!fs.existsSync(application.testDir)) {
    throw new Error(`Application test directory not found: ${application.testDir}`);
  }

  const workbook = new ExcelJS.Workbook();
  const sheets = Object.fromEntries(
    Object.keys(application.suiteEnvironments).map(suite => [suite, workbook.addWorksheet(suite)]),
  );
  const generalSheet = workbook.addWorksheet('General');
  const allSheets = [...Object.values(sheets), generalSheet];

  allSheets.forEach(sheet => {
    sheet.columns = [
      { header: 'Test Name', key: 'name', width: 40 },
      { header: 'File Path', key: 'file', width: 60 },
      { header: 'Execution Status', key: 'status', width: 18 },
      { header: 'Worker', key: 'worker', width: 12 },
      { header: 'Execution Order', key: 'executionOrder', width: 18 },
      { header: 'VM', key: 'vm', width: 24 },
      { header: 'Execution Mode', key: 'mode', width: 18 },
      { header: 'Last Run Result', key: 'lastResult', width: 18 },
      { header: 'Last Run Environment', key: 'lastEnvironment', width: 22 },
    ];
    sheet.getRow(1).font = { bold: true };
  });

  const files = getFilesRecursively(application.testDir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const executionOrdersBySheet = new Map();
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, 'utf8');
    const relativePath = path.relative(repositoryRoot, filePath).split(path.sep).join('/');
    const testRegex = /(?:test|it|Scenario)\s*\(\s*['"`](.*?)['"`]/g;
    for (const match of content.matchAll(testRegex)) {
      const testName = match[1];
      if (!testName) continue;
      const suite = Object.keys(sheets).find(name =>
        new RegExp(`@${name.toLowerCase()}\\b`).test(testName.toLowerCase()),
      );
      const sheet = suite ? sheets[suite] : generalSheet;
      if (!sheet) continue;
      const worker = String(((sheet.rowCount - 1) % 3) + 1);
      const workerOrders = executionOrdersBySheet.get(sheet) ?? new Map();
      const executionOrder = (workerOrders.get(worker) ?? 0) + 1;
      workerOrders.set(worker, executionOrder);
      executionOrdersBySheet.set(sheet, workerOrders);
      sheet.addRow({
        name: testName,
        file: relativePath,
        status: 'Yes',
        worker,
        executionOrder,
        vm: '',
        mode: 'Parallel',
        lastResult: '',
        lastEnvironment: '',
      });
    }
  }

  await workbook.xlsx.writeFile(application.suiteMatrixPath);
  console.log(`Suite matrix generated for ${application.name}: ${application.suiteMatrixPath}`);
}

generateSuiteMatrix().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

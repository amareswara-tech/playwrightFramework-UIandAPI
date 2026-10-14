import { defineConfig, devices, type Project } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';
import { read, set_fs, utils } from 'xlsx';
import { resolveExecutionTarget } from './framework/config/execution-environment.js';

set_fs(fs);

// 1. Resolve core project directory paths dynamically across workspaces
const rootDir = process.cwd().endsWith('framework') 
  ? path.resolve(process.cwd(), '..') 
  : process.cwd();

const excelPath = path.resolve(rootDir, 'playwright_test_suites.xlsx');
const baseTestDir = path.resolve(rootDir, 'framework/tests');
const executionTarget = resolveExecutionTarget();

interface SuiteRow {
  'Execution Status'?: unknown;
  'Worker Designation'?: unknown;
  'File Path'?: unknown;
}

function generateDynamicProjects(targetSuite: string): Project[] {
  const projectsList: Project[] = [];

  if (!fs.existsSync(excelPath)) {
    return [{ name: 'Default_Worker', testDir: baseTestDir, use: { ...devices['Desktop Chrome'] } }];
  }

  try {
    const fileBuffer = fs.readFileSync(excelPath);
    const workbook = read(fileBuffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames.find(s => s.toLowerCase() === targetSuite.toLowerCase());
    if (!sheetName) return [];

    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return [];

    const rows = utils.sheet_to_json<SuiteRow>(worksheet);
    
    // Group files by their designated worker index from Excel
    const workerGroups: Record<number, string[]> = {};

    rows.forEach(row => {
      const status = row['Execution Status']?.toString().trim().toLowerCase();
      const workerRaw = row['Worker Designation']?.toString().trim();
      const filePath = row['File Path']?.toString().trim();

      if (status === 'yes' && workerRaw && filePath) {
        const workerNum = parseInt(workerRaw, 10);
        if (!isNaN(workerNum)) {
          const absoluteTestPath = path.resolve(rootDir, filePath);
          const relativeTestPath = path.relative(baseTestDir, absoluteTestPath);
          if (relativeTestPath.startsWith('..') || path.isAbsolute(relativeTestPath)) {
            throw new Error(`Test path must be inside ${baseTestDir}: ${filePath}`);
          }
          if (!fs.existsSync(absoluteTestPath)) {
            throw new Error(`Test file listed in the ${targetSuite} worksheet was not found: ${filePath}`);
          }

          if (!workerGroups[workerNum]) workerGroups[workerNum] = [];
          workerGroups[workerNum].push(relativeTestPath.split(path.sep).join('/'));
        }
      }
    });

    // Generate dependent chained steps dynamically per worker lane
    Object.keys(workerGroups).forEach(workerKey => {
      const workerNum = parseInt(workerKey, 10);
      const files = workerGroups[workerNum];

      if (!files) return;

      // Force chronological execution sort mapping inside the channel
      files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      // Loop through sorted files and establish sequential dependency chains
      files.forEach((file, index) => {
        const projectName = `Worker_${workerNum}_Step_${index + 1}`;
        const projectConfig: Project = {
          name: projectName,
          testDir: baseTestDir,
          testMatch: file,
          use: { ...devices['Desktop Chrome'] },
        };

        // Force Step 2 to pause execution until Step 1 has completed successfully
        if (index > 0) {
          projectConfig.dependencies = [`Worker_${workerNum}_Step_${index}`];
        }

        projectsList.push(projectConfig);
      });
    });

  } catch (e) {
    console.error('⚠️ Error constructing isolated execution layers:', e);
  }

  return projectsList;
}

// 2. Resolve projects structure
const dynamicProjects = generateDynamicProjects(executionTarget.suite);
if (dynamicProjects.length === 0) {
  throw new Error(`No enabled tests were found in the "${executionTarget.suite}" worksheet of ${excelPath}.`);
}

// 3. Extract unique active worker counts from generated projects list
const workerProjects = dynamicProjects.filter(
  (project): project is Project & { name: string } => project.name?.startsWith('Worker_') === true
);
const uniqueWorkerChannelsCount = new Set(
  workerProjects.map(project => project.name.split('_')[1]) // Extracts 'X' out of "Worker_X_Step_Y"
).size;

// 🔴 THE DYNAMIC CALCULATION BLOCK WITH A MAXIMUM SAFETY CEILING OF 10
// Scales worker threads naturally up to uniqueWorkerChannelsCount, but caps strictly at 10
const resolvedWorkersLimit = uniqueWorkerChannelsCount > 0 
  ? Math.min(uniqueWorkerChannelsCount, 10) 
  : 1;

console.log(`\n🌐 Execution target: ${executionTarget.suite} on ${executionTarget.environment} (${executionTarget.url}).`);
console.log(`⚙️  Playwright Core Orchestrator: Compiled ${dynamicProjects.length} sequential steps across [ ${uniqueWorkerChannelsCount} ] unique worker channels.`);
console.log(`🚀 Thread Pool Controller: Allocating exactly [ ${resolvedWorkersLimit} ] parallel browser lanes (Ceiling Cap: 10).\n`);

export default defineConfig({
  // Dynamically mapped scale limits
  workers: resolvedWorkersLimit, 
  fullyParallel: false, 

  globalSetup: path.resolve(rootDir, 'framework/infra/global-setup.ts'), 

  // Register the custom summary HTML reporter alongside terminal logs
  reporter: [
    ['list'], 
    ['./framework/infra/html-worker-reporter.ts'] 
  ],

  use: {
    headless: false,
    trace: 'on-first-retry',
  },
  projects: dynamicProjects
});

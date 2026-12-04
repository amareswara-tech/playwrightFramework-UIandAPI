import { defineConfig } from '@playwright/test';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadApiApplicationConfig } from './config/load-api-application.js';
import { resolveApiExecutionTarget } from './config/execution-target.js';
import { generateApiSuiteProjects } from './suites/api-suite-projects.js';
import { createApiReportFolderName } from './reporting/report-folder-name.js';

const application = loadApiApplicationConfig(process.env.API_APPLICATION
  ? { applicationId: process.env.API_APPLICATION }
  : {});
const target = resolveApiExecutionTarget(application);
const runStartedAt = new Date();
const projects = generateApiSuiteProjects({
  suite: target.suite,
  applicationRoot: application.applicationRoot,
  testDir: application.testDir,
  matrixPath: application.suiteMatrixPath,
  ...(process.env.API_WORKER_CHANNELS ? { workerChannels: process.env.API_WORKER_CHANNELS } : {}),
  ...(process.env.API_VM_SLOT ? { vmSlot: process.env.API_VM_SLOT } : {}),
});

process.env.API_BASE_URL = target.baseUrl;
process.env.API_APPLICATION_ROOT = application.applicationRoot;
process.env.API_DATA_DIR = application.dataDir;

const workerCount = new Set(projects.map(project => project.name?.match(/^ApiWorker_(\d+)_/)?.[1]).filter(Boolean)).size;
const reportFolderName = createApiReportFolderName(target.suite, target.environment, runStartedAt);
const reportsRoot = path.join(application.artifactsRoot, 'reports');
const reportDir = path.join(reportsRoot, reportFolderName);
const standardReportDirName = 'report';
const standardReportDir = path.join(reportDir, standardReportDirName);
const currentFileExtension = path.extname(fileURLToPath(import.meta.url));
const reporterExtension = currentFileExtension === '.ts' ? '.ts' : '.js';

console.log(`\nAPI application: ${application.name}`);
console.log(`API execution target: ${target.suite} on ${target.environment} (${target.baseUrl})`);
console.log(`Compiled ${projects.length} sequential API steps across ${workerCount} worker channels.`);

export default defineConfig({
  testDir: application.testDir,
  outputDir: path.join(application.artifactsRoot, 'test-results'),
  workers: Math.max(1, Math.min(workerCount, 10)),
  fullyParallel: false,
  use: {
    baseURL: target.baseUrl.endsWith('/') ? target.baseUrl : `${target.baseUrl}/`,
    extraHTTPHeaders: { accept: 'application/json' },
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: standardReportDir, open: 'never' }],
    [path.join(path.dirname(fileURLToPath(import.meta.url)), `reporters/api-execution-report-reporter${reporterExtension}`), {
      outputDirectory: reportDir,
      standardReportDirectoryName: standardReportDirName,
      suite: target.suite,
      environment: target.environment,
      startedAt: runStartedAt.toISOString(),
      reportRetention: 60,
    }],
  ],
  projects,
});

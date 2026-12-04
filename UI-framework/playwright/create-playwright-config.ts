import { defineConfig, type Project } from '@playwright/test';
import * as path from 'node:path';
import type { ApplicationConfig } from '../core/config/application-config.js';
import { resolveExecutionTarget } from '../core/config/execution-environment.js';
import { generateExcelProjects } from '../adapters/excel/suite-projects.js';
import { createReportFolderName } from '../reporting/report-folder-name.js';

export function createPlaywrightConfig(application: ApplicationConfig) {
  const executionTarget = resolveExecutionTarget(application);
  const projects = generateExcelProjects({
    suite: executionTarget.suite,
    repositoryRoot: application.repositoryRoot,
    testDir: application.testDir,
    matrixPath: application.suiteMatrixPath,
    workerChannels: process.env.WORKER_CHANNELS,
    vmSlot: process.env.VM_SLOT,
  });

  process.env.APPLICATION = application.applicationId;
  process.env.PLAYWRIGHT_SUITE_MATRIX_PATH = application.suiteMatrixPath;
  process.env.PLAYWRIGHT_SUITE_NAMES = Object.keys(application.suiteEnvironments).join(',');

  const workerChannels = new Set(
    projects
      .filter((project): project is Project & { name: string } => project.name?.startsWith('Worker_') === true)
      .map(project => project.name.split('_')[1]),
  ).size;
  const workers = Math.max(1, Math.min(workerChannels, 10));
  const reportRoot = path.join(application.artifactsRoot, 'playwright-report');
  const reportDir = path.join(reportRoot, createReportFolderName(executionTarget.suite, executionTarget.environment, 'UI'));
  const headlessOverride = process.env.PLAYWRIGHT_HEADLESS?.trim().toLowerCase();
  const headless = headlessOverride === 'false'
    ? false
    : headlessOverride === 'true' || Boolean(process.env.CI);

  console.log(`\n🌐 Application: ${application.name}`);
  console.log(`🌐 Execution target: ${executionTarget.suite} on ${executionTarget.environment} (${executionTarget.url}).`);
  console.log(`⚙️  Compiled ${projects.length} sequential steps across ${workerChannels} worker channels.`);

  return defineConfig({
    testDir: application.testDir,
    outputDir: path.join(application.artifactsRoot, 'test-results'),
    workers,
    fullyParallel: false,
    globalSetup: path.resolve(application.repositoryRoot, 'UI-framework/adapters/excel/global-setup.ts'),
    use: {
      baseURL: executionTarget.url,
      headless,
      trace: 'on-first-retry',
    },
    reporter: [
      ['list'],
      ['html', { outputFolder: path.join(reportDir, 'playwright-html'), open: 'never' }],
      [path.resolve(application.repositoryRoot, 'UI-framework/reporters/html-worker-reporter.ts'), {
        reportDir,
        suiteMatrixPath: application.suiteMatrixPath,
        suiteName: executionTarget.suite,
        environment: executionTarget.environment,
      }],
    ],
    projects,
  });
}

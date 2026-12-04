import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const apiFrameworkRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(apiFrameworkRoot, '..');
const runtimeRoot = path.join(apiFrameworkRoot, '.runtime');

function loadLocalEnvironmentFiles() {
  for (const fileName of ['execution.env', '.env']) {
    const envFilePath = path.join(repositoryRoot, fileName);
    if (requireFileExists(envFilePath)) process.loadEnvFile(envFilePath);
  }
}

function requireFileExists(filePath) {
  return fs.existsSync(filePath);
}

function buildRuntime(require) {
  const typescriptEntry = require.resolve('typescript');
  const compilerPath = path.resolve(path.dirname(typescriptEntry), '../bin/tsc');
  const configPath = path.join(apiFrameworkRoot, 'tsconfig.json');
  const result = spawnSync(process.execPath, [
    compilerPath,
    '--project', configPath,
    '--noEmit', 'false',
    '--outDir', runtimeRoot,
    '--declaration', 'false',
    '--declarationMap', 'false',
    '--sourceMap', 'false',
  ], { cwd: repositoryRoot, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Could not compile API framework runtime (exit ${result.status ?? 'unknown'}).`);
}

function parseArguments(args) {
  const options = { application: undefined, suite: undefined, environment: undefined, workerChannels: undefined, vmSlot: undefined, playwrightArgs: [] };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const [key, inlineValue] = argument.split('=', 2);
    const value = inlineValue ?? args[index + 1];
    if (['--application', '--app'].includes(key)) {
      if (!value || value.startsWith('--')) throw new Error(`${key} requires an API application id.`);
      options.application = value;
      if (inlineValue === undefined) index += 1;
    } else if (key === '--suite' || key === '--environment' || key === '--target-env' || key === '--worker-channels' || key === '--vm-slot') {
      if (!value || value.startsWith('--')) throw new Error(`${key} requires a value.`);
      if (key === '--suite') options.suite = value;
      if (key === '--environment' || key === '--target-env') options.environment = value;
      if (key === '--worker-channels') options.workerChannels = value;
      if (key === '--vm-slot') options.vmSlot = value;
      if (inlineValue === undefined) index += 1;
    } else if (key === '--help' || key === '-h') {
      options.help = true;
    } else {
      options.playwrightArgs.push(argument);
    }
  }
  return options;
}

async function run() {
  loadLocalEnvironmentFiles();
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm --prefix api-framework test -- [--application <id>] [--suite <name>] [--environment <name>] [--worker-channels <n,...>] [--vm-slot <name>] [Playwright options]');
    return;
  }

  const require = createRequire(import.meta.url);
  buildRuntime(require);
  const runtimeConfigRoot = path.join(runtimeRoot, 'api-framework', 'config');
  const { loadApiApplicationConfig } = await import(pathToFileURL(path.join(runtimeConfigRoot, 'load-api-application.js')).href);
  const { resolveApiExecutionTarget } = await import(pathToFileURL(path.join(runtimeConfigRoot, 'execution-target.js')).href);
  const application = loadApiApplicationConfig({ applicationId: options.application ?? process.env.API_APPLICATION, repositoryRoot });
  const target = resolveApiExecutionTarget(
    application,
    options.suite ?? process.env.API_SUITE ?? 'Api_Smoke',
    options.environment ?? process.env.API_TARGET_ENV,
  );
  const playwrightCli = require.resolve('@playwright/test/cli');
  const configPath = path.join(runtimeRoot, 'api-framework', 'playwright.config.js');
  const child = spawn(process.execPath, [playwrightCli, 'test', '--config', configPath, ...options.playwrightArgs], {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      API_APPLICATION: application.applicationId,
      API_SUITE: target.suite,
      API_TARGET_ENV: target.environment,
      API_BASE_URL: target.baseUrl,
      API_REPOSITORY_ROOT: repositoryRoot,
      API_WORKER_CHANNELS: options.workerChannels ?? process.env.API_WORKER_CHANNELS,
      API_VM_SLOT: options.vmSlot ?? process.env.API_VM_SLOT,
    },
    stdio: 'inherit',
  });

  child.on('error', error => {
    console.error(`Could not start API Playwright: ${error.message}`);
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { loadApplicationConfig, loadLocalEnvironmentFiles } from '../core/config/load-application-config.js';

const repositoryRoot = path.resolve(import.meta.dirname, '../..');
loadLocalEnvironmentFiles(repositoryRoot);

function readArguments(args) {
  const options = { applicationId: undefined, suite: undefined, environment: undefined, playwrightArgs: [] };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const [key, inlineValue] = argument.split('=', 2);
    const nextValue = inlineValue ?? args[index + 1];
    if (['--application', '--app'].includes(key)) {
      if (!nextValue || nextValue.startsWith('--')) throw new Error(`${key} requires an application id.`);
      options.applicationId = nextValue;
      if (inlineValue === undefined) index += 1;
    } else if (key === '--suite') {
      if (!nextValue || nextValue.startsWith('--')) throw new Error('--suite requires a suite name.');
      options.suite = nextValue;
      if (inlineValue === undefined) index += 1;
    } else if (['--environment', '--target-env'].includes(key)) {
      if (!nextValue || nextValue.startsWith('--')) throw new Error(`${key} requires an environment name.`);
      options.environment = nextValue;
      if (inlineValue === undefined) index += 1;
    } else if (argument === '--help' || argument === '-h') {
      options.help = true;
    } else if (!argument.startsWith('-') && !options.suite) {
      options.suite = argument;
    } else {
      options.playwrightArgs.push(argument);
    }
  }
  return options;
}

function normalize(value) {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

async function run() {
  const options = readArguments(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm test -- [--application <id>] [--suite <name>] [--environment <name>] [Playwright options]');
    return;
  }

  const application = loadApplicationConfig({
    applicationId: options.applicationId ?? process.env.APPLICATION,
    repositoryRoot,
  });
  const suiteValue = options.suite ?? process.env.SUITE?.trim() ?? 'Smoke';
  const suite = Object.keys(application.suiteEnvironments)
    .find(name => name.toLowerCase() === suiteValue.toLowerCase());
  if (!suite) {
    throw new Error(`Unsupported suite "${suiteValue}" for ${application.name}. Choose: ${Object.keys(application.suiteEnvironments).join(', ')}.`);
  }

  const allowedEnvironments = application.suiteEnvironments[suite] ?? [];
  const environmentValue = options.environment ?? process.env.TARGET_ENV?.trim() ?? allowedEnvironments[0];
  const environment = Object.keys(application.environmentUrls)
    .find(name => name === normalize(environmentValue ?? ''));
  if (!environment) {
    throw new Error(`Unsupported environment "${environmentValue ?? ''}" for ${application.name}. Choose: ${Object.keys(application.environmentUrls).join(', ')}.`);
  }
  if (!allowedEnvironments.includes(environment)) {
    throw new Error(`Suite "${suite}" for ${application.name} cannot run in "${environment}". Allowed environments: ${allowedEnvironments.join(', ')}.`);
  }

  const require = createRequire(import.meta.url);
  const playwrightCli = require.resolve('@playwright/test/cli');
  const configPath = path.join(repositoryRoot, 'playwright.config.ts');
  const child = spawn(process.execPath, [playwrightCli, 'test', '--config', configPath, ...options.playwrightArgs], {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      APPLICATION: application.applicationId,
      SUITE: suite,
      TARGET_ENV: environment,
    },
    stdio: 'inherit',
  });

  child.on('error', error => {
    console.error(`Could not start Playwright: ${error.message}`);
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

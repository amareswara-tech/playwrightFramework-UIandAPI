import type { ApplicationConfig, ExecutionTarget } from './application-config.js';
import { loadLocalEnvironmentFiles } from './load-application-config.js';

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function resolveExecutionTarget(
  application: ApplicationConfig,
  rootDir = application.repositoryRoot,
): ExecutionTarget {
  loadLocalEnvironmentFiles(rootDir);

  const suiteValue = process.env.SUITE?.trim() || Object.keys(application.suiteEnvironments)[0];
  const suite = Object.keys(application.suiteEnvironments)
    .find(name => name.toLowerCase() === suiteValue?.toLowerCase());
  if (!suite) {
    throw new Error(`Unsupported SUITE "${suiteValue}" for application "${application.name}". Choose: ${Object.keys(application.suiteEnvironments).join(', ')}.`);
  }

  const environmentValue = process.env.TARGET_ENV?.trim();
  if (!environmentValue) {
    throw new Error('TARGET_ENV is required. Set it in execution.env or define it as a pipeline variable.');
  }

  const environment = Object.keys(application.environmentUrls)
    .find(name => name === normalize(environmentValue));
  if (!environment) {
    throw new Error(`Unsupported TARGET_ENV "${environmentValue}" for application "${application.name}". Allowed values: ${Object.keys(application.environmentUrls).join(', ')}.`);
  }

  if (!application.suiteEnvironments[suite]?.includes(environment)) {
    throw new Error(`Suite "${suite}" for application "${application.name}" is not configured to run in "${environment}".`);
  }

  const url = process.env[`ENV_URL_${environment}`]?.trim() || application.environmentUrls[environment];
  if (!url) throw new Error(`No base URL is configured for ${environment} in application "${application.name}".`);
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Invalid URL for ${environment}: "${url}".`);
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error(`URL for ${environment} must use HTTP or HTTPS.`);
  }

  return { suite, environment, url };
}

import * as fs from 'node:fs';
import * as path from 'node:path';

export const SUITE_ENVIRONMENTS = {
  BAT: ['QAS1', 'QAS2', 'STG_AME', 'STG_EMA', 'STG_APA', 'STG_CHN', 'STG_CHZ'],
  Smoke: ['STG_AME', 'STG_EMA', 'STG_APA', 'PROD_AME', 'PROD_APA', 'PROD_EMA'],
  Regression: ['QAS1', 'QAS2'],
} as const;

export type SuiteName = keyof typeof SUITE_ENVIRONMENTS;
export type EnvironmentName = (typeof SUITE_ENVIRONMENTS)[SuiteName][number];

export const ENVIRONMENT_URLS: Record<EnvironmentName, string> = {
  QAS1: 'https://QAS1.com',
  QAS2: 'https://QAS2.com',
  STG_AME: 'https://STGAME.com',
  STG_APA: 'https://STGAPA.com',
  STG_EMA: 'https://STGEMA.com',
  STG_CHN: 'https://STGCHN.com',
  STG_CHZ: 'https://STGCHZ.com',
  PROD_AME: 'https://PRDAME.com',
  PROD_APA: 'https://PRDAPA.com',
  PROD_EMA: 'https://PRDEMA.com',
};

export interface ExecutionTarget {
  suite: SuiteName;
  environment: EnvironmentName;
  url: string;
}

function loadLocalEnvironmentFile(): void {
  const rootDir = process.cwd().endsWith('framework')
    ? path.resolve(process.cwd(), '..')
    : process.cwd();
  // Load the framework's named local config first, while preserving support
  // for the conventional .env filename. Existing pipeline/shell variables
  // retain precedence because process.loadEnvFile does not overwrite them.
  for (const fileName of ['execution.env', '.env']) {
    const envFilePath = path.resolve(rootDir, fileName);
    if (fs.existsSync(envFilePath)) {
      process.loadEnvFile(envFilePath);
    }
  }
}

function normalizeEnvironment(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function normalizeSuite(value: string): SuiteName | undefined {
  return (Object.keys(SUITE_ENVIRONMENTS) as SuiteName[])
    .find(suite => suite.toLowerCase() === value.trim().toLowerCase());
}

export function resolveExecutionTarget(): ExecutionTarget {
  loadLocalEnvironmentFile();

  const suiteValue = process.env.SUITE?.trim() || 'Smoke';
  const suite = normalizeSuite(suiteValue);
  if (!suite) {
    throw new Error(`Unsupported SUITE "${suiteValue}". Choose BAT, Smoke, or Regression.`);
  }

  const environmentValue = process.env.TARGET_ENV?.trim();
  if (!environmentValue) {
    throw new Error('TARGET_ENV is required. Set it locally or define it as a pipeline variable.');
  }

  const normalizedEnvironment = normalizeEnvironment(environmentValue);
  const environments = Object.values(SUITE_ENVIRONMENTS).flat() as EnvironmentName[];
  const environment = environments.find(item => item === normalizedEnvironment);
  if (!environment) {
    throw new Error(`Unsupported TARGET_ENV "${environmentValue}". Allowed values: ${[...new Set(environments)].join(', ')}.`);
  }

  const suiteEnvironments: readonly string[] = SUITE_ENVIRONMENTS[suite];
  if (!suiteEnvironments.includes(environment)) {
    throw new Error(`Suite "${suite}" is not configured to run in "${environment}".`);
  }

  const url = process.env[`ENV_URL_${environment}`]?.trim() || ENVIRONMENT_URLS[environment];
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

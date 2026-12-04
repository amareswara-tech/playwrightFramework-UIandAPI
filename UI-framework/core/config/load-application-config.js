import * as fs from 'node:fs';
import * as path from 'node:path';

const MAX_APPLICATIONS = 10;

/** @param {string} repositoryRoot */
export function loadLocalEnvironmentFiles(repositoryRoot) {
  for (const fileName of ['execution.env', '.env']) {
    const envFilePath = path.resolve(repositoryRoot, fileName);
    if (fs.existsSync(envFilePath)) process.loadEnvFile(envFilePath);
  }
}

/** @param {string} applicationsRoot */
function listApplications(applicationsRoot) {
  if (!fs.existsSync(applicationsRoot)) return [];
  return fs.readdirSync(applicationsRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .filter(applicationId => fs.existsSync(path.join(applicationsRoot, applicationId, 'config', 'application.json')))
    .sort();
}

/** @param {string} applicationRoot @param {string | undefined} relativePath @param {string} field */
function resolveApplicationPath(applicationRoot, relativePath, field) {
  if (!relativePath?.trim() || path.isAbsolute(relativePath)) {
    throw new Error(`Application config path "${field}" must be a non-empty relative path.`);
  }

  const resolved = path.resolve(applicationRoot, relativePath);
  const relative = path.relative(applicationRoot, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Application config path "${field}" must remain inside the application folder.`);
  }
  return resolved;
}

/**
 * @param {{ applicationId?: string; repositoryRoot?: string }} [options]
 * @returns {import('./application-config.js').ApplicationConfig}
 */
export function loadApplicationConfig(options = {}) {
  const repositoryRoot = path.resolve(options.repositoryRoot ?? path.resolve(import.meta.dirname, '../../..'));
  loadLocalEnvironmentFiles(repositoryRoot);

  const applicationsRoot = path.join(repositoryRoot, 'UI-applications');
  const applicationIds = listApplications(applicationsRoot);
  if (applicationIds.length === 0) {
    throw new Error(`No configured applications found under ${applicationsRoot}. Each application needs config/application.json.`);
  }
  if (applicationIds.length > MAX_APPLICATIONS) {
    throw new Error(`Found ${applicationIds.length} applications. This framework supports up to ${MAX_APPLICATIONS}.`);
  }

  const requestedId = options.applicationId?.trim() || process.env.APPLICATION?.trim();
  let applicationId = requestedId;
  if (!applicationId) {
    if (applicationIds.length > 1) {
      throw new Error(`Choose an application with --application or APPLICATION. Available applications: ${applicationIds.join(', ')}.`);
    }
    applicationId = applicationIds[0];
  }
  if (!applicationId || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(applicationId)) {
    throw new Error(`Invalid application id "${applicationId ?? ''}". Use letters, numbers, hyphens, or underscores.`);
  }
  if (!applicationIds.includes(applicationId)) {
    throw new Error(`Application "${applicationId}" is not configured. Available applications: ${applicationIds.join(', ')}.`);
  }

  const applicationRoot = path.join(applicationsRoot, applicationId);
  const manifestPath = path.join(applicationRoot, 'config', 'application.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!manifest.suiteEnvironments || Object.keys(manifest.suiteEnvironments).length === 0) {
    throw new Error(`Application "${applicationId}" must define at least one suite in ${manifestPath}.`);
  }
  if (!manifest.environmentUrls || Object.keys(manifest.environmentUrls).length === 0) {
    throw new Error(`Application "${applicationId}" must define environmentUrls in ${manifestPath}.`);
  }

  return {
    applicationId,
    name: manifest.name?.trim() || applicationId,
    repositoryRoot,
    applicationRoot,
    testDir: resolveApplicationPath(applicationRoot, manifest.paths?.tests, 'paths.tests'),
    testDataPath: resolveApplicationPath(applicationRoot, manifest.paths?.testData, 'paths.testData'),
    suiteMatrixPath: resolveApplicationPath(applicationRoot, manifest.paths?.suiteMatrix, 'paths.suiteMatrix'),
    artifactsRoot: path.join(repositoryRoot, 'UI-artifacts', applicationId),
    suiteEnvironments: manifest.suiteEnvironments,
    environmentUrls: manifest.environmentUrls,
  };
}

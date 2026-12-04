import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ApiApplicationConfig } from './api-application-config.js';

interface ApiApplicationManifest {
  name?: string;
  paths?: {
    tests?: string;
    data?: string;
    suiteMatrix?: string;
  };
  suiteEnvironments?: Record<string, string[]>;
  apiBaseUrls?: Record<string, string>;
  soapBaseUrls?: Record<string, string>;
  contracts?: { openApiSpec?: string; soapWsdl?: string };
}

export interface LoadApiApplicationOptions {
  applicationId?: string;
  repositoryRoot?: string;
}

function resolveAppPath(applicationRoot: string, relativePath: string | undefined, field: string): string {
  if (!relativePath?.trim() || path.isAbsolute(relativePath)) {
    throw new Error(`API application path "${field}" must be a non-empty relative path.`);
  }

  const resolved = path.resolve(applicationRoot, relativePath);
  const relative = path.relative(applicationRoot, resolved);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`API application path "${field}" must remain inside the application folder.`);
  }
  return resolved;
}

export function loadApiApplicationConfig(options: LoadApiApplicationOptions = {}): ApiApplicationConfig {
  const repositoryRoot = path.resolve(options.repositoryRoot ?? process.env.API_REPOSITORY_ROOT ?? path.resolve(import.meta.dirname, '../..'));
  const applicationsRoot = path.join(repositoryRoot, 'api-applications');
  const applicationIds = fs.existsSync(applicationsRoot)
    ? fs.readdirSync(applicationsRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .filter(id => fs.existsSync(path.join(applicationsRoot, id, 'config', 'application.json')))
      .sort()
    : [];

  if (applicationIds.length === 0) {
    throw new Error(`No API applications found under ${applicationsRoot}. Add config/application.json to an API application folder.`);
  }

  const applicationId = options.applicationId?.trim() || process.env.API_APPLICATION?.trim();
  if (!applicationId) {
    if (applicationIds.length > 1) {
      throw new Error(`Choose an API application with --application or API_APPLICATION. Available: ${applicationIds.join(', ')}.`);
    }
    return loadApiApplicationConfig({ ...options, applicationId: applicationIds[0]! });
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(applicationId) || !applicationIds.includes(applicationId)) {
    throw new Error(`API application "${applicationId}" is not configured. Available: ${applicationIds.join(', ')}.`);
  }

  const applicationRoot = path.join(applicationsRoot, applicationId);
  const manifestPath = path.join(applicationRoot, 'config', 'application.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as ApiApplicationManifest;
  if (!manifest.suiteEnvironments || Object.keys(manifest.suiteEnvironments).length === 0) {
    throw new Error(`API application "${applicationId}" must define suiteEnvironments in ${manifestPath}.`);
  }
  if (!manifest.apiBaseUrls || Object.keys(manifest.apiBaseUrls).length === 0) {
    throw new Error(`API application "${applicationId}" must define apiBaseUrls in ${manifestPath}.`);
  }
  for (const [environment, url] of Object.entries(manifest.apiBaseUrls)) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`API base URL for "${environment}" must be a valid absolute URL.`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`API base URL for "${environment}" must use HTTP or HTTPS.`);
    }
  }
  for (const [environment, url] of Object.entries(manifest.soapBaseUrls ?? {})) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`SOAP base URL for "${environment}" must be a valid absolute URL.`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`SOAP base URL for "${environment}" must use HTTP or HTTPS.`);
    }
  }

  const openApiSpecPath = manifest.contracts?.openApiSpec
    ? resolveAppPath(applicationRoot, manifest.contracts.openApiSpec, 'contracts.openApiSpec')
    : undefined;
  if (openApiSpecPath && !fs.existsSync(openApiSpecPath)) throw new Error(`OpenAPI contract file does not exist: ${openApiSpecPath}`);
  const soapWsdlPath = manifest.contracts?.soapWsdl
    ? resolveAppPath(applicationRoot, manifest.contracts.soapWsdl, 'contracts.soapWsdl')
    : undefined;
  if (soapWsdlPath && !fs.existsSync(soapWsdlPath)) throw new Error(`SOAP WSDL file does not exist: ${soapWsdlPath}`);

  return {
    applicationId,
    name: manifest.name?.trim() || applicationId,
    repositoryRoot,
    applicationRoot,
    testDir: resolveAppPath(applicationRoot, manifest.paths?.tests, 'paths.tests'),
    dataDir: resolveAppPath(applicationRoot, manifest.paths?.data, 'paths.data'),
    suiteMatrixPath: resolveAppPath(applicationRoot, manifest.paths?.suiteMatrix, 'paths.suiteMatrix'),
    artifactsRoot: path.join(repositoryRoot, 'api-artifacts', applicationId),
    suiteEnvironments: manifest.suiteEnvironments,
    apiBaseUrls: manifest.apiBaseUrls,
    ...(manifest.soapBaseUrls ? { soapBaseUrls: manifest.soapBaseUrls } : {}),
    ...(openApiSpecPath ? { openApiSpecPath } : {}),
    ...(soapWsdlPath ? { soapWsdlPath } : {}),
  };
}

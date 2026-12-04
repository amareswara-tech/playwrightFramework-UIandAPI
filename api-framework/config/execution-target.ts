import type { ApiApplicationConfig, ApiExecutionTarget } from './api-application-config.js';

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

export function resolveApiExecutionTarget(
  application: ApiApplicationConfig,
  suiteValue = process.env.API_SUITE?.trim() || 'Api_Smoke',
  environmentValue = process.env.API_TARGET_ENV?.trim(),
): ApiExecutionTarget {
  const suite = Object.keys(application.suiteEnvironments)
    .find(name => name.toLowerCase() === suiteValue.toLowerCase());
  if (!suite) {
    throw new Error(`Unsupported API suite "${suiteValue}" for ${application.name}. Choose: ${Object.keys(application.suiteEnvironments).join(', ')}.`);
  }

  const allowedEnvironments = application.suiteEnvironments[suite] ?? [];
  const selectedEnvironment = environmentValue || allowedEnvironments[0];
  const isSoapSuite = /^soap_/i.test(suite);
  const baseUrls = isSoapSuite && application.soapBaseUrls ? application.soapBaseUrls : application.apiBaseUrls;
  const environment = Object.keys(baseUrls)
    .find(name => name === normalize(selectedEnvironment ?? ''));
  if (!environment || !allowedEnvironments.includes(environment)) {
    throw new Error(`Unsupported API environment "${selectedEnvironment ?? ''}" for suite "${suite}". Allowed: ${allowedEnvironments.join(', ')}.`);
  }

  const baseUrl = baseUrls[environment];
  if (!baseUrl) throw new Error(`No ${isSoapSuite ? 'SOAP' : 'API'} base URL is configured for "${environment}".`);
  return { suite, environment, baseUrl };
}

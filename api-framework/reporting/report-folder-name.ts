export type ApiReportExecutionType = 'API' | 'SOAP_API';

export function normalizeExecutionSuite(suiteName: string): string {
  const suite = suiteName.trim().replace(/^(?:api|soap)_/i, '').replace(/[_\s]+/g, '_');
  const canonical = ['Regression', 'Smoke', 'BAT'].find(value => value.toLowerCase() === suite.toLowerCase());
  return canonical ?? suite;
}

export function apiExecutionType(suiteName: string): ApiReportExecutionType {
  return /^soap(?:_|$)/i.test(suiteName.trim()) ? 'SOAP_API' : 'API';
}

export function createApiReportFolderName(suiteName: string, environment: string, timestamp = new Date()): string {
  const safe = (value: string) => value.trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  const suite = safe(normalizeExecutionSuite(suiteName));
  const env = safe(environment);
  const type = apiExecutionType(suiteName);
  const date = `${String(timestamp.getDate()).padStart(2, '0')}${String(timestamp.getMonth() + 1).padStart(2, '0')}${String(timestamp.getFullYear()).padStart(4, '0')}`;
  const time = `${String(timestamp.getHours()).padStart(2, '0')}${String(timestamp.getMinutes()).padStart(2, '0')}${String(timestamp.getSeconds()).padStart(2, '0')}`;
  return `${suite}_${env}_${type}_${date}_${time}`;
}

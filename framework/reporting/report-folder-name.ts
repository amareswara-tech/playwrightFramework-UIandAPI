export type ReportExecutionType = 'UI' | 'API' | 'SOAP_API';

export function normalizeExecutionSuite(suiteName: string): string {
  const suite = suiteName.trim().replace(/^(?:api|soap)_/i, '').replace(/[_\s]+/g, '_');
  const canonical = ['Regression', 'Smoke', 'BAT'].find(value => value.toLowerCase() === suite.toLowerCase());
  return canonical ?? suite;
}

export function createReportFolderName(
  suiteName: string,
  environment: string,
  executionType: ReportExecutionType,
  timestamp = new Date(),
): string {
  const safe = (value: string) => value.trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  const date = `${String(timestamp.getDate()).padStart(2, '0')}${String(timestamp.getMonth() + 1).padStart(2, '0')}${String(timestamp.getFullYear()).padStart(4, '0')}`;
  const time = `${String(timestamp.getHours()).padStart(2, '0')}${String(timestamp.getMinutes()).padStart(2, '0')}${String(timestamp.getSeconds()).padStart(2, '0')}`;
  return `${safe(normalizeExecutionSuite(suiteName))}_${safe(environment)}_${executionType}_${date}_${time}`;
}

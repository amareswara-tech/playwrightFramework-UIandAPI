import type { TestInfo } from '@playwright/test';

export function recordExpectedStatus(testInfo: TestInfo, step: string, status: number | string | undefined): void {
  testInfo.annotations.push({
    type: 'api-expected-status',
    description: `${step}: ${status === undefined ? 'Not configured' : status}`,
  });
}

export function recordActualStatus(testInfo: TestInfo, step: string, status: number): void {
  testInfo.annotations.push({ type: 'api-actual-status', description: `${step}: ${status}` });
}

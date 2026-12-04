import { expect, type APIResponse, type TestInfo } from '@playwright/test';
import type { ApiClient } from '../http/api-client.js';

export async function expectApiStatus(
  api: ApiClient,
  response: APIResponse,
  expectedStatus: number,
  testInfo: TestInfo,
): Promise<void> {
  const actualStatus = response.status();
  if (actualStatus !== expectedStatus) {
    const diagnostic = await api.diagnostic(response);
    await testInfo.attach('api-failure-diagnostic.json', {
      body: Buffer.from(JSON.stringify(diagnostic, null, 2)),
      contentType: 'application/json',
    });
  }
  expect(actualStatus, 'Unexpected API response status').toBe(expectedStatus);
}

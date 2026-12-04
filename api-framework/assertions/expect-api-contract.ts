import type { TestInfo } from '@playwright/test';
import { expect } from '@playwright/test';
import type { APIResponse } from '@playwright/test';
import { OpenApiContract } from '../contracts/openapi-contract.js';

export async function expectApiContractResponse(contract: OpenApiContract, response: APIResponse, method: string, path: string, testInfo?: TestInfo): Promise<void> {
  const issues = await contract.validate(response, method, path);
  if (issues.length && testInfo) await testInfo.attach('openapi-contract-errors.json', {
    body: Buffer.from(JSON.stringify({ method, path, status: response.status(), issues }, null, 2)),
    contentType: 'application/json',
  });
  expect(issues, `OpenAPI contract: ${method.toUpperCase()} ${path}`).toEqual([]);
}

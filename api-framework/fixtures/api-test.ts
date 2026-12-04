import { test as base, expect } from '@playwright/test';
import { loadApiApplicationConfig } from '../config/load-api-application.js';
import { ApiClient } from '../http/api-client.js';
import { loadJsonDataset, type ApiDataCase } from '../data/json-dataset.js';
import { OpenApiContract } from '../contracts/openapi-contract.js';
import { ApiWorkflowContext } from '../workflows/api-workflow-context.js';

const application = loadApiApplicationConfig(process.env.API_APPLICATION
  ? { applicationId: process.env.API_APPLICATION }
  : {});

const contract = application.openApiSpecPath ? new OpenApiContract(application.openApiSpecPath) : undefined;

export interface ApiDataAccess {
  loadCases<TCase extends ApiDataCase>(relativePath: string): TCase[];
}

export function loadApiCases<TCase extends ApiDataCase>(relativePath: string): TCase[] {
  return loadJsonDataset<TCase>(application.dataDir, relativePath);
}

export interface ApiFixtures {
  api: ApiClient;
  apiData: ApiDataAccess;
  contract: OpenApiContract | undefined;
  workflow: ApiWorkflowContext;
}

export const test = base.extend<ApiFixtures>({
  api: async ({ request }, use) => {
    const baseUrl = process.env.API_BASE_URL;
    if (!baseUrl) throw new Error('API_BASE_URL was not set by the API Playwright config.');
    await use(new ApiClient(request, baseUrl));
  },

  apiData: async ({}, use) => {
    await use({
      loadCases: loadApiCases,
    });
  },

  contract: async ({}, use) => use(contract),

  workflow: async ({}, use, testInfo) => {
    const context = new ApiWorkflowContext();
    await use(context);
    const failures = await context.cleanup();
    if (failures.length) {
      await testInfo.attach('workflow-cleanup-errors.json', { body: Buffer.from(JSON.stringify(failures, null, 2)), contentType: 'application/json' });
      if (testInfo.status === testInfo.expectedStatus) throw new AggregateError(failures.map(item => new Error(`${item.label}: ${item.error}`)), 'API workflow cleanup failed.');
    }
  },
});

export { expect };

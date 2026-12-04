import type { APIResponse } from '@playwright/test';
import { test, expect } from '../../fixtures/api-fixtures.js';
import type { ResourceApi } from '../../api/resource-api.js';
import { loadApiCases } from '../../../../api-framework/fixtures/api-test.js';
import { recordActualStatus, recordExpectedStatus } from '../../../../api-framework/reporting/api-status-annotations.js';
import { expectApiContractResponse } from '../../../../api-framework/assertions/expect-api-contract.js';

type ResourceOperation = 'list' | 'get' | 'create' | 'replace' | 'update' | 'remove' | 'bulkCreate' | 'bulkDelete';
type SimulationOperation = 'status' | 'delay' | 'timeout' | 'error' | 'unstable' | 'rateLimit' | 'invalidJson' | 'empty' | 'nullBody' | 'headers' | 'echo';

interface ResourceGroup {
  group: string;
  resource: string;
  enabled: boolean;
  payload: Record<string, unknown>;
}

interface ResourceScenario {
  caseId: string;
  name: string;
  enabled: boolean;
  operation: ResourceOperation;
  params?: Record<string, string | number | boolean>;
  id?: string | number;
  payload?: unknown;
  payloadFromResource?: boolean;
  expectedStatus: number;
}

interface GenericScenario {
  caseId: string;
  name: string;
  enabled: boolean;
  operation: string;
  expectedStatus?: number;
  expectedStatuses?: number[];
  id?: string;
  value?: number;
  fileName?: string;
  mimeType?: string;
  content?: string;
  bodyExpectation?: 'invalid-json' | 'empty' | 'null';
}

interface RestApiDataset {
  caseId: string;
  name: string;
  resourceGroups: ResourceGroup[];
  resourceScenarios: ResourceScenario[];
  fileScenarios: GenericScenario[];
  utilityScenarios: GenericScenario[];
  simulationScenarios: GenericScenario[];
}

const dataset = loadApiCases<RestApiDataset>('rest-api-regression-cases.json')[0];
if (!dataset) throw new Error('REST API regression dataset is empty.');

async function callResource(client: ResourceApi, scenario: ResourceScenario, group: ResourceGroup): Promise<APIResponse> {
  const payload = scenario.payloadFromResource ? group.payload : scenario.payload;
  switch (scenario.operation) {
    case 'list': return client.list(scenario.params);
    case 'get': return client.get(scenario.id!);
    case 'create': return client.create(payload);
    case 'replace': return client.replace(scenario.id!, payload);
    case 'update': return client.update(scenario.id!, payload);
    case 'remove': return client.remove(scenario.id!);
    case 'bulkCreate': return client.bulkCreate(payload);
    case 'bulkDelete': return client.bulkDelete(payload);
  }
}

async function callSimulation(
  operation: SimulationOperation,
  value: number | undefined,
  simulation: {
    status: (code: number) => Promise<APIResponse>;
    delay: (seconds: number) => Promise<APIResponse>;
    timeout: () => Promise<APIResponse>;
    error: () => Promise<APIResponse>;
    unstable: () => Promise<APIResponse>;
    rateLimit: () => Promise<APIResponse>;
    invalidJson: () => Promise<APIResponse>;
    empty: () => Promise<APIResponse>;
    nullBody: () => Promise<APIResponse>;
    headers: () => Promise<APIResponse>;
    echo: (headers?: Record<string, string>) => Promise<APIResponse>;
  },
): Promise<APIResponse> {
  switch (operation) {
    case 'status': return simulation.status(value!);
    case 'delay': return simulation.delay(value!);
    case 'timeout': return simulation.timeout();
    case 'error': return simulation.error();
    case 'unstable': return simulation.unstable();
    case 'rateLimit': return simulation.rateLimit();
    case 'invalidJson': return simulation.invalidJson();
    case 'empty': return simulation.empty();
    case 'nullBody': return simulation.nullBody();
    case 'headers': return simulation.headers();
    case 'echo': return simulation.echo({ 'x-regression-case': 'request-echo' });
  }
}

function assertExpectedStatus(actual: number, scenario: GenericScenario): void {
  if (scenario.expectedStatuses) {
    expect(scenario.expectedStatuses).toContain(actual);
    return;
  }
  expect(actual).toBe(scenario.expectedStatus);
}

test.describe('REST API Regression', () => {
  for (const group of dataset.resourceGroups.filter(item => item.enabled)) {
    test.describe(group.group, () => {
      for (const scenario of dataset.resourceScenarios.filter(item => item.enabled)) {
        test(`${scenario.name} [${group.resource}-${scenario.caseId}]`, async ({ resources, contract }, testInfo) => {
          const client = resources[group.resource as keyof typeof resources];
          const expected = scenario.expectedStatus;
          recordExpectedStatus(testInfo, scenario.operation, expected);
          const response = await callResource(client, scenario, group);
          recordActualStatus(testInfo, scenario.operation, response.status());
          expect(response.status()).toBe(expected);
          if (contract) {
            const method = ({ list: 'GET', get: 'GET', create: 'POST', replace: 'PUT', update: 'PATCH', remove: 'DELETE', bulkCreate: 'POST', bulkDelete: 'DELETE' } as const)[scenario.operation];
            const suffix = scenario.operation === 'get' || scenario.operation === 'replace' || scenario.operation === 'update' || scenario.operation === 'remove'
              ? '/{id}' : scenario.operation === 'bulkCreate' || scenario.operation === 'bulkDelete' ? '/bulk' : '';
            await expectApiContractResponse(contract, response, method, `/${group.resource}${suffix}`, testInfo);
          }
        });
      }
    });
  }

  test.describe('Files', () => {
    for (const scenario of dataset.fileScenarios.filter(item => item.enabled)) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ files }, testInfo) => {
        recordExpectedStatus(testInfo, scenario.operation, scenario.expectedStatus);
        const response = scenario.operation === 'upload'
          ? await files.upload({
            name: scenario.fileName!,
            mimeType: scenario.mimeType!,
            buffer: Buffer.from(scenario.content ?? '', 'utf8'),
          })
          : await files.download(scenario.id!);
        recordActualStatus(testInfo, scenario.operation, response.status());
        expect(response.status()).toBe(scenario.expectedStatus);
      });
    }
  });

  test.describe('Utility', () => {
    for (const scenario of dataset.utilityScenarios.filter(item => item.enabled)) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ utility }, testInfo) => {
        recordExpectedStatus(testInfo, scenario.operation, scenario.expectedStatus);
        const response = scenario.operation === 'status' ? await utility.status() : await utility.stats();
        recordActualStatus(testInfo, scenario.operation, response.status());
        expect(response.status()).toBe(scenario.expectedStatus);
      });
    }
  });

  test.describe('Simulation', () => {
    for (const scenario of dataset.simulationScenarios.filter(item => item.enabled)) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ simulation }, testInfo) => {
        const operation = scenario.operation as SimulationOperation;
        const expectedLabel = scenario.expectedStatuses?.join(' or ') ?? scenario.expectedStatus;
        recordExpectedStatus(testInfo, operation, expectedLabel);
        const response = await callSimulation(operation, scenario.value, simulation);
        recordActualStatus(testInfo, operation, response.status());
        assertExpectedStatus(response.status(), scenario);

        if (scenario.bodyExpectation) {
          const body = await response.text();
          if (scenario.bodyExpectation === 'empty') expect(body).toBe('');
          if (scenario.bodyExpectation === 'invalid-json') expect(() => JSON.parse(body)).toThrow();
          if (scenario.bodyExpectation === 'null') expect(JSON.parse(body)).toBeNull();
        }
      });
    }
  });
});

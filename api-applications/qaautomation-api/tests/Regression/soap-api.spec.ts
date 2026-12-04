import { test, expect } from '../../fixtures/api-fixtures.js';
import type { SoapCallResult } from '../../../../api-framework/soap/soap-client.js';
import { loadApiCases } from '../../../../api-framework/fixtures/api-test.js';
import { recordActualStatus, recordExpectedStatus } from '../../../../api-framework/reporting/api-status-annotations.js';

type Entity = 'user' | 'product' | 'order';
interface SoapCase {
  caseId: string;
  name: string;
  group: string;
  enabled: boolean;
  entity: Entity;
  createFields: Record<string, string | number | boolean>;
  updateFields: Record<string, string | number | boolean>;
  expectedStatuses: Record<'create' | 'get' | 'update' | 'list' | 'delete' | 'notFound', number>;
  expectedFaultText: string;
}

const operationByEntity: Record<Entity, { create: string; get: string; update: string; delete: string; list: string }> = {
  user: { create: 'CreateUser', get: 'GetUser', update: 'UpdateUser', delete: 'DeleteUser', list: 'GetUsers' },
  product: { create: 'CreateProduct', get: 'GetProduct', update: 'UpdateProduct', delete: 'DeleteProduct', list: 'GetProducts' },
  order: { create: 'CreateOrder', get: 'GetOrder', update: 'UpdateOrder', delete: 'DeleteOrder', list: 'GetOrders' },
};

const cases = loadApiCases<SoapCase>('soap-regression-cases.json').filter(item => item.enabled);

function asObject(value: unknown, description: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${description} was missing or malformed in the SOAP response.`);
  return value as Record<string, unknown>;
}

function records(value: unknown): Record<string, unknown>[] {
  if (value === undefined || value === null) return [];
  return (Array.isArray(value) ? value : [value]).map(item => asObject(item, 'List item'));
}

function responseEntity(result: SoapCallResult, entity: Entity): Record<string, unknown> {
  const payload = asObject(result.operationPayload, `${result.action} response`);
  return asObject(payload[entity], `${entity} payload`);
}

function scalar(value: unknown): string { return String(value ?? ''); }

test.describe('SOAP Regression', () => {
  for (const scenario of cases) {
    const operations = operationByEntity[scenario.entity];
    test.describe(scenario.group, () => {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ soap }, testInfo) => {
        const callExpected = async (
          step: keyof SoapCase['expectedStatuses'],
          action: string,
          fields: Record<string, string | number | boolean | undefined>,
        ): Promise<SoapCallResult> => {
          const expected = scenario.expectedStatuses[step];
          recordExpectedStatus(testInfo, `${action} HTTP status`, expected);
          const result = await soap.call(action, fields);
          recordActualStatus(testInfo, `${action} HTTP status`, result.httpStatus);
          expect(result.httpStatus).toBe(expected);
          return result;
        };

        const created = await callExpected('create', operations.create, scenario.createFields);
        expect(created.fault).toBeUndefined();
        const id = scalar(responseEntity(created, scenario.entity).id);
        expect(id, 'SOAP create response should include an id').not.toBe('');

        const fetched = await callExpected('get', operations.get, { id });
        expect(scalar(responseEntity(fetched, scenario.entity).id)).toBe(id);

        const updated = await callExpected('update', operations.update, { id, ...scenario.updateFields });
        const updatedEntity = responseEntity(updated, scenario.entity);
        expect(scalar(updatedEntity.id)).toBe(id);
        for (const [key, value] of Object.entries(scenario.updateFields)) expect(scalar(updatedEntity[key])).toBe(String(value));

        const listed = await callExpected('list', operations.list, { page: 1, limit: 100, ...(scenario.entity === 'order' ? { status: scenario.updateFields.status as string } : {}) });
        const listPayload = asObject(listed.operationPayload, `${operations.list} response`);
        const listContainer = asObject(listPayload[`${scenario.entity}s`], `${scenario.entity} list`);
        const rows = listContainer[scenario.entity];
        expect(records(rows).some(record => scalar(record.id) === id)).toBe(true);

        const deleted = await callExpected('delete', operations.delete, { id });
        expect(deleted.fault).toBeUndefined();
        expect(scalar(asObject(deleted.operationPayload, `${operations.delete} response`).success).toLowerCase()).toBe('true');

        const missing = await callExpected('notFound', operations.get, { id });
        expect(missing.fault, 'missing records should produce a SOAP Fault').toBeDefined();
        expect(missing.fault!.message.toLowerCase()).toContain(scenario.expectedFaultText.toLowerCase());
      });
    });
  }
});

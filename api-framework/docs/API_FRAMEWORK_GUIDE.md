# API Framework Guide

## Scope and separation

The API framework lives in `api-framework/` and API applications live in `api-applications/`. It has its own Playwright config, CLI, application manifest, Excel suite workbook, test fixtures, data loader, HTTP client, reports, and artifacts. It does not import or execute `UI-framework/`, `UI-applications/sample-app/`, the UI Excel test-data reader, or the UI suite workbook.

For complex APIs, the shared fixtures also expose an optional `contract` fixture and a per-test `workflow` context. Configure `contracts.openApiSpec` in an API application's `config/application.json` to enable OpenAPI status and response-schema checks. Keep the spec pinned in that application so offline runs and reviews see the same contract version. Call `expectApiContractResponse(contract, response, method, openApiPath, testInfo)` after the scenario's functional assertions; the helper attaches structured issues to the standard Playwright result. A response schema is checked when the operation declares one for its response content type.

SOAP runs use the same API runner, suite workbook, reports, and workflow fixture through the separate SOAP adapter. See [SOAP API Guide](SOAP_API_GUIDE.md) for the WSDL-driven client, test data, and `Soap_Regression` suite.

Use `workflow.set/get/has` for values passed between requests in one test, and `workflow.registerCleanup(label, callback)` for reverse-order cleanup. Each Playwright test gets a fresh context. This supports create → verify → update → verify → delete flows without shared global state. Cleanup errors are attached to the test result and fail an otherwise passing test. JSON data files can opt into shape validation by adding a sibling file named `<data-file>.schema.json`; existing datasets without one continue to load normally.

```ts
test('create and read a record', async ({ resources, workflow }) => {
  const created = await resources.users.create(userPayload);
  const body = await created.json();
  const id = body.data.id;
  workflow.set('userId', id);
  workflow.registerCleanup('delete created user', async () => {
    const deleted = await resources.users.remove(workflow.get('userId'));
    expect([200, 204, 404]).toContain(deleted.status());
  });

  const read = await resources.users.get(workflow.get<number>('userId'));
  expect(read.status()).toBe(200);
});
```

The UI framework remains under `UI-framework/` and `UI-applications/`. API run outputs go to `api-artifacts/<application-id>/`.

## Run an API suite

From the repository root:

```bash
npm --prefix api-framework run test:smoke -- --application qaautomation-api --environment QAS_AME
npm --prefix api-framework run test:regression -- --application qaautomation-api --environment QAS_AME
```

The runner also accepts `--worker-channels 1,3` and `--vm-slot VM1`. Values can be set through `API_APPLICATION`, `API_SUITE`, `API_TARGET_ENV`, `API_WORKER_CHANNELS`, and `API_VM_SLOT`. API-prefixed variables are intentionally separate from the UI runner's variables.

The API suite workbook is `api-applications/qaautomation-api/config/api_test_Suites.xlsx`, separate from the UI workbook at `UI-applications/sample-app/config/UI_test_suites.xlsx`. It has one worksheet per suite. The starter rows are disabled. Add a spec file under the application's `tests/` folder, then add it to the matching sheet:

| Test Name | File Path | Execution Status | Worker | Execution Order | VM | Test Filter |
|---|---|---|---:|---:|---|---|
| Users list smoke | tests/users/users-list.spec.ts | Yes | 1 | 1 | | |

Set `Execution Status` to `Yes` or `No` to include or exclude a row. The workbook has dropdown validation for this field. Enabled rows need a unique test name, an existing spec path inside the app's tests directory, a Worker from 1 through 10, and a unique positive execution order within that Worker. `Test Filter` is optional; when the same spec file is listed in multiple rows, give each row a different, non-overlapping title substring to select the matching Playwright tests. A Worker runs its rows in order; separate Workers may run concurrently. VM assignment is optional unless `--vm-slot` is selected.

Authentication regression tests are in the single spec `api-applications/qaautomation-api/tests/Regression/authentication.spec.ts`. Three rows in `Api_Regression` use the same file and `Test Filter` values `Invalid Login`, `Valid User Login`, and `User Logout`. Set a row's `Execution Status` to `No` to skip that group; set it to `Yes` to run it. Expected statuses and accepted access-token field names are read from `data/authentication-cases.json`. Set an individual case's `enabled` value to `false` to exclude only that data combination, or `true` to include it. The authenticated cases read `REST_API_LOGIN_ID` and `REST_API_PASSWORD` from the environment. Set those values in the ignored root `.env` or `execution.env` for local runs, or as CI secret variables; credentials are intentionally not stored in the workbook or committed data. Actual responses are available in the Playwright test result/report rather than written back into the input test data.

Other API regression coverage is in `api-applications/qaautomation-api/tests/Regression/rest-apis.spec.ts`, with cases in `data/rest-api-regression-cases.json`. It covers list query combinations and documented CRUD/bulk routes across Users, Products, Orders, Customers, Employees, Inventory, Payments, Banking, Healthcare, Airlines, Books, Shopping Cart, Notifications, Reports, and Webhooks, plus Files, Utility, and Simulation. Each domain has its own `Api_Regression` row and matching `Test Filter`; set its `Execution Status` to `No` to exclude that domain. Cases use the playground's documented non-persistent write behavior. Simulation cases include intentionally variable/error responses and validate only the documented expected status behavior.

## Write an API spec

Import the API-only fixtures:

```ts
import { test, expect } from '../../../../api-framework/fixtures/api-test.js';
import { expectApiStatus } from '../../../../api-framework/assertions/expect-api-status.js';

test('users endpoint returns a page', async ({ api }, testInfo) => {
  const response = await api.get('users', { params: { page: 1, limit: 5 } });
  await expectApiStatus(api, response, 200, testInfo);
  const body: unknown = await response.json();
  expect(body).toBeTruthy();
});
```

Paths are relative to the configured API base URL. Do not add a leading slash when the base URL contains a path prefix such as `/api/v1`; `api.get('users')` resolves to `/api/v1/users`.

`ApiClient` is deliberately thin. It exposes `get`, `post`, `put`, `patch`, and `delete`, accepts Playwright request options, and returns the original `APIResponse`. Pass authorization in request headers when a test needs it:

```ts
const response = await api.get('auth/me', {
  headers: { Authorization: `Bearer ${token}` },
});
```

The client does not retry requests. `expectApiStatus` attaches a sanitized diagnostic when the status differs from the expected value. Sensitive headers, common credential/PII fields, and secret-like query parameters are redacted.

Keep endpoint-specific clients, payload types, and response validators in the API application, for example `api-applications/<id>/api/users-api.ts`. Keep only transport and generic test helpers in `api-framework/`.

The QA Automation Labs application includes `resources`, `authentication`, `files`, `simulation`, and `utility` fixtures. Import those when writing target-specific tests:

```ts
import { test, expect } from '../../../../api-applications/qaautomation-api/fixtures/api-fixtures.js';

test('users list responds successfully', async ({ resources }) => {
  const response = await resources.users.list({ page: 1, limit: 5 });
  expect(response.status()).toBe(200);
});
```

The resource fixture covers Users, Products, Orders, Customers, Employees, Inventory, Payments, Banking accounts, Healthcare patients, Airlines flights, Books, Shopping Cart, Notifications, Reports, and Webhooks. Authentication, file upload/download, simulator routes, and health/statistics routes have separate client classes.

## Multiple data combinations

The UI workbook reader is a key/value lookup and replaces duplicate keys, so it is not used by this framework. API test data is JSON arrays of independent case objects. Every case has a unique `caseId`; `name` becomes a readable test title. Cases can carry request values, expected results, and any domain-specific fields needed by a test.

The starter dataset `data/users-search-cases.json` demonstrates four query combinations. Load it with `loadApiCases` and declare one Playwright test per case:

```ts
import { test, loadApiCases } from '../../../../api-framework/fixtures/api-test.js';
import { expectApiStatus } from '../../../../api-framework/assertions/expect-api-status.js';

interface UserListCase {
  caseId: string;
  name: string;
  request: {
    path: string;
    params?: Record<string, string | number | boolean>;
  };
  expectedStatus: number;
}

const cases = loadApiCases<UserListCase>('users-search-cases.json');
for (const scenario of cases) {
  test(`${scenario.name} [${scenario.caseId}]`, async ({ api }, testInfo) => {
    const response = await api.get(scenario.request.path, { params: scenario.request.params });
    await expectApiStatus(api, response, scenario.expectedStatus, testInfo);
  });
}
```

`loadApiCases` validates the JSON array and unique `caseId` values at module load. `apiData.loadCases(...)` is also available inside tests when data is needed at runtime. A module-level loop creates a separate reportable Playwright result for every combination instead of hiding failures inside one looped test.

Use JSON values for nested request bodies, booleans, numbers, nulls, arrays, and objects. Keep secrets out of committed datasets; inject them through environment variables or a secret store.

## Configuration

Each API application has `config/application.json`:

```json
{
  "name": "QA Automation Labs API Playground",
  "paths": {
    "tests": "tests",
    "data": "data",
    "suiteMatrix": "config/api_test_Suites.xlsx"
  },
  "suiteEnvironments": {
    "Api_Smoke": ["QAS_AME"],
    "Api_Regression": ["QAS_AME"]
  },
  "apiBaseUrls": {
    "QAS_AME": "https://testing.qaautomationlabs.com/api/v1"
  }
}
```

SOAP applications can also define `soapBaseUrls` with environment-to-endpoint mappings. Suites named `Soap_*` resolve their target from `soapBaseUrls`; REST suites resolve from `apiBaseUrls`. This allows the same environment names to point to different REST and SOAP endpoints.

The API loader requires `apiBaseUrls`; it does not require browser `environmentUrls`. Application-relative paths are checked to prevent escaping the application folder.

The QA application keeps a copy of the published OpenAPI document at `api-applications/qaautomation-api/contracts/openapi.json`. Its server URL may differ from the configured `QAS_AME` target, so framework requests always use the application environment URL; the contract is used only for paths, status codes, and any declared response schemas. The document has generic schemas in some areas, so strengthen schemas as endpoint behavior is confirmed.

## Current domains and coverage planning

The Explorer identifies Users, Products, Orders, Customers, Employees, Inventory, Payments, Banking, Healthcare, Airlines, Books, Shopping Cart, Notifications, Reports, Webhooks, Authentication, Simulation, Files, and Utility. Start with list/read and validation checks, then add create/update/delete, bulk operations, pagination, sorting, filtering, search, auth, file transfer, and simulator behavior where the OpenAPI and Explorer confirm the contract.

The published API describes write responses as realistic but non-persistent. Do not make tests depend on reading back a created record. Keep simulator cases out of a stability-focused smoke suite. Confirm endpoint payloads and response shapes in the Explorer before adding strict assertions.

## Reports and artifacts

Each API run creates `api-artifacts/<application-id>/reports/<ExecutionSuite>_<Environment>_<ExecutionType>_<DDMMYYYY_HHMMSS>/index.html` with **Summary** and **Execution details** sections. Execution suites use `Regression`, `Smoke`, or `BAT`; execution types use `API` for REST and `SOAP_API` for SOAP. For example, `Regression_QAS_AME_SOAP_API_04122026_190614`. The same run folder contains `report/index.html`, the standard Playwright report; each test name in the summary links to its matching test there. The summary reports total and executed tests, passed, failed, flaky, blocked, skipped, timed out, and interrupted counts, plus environment and execution duration. The framework retains the 60 newest run folders and deletes older report folders. Raw test results remain under `api-artifacts/<application-id>/test-results/`. This directory is ignored by Git. API suite execution does not update the UI application's Excel matrix or UI report outputs.

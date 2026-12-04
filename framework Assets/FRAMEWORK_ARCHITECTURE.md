# Playwright Framework Architecture

## 1. Purpose and scope

This repository contains a reusable Playwright automation framework and one or more application automation packages. It supports **one to ten applications** in a single repository.

Each application owns its test suites, test data, environment URLs, suite matrix, fixtures, and page objects. The shared `UI-framework/` directory owns application selection, execution setup, Excel adapters, Playwright configuration, and reporting. The shared framework does not own application selectors or business workflows.

The dependency direction is:

```text
Application tests, fixtures, and page objects
                  |
                  v
         Shared framework APIs
                  |
                  v
     Playwright and shared adapters
```

The framework reads each application's manifest and matrix at runtime. Application code can import shared framework modules; shared modules should not import an application's test or page-object code.

## 2. Repository structure

The current application is `sample-app`. Additional applications follow the same shape under `UI-applications/`.

```text
playwrightFramwework_UIAutomation/
├── UI-applications/
│   └── sample-app/
│       ├── config/
│       │   ├── application.json       # App paths, suites, environments, and base URLs
│       │   └── UI_test_suites.xlsx    # This app's execution matrix and last-run fields
│       ├── fixtures/                  # App-specific fixture extensions
│       ├── pages/                     # App-specific page objects and selectors
│       ├── test-data/                 # App-specific input workbooks and data
│       └── tests/                     # App-specific Smoke, BAT, Regression specs
├── UI-framework/
│   ├── cli/                           # Shared runner and matrix generator
│   ├── core/
│   │   ├── config/                    # Application contract, loading, target resolution
│   │   └── fixtures/                  # Shared Playwright test/expect exports
│   ├── adapters/excel/                # Data reader, matrix projects, global setup
│   ├── playwright/                    # Shared Playwright config factory
│   └── reporters/                     # Custom execution summary and matrix write-back
├── UI-artifacts/
│   └── <application-id>/              # Per-app Playwright output; ignored by Git
├── framework Assets/                  # Architecture, setup, and workflow documentation
├── playwright.config.ts               # Shared Playwright config entrypoint
├── package.json                       # Shared commands and dependencies
└── execution.env                      # Optional local environment variables
```

`UI-applications/<application-id>/config/application.json` is the application boundary. Its `paths` are relative to that application's directory, so moving or adding an app does not require changing shared code paths.

## 3. Ownership boundaries

| Area | Shared framework (`UI-framework/`) | Application (`UI-applications/<id>/`) |
| --- | --- | --- |
| Application selection | Finds configured apps and enforces the ten-app limit | Provides its directory and manifest |
| Execution config | Resolves suite and environment; creates Playwright config | Provides suites, allowed environments, URLs, and paths |
| Test scheduling | Reads the selected suite matrix and builds Playwright projects | Owns the matrix rows and application test files |
| Test data | Reads Excel into a typed lookup structure | Owns the workbook and decides how tests use its values |
| Fixtures and pages | Exposes shared Playwright `test` and `expect` | Extends fixtures and owns page objects, selectors, and workflows |
| Reporting | Creates HTML summary, manages report retention, writes run fields | Owns the matrix receiving last-run results |
| Artifacts | Routes output to the selected app's artifact directory | Receives output under `UI-artifacts/<application-id>/` |

An application can replace or extend its fixtures and page objects without adding application-specific logic to the shared runner or Playwright config factory.

## 4. Application configuration and environment resolution

Each application manifest follows this structure:

```json
{
  "name": "sample-app",
  "paths": {
    "tests": "tests",
    "testData": "test-data/sampleTestData.xlsx",
    "suiteMatrix": "config/UI_test_suites.xlsx"
  },
  "suiteEnvironments": {
    "Smoke": ["STG_AME", "STG_APA", "STG_EMA", "STG_CHN", "STG_CHZ", "PROD_AME", "PROD_APA", "PROD_EMA", "PROD_CHN", "PROD_CHZ"],
    "Regression": ["QAS_AME", "QAS_APA", "QAS_EMA", "QAS_CHN", "QAS_CHZ"],
    "BAT": ["QAS_AME", "QAS_APA", "QAS_EMA", "QAS_CHN", "QAS_CHZ", "STG_AME", "STG_APA", "STG_EMA", "STG_CHN", "STG_CHZ"]
  },
  "environmentUrls": {
    "STG_AME": "https://STGAME.com"
  }
}
```

The example shows the shape; each app supplies its own complete suite and URL maps. The loader validates that configured paths stay inside the application directory. An environment must exist in `environmentUrls` and be allowed for the selected suite.

The execution target is selected using:

- `APPLICATION` or `--application` to choose an app when more than one is configured.
- `SUITE` or `--suite` to choose a suite. The shared runner defaults to `Smoke`.
- `TARGET_ENV` or `--environment` to choose an allowed environment. The shared runner defaults to the first environment listed for the selected suite.
- The base URL always comes from the selected application's `environmentUrls` map. Pipeline and local environment variables select `TARGET_ENV`; they do not override the URL.

For local runs, values can be placed in the root `execution.env` or `.env` file. Pipeline variables can provide the suite and environment selection. Keep credentials and secrets in an appropriate secret store rather than in the application manifest.

Login credentials use separate variables by test type: `UI_LOGIN_ID` / `UI_PASSWORD`, `REST_API_LOGIN_ID` / `REST_API_PASSWORD`, and `SOAP_API_LOGIN_ID` / `SOAP_API_PASSWORD`. Copy the keys from the root `.env.example` into the ignored root `.env` or `execution.env` and supply local values there. Both runners load these files; CI should inject the values from secret variables. UI tests can call `loginPage.loginWithConfiguredCredentials()`, and REST authentication tests use the REST API pair. The current SOAP demo does not require credentials; authenticated SOAP services need their required scheme implemented by that application's SOAP client.

## 5. Execution flow

1. `UI-framework/cli/run-playwright.js` loads local environment files, parses the app/suite/environment options, selects the application, validates the target, and launches Playwright with the resolved values.
2. The root `playwright.config.ts` loads the selected application's manifest and calls `UI-framework/playwright/create-playwright-config.ts`.
3. The config factory reads the selected application's suite matrix, optionally filters rows by VM slot and Worker channel, creates one Playwright project per enabled test file, and assigns project dependencies in each worker's execution order.
4. `UI-framework/adapters/excel/global-setup.ts` reads the matrix sheets and publishes a routing map for the fixtures.
5. The application's fixture extends the shared Playwright fixture, loads that app's test data, creates app page objects, and navigates each test page to the resolved environment base URL before handing it to the test.
6. Playwright runs independent worker channels concurrently. Files assigned to the same worker channel execute in ordered dependent steps. The active worker count is capped at ten.
7. The custom reporter writes an HTML execution summary, updates the selected suite's last-run result and environment fields, and stores output under that app's artifact directory.

## 6. Suite matrix and scheduling

The suite matrix is located at `UI-applications/<application-id>/config/UI_test_suites.xlsx` unless the manifest specifies another in-app path. The scheduling columns appear in this order: `Worker`, `Execution Order`, and `VM`. They are followed by `Execution Mode`, `Last Run Result`, and `Last Run Environment`, after the test name, file path, and execution status columns.

`Worker` identifies a logical execution lane. Tests in one Worker run in ascending `Execution Order`; different Workers can run in parallel on the same machine. `VM` is an optional, provider-neutral machine slot label. It can identify a cloud host, physical machine, Azure VM, AWS VM, or another runner. Leave VM cells blank for local execution: Worker lanes and their ordering still apply on that single machine.

For distributed execution, assign every enabled row to a VM slot and keep all rows for a Worker on the same VM. Start the same app and suite on each machine with that machine's slot, for example `--vm-slot VM1`. The runner filters the suite matrix to the matching VM while preserving Worker concurrency and order. VM names are plain labels; the framework does not provision or connect to remote machines.

At Playwright config creation, the shared Excel adapter:

- Reads the worksheet matching the selected suite.
- Validates its required columns and test file paths.
- Includes rows whose `Execution Status` is `Yes`.
- Groups selected files by `Worker` and orders them by `Execution Order` (legacy sheets with `Worker Designation` and no `Execution Order` retain filename ordering).
- Creates a dependency chain for the files in each worker group, allowing different groups to run concurrently.
- Applies `--worker-channels` and optional `--vm-slot` filters. A VM-filtered run requires VM assignments for all enabled rows and one VM slot per Worker.

The matrix generator (`npm run matrix:generate`) scans an application's spec files and uses suite tags in test titles to create the suite worksheets. Review the generated statuses, worker assignments, and paths before execution. Tests can opt into the matrix's `Execution Mode` behavior by calling the application's `checkExcelExecutionMode(...)` fixture helper.

The global setup and app fixture also build and consult a routing map from the workbook. This provides a fixture-level skip check for tests that are disabled in the selected suite.

## 7. Test data, fixtures, and page objects

`UI-framework/adapters/excel/readExcel.ts` converts a workbook into a typed lookup structure. The application fixture chooses the workbook path from its loaded application config and provides the data to the app's tests.

The shared fixture at `UI-framework/core/fixtures/baseTest.ts` exports Playwright's `test` and `expect`. Each application composes its own fixture on top of that entry point. For example, `UI-applications/sample-app/fixtures/applicationFixtures.ts` provides `configData` and `loginPage` and contains app-specific page setup.

Page objects and selectors belong under `UI-applications/<application-id>/pages/`. They encapsulate that application's UI actions; tests remain under that application's `tests/` directory. A new application should not need to edit another application's page objects or test data.

## 8. Reporting and artifacts

The shared config writes Playwright test results and reports inside `UI-artifacts/<application-id>/`:

- `test-results/` contains Playwright output such as traces and attachments.
- `playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/playwright-html/` contains the standard Playwright HTML report.
- `playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/index.html` contains the custom execution summary with total, passed, failed, and skipped counts.
- Execution Suite is `Regression`, `Smoke`, or `BAT`. UI runs use execution type `UI`.

The custom reporter writes matching test outcomes and the selected environment into the selected application's suite matrix. It retains the 30 newest UI report folders per app. Generated artifacts are ignored by Git.

## 9. Running and maintaining applications

Examples for the current `sample-app`:

```bash
# Run Smoke against STG_AME
npm run test:smoke -- --application sample-app --environment STG_AME

# Run Regression against QAS_AME
npm run test:regression -- --application sample-app --environment QAS_AME

# Run BAT using the app's first configured BAT environment
npm run test:bat -- --application sample-app

# Forward a Playwright option, such as headed mode
npm run test:smoke -- --application sample-app --environment STG_AME --headed

# Run locally using Worker and Execution Order; VM assignments are optional
npm run test:smoke -- --application sample-app --environment STG_AME

# Run only work assigned to VM1 on this machine
npm run test:smoke -- --application sample-app --environment STG_AME --vm-slot VM1

# Optionally narrow that VM run to selected Worker lanes
npm run test:smoke -- --application sample-app --environment STG_AME --vm-slot VM1 --worker-channels 1,3

# Regenerate this app's suite matrix from its spec files
npm run matrix:generate -- --application sample-app
```

When there is only one configured application, the runner can select it automatically. Once there are multiple configured applications, specify the app with `--application <id>` or `APPLICATION=<id>`.

To add an application, create `UI-applications/<new-id>/config/application.json`, its configured suite matrix, tests, data, fixtures, and page objects. Reuse the shared framework modules and package scripts. No new root Playwright config or app-specific shared runner should be needed. The loader rejects more than ten configured application manifests.

## 10. Design constraints

- Keep application selectors, workflows, and test data inside that application's folder.
- Keep app-neutral execution and reporting behavior inside `UI-framework/`.
- Resolve app-owned paths from the selected manifest rather than hard-coding `sample-app` in shared code.
- Keep generated reports and test results isolated by application.
- Validate suite/environment combinations before launching a browser.

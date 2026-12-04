# Playwright Framework Knowledge Base

This guide explains how this repository is organized, how its reusable framework works, how code changes reach GitHub, how the Azure Windows VM connects to Azure DevOps, and how Worker lanes can be distributed across VM slots.

It documents the implementation in this repository. Before executing against a real application, verify that the selected application's manifest, suite workbook, agent pool, and pipeline parameters reflect the intended target.

## Contents

1. [Quick map](#1-quick-map)
2. [Folder structure](#2-folder-structure)
3. [Framework modules](#3-framework-modules)
4. [Application configuration and execution flow](#4-application-configuration-and-execution-flow)
5. [Suite workbook and Worker scheduling](#5-suite-workbook-and-worker-scheduling)
6. [Reports and artifacts](#6-reports-and-artifacts)
7. [GitHub integration](#7-github-integration)
8. [Code check-in process](#8-code-check-in-process)
9. [Azure VM and Bastion connectivity](#9-azure-vm-and-bastion-connectivity)
10. [Parallel VM execution](#10-parallel-vm-execution)
11. [Troubleshooting guide](#11-troubleshooting-guide)
12. [Related documentation and official references](#12-related-documentation-and-official-references)

## 1. Quick map

| Item | Current repository value |
| --- | --- |
| GitHub repository | [`amareswara-tech/playwright-framework-antigravity`](https://github.com/amareswara-tech/playwright-framework-antigravity) |
| Default branch | `main` |
| Azure DevOps project | `playwrightAutomationProject` in the `amareswara` organization |
| Azure agent pool | `Playwright-Azure-Windows-VM` |
| Registered Windows agent / VM slot currently used by YAML | `VM1` |
| Application example | `sample-app` |
| Pipeline YAML | `azure-pipelines.yml` at the repository root |
| Local runner | `npm test -- ...` |
| App environment URL source | `UI-applications/<app-id>/config/application.json` only |

The framework and an application have different responsibilities:

- `UI-framework/` contains reusable execution, configuration, Excel, Playwright, and reporting code.
- `UI-applications/<app-id>/` contains the test code, test data, page objects, suite workbook, and environment settings for one web application.
- Azure VM, Azure Bastion, and the Azure Pipelines agent are separate concepts: Bastion gives a person remote desktop access; the agent lets a pipeline run work on the VM.

## 2. Folder structure

```text
playwrightFramwework_UIAutomation/
├── UI-applications/
│   └── sample-app/
│       ├── config/
│       │   ├── application.json          # App paths, suite environments, base URLs
│       │   └── UI_test_suites.xlsx       # Suite membership and Worker/VM schedule
│       ├── fixtures/
│       │   └── applicationFixtures.ts    # App-specific fixtures and initial navigation
│       ├── pages/
│       │   └── loginPage.ts              # App-specific UI actions and locators
│       ├── test-data/
│       │   └── sampleTestData.xlsx       # Input data used by this app's tests
│       └── tests/
│           ├── smoke/
│           ├── BAT/
│           └── regression/
├── UI-framework/
│   ├── cli/
│   │   ├── run-playwright.js             # Canonical runner behind npm test scripts
│   │   └── generate-suite-matrix.js      # Builds an app's workbook from test titles/tags
│   ├── core/
│   │   ├── config/                       # App contract, discovery, manifest loading, target resolution
│   │   └── fixtures/baseTest.ts          # Shared Playwright test/expect exports
│   ├── adapters/excel/
│   │   ├── readExcel.ts                  # Reads app test data into lookup values
│   │   ├── read-workbook.ts              # Workbook compatibility/read helper
│   │   ├── suite-projects.ts             # Matrix validation and Worker/VM project creation
│   │   └── global-setup.ts               # Loads matrix routing/status information
│   ├── playwright/
│   │   └── create-playwright-config.ts   # Builds a Playwright config for the selected app/run
│   └── reporters/
│       └── html-worker-reporter.ts       # Summary report and local matrix result write-back
├── UI-artifacts/<app-id>/                  # Per-app reports, traces, and test results (generated)
├── framework Assets/                    # Architecture, setup, process, and knowledge-base docs
├── azure-pipelines.yml                  # Manually queued Azure Pipelines definition
├── playwright.config.ts                 # Canonical root Playwright config entry point
├── package.json / package-lock.json     # Commands and locked dependency graph
├── .env.example                          # Template for local selection settings
└── execution.env                         # Local-only selection settings; do not commit secrets
```

The `sample-app` folder is the template for adding another application. The manifest loader discovers configured apps and supports up to ten app manifests. Paths in `application.json` are relative to that application folder; keep shared modules free of imports from any application.

### Canonical entry points

Use the root `npm` scripts and root `playwright.config.ts` for normal execution. The repository also contains app-local helper/config files; those are not the entry points used by the root `npm test` command and may represent older or app-specific workflows. Avoid switching between two configs/scripts without confirming their behavior: they can use different path resolution, environment defaults, reporters, and VM filtering. Keep the root runner/config as the shared framework path unless the architecture is deliberately changed and reviewed.

## 3. Framework modules

### `UI-framework/core/config/`

- **`application-config.ts`** defines the shared `ApplicationConfig` and `ExecutionTarget` shapes.
- **`load-application-config.js`** loads local environment files, discovers app manifests, selects the requested app, resolves its paths, and validates that app-owned paths remain inside that app.
- **`execution-environment.ts`** validates the chosen suite and environment and resolves the URL from the app manifest. The URL is not overridden by a pipeline or local environment variable.

### `UI-framework/core/fixtures/`

- **`baseTest.ts`** re-exports Playwright `test` and `expect`. An app can extend this fixture without putting its own page objects or business logic in the shared framework.

### `UI-framework/cli/`

- **`run-playwright.js`** is the command-line entry point behind `npm test`, `npm run test:smoke`, `npm run test:bat`, and `npm run test:regression`. It selects app/suite/environment, validates the target, forwards Worker/VM selection, then starts Playwright.
- **`generate-suite-matrix.js`** scans app specs and their suite tags and creates workbook sheets. It supplies starter Worker values and execution order, but it does not infer dependencies or VM allocation for the team.

### `UI-framework/adapters/excel/`

- **`readExcel.ts`** reads the application's input workbook into a key/value lookup used by application fixtures and tests.
- **`read-workbook.ts`** handles workbook loading compatibility for reporter/global-setup operations.
- **`suite-projects.ts`** validates suite sheet headers, enabled rows, test paths, Worker IDs, ordering, and optional VM assignments. It makes Playwright projects for the enabled test files.
- **`global-setup.ts`** reads the matrix before test execution and passes routing metadata to application fixtures, including the enabled/disabled status and execution mode.

### `UI-framework/playwright/`

- **`create-playwright-config.ts`** turns the loaded application and execution target into the Playwright config: test directory, base URL, output folders, projects, worker count, reporter list, and headed/headless setting.

### `UI-framework/reporters/`

- **`html-worker-reporter.ts`** writes the custom suite execution summary and updates last-run result/environment values in the selected app workbook. It writes into that machine's local checkout; it is not a cross-VM database or central report merger.

### Application modules

- **`config/application.json`** owns this application's suite/environment map, URLs, and relative paths.
- **`fixtures/applicationFixtures.ts`** composes shared fixtures with app data and page objects. The current fixture navigates to the selected environment's manifest URL when Playwright creates the page.
- **`pages/`** owns app-specific selectors and UI actions such as login.
- **`test-data/`** owns inputs for this app's workflows. The framework reads the workbook; the application test decides how its values are used.
- **`tests/`** owns app-specific scenarios and suite tags.

## 4. Application configuration and execution flow

### Environment selection and base URLs

`UI-applications/sample-app/config/application.json` contains:

- `paths`: paths to tests, test data, and suite workbook.
- `suiteEnvironments`: which environments each suite may target.
- `environmentUrls`: the base URL for each environment key.

For the current demo sample, all environment URL entries are set to `https://playwright.dev/docs/intro`. Replace those demo values with the correct application's base URLs before treating the sample app as a real system test. Keep each key aligned with the environment name, for example `STG_AME`.

`TARGET_ENV` chooses a key; the matching base URL always comes from `environmentUrls` in `application.json`. Local `execution.env` or pipeline parameters must not be used to override the URL itself.

The app fixture opens the configured environment base URL before the test body starts. A test can then use a test-data URL (for example a URL read from its test-data workbook) with the application's page-object `goto(...)` action. This allows the initial environment landing page and the test-specific navigation to be separate steps.

### Run options

The runner accepts command-line values or environment variables:

| Purpose | CLI | Environment variable | Example |
| --- | --- | --- | --- |
| Application | `--application` | `APPLICATION` | `sample-app` |
| Suite | `--suite` | `SUITE` | `Smoke` |
| Environment | `--environment` | `TARGET_ENV` | `STG_AME` |
| Worker lanes | `--worker-channels` | `WORKER_CHANNELS` | `1,3` |
| VM assignment | `--vm-slot` | `VM_SLOT` | `VM1` |

Prefer explicit app, suite, and environment values for repeatability. If omitted, the shared runner can choose the first configured application/suite/environment where applicable; check the current app manifest before relying on defaults.

Local setup:

```powershell
# Run from the repository root after npm ci and browser installation.
Copy-Item .env.example execution.env
# Edit execution.env to set APPLICATION, SUITE, and TARGET_ENV.
npm ci
npx playwright install chromium
npm test -- --application sample-app --suite Smoke --environment STG_AME
```

To run visibly in a local desktop browser, add `--headed`:

```powershell
npm test -- --application sample-app --suite Smoke --environment STG_AME --headed
```

### End-to-end flow

1. The shared CLI reads local environment settings and command-line arguments.
2. It loads the selected application's manifest and validates suite/environment compatibility.
3. The root `playwright.config.ts` calls the framework config factory.
4. The Excel adapter selects enabled tests from the selected suite sheet and applies optional Worker/VM filters.
5. Global setup reads the workbook and provides fixture routing metadata.
6. The application fixture loads test data and creates page objects; the page begins at the manifest base URL.
7. Playwright runs Worker lanes concurrently and the assigned tests in each Worker according to Execution Order/dependencies.
8. The reporter writes the HTML summary and updates that machine's local workbook.

## 5. Suite workbook and Worker scheduling

The app suite workbook is `UI-applications/<app-id>/config/UI_test_suites.xlsx`. Each suite is a worksheet. The current sheet header pattern is:

| Column | Meaning |
| --- | --- |
| `Test Name` | Test title used for matrix/report matching |
| `File Path` | Repository-relative spec path under the app's tests directory |
| `Execution Status` | `Yes` includes the test; `No` disables it |
| `Worker` | Logical execution lane, numbered 1–10 |
| `Execution Order` | Positive, unique step number within a Worker |
| `VM` | Optional machine-slot label, such as `VM1`; needed for filtered VM execution |
| `Execution Mode` | `Parallel` or `Serial` for tests using the application's execution-mode helper |
| `Last Run Result` | Reporter-maintained result |
| `Last Run Environment` | Reporter-maintained environment |

### How parallelism works

- Tests assigned to the same **Worker** form an ordered lane. Each later test project depends on the prior step in that lane.
- Different Workers have no dependency on each other and can run concurrently on the same machine.
- `VM` assigns an entire Worker lane to a machine slot. Keep every test assigned to the same Worker on one VM.
- VM allocation is optional for local/single-machine runs. Do not pass `--vm-slot` locally unless the enabled rows have the intended VM assignments.
- A VM run filters to its slot, then runs its assigned Worker lanes concurrently, subject to the available Playwright workers and machine capacity.
- `--worker-channels` narrows a run to selected Worker numbers; it can be combined with `--vm-slot`.

When a VM filter is used, every enabled row needs a VM value and every Worker must map to one VM slot. Otherwise the adapter stops with a validation error instead of silently routing a partial lane.

### Matrix generation and safe editing

```powershell
npm run matrix:generate -- --application sample-app
```

The generator creates suite sheets from tags such as `@smoke`, `@bat`, and `@regression`, adds starter Workers and step order, and leaves VM blank. **Treat generation as a workbook rebuild:** back up or export the matrix first, then review/reapply manual Execution Status, Worker, Execution Order, VM, and other curated values before saving. It can replace manual scheduling and last-run fields.

Before a run, check that:

- The test has the right suite tag and appears only where intended.
- `Execution Status` is `Yes` or `No` as intended.
- Each enabled test has a valid Worker and file path.
- Execution Order is positive and unique within its Worker.
- Rows for one Worker use one VM when VM execution is enabled.
- All application test files and test data are committed with the workbook change.

## 6. Reports and artifacts

The shared config places output under `UI-artifacts/<app-id>/`:

- `test-results/` — Playwright output and attachments; traces are configured on first retry.
- `playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/playwright-html/` — standard Playwright HTML report.
- `playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/index.html` — custom suite summary with total, passed, failed, skipped, and per-Worker details.
- Execution Suite is `Regression`, `Smoke`, or `BAT`; UI reports use execution type `UI`.

The reporter retains up to 30 custom summary files in the app report directory. Open the generated custom report locally in a browser, or download the `sample-app-test-results` pipeline artifact after an Azure run.

The reporter writes run outcomes back into that runner's local suite workbook. Azure YAML also publishes `sample-app-suite-matrix` as a pipeline artifact. Parallel VM runs each have separate checkouts and artifacts: this implementation does not centrally merge HTML reports or safely merge simultaneous workbook write-backs. Do not point multiple machines at one shared workbook location.

## 7. GitHub integration

The `origin` remote is the GitHub repository linked in [Quick map](#1-quick-map). `main` is the shared default branch. Git tracks file content and history; a commit is local until pushed.

Check connection and working state:

```bash
git remote -v
git branch --show-current
git status --short
git fetch origin
```

First clone on another machine:

```bash
git clone https://github.com/amareswara-tech/playwright-framework-antigravity.git
cd playwright-framework-antigravity
npm ci
npx playwright install chromium
```

Use GitHub's normal authenticated sign-in or credential manager for Git operations. Do not paste a GitHub token or Azure DevOps PAT into a command that might be saved in shell history, and never put credentials in this repository, YAML, `application.json`, or `execution.env`.

The repository is hosted on GitHub while the pipeline is hosted by Azure DevOps. Azure Pipelines checks out the connected GitHub repository through the configured repository connection. This pipeline YAML does not need a PAT literal. Azure DevOps pipeline authorization and GitHub repository authorization are separate from the VM agent's registration credential.

### Connect or inspect the Azure DevOps pipeline

The pipeline definition is already in the GitHub repository at `/azure-pipelines.yml`. If setting up the connection again, in Azure DevOps choose **Pipelines → New pipeline → GitHub**, authorize/select `amareswara-tech/playwright-framework-antigravity`, then choose the existing YAML file `/azure-pipelines.yml`. Review pipeline and agent-pool permissions before saving.

This YAML has `trigger: none` and `pr: none`, so a Git push does not automatically execute tests. Queue it manually:

1. Open **Pipelines → Pipelines**, select the framework pipeline, and choose **Run pipeline**.
2. Select the branch/commit to execute.
3. Choose `Smoke`, `BAT`, or `Regression` and an allowed target environment.
4. Leave **Run browser headless** checked for normal background execution. Uncheck it only when a headed UI run is intended and the VM agent has an interactive desktop session.
5. Start the run and inspect checkout, agent selection, install, test, and publish steps in its logs.
6. Download the published `sample-app-test-results` and `sample-app-suite-matrix` artifacts from the completed run.

The current YAML selects `VM1` internally; there is no VM slot parameter in the queue form yet. See [Parallel VM execution](#10-parallel-vm-execution) before expecting one run to fan out to several VMs.

## 8. Code check-in process

Recommended team flow: feature branch → local validation → push branch → Pull Request → peer review → merge to `main`.

### 1. Start from current `main`

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/<short-purpose>
```

Example: `git switch -c feature/add-account-settings-tests`.

### 2. Make a focused change

Keep app-specific tests, page objects, fixtures, test data, and workbook changes under `UI-applications/<app-id>/`. Change `UI-framework/` only for behavior shared across applications. If a new test is added, tag it for the suite and regenerate/review the matrix as described above.

### 3. Validate and inspect the diff

From the repository root:

```bash
npm ci
npm run typecheck
npm test -- --application sample-app --suite Smoke --environment STG_AME
git status --short
git diff --check
git diff
```

Run the suite(s) relevant to the change, not just Smoke if the change affects other suites. When using a real application, use its approved non-production target unless the team explicitly approves production execution.

Review the diff for:

- Correct app-relative paths, tags, fixture imports, workbook rows, Worker ordering, and VM assignments.
- No accidental changes to another app's files or to run-generated report noise.
- No committed `.env`, `execution.env`, tokens, passwords, `node_modules/`, traces, or report output.
- `package-lock.json` changes whenever dependency declarations intentionally change.

### 4. Stage only intended files and commit

```bash
git add UI-applications/sample-app/pages/loginPage.ts \
        UI-applications/sample-app/tests/smoke/example.spec.ts \
        UI-applications/sample-app/config/UI_test_suites.xlsx
git diff --cached --check
git diff --cached
git commit -m "Add account settings smoke coverage"
```

Replace the example file paths and message with the actual change. Avoid `git add .` if the working tree contains reports, temporary files, or unrelated work.

### 5. Push and open the Pull Request

```bash
git push -u origin HEAD
```

Open a PR from the feature branch to `main`; explain the behavior changed, how it was validated, and whether suite matrix, URLs, test data, pipeline, or dependencies changed. Ask a peer to inspect the relevant app and framework changes. Resolve review feedback, then merge after approval. After merge, update another checkout with:

```bash
git switch main
git pull --ff-only origin main
```

Direct pushes to `main` are possible if repository permissions allow, but the branch/PR process gives a review and audit point and is the safer team process. Follow any branch protection rules configured on GitHub.

See [GIT_PR_PI_WORKFLOW.md](GIT_PR_PI_WORKFLOW.md) for the extended reviewer checklist.

## 9. Azure VM and Bastion connectivity

### Keep the three connections straight

1. **Azure Bastion → VM desktop:** interactive access for a person through the Azure portal/browser. Bastion connects to the VM's private IP; the VM does not need a public IP for this route.
2. **VM self-hosted agent → Azure DevOps:** outbound agent communication. The agent polls Azure DevOps and receives queued jobs; Azure DevOps does not need to initiate an inbound connection to your VM.
3. **VM test process → application and package hosts:** outbound DNS/HTTPS from the VM for repo checkout, npm packages, Playwright browser download, and test targets.

The currently referenced pool/agent are `Playwright-Azure-Windows-VM` and `VM1`. The VM has previously been used as a Windows self-hosted agent from `C:\azagent`; check the Azure DevOps pool's Agents page for current online/offline status rather than assuming its state.

### VM readiness checklist

- VM is running and reachable through Bastion with a Windows desktop account.
- Node.js 22.x, npm, and Git are available to the account/environment used by the agent.
- Dependencies install from the repository root with `npm ci` and the lockfile.
- Playwright Chromium is installed for the agent's Windows user with `npx playwright install chromium`.
- Azure Pipelines agent is registered to the intended organization and the `Playwright-Azure-Windows-VM` pool; the agent appears enabled and online.
- The pipeline is authorized to use the pool, and its demand matches the agent name `VM1`.
- The VM can resolve and establish outbound TCP 443 connections to Azure DevOps, sign-in, GitHub, npm/CDN, Playwright browser downloads, and the selected application host.

Microsoft documents Azure DevOps as an agent-initiated pull communication model and lists outbound 443 endpoints for Azure DevOps and agent downloads. Additional package and app domains depend on this repository and the application; they must be allowed too. Do not configure a general inbound internet rule to make the agent work.

### Test hostname reachability from Windows PowerShell

Run this on the VM. Use hostnames only (no `https://` and no URL path):

```powershell
$hosts = @(
  "dev.azure.com",
  "download.agent.dev.azure.com",
  "login.microsoftonline.com",
  "registry.npmjs.org",
  "cdn.sheetjs.com",
  "github.com",
  "playwright.dev",
  "YOUR_APPLICATION_HOST"
)

foreach ($hostName in $hosts) {
  Write-Host "`n--- $hostName ---"
  Resolve-DnsName $hostName -ErrorAction Continue
  Test-NetConnection $hostName -Port 443 |
    Select-Object ComputerName, RemoteAddress, RemotePort, TcpTestSucceeded
}
```

Replace `YOUR_APPLICATION_HOST` with just the hostname from the selected environment URL. `TcpTestSucceeded: True` checks that DNS resolved and TCP 443 connected; it does not prove the app's login flow or test-data route works. If a URL contains `/docs/intro`, pass only its host, such as `playwright.dev`, to `Resolve-DnsName`.

### Agent pool and registration

- In Azure DevOps, open **Organization settings → Agent pools → Playwright-Azure-Windows-VM → Agents**. Confirm `VM1` is enabled and online.
- If the agent must be reconfigured, stop/remove its current registration using the commands from the agent's own `C:\azagent` folder before configuring it again. Do not create duplicate registrations by repeatedly running `config.cmd` on an already-configured folder.
- Use the authentication method supported by Azure DevOps agent registration. If using a PAT, use only the minimum registration scope accepted by the current setup instructions, enter it interactively, and never include its value in this knowledge base, a chat, command history, or source control. Agent registration credentials and the GitHub checkout connection are distinct.
- Secure `C:\azagent` and the agent work directory; restrict who can edit agent files and pipeline YAML. Self-hosted agents execute repository code.

See the Microsoft Windows-agent, PAT-registration, and allowed-address documentation in [Official references](#12-related-documentation-and-official-references) for current UI and security requirements.

### Headed execution on a VM

The pipeline has a Boolean `headless` parameter that defaults to `true`. Uncheck it when queuing a run to request a headed browser. For the browser to be visible in the Bastion desktop, the agent must run in an interactive logged-in Windows session. A Windows service may execute in a non-interactive session, so the browser can run without appearing in the desktop. Microsoft describes interactive agent mode as an option for UI tests and notes that remote-desktop disconnect/locking can affect UI tests. Use a secure VM account and session; do not enable unattended auto-logon without reviewing its security implications.

## 10. Parallel VM execution

### Current framework behavior

The framework understands the matrix's Worker, Execution Order, and VM columns. To run a slot locally or on an agent, invoke the runner on that machine with the same application/suite/environment and that machine's `--vm-slot`. Each VM has its own checkout, Playwright process, browser sessions, report output, and workbook write-back.

Example commands (the workbook must have VM values for these enabled rows):

```powershell
# On VM1
npm test -- --application sample-app --suite Smoke --environment STG_AME --vm-slot VM1

# On VM2, in a separate checkout / separate pipeline job
npm test -- --application sample-app --suite Smoke --environment STG_AME --vm-slot VM2

# Restrict a VM run to selected Worker lanes when needed
npm test -- --application sample-app --suite Smoke --environment STG_AME --vm-slot VM1 --worker-channels 1,4
```

If VM1 owns Workers 1 and 2, the two Worker lanes can execute concurrently on VM1, while each lane's steps remain ordered. If VM2 owns Workers 3 and 4, those lanes execute in a separate job on VM2. Do not split one Worker lane across VMs because its ordered dependency chain is local to one Playwright invocation.

### Important current Azure YAML limit

The current `azure-pipelines.yml` is manually queued and currently:

- Uses pool `Playwright-Azure-Windows-VM`.
- Demands agent name `VM1`.
- Sets `VM_SLOT: VM1`.
- Offers suite, environment, and headless parameters.
- Publishes reports and the updated suite workbook as pipeline artifacts.

So the checked-in YAML currently schedules **one VM slot, VM1**. Although the shared runner supports `--vm-slot`, the YAML does not yet expose VM1/VM2/VM3/VM4 selection or start a multi-VM matrix of jobs. To scale it, create one pipeline job per VM slot (or queue a separate run per slot), pass that slot into `--vm-slot`, and add an agent demand that matches the intended VM agent. Do not send two simultaneous jobs to one agent; an Azure Pipelines agent runs one job at a time.

The number of VMs/online agents is not the only concurrency limit. Azure DevOps Services also limits active pipeline jobs using the organization's parallel-job entitlement; if only one self-hosted parallel job is available, four VM jobs will queue instead of running together. Check **Organization settings → Pipelines → Parallel jobs** and confirm the account's current grant. See Microsoft's [parallel jobs documentation](https://learn.microsoft.com/en-us/azure/devops/pipelines/licensing/concurrent-jobs?view=azure-devops) for current policy.

### Reports and workbook coordination across VMs

For a multi-VM run:

1. Each VM should check out the same code revision and use the same suite/environment selection.
2. Each VM should filter to its assigned `VM` slot.
3. Each pipeline job should publish its own report, traces, and workbook as uniquely named artifacts.
4. Review/download each slot's artifacts after completion.
5. Do not have VMs write simultaneously to the same network/OneDrive Excel workbook or commit their workbook updates independently to the same branch.

There is no current cross-VM summary merge or conflict-safe workbook reconciliation. The reports are per VM/job; producing one consolidated report and one reconciled matrix will require a later aggregation step that consumes the per-VM artifacts and merges by stable test identity.

## 11. Troubleshooting guide

| Symptom | Likely cause | What to check |
| --- | --- | --- |
| `TARGET_ENV is required` or unsupported environment | Environment missing/typo or not in the selected app manifest | Set `TARGET_ENV`/`--environment` to a key in `application.json` and allowed for that suite. Use the root `npm test` runner. |
| Environment URL opens blank or wrong site | URL absent/wrong for that environment key, or page navigated onward to a test-data URL | Inspect `UI-applications/<app-id>/config/application.json`, then inspect the test's `td_URL` / page-object `goto(...)` step. |
| `ERR_NAME_NOT_RESOLVED` | DNS cannot resolve the target host from the test machine | Check the URL hostname (not its path), `Resolve-DnsName`, VPN/private DNS, and VM DNS/network policy. |
| `TcpTestSucceeded: False` on 443 | Firewall, NSG, proxy, route, DNS, or remote endpoint issue | Check DNS result and outbound 443 policy; also verify the exact package/app host is allowed. |
| `npm ci` says no lockfile | Command is running outside repository root or lockfile is absent | `cd` to the cloned repository root; confirm `package-lock.json` is present; run `npm ci` there. |
| Agent job stays queued | Agent offline/disabled, pool not authorized, wrong demand, or no parallel-job slot | Check pool's Agents page, YAML pool/demand, pipeline permissions, and organization parallel-job capacity. |
| `Could not find a pool` | YAML pool name is still a placeholder or misspelled | Use exact pool name `Playwright-Azure-Windows-VM`; authorize it for the pipeline. |
| `Cannot configure the agent because it is already configured` | `config.cmd` is being rerun in a configured agent folder | Inspect the existing agent first; remove its registration properly before reconfiguring, or configure a fresh agent folder. |
| No tests assigned to VM slot | VM value blank/mismatched or no enabled rows assigned to that slot | Check exact VM cell values in the selected suite worksheet and `--vm-slot`; VM matching ignores case/outer spaces. |
| Headed browser runs but cannot be seen | Agent is running as a Windows service/non-interactive session or desktop is locked/disconnected | Use a secured interactive session for a visible UI run and the pipeline's headed parameter. |
| `npm ci` fails downloading SheetJS/npm package | VM cannot reach npm/CDN host, proxy/TLS interception, or lockfile issue | Test `registry.npmjs.org` and `cdn.sheetjs.com` on 443; inspect the first failing URL and TLS/proxy configuration. |
| Matrix was unexpectedly reset | Matrix generator rebuilt the workbook | Restore backup or reapply status, Worker, order, VM, and last-run data; generator output is a starting point. |

Useful local commands:

```powershell
npm test -- --help
npm run typecheck
npm run matrix:generate -- --application sample-app
git status --short
```

## 12. Related documentation and official references

Repository guides:

- [Framework architecture](FRAMEWORK_ARCHITECTURE.md)
- [Git, PR, and peer-inspection workflow](GIT_PR_PI_WORKFLOW.md)
- [Windows local setup](SETUP-WINDOWS.md)
- [Framework enhancement handoff](Action.md)

Microsoft references (UI names, supported authentication, network endpoints, and Azure DevOps entitlements can change):

- [Deploy an Azure Pipelines agent on Windows](https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/windows-agent)
- [Azure Pipelines agents: communication and interactive versus service mode](https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/agents)
- [Self-hosted agent authentication options](https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/agent-authentication-options?view=azure-devops)
- [Register an agent using a PAT](https://learn.microsoft.com/en-us/azure/devops/pipelines/agents/personal-access-token-agent-registration?view=azure-devops)
- [Azure DevOps allowed addresses and network connections](https://learn.microsoft.com/en-us/azure/devops/organizations/security/allow-list-ip-url?view=azure-devops)
- [Azure Bastion FAQ](https://learn.microsoft.com/en-us/azure/bastion/bastion-faq)
- [Configure and pay for Azure Pipelines parallel jobs](https://learn.microsoft.com/en-us/azure/devops/pipelines/licensing/concurrent-jobs?view=azure-devops)

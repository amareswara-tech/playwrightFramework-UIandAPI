# Framework Action and Enhancement Handoff

## Why this document exists

Use this file as the working context for the next enhancements to the Playwright framework. It describes the current boundaries, execution model, suite matrix contract, recent Worker/VM changes, implementation locations, known limits, and decisions that future work should settle before changing behavior.

Read this alongside [FRAMEWORK_ARCHITECTURE.md](FRAMEWORK_ARCHITECTURE.md). The architecture document describes the repository layout; this handoff focuses on execution behavior and the likely next improvements.

## Current goal and product shape

The repository is intended to host a reusable framework and between one and ten web applications. The current application is `sample-app`. Its tests, test data, environment URLs, suite matrix, fixtures, page objects, and application-specific actions live under `UI-applications/sample-app/`. Shared scheduling, configuration loading, Excel adapters, Playwright configuration, and reporting belong under `UI-framework/`.

The framework should continue to support arbitrary web applications without embedding application selectors, workflows, or test names in shared code. When adding a capability, first decide whether it is generic execution behavior or application behavior. Generic behavior belongs in `UI-framework/`; application-specific setup belongs in that application's folder.

CI/CD pipeline design is not implemented as part of the current work. VM allocation currently means selecting the test rows assigned to a machine when the runner is started there. The framework does not create, start, stop, or connect to machines.

## Current suite matrix contract

Each application owns its matrix at `UI-applications/<application-id>/config/UI_test_suites.xlsx`, unless its manifest points somewhere else. Current suite worksheets use this column order:

1. `Test Name`
2. `File Path`
3. `Execution Status`
4. `Worker`
5. `Execution Order`
6. `VM`
7. `Execution Mode`
8. `Last Run Result`
9. `Last Run Environment`

The first three columns identify the test and whether it is enabled. The next three define scheduling. The final three provide execution mode and last-run tracking.

### Worker and execution order

- `Worker` is a logical execution lane, currently an integer from 1 through 10.
- Enabled tests with the same Worker run in ascending `Execution Order`.
- A Worker lane is represented by a chain of Playwright projects. Each later project depends on the preceding project in that lane.
- Different Workers can run concurrently, subject to the configured Playwright worker count and available machine resources.
- Execution Order values must be positive integers and unique within each Worker for enabled rows.
- Legacy matrices with `Worker Designation` and no `Execution Order` remain supported. Those legacy rows use numeric-aware filename ordering. New matrices should use `Worker` and `Execution Order`.

### VM assignment

- `VM` is an optional, provider-neutral label. Examples include `VM1`, `Physical-1`, `Azure-VM1`, and `AWS-Runner2`.
- The framework treats the value as a label. It has no provider-specific connection or provisioning logic.
- For a local run, `--vm-slot` can be omitted and VM cells can remain blank. Worker assignment and Execution Order still control the run on that one machine.
- For a VM-filtered run, fill the VM cell for every enabled row in the selected suite. Every row for a given Worker must use the same VM label.
- The runner filters to the requested VM label. The `--worker-channels` filter can further restrict those tests; the filters intersect.
- Labels are compared without case sensitivity and with surrounding whitespace removed.

## Running the current implementation

Run locally without VM allocation:

```bash
npm test -- --application sample-app --suite Smoke --environment STG_AME
```

Run work assigned to one machine:

```bash
npm test -- --application sample-app --suite Smoke --environment STG_AME --vm-slot VM1
```

Run selected Worker lanes on that machine:

```bash
npm test -- --application sample-app --suite Smoke --environment STG_AME --vm-slot VM1 --worker-channels 1,3
```

The equivalent environment variables are `APPLICATION`, `SUITE`, `TARGET_ENV`, `VM_SLOT`, and `WORKER_CHANNELS`. Local values can be loaded from the root `execution.env` or `.env`; pipeline variables can provide them when pipeline support is added. Environment selection is checked against the selected application's `application.json`.

## Execution path through the code

1. `UI-framework/cli/run-playwright.js` loads local environment files, parses runner options, resolves the application, suite, and environment, and starts the Playwright CLI.
2. Root `playwright.config.ts` loads the chosen application's manifest and calls `UI-framework/playwright/create-playwright-config.ts`.
3. `UI-framework/adapters/excel/suite-projects.ts` reads the selected suite sheet, validates enabled rows and paths, applies optional VM and Worker filters, groups by Worker, orders each group, and builds the project dependency chains.
4. The Playwright config uses the number of selected Worker lanes to set parallel worker capacity. The effective machine capacity still depends on CPU, memory, browser processes, and application capacity.
5. `UI-framework/adapters/excel/global-setup.ts` builds a routing map from header names. It accepts both the new `Worker` header and the older `Worker Designation` header.
6. Application fixtures extend `UI-framework/core/fixtures/baseTest.ts`. App-owned setup and page objects remain in `UI-applications/<application-id>/`.
7. `UI-framework/reporters/html-worker-reporter.ts` generates the custom HTML summary and locates `Last Run Result` and `Last Run Environment` by header name before writing results back to the suite matrix.

The matrix generator at `UI-framework/cli/generate-suite-matrix.js` creates the new column names, assigns default Worker lanes, numbers execution order independently for each Worker, and leaves VM slots blank. **Regenerating the matrix replaces the existing matrix content, including manual VM assignments and last-run values.** Preserve a copy or reapply intentional assignments and data if regeneration is needed.

## Current boundaries and constraints

- Application manifests define test paths, test data, suite/environment combinations, and base URLs.
- Shared code should derive application paths from the selected manifest; avoid hardcoding `sample-app` in framework modules.
- Suite matrix file paths are repository-relative and must resolve inside the selected application's test directory.
- Worker values remain limited to 1–10. Changing this limit may affect validation, Playwright worker configuration, CLI parsing, documentation, and generated matrices; update these together.
- VM allocation is manual. The user decides which Worker belongs on which machine by editing the workbook and starts each machine with the matching `--vm-slot` value.
- Worker ordering applies within one selected suite execution. The matrix does not currently express dependencies between different suites or cross-VM barriers.
- `Execution Mode` is a separate test behavior used by the application helper. Do not assume it replaces the Worker/Execution Order project dependency chain.
- Existing tests and report results belong to the application. Shared framework changes should not insert sample application selectors, data, or test names into framework code.

## Distributed execution limits to address in future work

The current VM selector is a **manual partitioning mechanism**, not a complete distributed execution coordinator. Before calling multi-VM execution production-ready, decide and implement the following:

### 1. Run identity and input consistency

All machines in one distributed run need the same application revision, suite matrix assignments, environment, test data, browser version, and run identity. Future work should define how each runner proves it is using the same inputs, and should fail clearly when its run metadata does not match the coordinator's expected run.

### 2. Result and artifact aggregation

Each machine currently creates local Playwright artifacts and updates its own suite matrix file. There is no cross-machine report merger or central result collection. If machines write to a shared workbook concurrently, updates can overwrite each other. If each machine has its own workbook copy, results remain split across those copies.

Prefer a design where each machine writes isolated results and artifacts under a unique run ID and machine/VM label. A later aggregation step should combine the results, produce one suite summary, and update the authoritative workbook once. Define what happens when a machine fails before uploading its output.

### 3. Failure and dependency policy

Worker steps are connected with Playwright project dependencies. Define whether a failure in one step should prevent later steps in that Worker from running, and how retries or a rerun of a single step affect order. Keep different Workers independent unless the suite explicitly needs cross-Worker dependencies.

### 4. Work assignment validation

The current checks ensure a Worker is not split across VM labels and a VM-filtered run has assignments for all enabled rows. Future validation could also report a readable assignment plan before launch, identify unused VM labels, detect unassigned Workers, and estimate imbalance from historical durations.

### 5. Machine and application capacity

Two workers on one VM mean two independent browser sessions. Four VMs with two workers each mean up to eight sessions overall, distributed as two on each VM. The local load is two sessions per VM; the application may still receive eight concurrent sessions. Measure CPU, memory, browser startup, network, shared test data, and target application capacity on each host before increasing worker counts.

### 6. Host setup and portability

Cloud and physical hosts should be equivalent from the framework's point of view, but each host still needs a supported Node.js version, repository revision, dependencies, Playwright browser binaries, environment access, certificates, and any required secrets. Document a repeatable host preparation process separately from CI/CD orchestration.

## Suggested order for future enhancements

1. Add a read-only execution-plan output that lists selected VM, Worker lanes, execution order, and test files before starting browsers.
2. Add automated checks for matrix assignments, duplicate order values, unassigned enabled rows, empty VM partitions, and per-Worker VM consistency.
3. Define run IDs and per-machine result/artifact directories.
4. Implement result collection and one consolidated report without concurrent workbook writes.
5. Define failure, retry, cancellation, and partial-run behavior across Workers and machines.
6. Measure multi-VM runs with representative workloads; use those results to tune worker assignments and host sizing.
7. Add CI/CD scheduling only when requested. Keep the framework's manual local execution model available.

## Change checklist for the next enhancement

Before editing:

- Review this file and `FRAMEWORK_ARCHITECTURE.md`.
- Check `git status` and preserve existing uncommitted work, especially the suite matrix and its run history.
- Confirm whether the proposed behavior belongs in shared framework code or an application package.
- Write down how local runs should behave when the new option is omitted.
- Decide how the option composes with `--vm-slot`, `--worker-channels`, suite selection, environment selection, and Worker ordering.

When editing:

- Keep matrix reading, validation, project generation, runner argument parsing, configuration, global setup, reporting, and matrix generation consistent with one another.
- Find columns by header name in readers and reporters; avoid fixed column indexes when the matrix layout may change.
- Preserve the ability to run locally with no VM allocation.
- Treat machine labels as provider-neutral unless a separate provider integration is explicitly designed.
- Update this handoff and `FRAMEWORK_ARCHITECTURE.md` when execution semantics or column definitions change.

Before marking work complete:

- Run `npm run typecheck` and appropriate static checks.
- Use a disposable or clearly isolated workbook when testing matrix mutations; do not regenerate the user's matrix casually because that resets assignments and recorded results.
- Execute at least one local case without VM allocation and one VM-filtered case when the enhancement changes scheduling behavior.
- Confirm that report write-back still targets the correct last-run columns.
- Record which suite runs were actually executed and their outcomes. A typecheck alone does not prove browser execution behavior.

## Current working-tree note

This handoff describes the implementation as it currently exists in the repository. The latest Worker/Execution Order/VM changes were typechecked, and runner/matrix-generator JavaScript syntax was checked. The Playwright suite was not rerun after those scheduling changes. The related changes are currently uncommitted; inspect `git status` before starting the next enhancement.

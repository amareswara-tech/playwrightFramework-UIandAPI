# Technical Specification: Data-Driven Playwright POM Architecture

This document establishes the comprehensive technical specification for the automated testing architecture outlined in the system diagram. It serves as a blueprint for implementation, enforcing strict separation of concerns between configuration, test data, execution logic, browser abstraction, and reporting layers.

---

## 1. System Configuration Layer (`playwright.config.js`)
The root configuration layer controls the execution engine, global environment variables, and execution topologies. 

* **Runtime Parameters:** Enforces test timeouts (default 30,000ms), global assertions timeouts (5,000ms), and automatic execution retries (e.g., 2 on CI, 0 on local development).
* **Parallelization Controls:** Controls the maximum worker threads (`workers: process.env.CI ? 2 : undefined`). While separate spec files execute concurrently across workers, individual test loops containing the Excel-driven factory pattern execute serially per worker to prevent shared state conflicts.
* **Fixtures & Context:** Configures global context settings such as `baseURL`, browser viewport options, and permissions settings.

---

## 2. Data Ingestion Layer
The data layer isolates functional parameters from programmatic execution using a dynamic file translation pipeline.

### 2.1 External Test Data Store (`*.xlsx`)
* **Format Requirements:** Standard Spreadsheet Open XML file format (`.xlsx`) matching the schema expectations of the target engine.
* **Structural Design:** 
  * Row 1 strictly serves as an un-spaced header index containing target object property names (e.g., `username`, `password`, `expectedError`).
  * Sub-sequential rows capture discrete testing profiles or dataset records.

### 2.2 Excel Utility Parser (`excelReader.js`)
* **Underlying Engine:** Powered by the lightweight `xlsx` (SheetJS) processing library.
* **Transformation Logic:** Implements synchronous file stream reading using absolute paths handled via the Node.js `path` module.
* **Output Format:** Executes `XLSX.utils.sheet_to_json()` to convert rows into an array of immutable JavaScript object maps, ensuring a safe memory structure for the test factory.

---

## 3. Test Execution Layer (`*.spec.js`)
The execution layer implements a dynamic **Test Factory** pattern, consuming data dynamically to map assertions against browser contexts.

* **Dynamic Iteration Loop:** Utilizes standard `for...of` iteration arrays. Instead of defining static tests, the script loops through the JSON objects arrays injected by the data parser.
* **Test Isolation:** For every single record entry evaluated in the loop, Playwright creates a brand new browser context (`page` fixture), isolating cookies, cache, and state parameters.
* **Declarative Assertion Strategy:** Tests remain strictly focused on expectations and validations using Playwright's `expect` matchers. Business actions are delegated directly to the Page Objects.

---

## 4. Page Object Model (POM) Layer
The POM layer isolates fragile UI mapping details and page actions from test assertion workflows.

### 4.1 Base Page Class (`BasePage.js`)
* **Purpose:** Acts as the base wrapper interface encapsulating common low-level automation functions.
* **Functionality:** Provides unified access strategies for custom logging, shared element explicit waits, common cookie configurations, and custom wrapper actions around standard locators.

### 4.2 Target Page Classes (`*Page.js`)
* **Inheritance:** Inherits functional paradigms directly from `BasePage`.
* **Locator Definition:** Instantiates all target elements securely inside the class constructor utilizing semantic user-facing locators (e.g., `page.getByRole`, `page.getLabel`) rather than brittle CSS pathing.
* **Action Encapsulation:** Exposes semantic methods (e.g., `login(user, pass)`) hiding underlying actions (`fill()`, `click()`) from the test spec files.

---

## 5. Core Engine & Multi-Browser Orchestration
The abstraction engine bridges target commands directly to native platform instances via individual worker pools.

* **Target Runtimes:** Executes cross-browser verification simultaneously across standard production browsers: Chromium, WebKit (Safari), and Firefox.
* **Communication Protocol:** Commands are channeled using the native Chrome DevTools Protocol (CDP) for Chromium-based runners and optimized internal automation protocols for WebKit and Firefox, ensuring fast execution without requiring external drivers.

---

## 6. Output & Reporting Layer
Captures complete deterministic diagnostics during framework executions to simplify triage of automated failures.

* **HTML Reports (`UI-artifacts/<app-id>/playwright-report/<ExecutionSuite>_<Environment>_UI_<DDMMYYYY_HHMMSS>/`):** Generates the custom summary at `index.html` and the standard Playwright report under `playwright-html/` for each UI run.
* **Visual Traces (`trace.zip`):** Configured via configuration options to run conditionally (`trace: 'retain-on-failure'`). This package bundles a recording containing exact timelines, DOM snapshots, network waterfall actions, and console history states during script executions.

# Architecture Specification: Data-Driven & Excel-Orchestrated Playwright Framework

## 1. Executive Summary

This testing platform is a specialized **Data-Driven, Excel-Orchestrated Page Object Model (POM) Test Automation Framework** built on **Playwright** and **TypeScript**. 

Unlike conventional Playwright setups that rely purely on static filesystem glob patterns or CLI tags, this framework incorporates an **external spreadsheet control plane (`playwright_test_suites.xlsx`)** to dynamically orchestrate test selection, worker thread partitioning, execution sequencing, and bi-directional run result telemetry.

```
+-----------------------------------------------------------------------------------------+
|                                    CONTROL PLANE                                        |
|                     [playwright_test_suites.xlsx] (Execution Matrix)                    |
+-----------------------------------------------------------------------------------------+
           |                                                                     ^
   Dynamic Compilation                                                    Write-Back Status
     & Worker Routing                                                     & HTML Reporting
           v                                                                     |
+-----------------------------------------------------------------------------------------+
|                                  PLAYWRIGHT ENGINE                                      |
|   Configuration -> Global Setup -> Fixtures -> POM -> Browsers -> Custom HTML Reporter   |
+-----------------------------------------------------------------------------------------+
           ^
    Data Ingestion
           |
+-----------------------------------------------------------------------------------------+
|                                      DATA PLANE                                         |
|                       [testData/sampleTestData.xlsx] (Feature Data)                     |
+-----------------------------------------------------------------------------------------+
```

---

## 2. Multi-Tier System Architecture

The framework is structured into seven distinct architectural layers, ensuring high cohesion and strict separation of concerns.

```mermaid
flowchart TD
    subgraph Layer1["1. Matrix & Orchestration Control Plane"]
        ExcelMatrix["playwright_test_suites.xlsx\n(Smoke, Regression, BAT, General)"]
        GenScript["generate-excel.js / generate-csv.js\n(Deep Folder AST/Regex Scanner)"]
        GenScript -->|Populates/Syncs| ExcelMatrix
    end

    subgraph Layer2["2. Dynamic Config & Core Orchestrator"]
        PWConfig["playwright.config.ts\n(generateDynamicProjects)"]
        GlobalSetup["framework/infra/global-setup.ts\n(Builds PLAYWRIGHT_ROUTING_MATRIX)"]
        ExcelMatrix -->|Evaluated at Startup| PWConfig
        ExcelMatrix -->|Parsed at Global Setup| GlobalSetup
    end

    subgraph Layer3["3. Test Data Ingestion Layer"]
        TestData["testData/sampleTestData.xlsx\n(Feature 1..5 Datasets)"]
        ExcelReader["framework/utils/readExcel.ts\n(SheetJS cellDates Parser)"]
        TestData -->|Parsed to Lookup JSON| ExcelReader
    end

    subgraph Layer4["4. Fixtures & Dependency Injection"]
        BaseTest["framework/fixtures/baseTest.ts\n(loginPage Fixture)"]
        ReadTestData["framework/fixtures/readTestdata.ts\n(configData Fixture & Page Override)"]
        BaseTest -->|Extended by| ReadTestData
        ExcelReader -->|Provides SheetConfigLookup| ReadTestData
        GlobalSetup -->|ENV Matrix| ReadTestData
    end

    subgraph Layer5["5. Page Object Model Layer (POM)"]
        LoginPage["framework/pages/loginPage.ts\n(Semantic getByRole Locators)"]
        BaseTest -->|Instantiates| LoginPage
    end

    subgraph Layer6["6. Test Execution & Spec Layer"]
        SpecFiles["framework/tests/sampleTests/*.spec.ts\n(homepageValidation1..5)"]
        ReadTestData -->|Injects loginPage, configData, page| SpecFiles
        LoginPage -->|UI Action Methods| SpecFiles
    end

    subgraph Layer7["7. Core Browser Engine & Reporting"]
        PWEngine["Playwright Engine\n(Chromium / CDP, Firefox, WebKit)"]
        HTMLReporter["framework/infra/html-worker-reporter.ts\n(Custom HTML Reporter)"]
        HTMLFiles["playwright-report/worker-summary_*.html\n(Auto-pruned to 30 files)"]
        
        SpecFiles -->|Commands| PWEngine
        PWEngine -->|Execution Results| HTMLReporter
        HTMLReporter -->|Generates HTML| HTMLFiles
        HTMLReporter -->|Writes Back 'Last Run Result'| ExcelMatrix
    end

    PWConfig -->|Dynamic Projects & Worker Limit| PWEngine
```

---

## 3. Core Architectural Subsystems

### 3.1. Excel-Driven Orchestration & Sequential Dependency Chaining

A key technical innovation in [`playwright.config.ts`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/playwright.config.ts) is the dynamic compilation of Playwright Projects with explicit dependencies.

1. **Target Suite Resolution**: Evaluates `process.env.SUITE` (defaults to `'Smoke'`) and reads the matching worksheet from [`playwright_test_suites.xlsx`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/playwright_test_suites.xlsx).
2. **Filtering Active Tests**: Filters rows where `Execution Status === 'yes'` and extracts `Worker Designation` and `File Path`.
3. **Worker Channel Grouping**: Organizes specs into worker bins (e.g., Worker 1, Worker 2, Worker 3).
4. **Deterministic Sorting**: Orders files within each channel to ensure chronological sequence.
5. **Project Dependency Graph Generation**: For each worker channel, generates chained steps:
   - `Worker_N_Step_1`
   - `Worker_N_Step_2` (depends on `Worker_N_Step_1`)
   - `Worker_N_Step_3` (depends on `Worker_N_Step_2`)
6. **Dynamic Thread Ceiling Cap**:
   - Calculates unique worker channels: `uniqueWorkerChannelsCount = new Set(...).size`.
   - Resolves workers: `workers = Math.min(uniqueWorkerChannelsCount, 10)`.
   - Limits concurrent browser lanes strictly to the active channel count up to a maximum safety ceiling of 10.

```mermaid
flowchart TD
    subgraph ExcelRows["Excel Matrix Rows (Smoke Suite)"]
        R1["Test 1 | Worker 1 | homepageValidation.spec.ts"]
        R2["Test 4 | Worker 1 | homepageValidation4.spec.ts"]
        R3["Test 2 | Worker 2 | homepageValidation2.spec.ts"]
        R4["Test 3 | Worker 2 | homepageValidation3.spec.ts"]
        R5["Test 5 | Worker 3 | homepageValidation5.spec.ts"]
    end

    subgraph DynamicProjects["Dynamic Project Compilation (playwright.config.ts)"]
        direction TB
        subgraph Channel1["Worker Channel 1 (Parallel Thread 1)"]
            W1S1["Worker_1_Step_1\n(homepageValidation.spec.ts)"]
            W1S2["Worker_1_Step_2\n(homepageValidation4.spec.ts)"]
            W1S1 -->|dependencies: ['Worker_1_Step_1']| W1S2
        end

        subgraph Channel2["Worker Channel 2 (Parallel Thread 2)"]
            W2S1["Worker_2_Step_1\n(homepageValidation2.spec.ts)"]
            W2S2["Worker_2_Step_2\n(homepageValidation3.spec.ts)"]
            W2S1 -->|dependencies: ['Worker_2_Step_1']| W2S2
        end

        subgraph Channel3["Worker Channel 3 (Parallel Thread 3)"]
            W3S1["Worker_3_Step_1\n(homepageValidation5.spec.ts)"]
        end
    end

    ExcelRows --> DynamicProjects

    subgraph ExecutionLanes["Parallel Worker Execution"]
        Channel1 -.->|Runs Concurrent Lane 1| Exec1["Browser Worker 1"]
        Channel2 -.->|Runs Concurrent Lane 2| Exec2["Browser Worker 2"]
        Channel3 -.->|Runs Concurrent Lane 3| Exec3["Browser Worker 3"]
    end
```

> [!IMPORTANT]
> **Why this matters**: Playwright by default parallelizes at the file level without cross-file dependencies. By generating dynamic projects with `dependencies: ['Worker_N_Step_M-1']`, this architecture achieves **parallel worker pipelines** where tests within each pipeline execute in strict serial sequence.

---

### 3.2. Data Ingestion & Type-Preserving Parser

The test data plane is managed separately from the orchestration matrix in [`testData/sampleTestData.xlsx`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/testData/sampleTestData.xlsx).

```mermaid
flowchart LR
    ExcelFile["testData/sampleTestData.xlsx\n(Feature 1..5)"] -->|cellDates: true| ReadExcel["convertExcelToLookupJson()\n(framework/utils/readExcel.ts)"]
    ReadExcel --> DataStructure["SheetConfigLookup Object\nRecord<Sheet, Record<Variable, ConfigValue>>"]
    
    DataStructure --> SpecDirect["Direct Property Access:\nconfigData['Feature 1']?.['Name']"]
    DataStructure --> SpecGetter["Functional Getter:\ngetTestData(configData, 'Feature 1', 'ID')"]
```

#### Key Implementation Details:
* **Native Date Handling**: `readFile(filePath, { cellDates: true })` ensures Excel serial date codes (e.g., `46250`) are parsed into native JavaScript `Date` instances.
* **Flexible Key-Value Transformation**: The utility reads two-column worksheets (`Variable` vs `Value`) and maps them into an in-memory dictionary.
* **Type Safety**: Defined in [`framework/utils/readExcel.ts`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/framework/utils/readExcel.ts):
  ```typescript
  export type ConfigValue = string | number | boolean | Date | null;
  export type SheetConfig = Record<string, ConfigValue>;
  export type SheetConfigLookup = Record<string, SheetConfig>;
  ```

---

### 3.3. Fixture Inheritance & Runtime Routing Interceptor

The framework leverages Playwright's **hierarchical fixture system** (`base.extend`) to avoid test boilerplate and inject dependencies:

```mermaid
classDiagram
    class BasePlaywrightTest {
        <<Playwright Core>>
        +page: Page
        +context: BrowserContext
        +browser: Browser
    }

    class BaseTestFixture {
        <<framework/fixtures/baseTest.ts>>
        +loginPage: LoginPage
    }

    class ReadTestDataFixture {
        <<framework/fixtures/readTestdata.ts>>
        +configData: SheetConfigLookup
        +page: Page (Overridden with Excel matrix gatekeeper)
        +checkExcelExecutionMode(testTitle)
    }

    BasePlaywrightTest <|-- BaseTestFixture : extends
    BaseTestFixture <|-- ReadTestDataFixture : extends
```

#### The Routing Interceptor in `readTestdata.ts`:
When a test requests the `page` fixture, the framework intercepts execution:
```typescript
page: async ({ page }, use, testInfo) => {
  const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
  if (matrixRaw) {
    const routingRegistry = JSON.parse(matrixRaw);
    const matched = routingRegistry[testInfo.title];
    if (matched && matched.status !== 'yes') {
      test.skip(true, '❌ Test disabled in Excel matrix.');
    }
  }
  await use(page);
}
```
This acts as a second-tier safety gatekeeper in addition to the dynamic project generation.

---

### 3.4. Page Object Model (POM) Design

The POM layer encapsulates UI interaction logic using semantic, role-based locators in [`framework/pages/loginPage.ts`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/framework/pages/loginPage.ts):

* **Constructor Locator Binding**:
  ```typescript
  this.usernameInput = page.getByRole('textbox', { name: 'Username' });
  this.passwordInput = page.getByRole('textbox', { name: 'Password' });
  this.loginButton = page.getByRole('button', { name: 'Log in' });
  ```
* **Resilient Selectors**: Favors accessible roles (`getByRole`) over brittle CSS or XPath selectors.
* **Encapsulated User Actions**: Exposes intention-revealing methods (`navigateTo(url)`, `login(username, password)`) to keep test specs declarative and minimal.

---

### 3.5. Reporting, Cleanup & Bi-Directional Spreadsheet Feedback

The custom reporter [`HtmlWorkerReporter`](file:///Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework_antigravity/framework/infra/html-worker-reporter.ts) provides a complete closed-loop feedback mechanism:

```mermaid
sequenceDiagram
    autonumber
    participant Engine as Playwright Engine
    participant Reporter as HtmlWorkerReporter
    participant Disk as playwright-report/ Folder
    participant Excel as playwright_test_suites.xlsx

    Engine->>Reporter: onTestEnd(test, result)
    Note over Reporter: Groups tests by "Excel Worker X"<br/>Captures status, duration, error log

    Engine->>Reporter: onEnd()
    
    rect rgb(240, 248, 255)
        Note over Reporter,Disk: Step A: Generate HTML Report
        Reporter->>Disk: writeFileSync(worker-summary_YYYY-MM-DD_HH-mm-ss.html)
    end

    rect rgb(255, 250, 240)
        Note over Reporter,Disk: Step B: Retention Management
        Reporter->>Disk: readdirSync(playwright-report/)
        Note over Reporter: Sorts by mtime; deletes files exceeding 30-report limit
        Reporter->>Disk: unlinkSync(oldFile.path)
    end

    rect rgb(240, 255, 240)
        Note over Reporter,Excel: Step C: Bi-Directional Feedback
        Reporter->>Excel: readFile(playwright_test_suites.xlsx)
        Note over Reporter: Matches test titles to Excel rows.<br/>Updates Column 6 ("Last Run Result")
        Note over Reporter: Applies Green (PASSED) / Red (FAILED) cell styling
        Reporter->>Excel: writeFile(playwright_test_suites.xlsx)
    end
```

---

## 4. End-to-End Test Execution Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as QA Engineer / CI
    participant Config as playwright.config.ts
    participant ExcelMatrix as playwright_test_suites.xlsx
    participant GlobalSetup as global-setup.ts
    participant Worker as Playwright Worker Lane
    participant Fixture as Fixtures (readTestdata.ts)
    participant DataFile as sampleTestData.xlsx
    participant POM as LoginPage (POM)
    participant Browser as Browser Instance
    participant Reporter as HtmlWorkerReporter

    User->>Config: npx playwright test (SUITE=Smoke)
    Config->>ExcelMatrix: Read active rows & Worker Designations
    Config->>Config: Generate Worker_X_Step_Y projects & compute worker limit
    
    Config->>GlobalSetup: Execute globalSetup()
    GlobalSetup->>ExcelMatrix: Scan sheets (Smoke, Regression, BAT, General)
    GlobalSetup->>GlobalSetup: Set process.env.PLAYWRIGHT_ROUTING_MATRIX

    Config->>Worker: Spawn parallel worker lanes (up to 10)
    
    loop Per Worker Step
        Worker->>Fixture: Resolve fixtures (configData, loginPage, page)
        Fixture->>DataFile: convertExcelToLookupJson(sampleTestData.xlsx)
        Fixture->>Fixture: Check matrix status; skip if not 'yes'
        Fixture->>POM: Instantiate new LoginPage(page)
        
        Worker->>POM: loginPage.navigateTo(td_URL)
        POM->>Browser: page.goto(url)
        Worker->>Browser: Execute assertions & interactions
        
        Worker->>Reporter: onTestEnd(test, result)
    end

    Worker->>Reporter: onEnd()
    Reporter->>Reporter: Create timestamped HTML summary
    Reporter->>Reporter: Prune old HTML reports (> 30)
    Reporter->>ExcelMatrix: Write back PASSED/FAILED to 'Last Run Result'
    Reporter-->>User: Console summary & execution output
```

---

## 5. Directory & File Structure Map

```
playwrightFramwework_antigravity/
├── playwright.config.ts                  # Central orchestrator: Excel parser, dynamic project & worker limit builder
├── playwright_test_suites.xlsx           # External control plane: Test suites matrix (Smoke, Regression, BAT, General)
├── package.json                          # Dependencies (@playwright/test, exceljs, xlsx, typescript)
├── tsconfig.json                         # TypeScript compiler configuration
│
├── testData/
│   └── sampleTestData.xlsx               # Test Data Plane: Key-value configuration sheets (Feature 1..5)
│
├── framework/
│   ├── infra/
│   │   ├── global-setup.ts               # Pre-flight hook: builds PLAYWRIGHT_ROUTING_MATRIX env variable
│   │   └── html-worker-reporter.ts       # Custom reporter: worker HTML summary, 30-run rotation, Excel write-back
│   │
│   ├── fixtures/
│   │   ├── baseTest.ts                   # Level 1 fixture: injects loginPage POM
│   │   └── readTestdata.ts               # Level 2 fixture: injects configData, overrides page, checks serial mode
│   │
│   ├── pages/
│   │   └── loginPage.ts                  # POM implementation: semantic locators & user action methods
│   │
│   ├── utils/
│   │   ├── readExcel.ts                  # Production Excel parser: handles dates, typing, safe accessors
│   │   ├── readExcel._Dummmy.ts          # Auxiliary/legacy parser reference
│   │   └── readExcel_Dummy2.ts           # Auxiliary typed parser reference
│   │
│   ├── tests/
│   │   ├── smoke/
│   │   │   └── smokeSuite.ts             # Direct utility verification script
│   │   ├── sampleTests/
│   │   │   ├── homepageValidation.spec.ts  # Spec 1 (Worker 1, Step 1)
│   │   │   ├── homepageValidation2.spec.ts # Spec 2 (Worker 2, Step 1)
│   │   │   ├── homepageValidation3.spec.ts # Spec 3 (Worker 2, Step 2)
│   │   │   ├── homepageValidation4.spec.ts # Spec 4 (Worker 1, Step 2)
│   │   │   └── homepageValidation5.spec.ts # Spec 5 (Worker 3, Step 1)
│   │   ├── BAT/                          # Target directory for BAT suites
│   │   └── regression/                   # Target directory for Regression suites
│   │
│   ├── generate-excel.js                 # AST/Regex test scanner: compiles test specs into Excel matrix
│   └── generate-csv.js                   # Auxiliary CSV test matrix exporter
│
├── framework Assets/
│   ├── technical-specifications.md       # Original specification documentation
│   ├── SETUP-MAC.md                      # macOS environment initialization instructions
│   ├── SETUP-WINDOWS.md                  # Windows environment initialization instructions
│   ├── Playwright Framework Arch Diagram.docx # Original architecture document
│   └── FRAMEWORK_ARCHITECTURE.md         # Comprehensive architecture document with diagrams
│
└── playwright-report/                    # Timestamped HTML reports: worker-summary_YYYY-MM-DD_HH-mm-ss.html
```

---

## 6. Key Design Strengths & Architectural Benefits

| Architectural Feature | Implementation Mechanism | Benefit |
| :--- | :--- | :--- |
| **No-Code Execution Management** | `playwright_test_suites.xlsx` | Non-technical stakeholders or QA leads can toggle tests (`Yes`/`No`), reassign workers, and trigger suites without touching code. |
| **Deterministic Dependency Pipelining** | `dependencies: ['Worker_N_Step_M-1']` | Solves Playwright's parallel race conditions by enforcing ordered execution chains within each worker channel. |
| **Adaptive Worker Scaling** | `Math.min(uniqueWorkerChannels, 10)` | Automatically matches resource allocation to the active channel count, preventing CPU thread thrashing while capping at 10. |
| **Type-Safe Data Injection** | `convertExcelToLookupJson` + Fixtures | Automatic conversion of numbers, booleans, and dates with clean injection into test specs (`configData['Feature 1']`). |
| **Bi-Directional Telemetry** | `HtmlWorkerReporter` -> Excel write-back | Test results are persisted back into the source spreadsheet with color styling, providing an instant audit trail. |
| **Self-Cleaning Artifact Engine** | HTML report file-rotation logic | Retains only the last 30 reports, preventing disk space bloat on CI/CD agents and local developer drives. |
| **Accessible POM Design** | Playwright `getByRole` selectors | Decouples tests from CSS/DOM volatility, improving resilience against UI layout changes. |

---

## 7. Execution Runbook & Usage Examples

### 7.1. Running by Suite
```bash
# Execute Smoke Suite (Default)
npx playwright test

# Execute Regression Suite
SUITE=Regression npx playwright test

# Execute Build Acceptance Test (BAT) Suite
SUITE=BAT npx playwright test
```

### 7.2. Synchronizing the Excel Matrix from Code
When new spec files are added to `framework/tests/sampleTests`:
```bash
node framework/generate-excel.js
```
This script scans all `.ts` files, extracts test titles, categorizes them by tag (`@smoke`, `@bat`, `@regression`), and writes them into `playwright_test_suites.xlsx`.

### 7.3. Viewing Reports
* Open the latest generated report in `playwright-report/worker-summary_<timestamp>.html`.
* Inspect `playwright_test_suites.xlsx` to review the `Last Run Result` column for each executed test.

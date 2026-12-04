# API Framework Diagram

```mermaid
flowchart TD
    CLI[API CLI\napi-framework/cli] --> CFG[API app config and target resolver]
    CFG --> MATRIX[API suite matrix JSON]
    MATRIX --> PROJECTS[Worker and execution-order projects]
    PROJECTS --> PW[API Playwright config]
    PW --> FIX[API fixtures\nPlaywright APIRequestContext]
    FIX --> CLIENT[Generic API client]
    CLIENT --> HOST[Configured API base URL]
    FIX --> DATA[JSON case datasets\nmultiple independent combinations]
    DATA --> SCHEMA[Optional JSON Schema validation]
    FIX --> FLOW[Per-test workflow state\nand reverse-order cleanup]
    FIX --> CONTRACT[Optional OpenAPI contract\nstatus and response schema checks]
    CONTRACT --> SPECFILE[Application-pinned OpenAPI document]
    FIX --> SOAP[SOAP 1.1 adapter\nWSDL actions, XML envelopes, faults]
    SOAP --> WSDL[Application-pinned WSDL]
    SOAP --> HOST
    SPEC[App-owned API specs] --> FIX
    SPEC --> CONTRACT
    SPEC --> FLOW
    SPEC --> ASSERT[API assertions and sanitized diagnostics]
    ASSERT --> REPORT[API HTML report and artifacts]
    APP[api-applications/<id>\nclients, schemas, data, tests] --> SPEC
    UI[UI framework\nUI-framework/ + UI-applications/] -. separate runner, config, data, artifacts .- API[API framework\napi-framework/ + api-applications/]
```

## Ownership

- `api-framework/` owns transport, API fixtures, generic assertions, API suite scheduling, and the API runner.
- `api-applications/<id>/` owns endpoint clients, API schemas, environment URLs, suite cases, JSON datasets, and API specs.
- `UI-framework/` and `UI-applications/` remain the independent UI framework and UI applications.
- API reports are isolated under `api-artifacts/`.

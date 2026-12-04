# API Framework

This is the API-only Playwright framework. It has an independent runner, application registry, Excel suite matrix, fixtures, JSON case datasets, and artifact directory. It does not load the UI framework configuration or UI application's Excel workbook.

- [API framework guide](docs/API_FRAMEWORK_GUIDE.md)
- [API framework diagram](docs/API_FRAMEWORK_DIAGRAM.md)
- Example multi-combination dataset: `../api-applications/qaautomation-api/data/users-search-cases.json`

To add API coverage, create a spec under `api-applications/<id>/tests/`, register it in that application's `config/api_test_Suites.xlsx`, and set `Execution Status` to `Yes`. Use `test` / `expect` from `api-framework/fixtures/api-test.ts`. For the QA Automation Labs target, use its app-owned client fixtures in `api-applications/qaautomation-api/fixtures/api-fixtures.ts`.

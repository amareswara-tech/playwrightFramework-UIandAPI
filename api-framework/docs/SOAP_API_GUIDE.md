# SOAP API Guide

The API framework supports SOAP 1.1 through `api-framework/soap/soap-client.ts`. SOAP uses the shared API transport and reporting while keeping its own WSDL, test data, adapter fixture, and suite worksheet.

## Current SOAP application

The QA Automation Labs application pins the sandbox WSDL at `api-applications/qaautomation-api/contracts/soap.wsdl`. The WSDL declares 15 operations for users, products, and orders. It drives the operation names, SOAPAction values, and request/response message elements used by `SoapClient`.

The application manifest configures `QAS_AME` as `https://demo.totalshiftleft.ai` for SOAP and maps `Soap_Regression` to the regional environment list. The SOAP endpoint path is `/soap`. Each `SoapClient` instance remembers the `x-session-id` response header and sends it with later calls made in the same test, preserving the sandbox's session-scoped data.

SOAP report folders use `<ExecutionSuite>_<Environment>_SOAP_API_<DDMMYYYY_HHMMSS>`, for example `Regression_QAS_AME_SOAP_API_04122026_190614`.

## Run and select tests

Run the suite with `npm run test:soap-regression --prefix api-framework -- --application qaautomation-api --environment QAS_AME`, or use the standard API CLI options. The `Soap_Regression` worksheet contains separate Users, Products, and Orders rows. Set a row's `Execution Status` to `No` to skip that group. Individual combinations in `data/soap-regression-cases.json` also have an `enabled` field.

Each enabled case runs a multi-call lifecycle: create, read, update, list, delete, then read the deleted ID and validate the SOAP Fault. Expected HTTP statuses and expected fault text live in the JSON data. This keeps dynamic IDs in the test workflow while keeping expected behavior editable in data.

Local credentials can be stored in the ignored root `.env` file or `execution.env` using `SOAP_API_LOGIN_ID` and `SOAP_API_PASSWORD`; CI should provide them as secret variables. The current sandbox SOAP service does not require login credentials, so the SOAP client does not send these values. Add authentication according to the target service's specified scheme (for example, HTTP Basic or WS-Security) when connecting to an authenticated SOAP service.

## Add a SOAP service

1. Store the WSDL and any imported XSD files under that API application's `contracts/` directory.
2. Configure `contracts.soapWsdl`, an environment base URL, and a suite-to-environment mapping in `config/application.json`.
3. Extend the app's fixture with `new SoapClient(api, application.soapWsdlPath)`.
4. Use `soap.call(operation, fields)` to send a WSDL-declared operation. The client escapes XML field values, sets SOAP 1.1 headers, checks the response envelope/body, parses operation responses, and returns SOAP Fault details without treating HTTP error statuses as transport exceptions.
5. Store enabled data combinations and expected statuses in JSON. Add suite rows using the existing API suite workbook conventions.

SOAP Faults are protocol responses and can use HTTP error statuses. Assert both the expected HTTP status and the fault content for negative cases. The current adapter validates the WSDL operation and the response envelope/operation element; it does not yet perform full XSD validation of every payload.

# API contract reference

`openapi.json` is the pinned snapshot of the QA Automation Labs OpenAPI document published at <https://api.qaautomationlabs.com/v1/openapi.json>. Refresh this file deliberately when the service contract changes; tests do not fetch the contract during execution. Many request and response schemas are generic objects, so body validation only applies where the published contract defines a response schema.

The OpenAPI server entry names `https://api.qaautomationlabs.com/v1`, while the starter `QAS_AME` environment uses `https://testing.qaautomationlabs.com/api/v1`. The framework uses the configured environment for network requests; contract validation reads only the OpenAPI paths and response declarations, not the document's server URL.

The SOAP service contract is pinned separately in `soap.wsdl`. It declares a SOAP 1.1 document/literal binding at `https://demo.totalshiftleft.ai/soap`, the action names, and request/response element names. Its data is session-scoped; SOAP requests reuse the `x-session-id` returned by the service within each test.

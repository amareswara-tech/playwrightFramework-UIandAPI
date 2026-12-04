import { test as apiTest, expect } from '../../../api-framework/fixtures/api-test.js';
import { AuthenticationApi } from '../api/authentication-api.js';
import { FilesApi } from '../api/files-api.js';
import { createResourcesApi } from '../api/resources.js';
import { SimulationApi } from '../api/simulation-api.js';
import { UtilityApi } from '../api/utility-api.js';
import { loadApiApplicationConfig } from '../../../api-framework/config/load-api-application.js';
import { SoapClient } from '../../../api-framework/soap/soap-client.js';

const application = loadApiApplicationConfig({ applicationId: process.env.API_APPLICATION ?? 'qaautomation-api' });

export interface ApiApplicationClients {
  resources: ReturnType<typeof createResourcesApi>;
  authentication: AuthenticationApi;
  files: FilesApi;
  simulation: SimulationApi;
  utility: UtilityApi;
  soap: SoapClient;
}

export const test = apiTest.extend<ApiApplicationClients>({
  resources: async ({ api }, use) => use(createResourcesApi(api)),
  authentication: async ({ api }, use) => use(new AuthenticationApi(api)),
  files: async ({ api }, use) => use(new FilesApi(api)),
  simulation: async ({ api }, use) => use(new SimulationApi(api)),
  utility: async ({ api }, use) => use(new UtilityApi(api)),
  soap: async ({ api }, use) => {
    if (!application.soapWsdlPath) throw new Error('This API application does not configure contracts.soapWsdl.');
    await use(new SoapClient(api, application.soapWsdlPath));
  },
});

export { expect };

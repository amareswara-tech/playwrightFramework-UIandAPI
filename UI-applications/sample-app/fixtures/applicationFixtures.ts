import { test as baseTest } from '../../../UI-framework/core/fixtures/baseTest.js';
import { convertExcelToLookupJson } from '../../../UI-framework/adapters/excel/readExcel.js';
import type { SheetConfigLookup } from '../../../UI-framework/adapters/excel/readExcel.js';
import { resolveExecutionTarget } from '../../../UI-framework/core/config/execution-environment.js';
import { loadApplicationConfig } from '../../../UI-framework/core/config/load-application-config.js';
import { LoginPage } from '../pages/loginPage.js';

const applicationConfig = loadApplicationConfig();

type ApplicationFixtures = {
  configData: SheetConfigLookup;
  loginPage: LoginPage;
};

export const test = baseTest.extend<ApplicationFixtures>({
  configData: async ({}, use) => {
    await use(convertExcelToLookupJson(applicationConfig.testDataPath));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  page: async ({ page }, use, testInfo) => {
    const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
    if (matrixRaw) {
      const routingRegistry = JSON.parse(matrixRaw) as Record<string, { status?: string }>;
      const matched = routingRegistry[testInfo.title];
      if (matched && matched.status !== 'yes') {
        test.skip(true, 'Test disabled in the application suite matrix.');
      }
    }

    const { url } = resolveExecutionTarget(applicationConfig);
    await page.goto(url);
    await use(page);
  },
});

export function checkExcelExecutionMode(testFileTitle: string): void {
  const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
  if (!matrixRaw) return;

  const routingRegistry = JSON.parse(matrixRaw) as Record<string, { mode?: string }>;
  if (routingRegistry[testFileTitle]?.mode === 'serial') {
    test.describe.configure({ mode: 'serial' });
  }
}

export { expect } from '../../../UI-framework/core/fixtures/baseTest.js';

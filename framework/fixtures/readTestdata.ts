// fixtures/readTestData.ts
import path from 'path';
// 1. IMPORT 'test' FROM YOUR FIRST BASE FILE INSTEAD OF @playwright/test
import { test as baseTest } from '../fixtures/baseTest.js'; 
import { convertExcelToLookupJson } from '../utils/readExcel.js';
import type { SheetConfigLookup } from '../utils/readExcel.js';
import { resolveExecutionTarget } from '../config/execution-environment.js';

type MyFixtures = {
  configData: SheetConfigLookup;
};

// 2. EXTEND YOUR baseTest INSTEAD OF THE DEFAULT base
export const test = baseTest.extend<MyFixtures>({
  // Playwright requires the fixture argument to use object destructuring, even when unused.
  // eslint-disable-next-line no-empty-pattern
  configData: async ({}, use) => {
    const absoluteFilePath = path.resolve(import.meta.dirname, '../../testData/sampleTestData.xlsx');
    const data = convertExcelToLookupJson(absoluteFilePath);
    await use(data);
  },

  // 3. OVERRIDE the native page fixture to handle your sheet routing matrix
    page: async ({ page }, use, testInfo) => {
    const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
    
    if (matrixRaw) {
      const routingRegistry = JSON.parse(matrixRaw);
      const matched = routingRegistry[testInfo.title];

      if (matched) {
        // Enforce Status check
        if (matched.status !== 'yes') {
          test.skip(true, '❌ Test disabled in Excel matrix.');
        }
        // No worker checking code here! The config file handles the routing via projects.
      }
    }

    // Open the selected environment first. Each test then performs its own
    // loginPage.goto(td_URL), navigating from the environment landing page to
    // the URL supplied by the test data.
    const { url: environmentUrl } = resolveExecutionTarget();
    await page.goto(environmentUrl);

    await use(page);
  },
});

export function checkExcelExecutionMode(testFileTitle: string) {
  const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
  if (!matrixRaw) return;

  const routingRegistry = JSON.parse(matrixRaw) as Record<string, { mode?: string }>;
  const match = routingRegistry[testFileTitle];

  if (match?.mode === 'serial') {
    // Correct lifecycle level execution hook placement
    test.describe.configure({ mode: 'serial' });
  }
}

export { expect } from '@playwright/test';




/*
// fixtures/readTestData.ts
import path from 'path';
// 1. IMPORT 'test' FROM YOUR FIRST BASE FILE INSTEAD OF @playwright/test
import { test as baseTest } from '../fixtures/baseTest.js'; 
import { convertExcelToLookupJson } from '../utils/readExcel.js';
import type { SheetConfigLookup } from '../utils/readExcel.js';

type MyFixtures = {
  configData: SheetConfigLookup;
};

// 2. EXTEND YOUR baseTest INSTEAD OF THE DEFAULT base
export const test = baseTest.extend<MyFixtures>({
  configData: async ({}, use) => {
    //const absoluteFilePath = path.join(import.meta.dirname, '../../../testData/sampleTestData.xlsx');
    const absoluteFilePath = path.resolve(import.meta.dirname, '../../testData/sampleTestData.xlsx');
    const data = convertExcelToLookupJson(absoluteFilePath);
    await use(data);
  },
});

export { expect } from '@playwright/test';
*/

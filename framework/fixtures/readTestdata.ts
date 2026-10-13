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

    await use(page);
  },
});

export function checkExcelExecutionMode(testFileTitle: string) {
  const matrixRaw = process.env.PLAYWRIGHT_ROUTING_MATRIX;
  if (!matrixRaw) return;

  const routingRegistry = JSON.parse(matrixRaw);
  
  // Find any test matching this specific suite path to deduce the structural mode preference
  const match = Object.values(routingRegistry).find((t: any) => t.mode === 'serial');

  if (match) {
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
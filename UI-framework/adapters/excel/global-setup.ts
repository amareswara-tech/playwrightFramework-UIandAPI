import ExcelJS from 'exceljs';
import * as fs from 'fs';
import { readWorkbook } from './read-workbook.js';

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase();
}

async function globalSetup() {
  const excelPath = process.env.PLAYWRIGHT_SUITE_MATRIX_PATH;
  const targetSuite = process.env.SUITE?.trim();

  if (!excelPath || !fs.existsSync(excelPath)) {
    throw new Error(`Suite matrix path is missing or invalid: ${excelPath ?? '(not configured)'}.`);
  }
  if (!targetSuite) throw new Error('SUITE must be set before loading the suite matrix.');

  const workbook = new ExcelJS.Workbook();
  await readWorkbook(workbook, excelPath);

  const routingRegistry: Record<string, TestRouteConfig> = {};
  const sheetsToScan = [...(process.env.PLAYWRIGHT_SUITE_NAMES ?? targetSuite).split(','), 'General'];

  sheetsToScan.forEach(sheetName => {
    const worksheet = workbook.getWorksheet(sheetName);
    if (!worksheet) return;

    const headerColumns = new Map<string, number>();
    worksheet.getRow(1).eachCell((cell, columnNumber) => {
      headerColumns.set(normalizeHeader(cell.text), columnNumber);
    });
    const getColumn = (header: string, fallback: number) => headerColumns.get(header) ?? fallback;
    const testNameColumn = getColumn('test name', 1);
    const statusColumn = getColumn('execution status', 3);
    const workerColumn = headerColumns.get('worker') ?? headerColumns.get('worker designation') ?? 4;
    const orderColumn = headerColumns.get('execution order');
    const vmColumn = headerColumns.get('vm');
    const modeColumn = getColumn('execution mode', 5);

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      const testName = row.getCell(testNameColumn).text.trim();
      let status = row.getCell(statusColumn).text.trim().toLowerCase() || 'no';
      const worker = row.getCell(workerColumn).text.trim() || '1';
      const executionOrder = orderColumn ? row.getCell(orderColumn).text.trim() : '';
      const vmSlot = vmColumn ? row.getCell(vmColumn).text.trim() : '';
      const mode = row.getCell(modeColumn).text.trim().toLowerCase() || 'parallel';

      if (testName) {
        if (targetSuite && sheetName.toLowerCase() !== targetSuite.toLowerCase()) {
          status = 'no';
        }

        routingRegistry[testName] = {
          status,
          worker,
          executionOrder,
          vmSlot,
          mode,
        };
      }
    });
  });

  process.env.PLAYWRIGHT_ROUTING_MATRIX = JSON.stringify(routingRegistry);
}

interface TestRouteConfig {
  status: string;
  worker: string;
  executionOrder: string;
  vmSlot: string;
  mode: string;
}

export default globalSetup;

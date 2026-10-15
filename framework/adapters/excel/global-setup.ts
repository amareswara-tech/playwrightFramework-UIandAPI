import ExcelJS from 'exceljs';
import * as fs from 'fs';

async function globalSetup() {
  const excelPath = process.env.PLAYWRIGHT_SUITE_MATRIX_PATH;
  const targetSuite = process.env.SUITE?.trim();

  if (!excelPath || !fs.existsSync(excelPath)) {
    throw new Error(`Suite matrix path is missing or invalid: ${excelPath ?? '(not configured)'}.`);
  }
  if (!targetSuite) throw new Error('SUITE must be set before loading the suite matrix.');

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(excelPath);

  const routingRegistry: Record<string, TestRouteConfig> = {};
  const sheetsToScan = [...(process.env.PLAYWRIGHT_SUITE_NAMES ?? targetSuite).split(','), 'General'];

  sheetsToScan.forEach(sheetName => {
    const worksheet = workbook.getWorksheet(sheetName);
    if (!worksheet) return;

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      const testName = row.getCell(1).value?.toString().trim();
      let status = row.getCell(3).value?.toString().trim().toLowerCase() || 'no';
      const worker = row.getCell(4).value?.toString().trim() || '1';
      const mode = row.getCell(5).value?.toString().trim().toLowerCase() || 'parallel';

      if (testName) {
        if (targetSuite && sheetName.toLowerCase() !== targetSuite.toLowerCase()) {
          status = 'no'; 
        }

        routingRegistry[testName] = {
          status: status,
          worker: worker,
          mode: mode 
        };
      }
    });
  });

  process.env.PLAYWRIGHT_ROUTING_MATRIX = JSON.stringify(routingRegistry);
}

// 🔴 FIX: Move the interface definition to the bottom so the single function stays isolated at the top
interface TestRouteConfig {
  status: string;
  worker: string;
  mode: string;
}

export default globalSetup;

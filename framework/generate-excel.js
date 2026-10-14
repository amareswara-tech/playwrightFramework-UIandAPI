import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

const rootDir = path.resolve(import.meta.dirname, '..');
const targetDir = path.resolve(rootDir, 'framework/tests');
const outputFile = path.resolve(rootDir, 'playwright_test_suites.xlsx');

function getFilesRecursively(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getFilesRecursively(fullPath));
    } else if (/\.(spec|test)\.(ts|js)$/.test(file)) {
      results.push(fullPath);
    }
  });
  return results;
}

async function generateMultiSheetExcel() {
  console.log(`🔍 Deep scanning folder: ${targetDir}...`);
  const files = getFilesRecursively(targetDir)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  
  const workbook = new ExcelJS.Workbook();
  const sheets = {
    Smoke: workbook.addWorksheet('Smoke'),
    Regression: workbook.addWorksheet('Regression'),
    BAT: workbook.addWorksheet('BAT'),
    Unassigned: workbook.addWorksheet('General') // Fallback sheet if no tags match
  };

  // Configure column structures for every single sheet
  Object.values(sheets).forEach(sheet => {
    sheet.columns = [
      { header: 'Test Name', key: 'name', width: 40 },
      { header: 'File Path', key: 'file', width: 50 },
      { header: 'Execution Status', key: 'status', width: 18 },
      { header: 'Worker Designation', key: 'worker', width: 20 },
      { header: 'Execution Mode', key: 'mode', width: 18 },
      { header: 'Last Run Result', key: 'lastResult', width: 18 },
      { header: 'Last Run Environment', key: 'lastEnvironment', width: 22 }
    ];
    // Bold the header row visually
    sheet.getRow(1).font = { bold: true };
  });

  files.forEach(filePath => {
    const content = fs.readFileSync(filePath, 'utf-8');
    const relativePath = path.relative(rootDir, filePath).split(path.sep).join('/');
    
    // Regular expression captures test description content
    const testRegex = /(?:test|it|Scenario)\s*\(\s*['"`](.*?)['"`]/g;
    let match;
    
    while ((match = testRegex.exec(content)) !== null) {
      const testTitle = match[1];
      const lowerTitle = testTitle.toLowerCase();
      
      let targetSheet = sheets.Unassigned;
      
      // Categorize tests into sheets based on keywords or tags in the title
      if (/@smoke\b/.test(lowerTitle)) {
        targetSheet = sheets.Smoke;
      } else if (/@bat\b/.test(lowerTitle)) {
        targetSheet = sheets.BAT;
      } else if (/@regression\b/.test(lowerTitle)) {
        targetSheet = sheets.Regression;
      }

      const workerDesignation = String(((targetSheet.rowCount - 1) % 3) + 1);

      targetSheet.addRow({
        name: testTitle,
        file: relativePath,
        status: 'Yes',
        worker: workerDesignation,
        mode: 'Parallel',
        lastResult: '',
        lastEnvironment: ''
      });
    }
  });

  await workbook.xlsx.writeFile(outputFile);
  console.log(`\n🎉 Spreadsheets Compiled! Saved separate matrix pipelines directly inside "${outputFile}".`);
}

generateMultiSheetExcel();

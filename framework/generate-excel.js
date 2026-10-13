import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';

const targetDir = '/Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework/framework/tests/sampleTests';
const outputFile = './playwright_test_suites.xlsx';

function getFilesRecursively(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getFilesRecursively(fullPath));
    } else if (file.endsWith('.ts') || file.endsWith('.js')) {
      results.push(fullPath);
    }
  });
  return results;
}

async function generateMultiSheetExcel() {
  console.log(`🔍 Deep scanning folder: ${targetDir}...`);
  const files = getFilesRecursively(targetDir);
  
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
      { header: 'Execution Mode', key: 'mode', width: 18 }
    ];
    // Bold the header row visually
    sheet.getRow(1).font = { bold: true };
  });

  files.forEach(filePath => {
    const content = fs.readFileSync(filePath, 'utf-8');
    const relativePath = path.basename(filePath);
    
    // Regular expression captures test description content
    const testRegex = /(?:test|it|Scenario)\s*\(\s*['"`](.*?)['"`]/g;
    let match;
    
    while ((match = testRegex.exec(content)) !== null) {
      const testTitle = match[1];
      const lowerTitle = testTitle.toLowerCase();
      
      let targetSheet = sheets.Unassigned;
      
      // Categorize tests into sheets based on keywords or tags in the title
      if (lowerTitle.includes('@smoke') || lowerTitle.includes('smoke')) {
        targetSheet = sheets.Smoke;
      } else if (lowerTitle.includes('@bat') || lowerTitle.includes('bat')) {
        targetSheet = sheets.BAT;
      } else if (lowerTitle.includes('@regression') || lowerTitle.includes('regression')) {
        targetSheet = sheets.Regression;
      }

      targetSheet.addRow({
        name: testTitle,
        file: `framework/tests/sampleTests/${relativePath}`,
        status: 'Yes',
        worker: '1',
        mode: 'Parallel'
      });
    }
  });

  await workbook.xlsx.writeFile(outputFile);
  console.log(`\n🎉 Spreadsheets Compiled! Saved separate matrix pipelines directly inside "${outputFile}".`);
}

generateMultiSheetExcel();

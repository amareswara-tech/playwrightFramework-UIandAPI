import XLSX from 'xlsx';
import path from 'path';
import { fileURLToPath } from 'url';

// 1. Module Scope and Initialization
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { readFile, utils } = XLSX;

// 2. Type Definitions
export type SheetConfigLookup = Record<string, Record<string, any>>;

/**
 * Parses an Excel sheet into a key-value lookup configuration object.
 * @param filePath Absolute path to the .xlsx target file
 */
export function convertExcelToLookupJson(filePath: string): SheetConfigLookup {
  // 1. Read file as normal (no cellDates flag needed if we just want visual text strings)
  const workbook = readFile(filePath);
  const result: SheetConfigLookup = {};

  workbook.SheetNames.forEach((sheetName) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return;

    // 2. Setting raw: false preserves the exact text formatting used in Excel
    const rows = utils.sheet_to_json(worksheet, { 
      header: 1, 
      raw: false // 👈 Emits the cell text string (.w) exactly as formatted on screen
    }) as any[][];
    
    const sheetData: Record<string, any> = {};

    rows.forEach((row) => {
      if (!row || row.length < 2) return;
      if (row[0] === undefined || row[0] === null) return;

      const variableName = String(row[0]).trim();
      const value = row[1]; // 👈 This will now reliably catch strings, numbers, or dates natively
      
      if (!variableName) return;
      sheetData[variableName] = value;
    });

    result[sheetName] = sheetData;
  });

  return result;
}


/**
 * Safe functional helper to query a nested config property
 */
export function getTestData(data: SheetConfigLookup, sheet: string, variable: string): any | undefined {
  return data[sheet]?.[variable];
}

/*

// 3. Execution Path
const absoluteFilePath = path.join(__dirname, '../../testData/sampleTestData.xlsx');
const configData = convertExcelToLookupJson(absoluteFilePath);

// Log Direct Access Destructuring
const td_Name = configData['Feature 1']?.['Name'];
const td_Date = configData['Feature 1']?.['Date'];
console.log('Name:', td_Name);
console.log('Date:', td_Date);

// Log Functional Getter Fetch
const td_Application = getTestData(configData, 'Feature 2', 'Application');
console.log('Application:', td_Application);
const td_Male = getTestData(configData, 'Feature 1', 'Male');
console.log('Male:', td_Male);
const td_id = getTestData(configData, 'Feature 1', 'ID');
console.log('ID:', td_id);

*/
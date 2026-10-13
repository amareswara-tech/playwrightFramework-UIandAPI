import XLSX from 'xlsx';
import fs from 'fs';

const __dirname = import.meta.dirname;
const { readFile, utils } = XLSX;

// 1. Expanded Type Definition to include native Date objects
export type ConfigValue = string | number | boolean | Date | null; // 👈 Added Date
export type SheetConfig = Record<string, ConfigValue>;
export type SheetConfigLookup = Record<string, SheetConfig>;

export function convertExcelToLookupJson(filePath: string): SheetConfigLookup {
  if (!filePath) {
    throw new Error('File path must be a non-empty string.');
  }
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel parsing failed: File does not exist at path "${filePath}"`);
  }

  try {
    // 2. Added cellDates: true so SheetJS parses dates into real JS Date objects
    const workbook = readFile(filePath, { cellDates: true }); 
    const result: SheetConfigLookup = {};

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error(`The Excel workbook at "${filePath}" contains no worksheets.`);
    }

    workbook.SheetNames.forEach((sheetName) => {
      const worksheet = workbook.Sheets[sheetName];
      if (!worksheet || !worksheet['!ref']) {
        result[sheetName] = {};
        return;
      }

      // 3. Keep raw: false to get strings for text, but cellDates overrides date fields
      const rows = utils.sheet_to_json(worksheet, { 
        header: 1, 
        raw: false // 👈 Keep raw true to get the actual cell values, including Dates   
      }) as unknown[][];

      const sheetData: SheetConfig = {};

      rows.forEach((row) => {
        if (!row || !Array.isArray(row) || row.length < 2) return;

        const variableName = String(row[0]).trim();
        if (!variableName) return;

        let value: ConfigValue = null;
        if (row[1] !== undefined && row[1] !== null) {
          const typedValue = row[1];
          
          // 4. Check if the value is an instance of a Date or a string before trimming
          if (typedValue instanceof Date) {
            value = typedValue; // Retain the native JS Date object safely
          } else if (typeof typedValue === 'string') {
            value = typedValue.trim();
          } else {
            value = typedValue as ConfigValue;
          }
        }

        sheetData[variableName] = value;
      });

      result[sheetName] = sheetData;
    });

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse Excel file: ${message}`);
  }
}

export function getTestData(
  data: SheetConfigLookup, 
  sheet: string, 
  variable: string
): ConfigValue | undefined {
  return data[sheet]?.[variable];
}

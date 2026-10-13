import XLSX from 'xlsx';
import fs from 'fs';

// 1. Module Scope and Initialization
// Node.js >= 20.11.0 and >= 21.2.0 natively support import.meta.dirname
const __dirname = import.meta.dirname;

const { readFile, utils } = XLSX;

// 2. Strict Type Definitions for Scalable Codebases
export type ConfigValue = string | number | boolean | null;
export type SheetConfig = Record<string, ConfigValue>;
export type SheetConfigLookup = Record<string, SheetConfig>;

/**
 * Parses an Excel sheet into a key-value lookup configuration object.
 * @param filePath Absolute path to the .xlsx target file
 * @throws {Error} If the file path is invalid, missing, or inaccessible
 */
export function convertExcelToLookupJson(filePath: string): SheetConfigLookup {
  // 1. Error Handling: Verify file existence and readability
  if (!filePath) {
    throw new Error('File path must be a non-empty string.');
  }
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Excel parsing failed: File does not exist at path "${filePath}"`);
  }

  try {
    const workbook = readFile(filePath);
    const result: SheetConfigLookup = {};

    // 2. Error Handling: Check for completely empty workbooks
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error(`The Excel workbook at "${filePath}" contains no worksheets.`);
    }

    workbook.SheetNames.forEach((sheetName) => {
      const worksheet = workbook.Sheets[sheetName];
      // Skip invalid or completely empty sheet references safely
      if (!worksheet || !worksheet['!ref']) {
        result[sheetName] = {};
        return;
      }

      // Setting raw: false emits the cell text string (.w) exactly as formatted
      const rows = utils.sheet_to_json(worksheet, { 
        header: 1, 
        raw: false 
      }) as unknown[][];

      const sheetData: SheetConfig = {};

      rows.forEach((row) => {
        // Robustness: Handle empty rows or row objects that are improperly structured
        if (!row || !Array.isArray(row) || row.length < 2) return;
        if (row[0] === undefined || row[0] === null) return;

        const variableName = String(row[0]).trim();
        if (!variableName) return;

        // Robustness: Fallback handling for undefined, empty, or whitespace-only cells
        let value: ConfigValue = null;
        if (row[1] !== undefined && row[1] !== null) {
          const typedValue = row[1];
          value = typeof typedValue === 'string' ? typedValue.trim() : (typedValue as ConfigValue);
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

/**
 * Safe functional helper to query a nested config property
 */
export function getTestData(
  data: SheetConfigLookup, 
  sheet: string, 
  variable: string
): ConfigValue | undefined {
  return data[sheet]?.[variable];
}

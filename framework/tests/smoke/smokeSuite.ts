import path from 'path';

// Import your exported functions and type
import { convertExcelToLookupJson, getTestData } from '../../utils/readExcel.js';
import type { SheetConfigLookup } from '../../utils/readExcel._Dummmy.js';

// Resolve the path relative to THIS file's directory
const absoluteFilePath = path.join(import.meta.dirname, '../../../testData/sampleTestData.xlsx');

// Run the execution here
const configData: SheetConfigLookup = convertExcelToLookupJson(absoluteFilePath);

// Retrieve and use your data

// 3. Execution Path

// Log Direct Access Destructuring
const td_Name = configData['Feature 1']?.['Name'];
const td_Date = configData['Feature 1']?.['Date'];
console.log('Name:', td_Name);
console.log('Date:', td_Date);
console.log(typeof td_Date);   // Log the Date constructor name to verify it's a native JS Date object
console.log(typeof td_Name);  // Log the type of td_Name to verify it's a string

// Log Functional Getter Fetch
const td_Application = getTestData(configData, 'Feature 2', 'Application');
console.log('Application:', td_Application);
const td_Male = getTestData(configData, 'Feature 1', 'Male');
console.log('Male:', td_Male);
console.log(typeof td_Male);  // Log the type of td_Male to verify it's a boolean
const td_id = getTestData(configData, 'Feature 1', 'ID');
console.log('ID:', td_id);
console.log(typeof td_id);  // Log the type of td_id to verify it's a number
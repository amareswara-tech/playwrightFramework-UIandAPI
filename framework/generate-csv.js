import fs from 'fs';
import path from 'path';

// Using your exact absolute file path to guarantee discovery
const targetDir = '/Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework/framework/tests/sampleTests';
// This will drop the spreadsheet inside your main project root folder
const outputFile = '/Users/asra/Library/CloudStorage/OneDrive-Personal/Documents/playwrightFramwework/playwright_tests.csv';

function getFilesRecursively(dir) {
  let results = [];
  if (!fs.existsSync(dir)) {
    console.log(`❌ Error: Folder does not exist at path: ${dir}`);
    return results;
  }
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

function extractTestNames() {
  console.log(`🔍 Scanning target folder: ${targetDir}...`);
  const files = getFilesRecursively(targetDir);
  
  if (files.length === 0) {
    console.log(`⚠️ No files ending in .ts or .js were found inside that directory.`);
    return;
  }
  
  console.log(`📂 Found ${files.length} active script files. Extracting test parameters...`);
  const testsList = [];

  files.forEach(filePath => {
    const content = fs.readFileSync(filePath, 'utf-8');
    const relativePath = path.basename(filePath);
    
    // Looks for standard test block patterns: test('Name', ...) or test("Name", ...)
    const testRegex = /(?:test|it|Scenario|Given)\s*\(\s*['"`](.*?)['"`]/g;
    let match;
    let foundInFile = 0;
    
    while ((match = testRegex.exec(content)) !== null) {
      const testName = match[1].replace(/"/g, '""');
      testsList.push(`"${testName}","${relativePath}",Yes,1`);
      foundInFile++;
    }
  });

  const csvHeader = "Test Name,File Path,Execution Status,Worker Designation\n";
  const csvContent = csvHeader + testsList.join("\n");
  
  fs.writeFileSync(outputFile, csvContent);
  console.log(`\n🎉 Process Complete! Successfully exported ${testsList.length} tests total into "playwright_tests.csv"!`);
}

extractTestNames();

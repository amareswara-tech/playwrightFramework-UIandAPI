import { test, checkExcelExecutionMode } from '../../fixtures/applicationFixtures.js';


test.describe('Homepage Validation Suite Workflow', () => {
  
  // 📍 Call this before individual steps load to correctly inform the compilation phase
  checkExcelExecutionMode('Sample Test 1 using Feature 1 test data @smoke');

test('Sample Test 1 using Feature 1 test data @smoke', async ({ loginPage, configData, page }) => {

  await page.waitForTimeout(7500);
  // 1. Safely access your Excel lookup data dynamically
  const featureData = configData['Feature 1'];
  const td_Name = featureData?.['Name'];
  const td_Date = featureData?.['Date'];
  const td_Male = featureData?.['Male'];
  const td_URL = featureData?.['URL'];

  console.log('Name from Excel:', td_Name);
  console.log('Date from Excel:', td_Date);
  console.log('Male from Excel:', td_Male);
  console.log('URL from Excel:', td_URL);

    // 2. Navigate to the login page using your Page Object Model fixture
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(10500);

});
});

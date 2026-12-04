import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 2 using Feature 2 test data @smoke', async ({ loginPage, configData, page }) => {
 
  await page.waitForTimeout(7500);
  // 1. Safely access your Excel lookup data dynamically
  const featureData = configData['Feature 2'];
  const td_Designation = featureData?.['Designation'];
  const td_URL = featureData?.['URL'];
  console.log('Designation from Excel:', td_Designation);
  console.log('URL from Excel:', td_URL);

   // 2. Navigate to the login page using your Page Object Model fixture
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(10500);

});

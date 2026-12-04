import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 3 using Feature 3 test data @smoke', async ({ loginPage, configData, page }) => {

  await page.waitForTimeout(7500);
  // 1. Safely access your Excel lookup data dynamically
  const featureData = configData['Feature 3'];
  const td_Period = featureData?.['Period'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  console.log('Period from Excel:', td_Period);


    // 2. Navigate to the login page using your Page Object Model fixture
  await loginPage.goto(td_URL?.toString());
 await page.waitForTimeout(10500);

});

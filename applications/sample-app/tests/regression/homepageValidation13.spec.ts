import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 13 using Feature 3 test data @regression', async ({ loginPage, configData, page }) => {


  // 1. Safely access your Excel lookup data dynamically
  const featureData = configData['Feature 3'];
  const td_Period = featureData?.['Period'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  console.log('Period from Excel:', td_Period);


    // 2. Navigate to the login page using your Page Object Model fixture
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(15000);

});

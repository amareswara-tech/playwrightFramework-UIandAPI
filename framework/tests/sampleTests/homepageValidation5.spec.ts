import { test, expect } from '../../fixtures/readTestdata.js';

test('Sample Test 5 using Feature 5 test data @smoke', async ({ loginPage, configData, page }) => {

  
  // 1. Safely access your Excel lookup data dynamically
  const featureData = configData['Feature 5'];
  //const td_Period = featureData?.['Period'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  //console.log('Period from Excel:', td_Period);


    // 2. Navigate to the login page using your Page Object Model fixture
  await loginPage.navigateTo(td_URL?.toString());
  await page.waitForTimeout(15000);

});

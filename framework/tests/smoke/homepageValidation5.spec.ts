import { test } from '../../fixtures/readTestdata.js';

test('Sample Test 5 using Feature 5 test data @smoke', async ({ loginPage, configData, page }) => {

  
  const featureData = configData['Feature 5'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(15000);

});

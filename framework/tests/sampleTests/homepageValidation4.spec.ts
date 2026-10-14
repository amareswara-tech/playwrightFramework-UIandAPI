import { test } from '../../fixtures/readTestdata.js';

test('Sample Test 4 using Feature 4 test data @smoke', async ({ loginPage, configData, page }) => {

  
  const featureData = configData['Feature 4'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(15000);

});

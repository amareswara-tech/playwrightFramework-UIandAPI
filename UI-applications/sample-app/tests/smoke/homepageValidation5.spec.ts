import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 5 using Feature 5 test data @smoke', async ({ loginPage, configData, page }) => {

  await page.waitForTimeout(7500);
  const featureData = configData['Feature 5'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(10500);

});

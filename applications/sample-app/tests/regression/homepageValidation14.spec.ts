import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 14 using Feature 4 test data @regression', async ({ loginPage, configData, page }) => {


  const featureData = configData['Feature 4'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(15000);

});

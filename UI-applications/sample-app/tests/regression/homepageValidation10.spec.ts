import { test } from '../../fixtures/applicationFixtures.js';

test('Sample Test 10 using Feature 5 test data @regression', async ({ loginPage, configData, page }) => {


  const featureData = configData['Feature 5'];
  const td_URL = featureData?.['URL'];
  console.log('URL from Excel:', td_URL);
  await loginPage.goto(td_URL?.toString());
  await page.waitForTimeout(15000);

});

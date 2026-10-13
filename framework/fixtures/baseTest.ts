// fixtures/base-test.ts
import { test as base } from '@playwright/test';
import { LoginPage } from '../pages/loginPage.js';

// Declare the types for your custom fixtures
type MyFixtures = {
  loginPage: LoginPage;
};

// Extend the base test configuration
export const test = base.extend<MyFixtures>({
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);
    await use(loginPage);
  },
});

export { expect } from '@playwright/test';

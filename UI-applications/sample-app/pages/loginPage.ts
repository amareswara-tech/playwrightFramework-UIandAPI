// pages/login-page.ts
import { type Locator, type Page } from '@playwright/test';

export class LoginPage {
  // Define types for the page and locators
  private readonly page: Page;
  private readonly usernameInput: Locator;
  private readonly passwordInput: Locator;
  private readonly loginButton: Locator;

  constructor(page: Page) {
    this.page = page;
    // Store locators using semantic role-based selectors
    this.usernameInput = page.getByRole('textbox', { name: 'Username' });
    this.passwordInput = page.getByRole('textbox', { name: 'Password' });
    this.loginButton = page.getByRole('button', { name: 'Log in' });
  }

  // Action methods representing user behavior
  async goto(url?: string) {
    if (!url) {
      throw new Error('A URL must be provided to goto.');
    }
    // Wait only for the initial DOM structure to load
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async login(username: string, password: string) {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
  }

  async loginWithConfiguredCredentials() {
    const { UI_LOGIN_ID: username, UI_PASSWORD: password } = process.env;
    if (!username || !password) {
      throw new Error('Set UI_LOGIN_ID and UI_PASSWORD to run UI tests that require authentication.');
    }
    await this.login(username, password);
  }
}

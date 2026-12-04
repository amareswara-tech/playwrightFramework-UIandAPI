import { randomUUID } from 'node:crypto';
import { test, expect } from '../../fixtures/api-fixtures.js';
import { loadApiCases } from '../../../../api-framework/fixtures/api-test.js';
import { recordActualStatus, recordExpectedStatus } from '../../../../api-framework/reporting/api-status-annotations.js';

type AuthenticationGroup = 'Invalid Login' | 'Valid User Login' | 'User Logout';

interface AuthenticationCase {
  caseId: string;
  name: string;
  group: AuthenticationGroup;
  enabled: boolean;
  operation?: 'login' | 'currentUser';
  expected: {
    status?: number;
    loginStatus?: number;
    currentUserStatus?: number;
    logoutStatus?: number;
    accessTokenFields?: string[];
  };
}

const cases = loadApiCases<AuthenticationCase>('authentication-cases.json')
  .filter((scenario) => scenario.enabled);

function casesFor(group: AuthenticationGroup): AuthenticationCase[] {
  return cases.filter((scenario) => scenario.group === group);
}

function restApiCredentials(): { email: string; password: string } {
  const { REST_API_LOGIN_ID: email, REST_API_PASSWORD: password } = process.env;
  if (!email || !password) {
    throw new Error('Set REST_API_LOGIN_ID and REST_API_PASSWORD to run authenticated REST API regression cases.');
  }
  return { email, password };
}

function invalidCredentials(caseId: string): { email: string; password: string } {
  const nonce = randomUUID();
  if (caseId === 'unknown-email') {
    return { email: `unknown-${nonce}@example.invalid`, password: nonce };
  }
  if (caseId === 'incorrect-password') {
    return { email: restApiCredentials().email, password: `invalid-${nonce}` };
  }
  throw new Error(`No invalid credential strategy is configured for case "${caseId}".`);
}

function findToken(value: unknown, fieldNames: string[]): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  for (const [key, nested] of Object.entries(value)) {
    if (fieldNames.includes(key) && typeof nested === 'string' && nested.length > 0) return nested;
    const token = findToken(nested, fieldNames);
    if (token) return token;
  }
  return undefined;
}

test.describe('Authentication regression', () => {
  test.describe('Invalid Login', () => {
    for (const scenario of casesFor('Invalid Login')) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ authentication }) => {
        recordExpectedStatus(test.info(), scenario.operation ?? 'login', scenario.expected.status);
        const response = scenario.operation === 'currentUser'
          ? await authentication.currentUser('')
          : await authentication.login(invalidCredentials(scenario.caseId));
        recordActualStatus(test.info(), scenario.operation ?? 'login', response.status());
        expect(response.status()).toBe(scenario.expected.status);
      });
    }
  });

  test.describe('Valid User Login', () => {
    for (const scenario of casesFor('Valid User Login')) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ authentication }) => {
        recordExpectedStatus(test.info(), 'login', scenario.expected.loginStatus);
        const loginResponse = await authentication.login(restApiCredentials());
        recordActualStatus(test.info(), 'login', loginResponse.status());
        expect(loginResponse.status()).toBe(scenario.expected.loginStatus);

        const loginBody: unknown = await loginResponse.json();
        const accessToken = findToken(loginBody, scenario.expected.accessTokenFields ?? []);
        expect(accessToken, 'login response should include the configured access token field').toBeTruthy();

        recordExpectedStatus(test.info(), 'current user', scenario.expected.currentUserStatus);
        const userResponse = await authentication.currentUser(accessToken!);
        recordActualStatus(test.info(), 'current user', userResponse.status());
        expect(userResponse.status()).toBe(scenario.expected.currentUserStatus);
      });
    }
  });

  test.describe('User Logout', () => {
    for (const scenario of casesFor('User Logout')) {
      test(`${scenario.name} [${scenario.caseId}]`, async ({ authentication }) => {
        recordExpectedStatus(test.info(), 'login', scenario.expected.loginStatus);
        const loginResponse = await authentication.login(restApiCredentials());
        recordActualStatus(test.info(), 'login', loginResponse.status());
        expect(loginResponse.status()).toBe(scenario.expected.loginStatus);

        const loginBody: unknown = await loginResponse.json();
        const accessToken = findToken(loginBody, scenario.expected.accessTokenFields ?? []);
        expect(accessToken, 'login response should include the configured access token field').toBeTruthy();

        recordExpectedStatus(test.info(), 'logout', scenario.expected.logoutStatus);
        const logoutResponse = await authentication.logout(accessToken!);
        recordActualStatus(test.info(), 'logout', logoutResponse.status());
        expect(logoutResponse.status()).toBe(scenario.expected.logoutStatus);
      });
    }
  });
});

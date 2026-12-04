import type { APIResponse } from '@playwright/test';
import type { ApiClient } from '../../../api-framework/http/api-client.js';

export interface LoginCredentials {
  email: string;
  password: string;
}

export class AuthenticationApi {
  constructor(private readonly api: ApiClient) {}

  login(credentials: LoginCredentials): Promise<APIResponse> {
    return this.api.post('auth/login', { data: credentials });
  }

  register(payload: Record<string, unknown>): Promise<APIResponse> {
    return this.api.post('auth/register', { data: payload });
  }

  refresh(refreshToken: string): Promise<APIResponse> {
    return this.api.post('auth/refresh', { data: { refreshToken } });
  }

  logout(accessToken: string): Promise<APIResponse> {
    return this.api.post('auth/logout', { headers: { Authorization: `Bearer ${accessToken}` } });
  }

  currentUser(accessToken: string): Promise<APIResponse> {
    return this.api.get('auth/me', { headers: { Authorization: `Bearer ${accessToken}` } });
  }
}

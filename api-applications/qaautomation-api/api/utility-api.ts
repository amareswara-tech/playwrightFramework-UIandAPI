import type { APIResponse } from '@playwright/test';
import type { ApiClient } from '../../../api-framework/http/api-client.js';

export class UtilityApi {
  constructor(private readonly api: ApiClient) {}

  status(): Promise<APIResponse> {
    return this.api.get('status');
  }

  stats(): Promise<APIResponse> {
    return this.api.get('stats');
  }
}

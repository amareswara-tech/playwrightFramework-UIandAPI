import type { APIResponse } from '@playwright/test';
import type { ApiClient } from '../../../api-framework/http/api-client.js';

export class SimulationApi {
  constructor(private readonly api: ApiClient) {}

  status(code: number): Promise<APIResponse> {
    if (!Number.isInteger(code) || code < 100 || code > 599) throw new Error('Simulated HTTP status must be an integer from 100 to 599.');
    return this.api.get(`simulate/status/${code}`);
  }

  delay(seconds: number): Promise<APIResponse> {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Delay must be a non-negative number of seconds.');
    return this.api.get(`simulate/delay/${encodeURIComponent(String(seconds))}`);
  }

  timeout(): Promise<APIResponse> {
    return this.api.get('simulate/timeout');
  }

  error(): Promise<APIResponse> {
    return this.api.get('simulate/error');
  }

  unstable(): Promise<APIResponse> {
    return this.api.get('simulate/unstable');
  }

  rateLimit(): Promise<APIResponse> {
    return this.api.get('simulate/rate-limit');
  }

  invalidJson(): Promise<APIResponse> {
    return this.api.get('simulate/invalid-json');
  }

  empty(): Promise<APIResponse> {
    return this.api.get('simulate/empty');
  }

  nullBody(): Promise<APIResponse> {
    return this.api.get('simulate/null');
  }

  headers(): Promise<APIResponse> {
    return this.api.get('simulate/headers');
  }

  echo(headers?: Record<string, string>): Promise<APIResponse> {
    return this.api.get('simulate/echo', headers ? { headers } : {});
  }
}

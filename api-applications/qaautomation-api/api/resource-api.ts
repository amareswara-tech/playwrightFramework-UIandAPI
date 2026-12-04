import type { APIResponse } from '@playwright/test';
import type { ApiClient, ApiRequestOptions } from '../../../api-framework/http/api-client.js';

export type QueryValues = Record<string, string | number | boolean>;

/** App-owned client for the playground's common collection and item routes. */
export class ResourceApi {
  constructor(
    private readonly api: ApiClient,
    private readonly resource: string,
  ) {
    if (!/^[a-z][a-z-]*$/.test(resource)) throw new Error(`Invalid resource route "${resource}".`);
  }

  list(params?: QueryValues): Promise<APIResponse> {
    return this.api.get(this.resource, params ? { params } : {});
  }

  create(payload: unknown): Promise<APIResponse> {
    return this.api.post(this.resource, { data: payload });
  }

  get(id: string | number, options?: ApiRequestOptions): Promise<APIResponse> {
    return this.api.get(this.itemPath(id), options);
  }

  replace(id: string | number, payload: unknown): Promise<APIResponse> {
    return this.api.put(this.itemPath(id), { data: payload });
  }

  update(id: string | number, payload: unknown): Promise<APIResponse> {
    return this.api.patch(this.itemPath(id), { data: payload });
  }

  remove(id: string | number): Promise<APIResponse> {
    return this.api.delete(this.itemPath(id));
  }

  bulkCreate(payload: unknown): Promise<APIResponse> {
    return this.api.post(`${this.resource}/bulk`, { data: payload });
  }

  bulkDelete(payload?: unknown): Promise<APIResponse> {
    return this.api.delete(`${this.resource}/bulk`, payload === undefined ? {} : { data: payload });
  }

  private itemPath(id: string | number): string {
    const value = String(id).trim();
    if (!value) throw new Error('A resource id is required.');
    return `${this.resource}/${encodeURIComponent(value)}`;
  }
}

import type { APIRequestContext, APIResponse } from '@playwright/test';

export type ApiRequestOptions = Omit<NonNullable<Parameters<APIRequestContext['fetch']>[1]>, 'method'>;

interface DiagnosticRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  data?: unknown;
}

export interface ApiDiagnostic {
  request: DiagnosticRequest;
  response: {
    status: number;
    headers: Record<string, string>;
    body: unknown;
  };
}

export class ApiClient {
  private readonly diagnosticRequests = new WeakMap<APIResponse, DiagnosticRequest>();
  private readonly baseUrl: URL;

  constructor(
    private readonly request: APIRequestContext,
    baseUrl: string,
  ) {
    this.baseUrl = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  }

  get(path: string, options: ApiRequestOptions = {}): Promise<APIResponse> {
    return this.send('GET', path, options);
  }

  post(path: string, options: ApiRequestOptions = {}): Promise<APIResponse> {
    return this.send('POST', path, options);
  }

  put(path: string, options: ApiRequestOptions = {}): Promise<APIResponse> {
    return this.send('PUT', path, options);
  }

  patch(path: string, options: ApiRequestOptions = {}): Promise<APIResponse> {
    return this.send('PATCH', path, options);
  }

  delete(path: string, options: ApiRequestOptions = {}): Promise<APIResponse> {
    return this.send('DELETE', path, options);
  }

  async diagnostic(response: APIResponse): Promise<ApiDiagnostic> {
    const request = this.diagnosticRequests.get(response) ?? {
      method: 'UNKNOWN',
      url: response.url(),
      headers: {},
    };
    const responseText = await response.text().catch(() => '');
    let body: unknown = undefined;
    if (responseText.length > 10_000) {
      body = '[JSON response omitted: body exceeds 10000 characters]';
    } else try {
      body = responseText ? JSON.parse(responseText) : undefined;
    } catch {
      body = '[non-JSON response omitted]';
    }
    return {
      request: sanitizeRequest(request),
      response: {
        status: response.status(),
        headers: sanitizeHeaders(response.headers()),
        body: sanitizeBody(body),
      },
    };
  }

  private async send(method: string, path: string, options: ApiRequestOptions): Promise<APIResponse> {
    const url = resolveRequestUrl(this.baseUrl, path);
    const headers = options.headers ?? {};
    const data = options.data;
    const requestOptions: NonNullable<Parameters<APIRequestContext['fetch']>[1]> = { ...options, method, headers };
    const response = await this.request.fetch(url.toString(), requestOptions);
    this.diagnosticRequests.set(response, { method, url: redactUrl(url), headers, data });
    return response;
  }
}

function resolveRequestUrl(baseUrl: URL, path: string): URL {
  const relativePath = path.replace(/^\/+/, '');
  if (!relativePath || relativePath.includes('..')) throw new Error(`Invalid API request path "${path}".`);
  const url = new URL(relativePath, baseUrl);
  if (url.origin !== baseUrl.origin || !url.pathname.startsWith(baseUrl.pathname)) {
    throw new Error(`API request path must remain under configured base URL: "${path}".`);
  }
  return url;
}

function isSensitiveKey(key: string): boolean {
  return /authorization|cookie|token|secret|password|email|phone|card|ssn|account|patient|name/i.test(key);
}

function sanitizeHeaders(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, isSensitiveKey(key) ? '[REDACTED]' : value]));
}

function sanitizeBody(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeBody);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, isSensitiveKey(key) ? '[REDACTED]' : sanitizeBody(item)]));
}

function redactUrl(value: URL): string {
  const url = new URL(value);
  for (const key of url.searchParams.keys()) {
    if (isSensitiveKey(key)) url.searchParams.set(key, '[REDACTED]');
  }
  return url.toString();
}

function sanitizeRequest(request: DiagnosticRequest): DiagnosticRequest {
  const sanitized: DiagnosticRequest = {
    ...request,
    url: request.url,
    headers: sanitizeHeaders(request.headers),
  };
  if ('data' in request) sanitized.data = sanitizeBody(request.data);
  return sanitized;
}

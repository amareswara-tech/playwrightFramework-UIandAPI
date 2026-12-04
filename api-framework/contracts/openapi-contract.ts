import * as fs from 'node:fs';
import { Ajv, type ValidateFunction } from 'ajv';

interface OpenApiDocument {
  paths?: Record<string, Record<string, unknown>>;
  components?: { schemas?: Record<string, unknown> };
}

export interface ContractIssue { path: string; message: string; }

/** Validates status codes and, when declared, response bodies against a pinned OpenAPI 3 document. */
export class OpenApiContract {
  private readonly document: OpenApiDocument;
  private readonly ajv = new Ajv({ allErrors: true, strict: false });
  private readonly validators = new WeakMap<object, ValidateFunction>();

  constructor(specPath: string) {
    this.document = JSON.parse(fs.readFileSync(specPath, 'utf8')) as OpenApiDocument;
    if (!this.document.paths) throw new Error(`OpenAPI document has no paths: ${specPath}`);
  }

  async validate(response: { status(): number; headers(): Record<string, string>; text(): Promise<string> }, method: string, path: string): Promise<ContractIssue[]> {
    const operation = this.document.paths?.[path]?.[method.toLowerCase()] as { responses?: Record<string, { content?: Record<string, { schema?: Record<string, unknown> }> }> } | undefined;
    if (!operation) return [{ path: `${method.toUpperCase()} ${path}`, message: 'Operation is not declared in the configured OpenAPI contract.' }];
    const status = response.status();
    const responseSpec = operation.responses?.[String(status)] ?? operation.responses?.[`${Math.floor(status / 100)}XX`] ?? operation.responses?.default;
    if (!responseSpec) return [{ path: `${method.toUpperCase()} ${path}`, message: `HTTP ${status} is not declared by the OpenAPI operation.` }];

    const contentType = Object.entries(response.headers()).find(([key]) => key.toLowerCase() === 'content-type')?.[1]?.split(';')[0]?.trim();
    const schema = contentType && responseSpec.content?.[contentType]?.schema;
    if (!schema) return [];
    let body: unknown;
    try { body = JSON.parse(await response.text()); }
    catch { return [{ path: 'response.body', message: `Expected a JSON response for content type ${contentType}.` }]; }

    const validator = this.getValidator(schema);
    if (validator(body)) return [];
    return (validator.errors ?? []).map(error => ({
      path: `response.body${error.instancePath || ''}`,
      message: `${error.message ?? 'does not match schema'}${error.params ? ` (${JSON.stringify(error.params)})` : ''}`,
    }));
  }

  private getValidator(schema: Record<string, unknown>): ValidateFunction {
    const cached = this.validators.get(schema);
    if (cached) return cached;
    const definitions = Object.fromEntries(Object.entries(this.document.components?.schemas ?? {}).map(([key, value]) => [key, normalizeSchema(value as Record<string, unknown>)]));
    const wrapper = { $ref: '#/definitions/Response', definitions: { ...definitions, Response: normalizeSchema(schema) } };
    const validator = this.ajv.compile(wrapper);
    this.validators.set(schema, validator);
    return validator;
  }
}

function normalizeSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'nullable' && value === true && typeof schema.type === 'string') normalized.type = [schema.type, 'null'];
    else if (key === 'nullable') continue;
    else if (key === '$ref' && typeof value === 'string' && value.startsWith('#/components/schemas/')) normalized.$ref = value.replace('#/components/schemas/', '#/definitions/');
    else if (value && typeof value === 'object' && !Array.isArray(value)) normalized[key] = normalizeSchema(value as Record<string, unknown>);
    else if (Array.isArray(value)) normalized[key] = value.map(item => item && typeof item === 'object' && !Array.isArray(item) ? normalizeSchema(item as Record<string, unknown>) : item);
    else normalized[key] = value;
  }
  return normalized;
}

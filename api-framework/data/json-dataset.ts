import * as fs from 'node:fs';
import * as path from 'node:path';
import { Ajv } from 'ajv';

export interface ApiDataCase {
  caseId: string;
  name?: string;
}

export function loadJsonDataset<TCase extends ApiDataCase>(dataDir: string, relativePath: string): TCase[] {
  if (!relativePath.trim() || path.isAbsolute(relativePath)) {
    throw new Error('API data file must be a non-empty relative path inside the application data directory.');
  }
  const filePath = path.resolve(dataDir, relativePath);
  const relative = path.relative(dataDir, filePath);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`API data file must remain inside the application data directory: ${relativePath}`);
  }
  if (!fs.existsSync(filePath)) throw new Error(`API data file does not exist: ${filePath}`);

  const value: unknown = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(value)) throw new Error(`API data file must contain a JSON array of cases: ${filePath}`);

  const schemaPath = `${filePath}.schema.json`;
  if (fs.existsSync(schemaPath)) {
    const schema: unknown = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema as import('ajv').AnySchema);
    if (!validate(value)) {
      const details = (validate.errors ?? []).map((error: { instancePath: string; message?: string }) => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`).join('; ');
      throw new Error(`API data does not match ${schemaPath}: ${details}`);
    }
  }

  const ids = new Set<string>();
  value.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`API data case ${index + 1} must be a JSON object.`);
    }
    const caseId = (item as Record<string, unknown>).caseId;
    if (typeof caseId !== 'string' || !caseId.trim()) {
      throw new Error(`API data case ${index + 1} needs a non-empty caseId.`);
    }
    if (ids.has(caseId)) throw new Error(`API data file contains duplicate caseId "${caseId}".`);
    ids.add(caseId);
  });

  return value as TCase[];
}

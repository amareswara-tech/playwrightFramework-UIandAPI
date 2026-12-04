import type { APIResponse } from '@playwright/test';
import type { ApiClient } from '../../../api-framework/http/api-client.js';

export interface UploadFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export class FilesApi {
  constructor(private readonly api: ApiClient) {}

  upload(file: UploadFile): Promise<APIResponse> {
    return this.api.post('files/upload', { multipart: { file } });
  }

  download(id: string | number): Promise<APIResponse> {
    const value = String(id).trim();
    if (!value) throw new Error('A file id is required.');
    return this.api.get(`files/download/${encodeURIComponent(value)}`);
  }
}

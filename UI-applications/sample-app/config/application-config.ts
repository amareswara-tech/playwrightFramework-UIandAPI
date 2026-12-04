import * as path from 'node:path';
import { loadApplicationConfig } from '../../../UI-framework/core/config/load-application-config.js';

const applicationRoot = path.resolve(import.meta.dirname, '..');
const repositoryRoot = path.resolve(applicationRoot, '../..');

// Use the shared manifest loader so this compatibility entry point receives
// the full ApplicationConfig and honors the paths declared in application.json.
export const applicationConfig = loadApplicationConfig({
  applicationId: path.basename(applicationRoot),
  repositoryRoot,
});

import type { ApplicationConfig } from './application-config.js';

export interface LoadApplicationConfigOptions {
  applicationId?: string;
  repositoryRoot?: string;
}

export function loadLocalEnvironmentFiles(repositoryRoot: string): void;
export function loadApplicationConfig(options?: LoadApplicationConfigOptions): ApplicationConfig;

export interface ApiApplicationConfig {
  applicationId: string;
  name: string;
  repositoryRoot: string;
  applicationRoot: string;
  testDir: string;
  dataDir: string;
  suiteMatrixPath: string;
  artifactsRoot: string;
  suiteEnvironments: Record<string, readonly string[]>;
  apiBaseUrls: Record<string, string>;
  soapBaseUrls?: Record<string, string>;
  openApiSpecPath?: string;
  soapWsdlPath?: string;
}

export interface ApiExecutionTarget {
  suite: string;
  environment: string;
  baseUrl: string;
}

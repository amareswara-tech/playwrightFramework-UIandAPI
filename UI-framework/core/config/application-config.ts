/** Configuration contract supplied by each application using the framework. */
export interface ApplicationConfig {
  applicationId: string;
  name: string;
  repositoryRoot: string;
  applicationRoot: string;
  testDir: string;
  testDataPath: string;
  suiteMatrixPath: string;
  artifactsRoot: string;
  suiteEnvironments: Record<string, readonly string[]>;
  environmentUrls: Record<string, string>;
}

export interface ExecutionTarget {
  suite: string;
  environment: string;
  url: string;
}

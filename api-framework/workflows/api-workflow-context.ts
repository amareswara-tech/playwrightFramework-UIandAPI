export interface ApiCleanupFailure { label: string; error: string; }

/** Per-test state and reverse-order cleanup for multi-request API workflows. */
export class ApiWorkflowContext {
  private readonly values = new Map<string, unknown>();
  private readonly cleanups: Array<{ label: string; run: () => Promise<void> }> = [];
  private cleaned = false;

  set<T>(key: string, value: T): void { this.values.set(key, value); }
  has(key: string): boolean { return this.values.has(key); }
  get<T>(key: string): T {
    if (!this.values.has(key)) throw new Error(`Workflow value "${key}" has not been set.`);
    return this.values.get(key) as T;
  }
  registerCleanup(label: string, cleanup: () => Promise<void>): void {
    if (this.cleaned) throw new Error('Cannot register cleanup after workflow teardown has started.');
    this.cleanups.push({ label, run: cleanup });
  }
  async cleanup(): Promise<ApiCleanupFailure[]> {
    if (this.cleaned) return [];
    this.cleaned = true;
    const failures: ApiCleanupFailure[] = [];
    for (const cleanup of this.cleanups.reverse()) {
      try { await cleanup.run(); }
      catch (error) { failures.push({ label: cleanup.label, error: error instanceof Error ? error.message : String(error) }); }
    }
    return failures;
  }
}

// Preserve this app-local command while routing generation through the shared tool.
process.env.APPLICATION ??= 'sample-app';
await import('../../../UI-framework/cli/generate-suite-matrix.js');

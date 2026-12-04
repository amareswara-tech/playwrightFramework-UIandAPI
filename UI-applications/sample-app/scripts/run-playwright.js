// Preserve this app-local command while routing execution through the shared runner.
const argumentsList = process.argv.slice(2);
const hasApplication = argumentsList.some(argument =>
  argument === '--application' || argument === '--app' || argument.startsWith('--application=') || argument.startsWith('--app='),
);
if (!hasApplication) process.argv.splice(2, 0, '--application', 'sample-app');

await import('../../../UI-framework/cli/run-playwright.js');

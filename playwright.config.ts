import { loadApplicationConfig } from './UI-framework/core/config/load-application-config.js';
import { createPlaywrightConfig } from './UI-framework/playwright/create-playwright-config.js';

const application = loadApplicationConfig();

export default createPlaywrightConfig(application);

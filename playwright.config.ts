import { loadApplicationConfig } from './framework/core/config/load-application-config.js';
import { createPlaywrightConfig } from './framework/playwright/create-playwright-config.js';

const application = loadApplicationConfig();

export default createPlaywrightConfig(application);

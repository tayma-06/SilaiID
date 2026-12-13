import {defineConfig} from '@playwright/test';
export default defineConfig({
 testDir:'./e2e',timeout:240000,workers:1,reporter:'line',globalSetup:'./e2e/global-setup.ts',
 outputDir:'../tmp/b3-playwright/test-results',
 use:{baseURL:process.env.SILAI_TEST_ORIGIN||'http://127.0.0.1:3000',headless:true,actionTimeout:20000,navigationTimeout:30000,trace:'retain-on-failure',viewport:{width:1440,height:1000}},
});

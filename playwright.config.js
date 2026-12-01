import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  use: { baseURL: 'http://127.0.0.1:4173/upaa-poland/' },
  projects: [
    { name: 'desktop', testMatch: '**/site.spec.js', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', testMatch: '**/site.spec.js', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
    { name: 'membership', testMatch: '**/membership.spec.js', use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4174/upaa-poland/' } },
    { name: 'demo', testMatch: '**/demo.spec.js', use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4175/upaa-poland/' } },
  ],
  webServer: [
    {
      command: 'npm run dev -- --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173/upaa-poland/',
      env: { VITE_DEMO_MODE: 'false', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174/upaa-poland/',
      env: { VITE_DEMO_MODE: 'false', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_browser_test_not_a_real_key' },
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --port 4175 --strictPort',
      url: 'http://127.0.0.1:4175/upaa-poland/',
      env: { VITE_DEMO_MODE: 'true', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_browser_test_not_a_real_key' },
      reuseExistingServer: false,
    },
  ],
});

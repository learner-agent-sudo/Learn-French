// Browser tests. They play the app as a person would, at phone and computer sizes.
import { defineConfig, devices } from '@playwright/test';

const address = 'http://127.0.0.1:4173/Learn-French/';

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: address },
  webServer: { command: 'node tools/serve.mjs 4173', url: address, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
    // Safari's engine, which every iPhone browser uses. GitHub runs it; it is optional elsewhere.
    ...(process.env.CI ? [{ name: 'iphone', use: { ...devices['iPhone 14'] } }] : []),
  ],
});

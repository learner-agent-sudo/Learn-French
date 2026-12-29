// Browser tests. They play the app as a person would, at phone and computer sizes.
import { defineConfig, devices } from '@playwright/test';

const port = process.env.PORT ?? '4173';
const address = `http://127.0.0.1:${port}/Learn-French/`;
const LATER = 'units.spec.js'; // the units after the first one use the same code, so they are played once, at phone size

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  workers: '100%',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: address, actionTimeout: 5_000 }, // a button that cannot be found or pressed is a fault, so do not wait long for it
  webServer: { command: `node tools/serve.mjs ${port}`, url: address, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } }, testIgnore: LATER },
    // Safari's engine, which every iPhone browser uses. GitHub runs it; it is optional elsewhere.
    ...(process.env.CI ? [{ name: 'iphone', use: { ...devices['iPhone 14'] }, testIgnore: LATER }] : []),
  ],
});

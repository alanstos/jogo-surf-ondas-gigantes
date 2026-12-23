import { defineConfig, devices } from '@playwright/test';

const launchOptions = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const phone = { ...devices['Pixel 7'], deviceScaleFactor: 1, launchOptions };

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 90_000,
  use: { baseURL: 'http://localhost:4173', actionTimeout: 15_000, launchOptions },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false },
  projects: [
    { name: 'computador', use: { viewport: { width: 960, height: 540 } } },
    { name: 'celular-retrato', use: { ...phone, viewport: { width: 390, height: 844 } } },
    { name: 'celular-paisagem', use: { ...phone, viewport: { width: 844, height: 390 } } },
  ],
});

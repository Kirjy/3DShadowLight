import { defineConfig } from '@playwright/test';

/** Set BASE_URL to test against an already running server (e.g. `npm run dev`). */
const external = process.env.BASE_URL;
const PORT = 5179;

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    viewport: { width: 1400, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: external
    ? undefined
    : {
        command: `npx vite --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: true,
      },
});

import { defineConfig, devices } from '@playwright/test';

// The tests start the app themselves: `npm start` in the root of the repository builds it and serves it on 5500.
// Locally an already running `npm start` is reused; in CI a fresh one is started.
const PORT = 5500;

export default defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        // One time zone for everyone: "today" and the weekdays in the tests mean the same on every machine.
        timezoneId: 'UTC',
        locale: 'ru-RU',
        trace: 'retain-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: {
        command: 'npm start',
        cwd: '..',
        url: `http://127.0.0.1:${PORT}/index.html`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});

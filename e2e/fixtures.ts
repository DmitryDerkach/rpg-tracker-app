import { test as base, type Page } from '@playwright/test';
import { STORAGE_KEY, TrackerPage } from './pages/TrackerPage';

// `tracker` is the page object; the page is not opened yet, so a test can first set the clock or the storage.
export const test = base.extend<{ tracker: TrackerPage }>({
    tracker: async ({ page }, use) => {
        await use(new TrackerPage(page));
    },
});

export { expect } from '@playwright/test';

// Thursday 17 December 2026, 10:00 (the tests run in UTC, see playwright.config.ts)
export const START = new Date('2026-12-17T10:00:00Z');

// Puts a value into the storage before the page's own code runs. The init script runs again on every load, so it
// writes only when the key is empty: a reload must see what the app saved, not the seed.
export async function seedStorage(page: Page, value: unknown): Promise<void> {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    await page.addInitScript(([key, v]) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, v);
    }, [STORAGE_KEY, text] as const);
}

import { expect, type Locator, type Page } from '@playwright/test';

export const STORAGE_KEY = 'rpg_character_data';

// The page of the tracker. Everything is found by data-testid, the way index.html and src/ui.ts promise
// (test/page.test.mjs keeps the two in step), never by CSS classes or the order of elements.
export class TrackerPage {
    readonly level: Locator;
    readonly hp: Locator;
    readonly xp: Locator;
    readonly gold: Locator;
    readonly message: Locator;
    readonly history: Locator;

    constructor(readonly page: Page) {
        this.level = page.getByTestId('level');
        this.hp = page.getByTestId('hp');
        this.xp = page.getByTestId('xp');
        this.gold = page.getByTestId('gold');
        this.message = page.getByTestId('status');
        this.history = page.getByTestId('history-entry');
    }

    // Opens the page and waits until the game has been loaded: the "server" answers after a second, and until then
    // the forms are locked.
    async open(): Promise<void> {
        await this.page.goto('/index.html');
        await this.ready();
    }

    // The fake server answers after half a second, and a page that is reloaded before that loses the change (as a real
    // one would lose a request that did not arrive). Everything that reloads or reads the storage waits for it first.
    async reload(): Promise<void> {
        await this.saved();
        await this.page.reload();
        await this.ready();
    }

    async ready(): Promise<void> {
        await expect(this.page.getByTestId('add-habit-submit')).toBeEnabled();
    }

    // The forms are locked while a save is under way, so "a form can be used" means "nothing is being saved".
    async saved(): Promise<void> {
        await this.ready();
    }

    // A task of the list is found by its title (titles in the tests are unique).
    task(title: string): Locator {
        return this.page.getByTestId('task').filter({ has: this.page.getByTestId('task-title').getByText(title, { exact: true }) });
    }

    async addHabit(title: string, buttons: { up?: boolean; down?: boolean } = {}): Promise<void> {
        const { up = true, down = true } = buttons;
        const form = this.page.locator('#form-habit');
        await form.getByTestId('add-habit-title').fill(title);
        await form.locator('input[name="up"]').setChecked(up);
        await form.locator('input[name="down"]').setChecked(down);
        await form.getByTestId('add-habit-submit').click();
        await expect(this.task(title)).toBeVisible();
        await this.saved();
    }

    // `days`: weekdays as JavaScript counts them (0 = Sunday); by default all seven stay ticked.
    async addDaily(title: string, days?: number[]): Promise<void> {
        const form = this.page.locator('#form-daily');
        await form.getByTestId('add-daily-title').fill(title);
        if (days) {
            for (let d = 0; d <= 6; d++) await form.locator(`input[name="day"][value="${d}"]`).setChecked(days.includes(d));
        }
        await form.getByTestId('add-daily-submit').click();
        await expect(this.task(title)).toBeVisible();
        await this.saved();
    }

    async addTodo(title: string, options: { due?: string; checklist?: string[] } = {}): Promise<void> {
        const form = this.page.locator('#form-todo');
        await form.getByTestId('add-todo-title').fill(title);
        if (options.checklist) await form.getByTestId('add-todo-checklist').fill(options.checklist.join(';'));
        if (options.due) await form.getByTestId('add-todo-due').fill(options.due);
        await form.getByTestId('add-todo-submit').click();
        await expect(this.task(title)).toBeVisible();
        await this.saved();
    }

    async addReward(title: string, cost: number): Promise<void> {
        const form = this.page.locator('#form-reward');
        await form.getByTestId('add-reward-title').fill(title);
        await form.getByTestId('add-reward-cost').fill(String(cost));
        await form.getByTestId('add-reward-submit').click();
        await expect(this.task(title)).toBeVisible();
        await this.saved();
    }

    // Presses "+" and waits for the save to finish (the button is enabled again).
    async plus(title: string): Promise<void> {
        const button = this.task(title).getByTestId('habit-up');
        await button.click();
        await expect(button).toBeEnabled();
    }

    async minus(title: string): Promise<void> {
        const button = this.task(title).getByTestId('habit-down');
        await button.click();
        await expect(button).toBeEnabled();
    }

    async remove(title: string): Promise<void> {
        await this.task(title).getByTestId('delete-task').click();
        await expect(this.task(title)).toHaveCount(0);
        await this.saved();
    }

    // What is in the storage right now (the app writes it after every action).
    async stored(): Promise<any> {
        await this.saved();
        return this.page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), STORAGE_KEY);
    }
}

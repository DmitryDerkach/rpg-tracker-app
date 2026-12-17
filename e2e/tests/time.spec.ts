import { START, expect, test } from '../fixtures';

// Time is controlled with page.clock: the browser believes it is Thursday 17 December 2026, 10:00 (UTC), and the
// test moves the clock by hand, so "a night passes" in a moment.

test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: START });
});

test('a daily that is not for a Thursday cannot be ticked; one for Thursday can', async ({ tracker }) => {
    await tracker.open();
    await tracker.addDaily('Понедельник', [1]);
    await tracker.addDaily('Четверг', [4]);
    await expect(tracker.task('Понедельник').getByTestId('daily-check')).toBeDisabled();
    await expect(tracker.task('Понедельник').getByTestId('daily-days')).toHaveText('Пн · сегодня не по расписанию');
    await expect(tracker.task('Четверг').getByTestId('daily-check')).toBeEnabled();
    await expect(tracker.task('Четверг').getByTestId('daily-days')).toHaveText('Чт');
});

test('a to-do past its date is marked overdue, one with a later date is not', async ({ tracker }) => {
    await tracker.open();
    await tracker.addTodo('Налоги', { due: '2026-12-10' });
    await tracker.addTodo('Отчёт', { due: '2026-12-20' });
    await expect(tracker.task('Налоги').getByTestId('todo-due')).toHaveText('срок: 2026-12-10 — просрочено');
    await expect(tracker.task('Отчёт').getByTestId('todo-due')).toHaveText('срок: 2026-12-20');
});

test('a night passes: the daily that was not done costs 8 HP and loses its streak', async ({ tracker }) => {
    await tracker.open();
    await tracker.addDaily('Зарядка');
    await tracker.page.clock.fastForward('24:00:00'); // the page checks the calendar once a minute
    await expect(tracker.hp).toHaveText('42 / 50');
    await expect(tracker.message).toHaveText('Новый день: пропущено ежедневок — 1 (−8 HP).');
    await expect(tracker.task('Зарядка').getByTestId('daily-streak')).toHaveText('серия: 0');
    await expect(tracker.history.first()).toContainText('Пропущена ежедневка «Зарядка» (2026-12-17): −8 HP');
    expect((await tracker.stored()).lastCron).toBe('2026-12-18');
});

test('a daily done in the evening is safe over the night; the streak grows and the bonus comes with it', async ({ tracker }) => {
    await tracker.open();
    await tracker.addDaily('Зарядка');
    const box = () => tracker.task('Зарядка').getByTestId('daily-check');
    await box().click();
    await expect(tracker.xp).toHaveText('15 / 100');
    await tracker.saved(); // a save that is still under way would make the page ignore the night (it is locked)

    await tracker.page.clock.fastForward('24:00:00');
    await expect(box()).not.toBeChecked(); // a new day, the mark is cleared
    await expect(box()).toBeEnabled();
    await expect(tracker.hp).toHaveText('50 / 50');
    await expect(tracker.task('Зарядка').getByTestId('daily-streak')).toHaveText('серия: 1');

    await box().click();
    await expect(tracker.task('Зарядка').getByTestId('daily-streak')).toHaveText('серия: 2');
    await expect(tracker.xp).toHaveText('31 / 100'); // 15, then 15 + 1 for the streak
});

test('a week away: every day is charged, and the 7th missed day is the death of the character', async ({ tracker }) => {
    await tracker.open();
    await tracker.addDaily('Зарядка');
    await tracker.addHabit('Вода', { up: true, down: false });
    await tracker.plus('Вода');
    await expect(tracker.gold).toHaveText('2');

    await tracker.page.clock.fastForward(7 * 24 * 60 * 60 * 1000);
    // 7 days x 8 HP = 56 > 50: the character dies on the way, at level 1 the level stays, the gold and the XP are gone
    await expect(tracker.message).toHaveText('Новый день: пропущено ежедневок — 7 (−56 HP). Персонаж погиб: потерян уровень и золото.');
    await expect(tracker.hp).toHaveText('50 / 50');
    await expect(tracker.gold).toHaveText('0');
    await expect(tracker.xp).toHaveText('0 / 100');
    await expect(tracker.level).toHaveText('1');
});

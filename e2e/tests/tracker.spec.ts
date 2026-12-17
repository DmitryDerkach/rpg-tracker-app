import { expect, test } from '../fixtures';

// The first Playwright tests of the project. The test of the old separate repository looked only at the text inside the
// XP span right after a click, so it missed two visible bugs: the line "0 / 100 / 100" and an XP that did not
// survive a reload. These tests look at the whole line and reload the page.

test('a new game: level 1, full health, nothing in the lists, no message', async ({ tracker }) => {
    await tracker.open();
    await expect(tracker.level).toHaveText('1');
    await expect(tracker.hp).toHaveText('50 / 50');
    await expect(tracker.xp).toHaveText('0 / 100');
    await expect(tracker.gold).toHaveText('0');
    await expect(tracker.message).toHaveText('');
    await expect(tracker.page.getByTestId('empty')).toHaveCount(5); // four lists and the history
});

test('a good habit: the whole XP line is "10 / 100", gold 2, and all of it is still there after a reload', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Вода');
    await tracker.plus('Вода');
    await expect(tracker.xp).toHaveText('10 / 100');
    await expect(tracker.gold).toHaveText('2');
    await expect(tracker.task('Вода').getByTestId('habit-counts')).toHaveText('+1 / −0');
    await expect(tracker.history.first()).toContainText('Привычка «Вода»: +10 XP, +2 золота');

    await tracker.reload();
    await expect(tracker.xp).toHaveText('10 / 100');
    await expect(tracker.gold).toHaveText('2');
    await expect(tracker.task('Вода').getByTestId('habit-counts')).toHaveText('+1 / −0');
    expect((await tracker.stored()).hero.xp).toBe(10);
});

test('a bad habit costs 5 HP and is counted', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Сладкое');
    await tracker.minus('Сладкое');
    await expect(tracker.hp).toHaveText('45 / 50');
    await expect(tracker.xp).toHaveText('0 / 100');
    await expect(tracker.task('Сладкое').getByTestId('habit-counts')).toHaveText('+0 / −1');
    await expect(tracker.history.first()).toContainText('Привычка «Сладкое»: −5 HP');
});

test('a habit has only the buttons it was created with', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Только плюс', { up: true, down: false });
    await tracker.addHabit('Только минус', { up: false, down: true });
    await expect(tracker.task('Только плюс').getByTestId('habit-up')).toBeVisible();
    await expect(tracker.task('Только плюс').getByTestId('habit-down')).toHaveCount(0);
    await expect(tracker.task('Только минус').getByTestId('habit-up')).toHaveCount(0);
    await expect(tracker.task('Только минус').getByTestId('habit-down')).toBeVisible();
});

test('ten good habits make a level: 0 / 150 and level 2 after a reload too', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Вода', { up: true, down: false });
    for (let i = 0; i < 10; i++) await tracker.plus('Вода');
    await expect(tracker.level).toHaveText('2');
    await expect(tracker.xp).toHaveText('0 / 150');
    await expect(tracker.history.first()).toContainText('Новый уровень: 2');
    await tracker.reload();
    await expect(tracker.level).toHaveText('2');
    await expect(tracker.xp).toHaveText('0 / 150');
});

test('a daily: 15 XP and 3 gold, a streak of 1, ticked and locked for the rest of the day, also after a reload', async ({ tracker }) => {
    await tracker.open();
    await tracker.addDaily('Зарядка');
    const box = tracker.task('Зарядка').getByTestId('daily-check');
    await expect(box).toBeEnabled();
    await box.click();
    await expect(box).toBeChecked();
    await expect(box).toBeDisabled();
    await expect(tracker.xp).toHaveText('15 / 100');
    await expect(tracker.gold).toHaveText('3');
    await expect(tracker.task('Зарядка').getByTestId('daily-streak')).toHaveText('серия: 1');
    await tracker.reload();
    await expect(tracker.task('Зарядка').getByTestId('daily-check')).toBeChecked();
    await expect(tracker.xp).toHaveText('15 / 100');
});

test('a to-do with a checklist: ticking items gives nothing, finishing it gives 25 XP and 5 gold', async ({ tracker }) => {
    await tracker.open();
    await tracker.addTodo('Почта', { checklist: ['разобрать', 'ответить'] });
    const todo = tracker.task('Почта');
    const items = todo.getByTestId('checklist-item');
    await expect(items).toHaveCount(2);
    await items.first().click();
    await expect(items.first()).toBeChecked();
    await expect(tracker.xp).toHaveText('0 / 100');

    await todo.getByTestId('todo-check').click();
    await expect(tracker.xp).toHaveText('25 / 100');
    await expect(tracker.gold).toHaveText('5');
    await expect(todo.getByTestId('task-title')).toHaveClass(/done/);
    await expect(todo.getByTestId('todo-check')).toBeChecked();
    await expect(todo.getByTestId('todo-check')).toBeDisabled();
    await expect(items.last()).toBeDisabled();
});

test('a reward that costs more than the gold is refused with the numbers; a cheaper one is bought', async ({ tracker }) => {
    await tracker.open();
    await tracker.addReward('Сериал', 20);
    await tracker.task('Сериал').getByTestId('reward-buy').click();
    await expect(tracker.message).toHaveText('Не хватает золота: нужно 20, есть 0.');
    await expect(tracker.gold).toHaveText('0');

    await tracker.addReward('Чай', 2);
    await tracker.addHabit('Вода', { up: true, down: false });
    await tracker.plus('Вода'); // 2 gold
    await expect(tracker.gold).toHaveText('2');
    await tracker.task('Чай').getByTestId('reward-buy').click();
    await expect(tracker.gold).toHaveText('0');
    await expect(tracker.message).toHaveText('');
    await expect(tracker.history.first()).toContainText('Награда «Чай»: −2 золота');
});

test('a task can be deleted, and it stays deleted after a reload', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Лишнее');
    await tracker.remove('Лишнее');
    await tracker.reload();
    await expect(tracker.task('Лишнее')).toHaveCount(0);
    expect((await tracker.stored()).tasks).toEqual([]);
});

test('forms: a refused task says why and keeps what was typed', async ({ tracker }) => {
    await tracker.open();
    const page = tracker.page;
    await page.getByTestId('add-habit-submit').click();
    await expect(tracker.message).toHaveText('Введите название.');

    await page.getByTestId('add-habit-title').fill('Без кнопок');
    await page.locator('#form-habit input[name="up"]').uncheck();
    await page.getByTestId('add-habit-submit').click();
    await expect(tracker.message).toHaveText('Выберите хотя бы одну кнопку: «+» или «−».');
    await expect(page.getByTestId('add-habit-title')).toHaveValue('Без кнопок');

    await page.getByTestId('add-daily-title').fill('Без дней');
    for (let d = 0; d <= 6; d++) await page.locator(`#form-daily input[name="day"][value="${d}"]`).uncheck();
    await page.getByTestId('add-daily-submit').click();
    await expect(tracker.message).toHaveText('Выберите хотя бы один день недели.');

    await page.getByTestId('add-reward-title').fill('Даром');
    await page.getByTestId('add-reward-cost').fill('0');
    await page.getByTestId('add-reward-submit').click();
    await expect(tracker.message).toHaveText('Цена награды — целое число от 1 до 9999.');
    await expect(page.getByTestId('task')).toHaveCount(0);
});

test('a form is emptied after the task was added', async ({ tracker }) => {
    await tracker.open();
    await tracker.addTodo('Почта', { checklist: ['а'], due: '2026-12-20' });
    await expect(tracker.page.getByTestId('add-todo-title')).toHaveValue('');
    await expect(tracker.page.getByTestId('add-todo-checklist')).toHaveValue('');
    await expect(tracker.page.getByTestId('add-todo-due')).toHaveValue('');
    await expect(tracker.task('Почта').getByTestId('todo-due')).toHaveText(/срок: 2026-12-20/);
});

test('what the player types is shown as text and never run as HTML', async ({ tracker }) => {
    const dialogs: string[] = [];
    tracker.page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss(); });
    await tracker.open();
    const nasty = '<img src=x onerror=alert(1)><b>жирный</b>';
    await tracker.addHabit(nasty);
    await expect(tracker.task(nasty).getByTestId('task-title')).toHaveText(nasty);
    await expect(tracker.page.locator('#list-habit img, #list-habit b')).toHaveCount(0);
    await tracker.reload();
    await expect(tracker.task(nasty)).toBeVisible();
    expect(dialogs).toEqual([]);
});

test('the keyboard: Enter on "+" works, and the focus is still on the button after the page is redrawn', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Вода', { up: true, down: false });
    const plus = tracker.task('Вода').getByTestId('habit-up');
    await plus.focus();
    await tracker.page.keyboard.press('Enter');
    await expect(tracker.xp).toHaveText('10 / 100');
    await expect(plus).toBeFocused();
    await tracker.page.keyboard.press('Enter');
    await expect(tracker.xp).toHaveText('20 / 100');
});

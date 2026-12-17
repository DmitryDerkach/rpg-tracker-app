import { START, expect, seedStorage, test } from '../fixtures';

// What the page does with what it finds in the browser storage: an old save, a broken save, a character about to die.

test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: START });
});

test('a save of stage 3 is migrated: the character is kept, health is full, the storage is rewritten in the new form', async ({ page, tracker }) => {
    await seedStorage(page, { level: 3, xp: 40, xpToNextLevel: 225 }); // what the app of stage 3 wrote
    await tracker.open();
    await expect(tracker.level).toHaveText('3');
    await expect(tracker.xp).toHaveText('40 / 225');
    await expect(tracker.hp).toHaveText('50 / 50');
    await expect(tracker.gold).toHaveText('0');
    await expect(tracker.history.first()).toContainText('Сохранение перенесено из версии 1: уровень 3, опыт 40');

    const stored = await tracker.stored();
    expect(stored.version).toBe(2);
    expect(stored.hero).toMatchObject({ level: 3, xp: 40, xpToNextLevel: 225, hp: 50, gold: 0 });

    await tracker.reload(); // the seed does not overwrite what the app has saved since
    await expect(tracker.level).toHaveText('3');
    await expect(tracker.history).toHaveCount(1);
});

for (const [name, saved] of [['not JSON', '{oops'], ['an empty object', '{}'], ['a half game', '{"version":2,"hero":{}}']] as const) {
    test(`a broken save (${name}): a message on the page and a new game that works (the buttons used to do nothing)`, async ({ page, tracker }) => {
        await seedStorage(page, saved);
        await tracker.open();
        await expect(tracker.message).toContainText('Не удалось прочитать сохранение');
        await expect(tracker.level).toHaveText('1');
        await tracker.addHabit('Вода');
        await tracker.plus('Вода');
        await expect(tracker.xp).toHaveText('10 / 100');
        await expect(tracker.message).toHaveText('');
        expect((await tracker.stored()).hero.xp).toBe(10);
    });
}

test('death: at 0 HP a level and all the gold are lost, health is full again', async ({ page, tracker }) => {
    await seedStorage(page, {
        version: 2,
        hero: { name: 'Тестировщик', level: 3, xp: 120, xpToNextLevel: 225, hp: 5, gold: 40 },
        tasks: [{ id: 't1', type: 'habit', title: 'Сладкое', up: false, down: true, countUp: 0, countDown: 0 }],
        history: [],
        lastCron: '2026-12-17',
        nextId: 2,
    });
    await tracker.open();
    await expect(tracker.hp).toHaveText('5 / 50');
    await tracker.minus('Сладкое');
    await expect(tracker.level).toHaveText('2');
    await expect(tracker.xp).toHaveText('0 / 150'); // level 2 costs 150 to the next one
    await expect(tracker.hp).toHaveText('50 / 50');
    await expect(tracker.gold).toHaveText('0');
    await expect(tracker.history.first()).toContainText('Персонаж погиб: уровень 2');
});

test('the save is written after every action (the fake server answers after half a second)', async ({ tracker }) => {
    await tracker.open();
    await tracker.addHabit('Вода');
    expect((await tracker.stored()).tasks).toHaveLength(1);
    await tracker.plus('Вода');
    expect((await tracker.stored()).hero).toMatchObject({ xp: 10, gold: 2 });
});

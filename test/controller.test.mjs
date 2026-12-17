// test/controller.test.mjs
// Stage 4: the game without any HTML (dist/controller.js): load, migrate, act, save, go back when saving fails,
// and the new day. The store, the view and the clock are fakes (test/fakes.mjs); the clock is moved by hand.
// (It replaces test/app.test.mjs of stage 3, which ran app.js on a fake page: the page is now checked in a real
// browser by e2e/.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeStore, FakeView, fakeClock } from './fakes.mjs';
import { GameController } from '../dist/controller.js';
import { newGame } from '../dist/game.js';

const NOW = new Date(2026, 11, 17, 10, 0); // Thursday

async function begin({ stored = null, loadError = null, day = [2026, 12, 17] } = {}) {
    const store = new FakeStore(stored);
    store.loadError = loadError;
    const view = new FakeView();
    const clock = fakeClock(...day);
    const game = new GameController(store, view, clock);
    await game.start();
    return { game, store, view, clock };
}
const habit = (title = 'Вода') => ({ type: 'habit', title, up: true, down: true });
const dailyAll = (title = 'Зарядка') => ({ type: 'daily', title, days: [0, 1, 2, 3, 4, 5, 6] });

test('the first start: a new game on the page, nothing saved yet, no message, the page is not locked', async () => {
    const { view, store } = await begin();
    assert.deepEqual(view.state.hero, { name: 'Тестировщик', level: 1, xp: 0, xpToNextLevel: 100, hp: 50, gold: 0 });
    assert.equal(view.busy, false);
    assert.equal(view.message, '');
    assert.equal(view.today, '2026-12-17');
    assert.equal(store.saves, 0);
});

test('a saved game is loaded on start and is not saved again', async () => {
    const saved = newGame(NOW);
    saved.hero.level = 3; saved.hero.xp = 40; saved.hero.xpToNextLevel = 225;
    const { view, store } = await begin({ stored: saved });
    assert.deepEqual([view.state.hero.level, view.state.hero.xp], [3, 40]);
    assert.equal(store.saves, 0);
});

test('a save of stage 3 is migrated on start and written back as a game of stage 4', async () => {
    const { view, store } = await begin({ stored: { level: 3, xp: 40, xpToNextLevel: 225 } });
    assert.deepEqual([view.state.hero.level, view.state.hero.xp, view.state.hero.hp], [3, 40, 50]);
    assert.equal(store.saves, 1);
    assert.equal(store.stored.version, 2);
    assert.equal(store.stored.hero.level, 3);
    assert.match(view.state.history[0].description, /перенесено из версии 1/);
});

for (const [name, stored, loadError] of [
    ['not a game', {}, null], ['a half game', { version: 2, hero: {} }, null], ['a number', 42, null],
    ['a list', [], null], ['unreadable (the store throws)', null, new Error('Ошибка чтения данных')],
]) {
    test(`a broken save (${name}) -> a message and a new game that works (fix 2026: the buttons did nothing)`, async (t) => {
        t.mock.method(console, 'error', () => {});
        const { game, view, store } = await begin({ stored, loadError });
        assert.match(view.message, /Не удалось прочитать сохранение/);
        assert.equal(view.state.hero.level, 1);
        assert.equal(view.busy, false);
        store.loadError = null;
        assert.equal(await game.addTask(habit()), true);
        assert.equal(store.stored.tasks.length, 1);
        assert.equal(view.message, '', 'a successful save clears the message');
    });
}

test('an action changes the page at once and the store after the save; a good habit gives XP', async () => {
    const { game, view, store } = await begin();
    await game.addTask(habit());
    assert.equal(await game.scoreHabit('t1', 'up'), true);
    assert.equal(view.state.hero.xp, 10);
    assert.equal(store.stored.hero.xp, 10);
    assert.equal(store.saves, 2);
});

test('the page is locked while the save is under way and unlocked after (and nothing is lost on the way)', async () => {
    const { game, view } = await begin();
    const seen = [];
    const render = view.render.bind(view);
    view.render = (state, busy, today) => { seen.push(busy); render(state, busy, today); };
    await game.addTask(habit());
    assert.deepEqual(seen, [true, false]);
});

test('an action that arrives while a save is under way is ignored', async () => {
    const { game, view } = await begin();
    await game.addTask(habit());
    const first = game.scoreHabit('t1', 'up');
    const second = game.scoreHabit('t1', 'up'); // the same click again, before the first save has finished
    assert.deepEqual([await first, await second], [true, false]);
    assert.equal(view.state.hero.xp, 10);
});

test('a refused action (the player\'s mistake) saves nothing, changes nothing and says why', async () => {
    const { game, view, store } = await begin();
    const saves = store.saves;
    assert.equal(await game.scoreHabit('t99', 'up'), false);
    assert.match(view.message, /не найдена/);
    assert.equal(store.saves, saves);
    assert.equal(await game.buyReward('t99'), false);
    assert.equal(view.state.hero.gold, 0);
});

test('a failed save -> back to the last saved state and a message (fix 2026: it failed silently)', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { game, view, store } = await begin();
    await game.addTask(habit());
    await game.scoreHabit('t1', 'up'); // saved: 10 XP
    store.failOnSave = new Error('QuotaExceededError');
    assert.equal(await game.scoreHabit('t1', 'up'), false); // 20 on the page for a moment, the save fails
    assert.equal(view.state.hero.xp, 10, 'back to the last successful save');
    assert.equal(view.state.tasks[0].countUp, 1);
    assert.match(view.message, /Ошибка сохранения: QuotaExceededError/);
    assert.equal(view.busy, false, 'the page is unlocked again');
    store.failOnSave = null;
    assert.equal(await game.scoreHabit('t1', 'up'), true);
    assert.equal(view.state.hero.xp, 20);
    assert.equal(store.stored.hero.xp, 20);
    assert.equal(view.message, '');
});

test('a new day starts when an action comes: the missed daily costs HP, and the action goes on', async () => {
    const { game, view, store, clock } = await begin();
    await game.addTask(dailyAll());
    clock.addDays(1); // Friday
    assert.equal(await game.addTask(habit()), true);
    assert.equal(view.state.hero.hp, 42);
    assert.equal(view.state.tasks[0].streak, 0);
    assert.equal(view.state.lastCron, '2026-12-18');
    assert.match(view.message, /Новый день: пропущено ежедневок — 1 \(−8 HP\)/);
    assert.equal(store.stored.hero.hp, 42, 'the new day is saved together with the action');
});

test('the new day also happens when the action is refused', async () => {
    const { game, view, store, clock } = await begin();
    await game.addTask(dailyAll());
    clock.addDays(1);
    assert.equal(await game.completeTodo('t99'), false);
    assert.match(view.message, /не найдена/, 'the player sees why the action did not work');
    assert.equal(view.state.hero.hp, 42);
    assert.equal(store.stored.hero.hp, 42);
});

test('refresh() starts the new day by itself (a tab left open over midnight) and saves only when something changed', async () => {
    const { game, view, store, clock } = await begin();
    await game.addTask(dailyAll());
    const saves = store.saves;
    assert.equal(await game.refresh(), true);
    assert.equal(store.saves, saves, 'the same day: nothing to save');
    clock.addDays(3);
    await game.refresh();
    assert.equal(store.saves, saves + 1);
    assert.deepEqual([view.state.hero.hp, view.state.lastCron], [26, '2026-12-20']); // the 17th, 18th and 19th missed: 3 x 8
});

test('a daily done before midnight is safe, and can be done again the next day', async () => {
    const { game, view, clock } = await begin();
    await game.addTask(dailyAll());
    await game.completeDaily('t1');
    assert.equal(view.state.tasks[0].done, true);
    clock.addDays(1);
    await game.refresh();
    assert.equal(view.state.hero.hp, 50);
    assert.equal(view.state.tasks[0].done, false);
    assert.equal(view.state.tasks[0].streak, 1);
    await game.completeDaily('t1');
    assert.equal(view.state.tasks[0].streak, 2);
});

test('opening the app after days away with an old save: the roll-over is applied, saved and announced', async () => {
    const saved = newGame(new Date(2026, 11, 14, 10, 0)); // last played on Monday the 14th
    saved.tasks.push({ id: 't1', type: 'daily', title: 'Зарядка', days: [0, 1, 2, 3, 4, 5, 6], done: false, streak: 4 });
    saved.nextId = 2;
    const { view, store } = await begin({ stored: saved }); // today is Thursday the 17th
    assert.equal(view.state.hero.hp, 26); // the 14th, 15th and 16th are gone by: 3 x 8
    assert.equal(view.state.tasks[0].streak, 0);
    assert.match(view.message, /Новый день: пропущено ежедневок — 3 \(−24 HP\)/);
    assert.equal(store.saves, 1);
    assert.equal(store.stored.lastCron, '2026-12-17');
});

test('dying on a new day is announced', async () => {
    const saved = newGame(new Date(2026, 11, 16, 10, 0));
    saved.hero.hp = 5; saved.hero.level = 2; saved.hero.xpToNextLevel = 150;
    saved.tasks.push({ id: 't1', type: 'daily', title: 'Зарядка', days: [0, 1, 2, 3, 4, 5, 6], done: false, streak: 0 });
    saved.nextId = 2;
    const { view } = await begin({ stored: saved });
    assert.match(view.message, /Персонаж погиб/);
    assert.deepEqual([view.state.hero.level, view.state.hero.hp], [1, 50]);
});

test('what the page asks for: delete, checklist, daily and to-do, reward', async () => {
    const { game, view } = await begin();
    await game.addTask({ type: 'todo', title: 'Почта', due: null, checklist: ['а', 'б'] });
    await game.addTask({ type: 'reward', title: 'Сериал', cost: 5 });
    await game.addTask(dailyAll());
    await game.toggleChecklistItem('t1', 0);
    assert.equal(view.state.tasks[0].checklist[0].done, true);
    await game.completeTodo('t1');
    await game.completeDaily('t3');
    assert.deepEqual([view.state.hero.xp, view.state.hero.gold], [40, 8]); // 25 + 15 XP, 5 + 3 gold
    await game.buyReward('t2');
    assert.equal(view.state.hero.gold, 3);
    await game.removeTask('t2');
    assert.deepEqual(view.state.tasks.map((x) => x.id), ['t1', 't3']);
});

test('onAccepted is called as soon as the rule accepts the action, before the save is done (the page clears its form then)', async () => {
    const { game, store } = await begin();
    let release;
    store.save = () => new Promise((resolve) => { release = resolve; }); // a save that is still under way
    let accepted = 0;
    const done = game.addTask(habit(), () => { accepted += 1; });
    assert.equal(accepted, 1, 'called at once, not after the save');
    release();
    assert.equal(await done, true);
    assert.equal(accepted, 1);
});

test('onAccepted is not called when the action is refused', async () => {
    const { game } = await begin();
    let accepted = 0;
    assert.equal(await game.addTask({ type: 'habit', title: '   ', up: true, down: true }, () => { accepted += 1; }), false);
    assert.equal(accepted, 0, 'the form keeps what was typed');
});

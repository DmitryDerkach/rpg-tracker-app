// test/game.test.mjs
// Stage 4: unit tests of the rules of the game (dist/game.js, built from src/game.ts by `npm test`).
// Dates are built from local parts (new Date(2026, 11, 17) is 17 December 2026, a THURSDAY), so nothing depends on the
// time zone of the machine that runs the tests. Expected numbers are worked out by hand in the comments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    RULES, addDays, addTask, buyReward, completeDaily, completeTodo, isDue, isValidDay, localDay, newGame,
    removeTask, rollOver, scoreHabit, toggleChecklistItem, weekdayOf,
} from '../dist/game.js';

const at = (day, hour = 10) => new Date(2026, 11, day, hour, 0); // December 2026
const THU = at(17);
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

// builders: every rule returns a new state, so the tests chain them
function game(day = 17) { return newGame(at(day)); }
function add(state, draft) {
    const r = addTask(state, draft);
    assert.equal(r.error, undefined, r.error);
    return r.state;
}
const habit = (title = 'Вода', up = true, down = true) => ({ type: 'habit', title, up, down });
const daily = (title = 'Зарядка', days = ALL_DAYS) => ({ type: 'daily', title, days });
const todo = (title = 'Почта', due = null, checklist = []) => ({ type: 'todo', title, due, checklist });
const reward = (title = 'Сериал', cost = 20) => ({ type: 'reward', title, cost });
function patchHero(state, patch) { const s = structuredClone(state); Object.assign(s.hero, patch); return s; }
function patchTask(state, id, patch) { const s = structuredClone(state); Object.assign(s.tasks.find((t) => t.id === id), patch); return s; }
const last = (state) => state.history[state.history.length - 1];

/* ------------------------------------------------------------------ days */

test('localDay: local date with leading zeros', () => {
    assert.equal(localDay(new Date(2026, 11, 17, 23, 59)), '2026-12-17');
    assert.equal(localDay(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
});

test('addDays: month, year and leap-year borders, forwards and backwards', () => {
    assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29');
    assert.equal(addDays('2026-02-28', 1), '2026-03-01');
    assert.equal(addDays('2026-03-01', -1), '2026-02-28');
    assert.equal(addDays('2026-12-17', 0), '2026-12-17');
    assert.equal(addDays('2026-12-17', -30), '2026-11-17');
});

test('weekdayOf counts like Date.getDay(): Sunday is 0', () => {
    assert.equal(weekdayOf('2026-12-17'), 4); // Thursday
    assert.equal(weekdayOf('2026-12-20'), 0); // Sunday
    assert.equal(weekdayOf('2026-12-21'), 1); // Monday
    assert.equal(weekdayOf('2026-12-19'), 6); // Saturday
});

test('isValidDay accepts real calendar days only', () => {
    assert.equal(isValidDay('2026-12-17'), true);
    assert.equal(isValidDay('2028-02-29'), true);
    for (const bad of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '17.12.2026', '', 5, null, undefined]) {
        assert.equal(isValidDay(bad), false, String(bad));
    }
});

test('isDue: a daily is due on the weekdays it lists', () => {
    const d = { type: 'daily', days: [1, 4] };
    assert.equal(isDue(d, '2026-12-17'), true); // Thursday
    assert.equal(isDue(d, '2026-12-18'), false); // Friday
});

/* ------------------------------------------------------------------ a new game */

test('a new game: level 1, 0 / 100 XP, full health (50), no gold, nothing in the lists', () => {
    const s = game();
    assert.deepEqual(s.hero, { name: 'Тестировщик', level: 1, xp: 0, xpToNextLevel: 100, hp: 50, gold: 0 });
    assert.deepEqual([s.version, s.tasks, s.history, s.lastCron, s.nextId], [2, [], [], '2026-12-17', 1]);
});

/* ------------------------------------------------------------------ adding and removing */

test('addTask: each kind gets an id, zeroed counters and the fields of its kind', () => {
    let s = game();
    s = add(s, habit('  Вода  '));
    s = add(s, daily('Зарядка', [5, 1, 1, 3]));
    s = add(s, todo('Почта', '2026-12-20', [' а ', '', 'б']));
    s = add(s, reward('Сериал', 20));
    assert.deepEqual(s.tasks, [
        { id: 't1', type: 'habit', title: 'Вода', up: true, down: true, countUp: 0, countDown: 0 },
        { id: 't2', type: 'daily', title: 'Зарядка', days: [1, 3, 5], done: false, streak: 0 },
        { id: 't3', type: 'todo', title: 'Почта', done: false, due: '2026-12-20', checklist: [{ text: 'а', done: false }, { text: 'б', done: false }] },
        { id: 't4', type: 'reward', title: 'Сериал', cost: 20 },
    ]);
    assert.equal(s.nextId, 5);
});

test('addTask: a refused task gives the same state back and a message', () => {
    const s = game();
    const refused = [
        [habit('   '), /название/],
        [habit('я'.repeat(101)), /длиннее 100/],
        [habit('Вода', false, false), /«\+» или «−»/],
        [daily('Зарядка', []), /день недели/],
        [daily('Зарядка', [7]), /Неверный день/],
        [daily('Зарядка', [1.5]), /Неверный день/],
        [todo('Почта', '2026-02-30'), /Неверная дата/],
        [todo('Почта', null, Array.from({ length: 21 }, (_, i) => `п${i}`)), /не больше 20 пунктов/],
        [todo('Почта', null, ['я'.repeat(101)]), /Пункт списка длиннее/],
        [reward('Сериал', 0), /от 1 до 9999/],
        [reward('Сериал', 1.5), /от 1 до 9999/],
        [reward('Сериал', 10000), /от 1 до 9999/],
        [reward('Сериал', NaN), /от 1 до 9999/],
    ];
    for (const [draft, message] of refused) {
        const r = addTask(s, draft);
        assert.match(r.error, message, JSON.stringify(draft));
        assert.equal(r.state, s, 'the state object is the same one');
    }
});

test('addTask: no more than 100 tasks', () => {
    let s = game();
    for (let i = 0; i < RULES.tasksMax; i++) s = add(s, habit(`п${i}`));
    assert.match(addTask(s, habit('лишняя')).error, /Не больше 100/);
});

test('removeTask removes by id and refuses an unknown id', () => {
    let s = add(add(game(), habit('А')), habit('Б'));
    s = removeTask(s, 't1').state;
    assert.deepEqual(s.tasks.map((t) => t.title), ['Б']);
    assert.match(removeTask(s, 't99').error, /не найдена/);
});

test('rules never change the state they are given', () => {
    const s0 = add(add(add(game(), habit()), daily()), todo('Почта', null, ['а']));
    const frozen = JSON.stringify(s0);
    scoreHabit(s0, 't1', 'up', THU); scoreHabit(s0, 't1', 'down', THU); completeDaily(s0, 't2', THU);
    completeTodo(s0, 't3', THU); toggleChecklistItem(s0, 't3', 0); removeTask(s0, 't1');
    rollOver(s0, at(20));
    assert.equal(JSON.stringify(s0), frozen);
});

/* ------------------------------------------------------------------ habits */

test('habit "+": 10 XP and 2 gold, the counter and a history line', () => {
    const s = scoreHabit(add(game(), habit()), 't1', 'up', THU).state;
    assert.deepEqual(s.hero, { name: 'Тестировщик', level: 1, xp: 10, xpToNextLevel: 100, hp: 50, gold: 2 });
    assert.equal(s.tasks[0].countUp, 1);
    assert.deepEqual(last(s), { id: 2, type: 'good', points: 10, description: 'Привычка «Вода»: +10 XP, +2 золота', at: THU.toISOString() });
});

test('habit "−": 5 HP, the counter, no XP and no gold', () => {
    const s = scoreHabit(add(game(), habit()), 't1', 'down', THU).state;
    assert.equal(s.hero.hp, 45);
    assert.equal(s.hero.xp, 0);
    assert.equal(s.hero.gold, 0);
    assert.equal(s.tasks[0].countDown, 1);
    assert.deepEqual([last(s).type, last(s).points, last(s).description], ['bad', 5, 'Привычка «Вода»: −5 HP']);
});

test('a habit without the button asked for, or an unknown habit, is refused', () => {
    const s = add(game(), habit('Только плюс', true, false));
    assert.match(scoreHabit(s, 't1', 'down', THU).error, /нет кнопки «−»/);
    const only = add(game(), habit('Только минус', false, true));
    assert.match(scoreHabit(only, 't1', 'up', THU).error, /нет кнопки «\+»/);
    assert.match(scoreHabit(s, 't7', 'up', THU).error, /не найдена/);
    assert.match(scoreHabit(add(game(), todo()), 't1', 'up', THU).error, /не найдена/, 'a to-do is not a habit');
});

test('a level is gained when the XP is enough, the rest carries over, and the history says so', () => {
    // 95 + 10 = 105: level 2 costs 100, 5 is left, level 3 will cost 150
    const s = scoreHabit(patchHero(add(game(), habit()), { xp: 95 }), 't1', 'up', THU).state;
    assert.deepEqual([s.hero.level, s.hero.xp, s.hero.xpToNextLevel], [2, 5, 150]);
    assert.equal(last(s).description, 'Новый уровень: 2');
    assert.equal(last(s).type, 'good');
});

/* ------------------------------------------------------------------ death */

test('at 0 HP the character dies: a level and all the gold are lost, health is full again', () => {
    let s = add(game(), habit());
    s = patchHero(s, { level: 3, xp: 120, xpToNextLevel: 225, hp: 5, gold: 40 });
    s = scoreHabit(s, 't1', 'down', THU).state;
    // level 2 costs 150 to the next one (100 * 1.5), XP starts again
    assert.deepEqual(s.hero, { name: 'Тестировщик', level: 2, xp: 0, xpToNextLevel: 150, hp: 50, gold: 0 });
    assert.match(last(s).description, /Персонаж погиб: уровень 2/);
    assert.equal(s.history.at(-2).description, 'Привычка «Вода»: −5 HP');
});

test('below 0 HP counts as death too; at level 1 the level stays 1', () => {
    let s = patchHero(add(game(), habit()), { hp: 3, xp: 60, gold: 9 });
    s = scoreHabit(s, 't1', 'down', THU).state;
    assert.deepEqual(s.hero, { name: 'Тестировщик', level: 1, xp: 0, xpToNextLevel: 100, hp: 50, gold: 0 });
});

test('4 HP left is still alive', () => {
    const s = scoreHabit(patchHero(add(game(), habit()), { hp: 9 }), 't1', 'down', THU).state;
    assert.equal(s.hero.hp, 4);
    assert.equal(s.hero.level, 1);
});

/* ------------------------------------------------------------------ dailies */

test('daily: 15 XP and 3 gold, the streak starts, it can be done once a day', () => {
    let s = add(game(), daily('Зарядка', [4]));
    s = completeDaily(s, 't1', THU).state;
    assert.deepEqual([s.hero.xp, s.hero.gold, s.tasks[0].done, s.tasks[0].streak], [15, 3, true, 1]);
    assert.equal(last(s).description, 'Ежедневка «Зарядка» (серия 1): +15 XP, +3 золота');
    assert.match(completeDaily(s, 't1', THU).error, /уже сделана сегодня/);
});

test('daily: +1 XP for every day of the streak, at most +10', () => {
    const base = add(game(), daily('Зарядка', [4]));
    const xpAfter = (streak) => completeDaily(patchTask(base, 't1', { streak }), 't1', THU).state.hero.xp;
    assert.equal(xpAfter(0), 15);
    assert.equal(xpAfter(3), 18);
    assert.equal(xpAfter(10), 25);
    assert.equal(xpAfter(40), 25);
});

test('a daily that is not due today cannot be done', () => {
    const s = add(game(), daily('Зарядка', [1, 2])); // Monday and Tuesday; today is Thursday
    assert.match(completeDaily(s, 't1', THU).error, /не по расписанию/);
    assert.equal(completeDaily(s, 't1', at(21)).error, undefined); // Monday the 21st
});

/* ------------------------------------------------------------------ to-dos, checklists, rewards */

test('to-do: 25 XP and 5 gold once, then it is refused', () => {
    let s = add(game(), todo());
    s = completeTodo(s, 't1', THU).state;
    assert.deepEqual([s.hero.xp, s.hero.gold, s.tasks[0].done], [25, 5, true]);
    assert.equal(last(s).description, 'Задача «Почта»: +25 XP, +5 золота');
    assert.match(completeTodo(s, 't1', THU).error, /уже выполнена/);
});

test('checklist: ticking an item gives nothing, ticking it again undoes it, the to-do can be finished with open items', () => {
    let s = add(game(), todo('Почта', null, ['а', 'б']));
    const before = s.hero;
    s = toggleChecklistItem(s, 't1', 1).state;
    assert.deepEqual(s.tasks[0].checklist.map((i) => i.done), [false, true]);
    assert.deepEqual(s.hero, before);
    assert.equal(s.history.length, 0);
    s = toggleChecklistItem(s, 't1', 1).state;
    assert.deepEqual(s.tasks[0].checklist.map((i) => i.done), [false, false]);
    assert.equal(completeTodo(s, 't1', THU).error, undefined);
});

test('checklist: a wrong index or a finished to-do is refused', () => {
    const s = add(game(), todo('Почта', null, ['а']));
    assert.match(toggleChecklistItem(s, 't1', 3).error, /Пункт списка не найден/);
    assert.match(toggleChecklistItem(s, 't9', 0).error, /не найдена/);
    const done = completeTodo(s, 't1', THU).state;
    assert.match(toggleChecklistItem(done, 't1', 0).error, /уже выполнена/);
});

test('reward: costs gold, goes into the history as info', () => {
    let s = patchHero(add(game(), reward('Сериал', 20)), { gold: 25 });
    s = buyReward(s, 't1', THU).state;
    assert.equal(s.hero.gold, 5);
    assert.deepEqual([last(s).type, last(s).points, last(s).description], ['info', 0, 'Награда «Сериал»: −20 золота']);
});

test('reward: not enough gold is refused with the numbers; exactly enough is fine', () => {
    const s = patchHero(add(game(), reward('Сериал', 20)), { gold: 19 });
    const r = buyReward(s, 't1', THU);
    assert.equal(r.error, 'Не хватает золота: нужно 20, есть 19.');
    assert.equal(r.state, s);
    assert.equal(buyReward(patchHero(s, { gold: 20 }), 't1', THU).state.hero.gold, 0);
});

/* ------------------------------------------------------------------ the history */

test('the history keeps the last 200 lines; the ids keep growing', () => {
    let s = add(game(), habit('Вода', true, false));
    for (let i = 0; i < 250; i++) s = scoreHabit(s, 't1', 'up', THU).state;
    assert.equal(s.history.length, 200);
    assert.equal(s.tasks[0].countUp, 250);
    const ids = s.history.map((e) => e.id);
    assert.deepEqual(ids, [...ids].sort((a, b) => a - b));
    assert.equal(new Set(ids).size, 200);
});

/* ------------------------------------------------------------------ the new day */

test('roll-over: the same day, or a clock that went back, changes nothing (and the same object comes back)', () => {
    const s = add(game(17), daily());
    for (const now of [at(17, 23), at(16)]) {
        const r = rollOver(s, now);
        assert.deepEqual([r.changed, r.missed, r.hpLost, r.died], [false, 0, 0, false]);
        assert.equal(r.state, s);
    }
});

test('roll-over: a due daily that was not done costs 8 HP and loses its streak; the marks are cleared', () => {
    let s = add(game(16), daily('Зарядка', ALL_DAYS));
    s = patchTask(s, 't1', { streak: 5 });
    const r = rollOver(s, at(17));
    assert.deepEqual([r.changed, r.missed, r.hpLost, r.died], [true, 1, 8, false]);
    assert.deepEqual([r.state.hero.hp, r.state.tasks[0].streak, r.state.tasks[0].done, r.state.lastCron], [42, 0, false, '2026-12-17']);
    assert.equal(last(r.state).description, 'Пропущена ежедневка «Зарядка» (2026-12-16): −8 HP');
});

test('roll-over: a daily done on the last day is safe, keeps its streak and starts the new day undone', () => {
    let s = add(game(16), daily('Зарядка', ALL_DAYS));
    s = completeDaily(s, 't1', at(16)).state;
    const r = rollOver(s, at(17));
    assert.deepEqual([r.missed, r.state.hero.hp, r.state.tasks[0].streak, r.state.tasks[0].done], [0, 50, 1, false]);
});

test('roll-over: after days away every due day in between is missed (done on the 14th, away on the 15th and 16th)', () => {
    let s = add(game(14), daily('Зарядка', ALL_DAYS)); // Monday the 14th
    s = completeDaily(s, 't1', at(14)).state;
    const r = rollOver(s, at(17));
    assert.deepEqual([r.missed, r.hpLost, r.state.hero.hp], [2, 16, 34]);
});

test('roll-over: only the due weekdays count (a Monday-only daily, away Monday to Wednesday: one miss)', () => {
    const s = add(game(14), daily('Зарядка', [1]));
    const r = rollOver(s, at(17)); // days 14 (Mon, not done), 15, 16 (not due)
    assert.deepEqual([r.missed, r.state.hero.hp], [1, 42]);
});

test('roll-over: every due daily is charged separately; to-dos and habits are not touched', () => {
    let s = add(add(add(add(game(16), daily('А')), daily('Б')), todo('Почта', '2026-12-01')), habit());
    const r = rollOver(s, at(17));
    assert.deepEqual([r.missed, r.hpLost, r.state.hero.hp], [2, 16, 34]);
    assert.equal(r.state.tasks[2].done, false);
    assert.deepEqual(r.state.tasks[3], s.tasks[3]);
});

test('roll-over: running out of health on the way is death, the rest of the days still count', () => {
    let s = patchHero(add(add(game(16), daily('А')), daily('Б')), { level: 3, xp: 10, xpToNextLevel: 225, hp: 10, gold: 30 });
    const r = rollOver(s, at(17)); // 10 - 8 = 2, then 2 - 8 < 0: dies; level 2, full health
    assert.equal(r.died, true);
    assert.deepEqual(r.state.hero, { name: 'Тестировщик', level: 2, xp: 0, xpToNextLevel: 150, hp: 50, gold: 0 });
    assert.equal(r.missed, 2);
});

test('roll-over: after a very long absence only the last 30 days are charged', () => {
    const s = patchHero(add(newGame(new Date(2026, 0, 1, 10, 0)), daily('Зарядка')), { level: 9, hp: 50 });
    const r = rollOver(s, at(17));
    assert.equal(r.missed, RULES.catchUpDays);
    assert.equal(r.state.lastCron, '2026-12-17');
});

test('roll-over: a weekday schedule is read in the local calendar (Sunday the 20th, then Monday the 21st)', () => {
    let s = add(game(20), daily('Воскресная', [0]));
    s = completeDaily(s, 't1', at(20)).state; // done on Sunday
    assert.equal(rollOver(s, at(21)).missed, 0);
    assert.equal(rollOver(s, at(27)).missed, 0, 'Sunday the 27th is today, not gone by; the 20th was done, 21-26 are not Sundays');
    assert.equal(rollOver(s, at(28)).missed, 1, 'Sunday the 27th was missed');
});

test('roll-over: a task added during the day is charged like any other when the day ends', () => {
    const s = add(game(17), daily('Зарядка'));
    assert.equal(rollOver(s, at(18)).missed, 1);
});

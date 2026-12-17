// test/save.test.mjs
// Stage 4: what may be read back from the storage (dist/save.js): the type guards and the migration of a save of stage 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCharacterStats, isGameState, migrateSave } from '../dist/save.js';
import { addTask, completeDaily, completeTodo, newGame, rollOver, scoreHabit, buyReward } from '../dist/game.js';

const NOW = new Date(2026, 11, 17, 10, 0);

// a game with one task of every kind and some history
function played() {
    let s = newGame(NOW);
    for (const draft of [
        { type: 'habit', title: 'Вода', up: true, down: true },
        { type: 'daily', title: 'Зарядка', days: [0, 1, 2, 3, 4, 5, 6] },
        { type: 'todo', title: 'Почта', due: '2026-12-20', checklist: ['а'] },
        { type: 'reward', title: 'Сериал', cost: 2 },
    ]) s = addTask(s, draft).state;
    s = scoreHabit(s, 't1', 'up', NOW).state;
    s = scoreHabit(s, 't1', 'down', NOW).state;
    s = completeDaily(s, 't2', NOW).state;
    s = completeTodo(s, 't3', NOW).state;
    return buyReward(s, 't4', NOW).state;
}

test('isCharacterStats accepts only whole positive numbers in the right places (the check of stage 3)', () => {
    assert.equal(isCharacterStats({ level: 1, xp: 0, xpToNextLevel: 100 }), true);
    assert.equal(isCharacterStats({ level: 7, xp: 12, xpToNextLevel: 1139, extra: 'ignored' }), true);
    assert.equal(isCharacterStats(null), false);
    assert.equal(isCharacterStats([]), false);
    assert.equal(isCharacterStats({}), false);
    assert.equal(isCharacterStats({ level: 0, xp: 0, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: -5, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: 0, xpToNextLevel: 0 }), false);
    assert.equal(isCharacterStats({ level: 1.5, xp: 0, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: '0', xpToNextLevel: 100 }), false);
});

test('a new game, and a game that has been played, are valid - also after a trip through JSON', () => {
    assert.equal(isGameState(newGame(NOW)), true);
    const s = played();
    assert.equal(isGameState(s), true);
    assert.equal(isGameState(JSON.parse(JSON.stringify(s))), true);
});

test('every state the rules produce is valid (a day later with a missed daily, and after death)', () => {
    const s = played();
    assert.equal(isGameState(rollOver(s, new Date(2026, 11, 19, 10, 0)).state), true);
    const dying = structuredClone(s);
    dying.hero.hp = 1;
    assert.equal(isGameState(scoreHabit(dying, 't1', 'down', NOW).state), true);
});

function broken(mutate) { const s = structuredClone(played()); mutate(s); return s; }

test('isGameState rejects what is not a game of version 2', () => {
    const cases = {
        'null': null, 'an array': [], 'a number': 42, 'a text': 'game', 'an empty object': {},
        'version 1': { version: 1 }, 'version 3': broken((s) => { s.version = 3; }),
        'no hero': broken((s) => { delete s.hero; }),
        'level 0': broken((s) => { s.hero.level = 0; }),
        'a fractional xp': broken((s) => { s.hero.xp = 1.5; }),
        'hp 0 (a dead character is never saved)': broken((s) => { s.hero.hp = 0; }),
        'hp above the maximum': broken((s) => { s.hero.hp = 51; }),
        'negative gold': broken((s) => { s.hero.gold = -1; }),
        'a name that is a number': broken((s) => { s.hero.name = 7; }),
        'tasks that are not a list': broken((s) => { s.tasks = {}; }),
        'an unknown kind of task': broken((s) => { s.tasks[0].type = 'quest'; }),
        'a habit without counters': broken((s) => { delete s.tasks[0].countUp; }),
        'a habit whose button is not a boolean': broken((s) => { s.tasks[0].up = 'yes'; }),
        'a daily with no days': broken((s) => { s.tasks[1].days = []; }),
        'a daily with day 7': broken((s) => { s.tasks[1].days = [7]; }),
        'a daily with a negative streak': broken((s) => { s.tasks[1].streak = -1; }),
        'a to-do with an impossible date': broken((s) => { s.tasks[2].due = '2026-13-01'; }),
        'a to-do whose checklist has a wrong item': broken((s) => { s.tasks[2].checklist = [{ text: 1, done: false }]; }),
        'a reward that costs nothing': broken((s) => { s.tasks[3].cost = 0; }),
        'two tasks with one id': broken((s) => { s.tasks[1].id = s.tasks[0].id; }),
        'a history line of an unknown type': broken((s) => { s.history[0].type = 'neutral'; }),
        'a history line without a time': broken((s) => { delete s.history[0].at; }),
        'a wrong last day': broken((s) => { s.lastCron = '17.12.2026'; }),
        'a next id of 0': broken((s) => { s.nextId = 0; }),
    };
    for (const [name, value] of Object.entries(cases)) assert.equal(isGameState(value), false, name);
});

test('migrateSave: a game of version 2 is taken as it is', () => {
    const s = played();
    const r = migrateSave(s, NOW);
    assert.equal(r.state, s);
    assert.equal(r.migrated, false);
});

test('migrateSave: a save of stage 3 becomes a game: the character is kept, health is full, a history line says so', () => {
    const r = migrateSave({ level: 4, xp: 33, xpToNextLevel: 337 }, NOW);
    assert.equal(r.migrated, true);
    assert.deepEqual(r.state.hero, { name: 'Тестировщик', level: 4, xp: 33, xpToNextLevel: 337, hp: 50, gold: 0 });
    assert.deepEqual([r.state.version, r.state.tasks, r.state.lastCron, r.state.nextId], [2, [], '2026-12-17', 2]);
    assert.equal(r.state.history.length, 1);
    assert.deepEqual([r.state.history[0].id, r.state.history[0].type, r.state.history[0].at], [1, 'info', NOW.toISOString()]);
    assert.match(r.state.history[0].description, /перенесено из версии 1: уровень 4, опыт 33/);
    assert.equal(isGameState(r.state), true);
});

test('migrateSave: anything else is not a save (null tells the app to start again and say so)', () => {
    for (const bad of [{}, 'text', 42, [], true, { level: '1', xp: 0, xpToNextLevel: 100 }, { version: 2, hero: {} }, { version: 3 }]) {
        assert.equal(migrateSave(bad, NOW), null, JSON.stringify(bad));
    }
});

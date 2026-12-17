// test/api.test.mjs
// 2026: unit tests of the fake server (dist/api.js): localStorage with a delay.
// Stage 4: the check of the shape of a save moved to save.ts (test/save.test.mjs); the "server" only stores JSON.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { FakeStorage } from './fakes.mjs';
import { ApiService, STORAGE_KEY } from '../dist/api.js';
import { newGame } from '../dist/game.js';

ApiService.readDelayMs = 0;
ApiService.saveDelayMs = 0;

const game = () => newGame(new Date(2026, 11, 17, 10, 0));

beforeEach(() => {
    globalThis.localStorage = new FakeStorage();
});

test('the delays of the fake network stay 1000 ms (read) and 500 ms (save) in the app', async () => {
    const fresh = await import('../dist/api.js?defaults');
    assert.equal(fresh.ApiService.readDelayMs, 1000);
    assert.equal(fresh.ApiService.saveDelayMs, 500);
});

test('the storage key is the one of stage 3, so an old save is found', () => {
    assert.equal(STORAGE_KEY, 'rpg_character_data');
});

test('nothing saved yet -> status ok and data null', async () => {
    assert.deepEqual(await ApiService.getSave(), { status: 'ok', data: null });
});

test('save, then load returns the same game', async () => {
    const state = game();
    assert.deepEqual(await ApiService.saveGame(state), { status: 'ok' });
    assert.equal(localStorage.getItem(STORAGE_KEY), JSON.stringify(state));
    assert.deepEqual(await ApiService.getSave(), { status: 'ok', data: state });
});

test('load returns whatever is stored, unchecked: the meaning is decided by save.ts', async () => {
    localStorage.setItem(STORAGE_KEY, '{"level":3,"xp":40,"xpToNextLevel":225}'); // a save of stage 3
    assert.deepEqual(await ApiService.getSave(), { status: 'ok', data: { level: 3, xp: 40, xpToNextLevel: 225 } });
    localStorage.setItem(STORAGE_KEY, '[1,2,3]');
    assert.deepEqual(await ApiService.getSave(), { status: 'ok', data: [1, 2, 3] });
});

test('saving never fails on purpose any more (fix 2026: it failed when Math.random() < 0.1)', async (t) => {
    t.mock.method(Math, 'random', () => 0.01);
    assert.deepEqual(await ApiService.saveGame(game()), { status: 'ok' });
    assert.equal(localStorage.getItem(STORAGE_KEY), JSON.stringify(game()));
});

test('a real storage error (e.g. a full storage) still rejects the promise', async () => {
    localStorage.failOnSet = new Error('QuotaExceededError');
    await assert.rejects(ApiService.saveGame(game()), /QuotaExceededError/);
});

test('a saved value that is not JSON -> "Ошибка чтения данных"', async () => {
    localStorage.setItem(STORAGE_KEY, '{oops');
    await assert.rejects(ApiService.getSave(), /Ошибка чтения данных/);
});

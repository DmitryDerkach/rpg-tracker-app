// test/api.test.mjs
// 2026: unit tests of the fake server (dist/api.js): localStorage with a delay, the check of the saved data.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { FakeStorage } from './fakes.mjs';
import { ApiService, STORAGE_KEY, isCharacterStats } from '../dist/api.js';

ApiService.readDelayMs = 0;
ApiService.saveDelayMs = 0;

beforeEach(() => {
    globalThis.localStorage = new FakeStorage();
});

test('the delays of the fake network stay 1000 ms (read) and 500 ms (save) in the app', async () => {
    const fresh = await import('../dist/api.js?defaults');
    assert.equal(fresh.ApiService.readDelayMs, 1000);
    assert.equal(fresh.ApiService.saveDelayMs, 500);
});

test('nothing saved yet -> status ok and data null', async () => {
    assert.deepEqual(await ApiService.getCharacter(), { status: 'ok', data: null });
});

test('save, then load returns the same stats', async () => {
    const stats = { level: 3, xp: 40, xpToNextLevel: 225 };
    assert.deepEqual(await ApiService.saveCharacter(stats), { status: 'ok' });
    assert.equal(localStorage.getItem(STORAGE_KEY), JSON.stringify(stats));
    assert.deepEqual(await ApiService.getCharacter(), { status: 'ok', data: stats });
});

test('saving never fails on purpose any more (fix 2026: it failed when Math.random() < 0.1)', async (t) => {
    t.mock.method(Math, 'random', () => 0.01);
    const stats = { level: 1, xp: 20, xpToNextLevel: 100 };
    assert.deepEqual(await ApiService.saveCharacter(stats), { status: 'ok' });
    assert.equal(localStorage.getItem(STORAGE_KEY), JSON.stringify(stats));
});

test('a real storage error (e.g. a full storage) still rejects the promise', async () => {
    localStorage.failOnSet = new Error('QuotaExceededError');
    await assert.rejects(ApiService.saveCharacter({ level: 1, xp: 0, xpToNextLevel: 100 }), /QuotaExceededError/);
});

test('a saved value that is not JSON -> "Ошибка чтения данных"', async () => {
    localStorage.setItem(STORAGE_KEY, '{oops');
    await assert.rejects(ApiService.getCharacter(), /Ошибка чтения данных/);
});

test('JSON of a wrong shape is rejected too (fix 2026: `as CharacterStats` checked nothing)', async () => {
    for (const bad of ['{}', '{"level":"2","xp":0,"xpToNextLevel":150}', '[1,2,3]', '42', '"text"']) {
        localStorage.setItem(STORAGE_KEY, bad);
        await assert.rejects(ApiService.getCharacter(), /Ошибка чтения данных/, bad);
    }
});

test('isCharacterStats accepts only whole positive numbers in the right places', () => {
    assert.equal(isCharacterStats({ level: 1, xp: 0, xpToNextLevel: 100 }), true);
    assert.equal(isCharacterStats({ level: 7, xp: 12, xpToNextLevel: 1139, extra: 'ignored' }), true);
    assert.equal(isCharacterStats(null), false);
    assert.equal(isCharacterStats({}), false);
    assert.equal(isCharacterStats({ level: 0, xp: 0, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: -5, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: 0, xpToNextLevel: 0 }), false);
    assert.equal(isCharacterStats({ level: 1.5, xp: 0, xpToNextLevel: 100 }), false);
    assert.equal(isCharacterStats({ level: 1, xp: '0', xpToNextLevel: 100 }), false);
});

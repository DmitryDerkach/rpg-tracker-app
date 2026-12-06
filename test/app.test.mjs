// test/app.test.mjs
// 2026: the whole app (dist/app.js + ui.js + api.js + character.js) on a fake page.
// Every test imports app.js with its own ?query, so the module runs again with a fresh page and storage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FakeStorage, fakeDocument } from './fakes.mjs';
import { ApiService, STORAGE_KEY } from '../dist/api.js';

ApiService.readDelayMs = 0;
ApiService.saveDelayMs = 0;

let run = 0;
async function startApp(saved) {
    globalThis.localStorage = new FakeStorage(saved === undefined ? {} : { [STORAGE_KEY]: saved });
    globalThis.document = fakeDocument();
    const page = globalThis.document.elements;
    const app = await import(`../dist/app.js?run=${++run}`);
    await app.ready;
    return {
        page,
        level: () => page['level-display'].textContent,
        xp: () => page['xp-display'].textContent,
        message: () => page['status-message'].textContent,
        good: () => page['btn-good'].click(),
        bad: () => page['btn-bad'].click(),
        saved: () => JSON.parse(localStorage.getItem(STORAGE_KEY)),
    };
}

test('first start: level 1, "0 / 100", buttons enabled, no message', async (t) => {
    t.mock.method(console, 'error', () => {});
    const app = await startApp();
    assert.equal(app.level(), '1');
    assert.equal(app.xp(), '0 / 100');
    assert.equal(app.page['btn-good'].disabled, false);
    assert.equal(app.page['btn-bad'].disabled, false);
    assert.equal(app.message(), '');
});

test('five good deeds -> level 2 and "0 / 150" on the page and in the storage', async () => {
    const app = await startApp();
    for (let i = 0; i < 5; i++) await app.good();
    assert.equal(app.level(), '2');
    assert.equal(app.xp(), '0 / 150');
    assert.deepEqual(app.saved(), { level: 2, xp: 0, xpToNextLevel: 150 });
    await app.bad();
    assert.equal(app.xp(), '0 / 150');
});

test('the saved character is loaded on start', async () => {
    const app = await startApp('{"level":3,"xp":40,"xpToNextLevel":225}');
    assert.equal(app.level(), '3');
    assert.equal(app.xp(), '40 / 225');
    await app.bad();
    assert.deepEqual(app.saved(), { level: 3, xp: 30, xpToNextLevel: 225 });
});

for (const broken of ['{oops', '{}']) {
    test(`a broken save (${broken}) -> a message and a new character that works (fix 2026: buttons did nothing)`, async (t) => {
        t.mock.method(console, 'error', () => {});
        const app = await startApp(broken);
        assert.match(app.message(), /Не удалось прочитать сохранение/);
        assert.equal(app.level(), '1');
        assert.equal(app.xp(), '0 / 100');
        await app.good();
        assert.equal(app.xp(), '20 / 100');
        assert.deepEqual(app.saved(), { level: 1, xp: 20, xpToNextLevel: 100 });
        assert.equal(app.message(), '', 'a successful save clears the message');
    });
}

test('a failed save -> the XP goes back to the saved value and a message (fix 2026: it failed silently)', async (t) => {
    t.mock.method(console, 'error', () => {});
    const app = await startApp('{"level":1,"xp":40,"xpToNextLevel":100}');
    await app.good(); // saved: 60
    localStorage.failOnSet = new Error('QuotaExceededError');
    await app.good(); // 80 on the page for a moment, the save fails
    assert.equal(app.xp(), '60 / 100', 'back to the last successful save, not to the loaded one');
    assert.match(app.message(), /Ошибка сохранения: QuotaExceededError/);
    assert.equal(app.page['btn-good'].disabled, false, 'the buttons are enabled again');
    localStorage.failOnSet = null;
    await app.good();
    assert.equal(app.xp(), '80 / 100');
    assert.deepEqual(app.saved(), { level: 1, xp: 80, xpToNextLevel: 100 });
    assert.equal(app.message(), '');
});

test('index.html: nothing after the XP span (fix 2026: the page showed "0 / 100 / 100")', async () => {
    const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /<span id="xp-display">0 \/ 100<\/span><\/p>/);
    assert.match(html, /id="status-message"/);
    assert.match(html, /<script type="module" src="\.\/dist\/app\.js"><\/script>/);
});

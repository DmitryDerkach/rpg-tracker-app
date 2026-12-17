// test/page.test.mjs
// Stage 4: index.html and the code that draws on it must agree. ui.ts looks elements up by id when it starts (and
// throws when one is missing); a typo in either file would only show in a browser. This test finds the ids in the
// built dist/ui.js and checks them against the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const ui = await readFile(new URL('../dist/ui.js', import.meta.url), 'utf8');

test('every id that ui.ts looks up exists in index.html exactly once', () => {
    const ids = [...ui.matchAll(/byId\('([^']+)'\)/g)].map((m) => m[1]);
    assert.ok(ids.length >= 14, `found only ${ids.length} ids in dist/ui.js`);
    for (const id of ids) {
        const found = html.match(new RegExp(`\\bid="${id}"`, 'g')) ?? [];
        assert.equal(found.length, 1, `id "${id}" appears ${found.length} times in index.html`);
    }
});

test('index.html: the XP line has nothing after the span (fix 2026: the page showed "0 / 100 / 100")', () => {
    assert.match(html, /Опыт \(XP\): <span id="xp-display" data-testid="xp">0 \/ 100<\/span>/);
    assert.doesNotMatch(html, /<\/span>\s*\/ 100/);
});

test('index.html: the message line, the four forms with their fields, and the script', () => {
    assert.match(html, /id="status-message" role="status"/);
    for (const form of ['habit', 'daily', 'todo', 'reward']) {
        assert.match(html, new RegExp(`id="form-${form}"`), form);
        assert.match(html, new RegExp(`data-testid="add-${form}-title"`), form);
        assert.match(html, new RegExp(`data-testid="add-${form}-submit"`), form);
    }
    assert.match(html, /name="day" value="0" checked/);
    assert.equal((html.match(/name="day"/g) ?? []).length, 7, 'seven weekdays');
    assert.match(html, /<script type="module" src="\.\/dist\/app\.js"><\/script>/);
});

test('every data-testid that ui.ts puts on the page is listed here, so e2e/ and the page do not drift apart', () => {
    const used = new Set([...ui.matchAll(/'data-testid': '([^']+)'/g)].map((m) => m[1]));
    for (const id of ['task', 'task-title', 'habit-up', 'habit-down', 'habit-counts', 'daily-check', 'daily-streak', 'daily-days',
        'todo-check', 'todo-due', 'checklist', 'checklist-item', 'reward-buy', 'delete-task', 'history-entry', 'empty']) {
        assert.ok(used.has(id) || ui.includes(`'${id}'`), `data-testid "${id}" is not in ui.js`);
    }
});

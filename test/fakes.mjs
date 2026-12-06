// test/fakes.mjs
// 2026: minimal stand-ins for the browser APIs the app uses (localStorage and a few DOM elements),
// so the compiled code in dist/ runs under Node's built-in test runner without jsdom or a browser.
// The real page in a real browser is checked by CI (the site is served and fetched); end-to-end browser tests are
// planned in this repository (e2e/).

export class FakeStorage {
    constructor(initial = {}) {
        this.map = new Map(Object.entries(initial));
        this.failOnSet = null; // an Error to throw from setItem (e.g. a full storage)
    }
    getItem(key) {
        return this.map.has(key) ? this.map.get(key) : null;
    }
    setItem(key, value) {
        if (this.failOnSet) throw this.failOnSet;
        this.map.set(key, String(value));
    }
    removeItem(key) {
        this.map.delete(key);
    }
    clear() {
        this.map.clear();
    }
}

export class FakeElement {
    constructor(id, textContent = '') {
        this.id = id;
        this.textContent = textContent;
        this.disabled = false;
        this.listeners = [];
    }
    addEventListener(type, fn) {
        if (type === 'click') this.listeners.push(fn);
    }
    // Returns a promise that settles when every (async) click handler has finished.
    click() {
        if (this.disabled) return Promise.resolve();
        return Promise.all(this.listeners.map((fn) => fn()));
    }
}

// The elements of index.html, with the same ids and initial text.
export function fakeDocument() {
    const elements = {
        'level-display': new FakeElement('level-display', '1'),
        'xp-display': new FakeElement('xp-display', '0 / 100'),
        'btn-good': new FakeElement('btn-good', 'Сделал полезное дело (+20 XP)'),
        'btn-bad': new FakeElement('btn-bad', 'Поддался слабости (-10 XP)'),
        'status-message': new FakeElement('status-message', ''),
    };
    return {
        elements,
        getElementById: (id) => elements[id] ?? null,
    };
}

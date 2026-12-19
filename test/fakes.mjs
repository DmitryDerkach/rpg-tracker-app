// test/fakes.mjs
// 2026: minimal stand-ins for the browser APIs the app uses, so the compiled code in dist/ runs under Node's built-in
// test runner without jsdom or a browser. Stage 4: the page itself (ui.ts) is not run here any more - the game
// (game.ts, controller.ts) takes its store, view and clock as parameters, so the tests pass fakes of those, and the
// real page in a real browser is checked by the end-to-end tests in e2e/.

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

// A store for GameController: keeps the last saved state, can be told to fail.
export class FakeStore {
    constructor(initial = null) {
        this.stored = initial; // what load() returns (anything, unchecked)
        this.failOnSave = null; // an Error to reject save() with
        this.saves = 0;
        this.loadError = null;
    }
    async load() {
        if (this.loadError) throw this.loadError;
        return this.stored;
    }
    async save(state) {
        if (this.failOnSave) throw this.failOnSave;
        this.saves += 1;
        this.stored = structuredClone(state);
    }
}

// A view for GameController: remembers the last thing it was asked to show.
export class FakeView {
    constructor() {
        this.state = null;
        this.busy = null;
        this.today = null;
        this.message = '';
        this.renders = 0;
    }
    render(state, busy, today) {
        this.state = state;
        this.busy = busy;
        this.today = today;
        this.renders += 1;
    }
    showMessage(text) {
        this.message = text;
    }
}

// A clock that is moved by hand. Dates are built from local parts, so the tests do not depend on the time zone.
export function fakeClock(year, month, day, hour = 10, minute = 0) {
    let current = new Date(year, month - 1, day, hour, minute);
    const clock = () => new Date(current);
    clock.set = (y, m, d, h = 10, min = 0) => { current = new Date(y, m - 1, d, h, min); };
    clock.addDays = (n) => { current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + n, current.getHours(), current.getMinutes()); };
    return clock;
}

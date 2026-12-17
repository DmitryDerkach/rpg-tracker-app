# RPG Habit Tracker — from vanilla JavaScript to a habit tracker

[![CI](https://github.com/DmitryDerkach/rpg-tracker-app/actions/workflows/ci.yml/badge.svg)](https://github.com/DmitryDerkach/rpg-tracker-app/actions/workflows/ci.yml)
[![Under the hood](https://img.shields.io/badge/GitHub%20Pages-under%20the%20hood-F4C95D)](https://dmitryderkach.github.io/rpg-tracker-app/under-the-hood.html)
[![The tracker](https://img.shields.io/badge/GitHub%20Pages-open%20the%20tracker-9D8CFF)](https://dmitryderkach.github.io/rpg-tracker-app/)

[![RPG Habit Tracker, under the hood](docs/images/under-the-hood.png)](https://dmitryderkach.github.io/rpg-tracker-app/under-the-hood.html)

A character that grows when you do good things and loses health when you skip them. Since stage 4 it is a small
**habit tracker**: habits, dailies, to-dos and rewards, health, gold, a history, and a new day that costs health for
every daily you did not do. The app has a different real goal: to learn **how real JavaScript and TypeScript
projects are written**, coming from Java — and to have something worth testing with Playwright.

It was built on **11 March 2026, in one morning, in three stages** — one commit each — following a step-by-step
learning plan: vanilla JS → modules and async code → a move to TypeScript. The fourth stage of that plan, a first
Playwright test, was written the same afternoon in a separate repository; it checked only the text inside the XP span
and the screen right after a click, so it missed both visible bugs fixed in the December clean-up, and it was dropped.
In **December 2026** the project got a clean-up (five bugs fixed, unit tests, CI, a page on GitHub Pages) and then
**stage 4**: the tracker, and the end-to-end tests in `e2e/`.

![The tracker](docs/images/tracker.png)

## Two ways to see it work

| | How | What you get |
|---|---|---|
| 🌐 **On GitHub Pages** | [**Under the hood**](https://dmitryderkach.github.io/rpg-tracker-app/under-the-hood.html) · [**the tracker**](https://dmitryderkach.github.io/rpg-tracker-app/) | Every stage as it was committed, JS next to TS, what `tsc` generates, a character card driven by the real `dist/character.js` — and the tracker itself (it keeps its data in your browser) |
| 💻 **On your machine** | `npm ci && npm start` | The tracker on <http://127.0.0.1:5500/> with Node.js 22+. See [How to run](#how-to-run) |

## The stages

| # | Commit | What it adds | What it teaches |
|---|---|---|---|
| 1 | [`9d3677f`](../../commit/9d3677f) 09:39 *initial commit* | `index.html`, `src/character.js`, `src/app.js` | `npm init`, ES modules (`<script type="module">`, `import`/`export`), a class with methods, `this`, the DOM (`getElementById`, `textContent`, `addEventListener`) |
| — | [`1abe8ed`](../../commit/1abe8ed) 09:56 *.gitignore added* | `.gitignore` | `node_modules/` and `.env` stay out of git |
| 2 | [`45f004b`](../../commit/45f004b) 10:32 *JS Project Stage 2* | `src/api.js`, `src/ui.js` | split by responsibility (data / page / wiring), `localStorage` + JSON as a fake server, `setTimeout` as a network delay, `Promise`, `async`/`await`, `try`/`catch`/`finally`, a loading state, an “optimistic UI” |
| 3 | [`9b98d36`](../../commit/9b98d36) 12:18 *JS Project Stage 3* | `tsconfig.json`, `src/*.ts`, `dist/` | TypeScript: `strict`, `rootDir` → `outDir`, `allowJs` for a gradual move, interfaces as DTOs, a generic `ApiResponse<T>` (“like `Response<T>` in Java”), typed fields and methods, `as HTMLButtonElement` |
| 2026 | clean-up | tests, CI, Pages | see [2026 clean-up](#2026-clean-up) |
| 4 | December 2026 | `src/game.ts`, `save.ts`, `controller.ts`, a new `ui.ts`, `e2e/` | a discriminated union and an exhaustive `switch`, pure functions and immutable state, type guards and a migration of saved data, dependency injection (store, view, clock), a fake clock, Playwright with `page.clock` |

> The commit hashes are those after December 2026: the author of the first commit was rewritten to the owner of the
> repository (it had been made on another computer with someone else's git settings). Dates, contents and messages
> are unchanged.

## The game

Everything is a number you can check in `src/game.ts` (`RULES`) and in `test/game.test.mjs`.

| | What it is | What happens |
|---|---|---|
| **Habit** | no schedule; a `+` button, a `−` button, or both | `+`: **10 XP and 2 gold**. `−`: **5 HP** |
| **Daily** | repeats on chosen weekdays; can be done once a day | **15 XP and 3 gold**, +1 XP for every day of the streak (at most +10). A daily that is not for today cannot be ticked |
| **To-do** | happens once; an optional date and a checklist | finishing it: **25 XP and 5 gold**. Ticking checklist items gives nothing by itself. A to-do past its date is marked overdue (and costs nothing) |
| **Reward** | your own, bought with gold | costs the price you set; with too little gold the game says how much is missing |
| **Level** | 100 XP to level 2, then each level costs 1.5 times the one before (rounded down: 100, 150, 225, 337, 505…) | the rest of the XP carries over; several levels can be gained at once |
| **Health** | 50 HP | at **0 HP the character dies**: a level and all the gold are lost, the health is full again (at level 1 only the gold and XP) |
| **A new day** | noticed when the page opens, comes back to the front, or once a minute | every daily that was due on a day gone by and not done costs **8 HP** and loses its streak; the “done” marks are cleared. After a long absence only the last **30** days are charged. Setting the clock back changes nothing |
| **History** | the last 200 events | what you earned, lost, bought, and every missed daily; the page shows the latest 20 |

The text you type is put on the page as text, never as HTML. The progress is in the `localStorage` of your browser
(key `rpg_character_data`), so another browser starts from level 1.

## Under the hood

### Stage 4: four parts and a clock

```mermaid
flowchart LR
    html["index.html<br/>(the page, four forms)"] -->|"script type=module"| app
    subgraph src ["src/ (TypeScript)"]
        app["app.ts<br/>wiring + a calendar check"]
        ui["ui.ts<br/>UIManager: draws the lists,<br/>reads the forms"]
        ctl["controller.ts<br/>GameController: state, save,<br/>rollback, the new day"]
        game["game.ts<br/>the rules: pure functions<br/>(state, id, time) → new state"]
        save["save.ts<br/>type guards + migration<br/>of an old save"]
        ch["character.ts<br/>XP and levels (stage 3)"]
        api["api.ts<br/>ApiService: a fake server"]
        types["types.ts<br/>Task = Habit | Daily | Todo | Reward,<br/>GameState, Action, ..."]
    end
    app --> ui
    app --> ctl
    app --> api
    ctl --> game
    ctl --> save
    game --> ch
    save --> game
    api -->|"setTimeout + JSON"| ls[("localStorage<br/>rpg_character_data")]
    ctl -.->|"Store, View, Clock<br/>(passed in)"| app

    classDef page fill:#FFF3C4,stroke:#C99A2E,color:#3A2A00
    classDef code fill:#E8E4FF,stroke:#6E5BD6,color:#1D1940
    classDef store fill:#D9F5E7,stroke:#2E9E6B,color:#0F3B26
    class html page
    class app,ui,ctl,game,save,ch,api,types code
    class ls store
```

- **`game.ts` has no DOM, no `localStorage` and no clock.** Every rule takes the state, the id of what it applies to and
  the current time, and returns a **new** state (the old one is never changed — `structuredClone` inside) or the old
  state with a message for the player. That is why a test can live through a week in a second.
- **`controller.ts` gets its store, view and clock as parameters.** The tests give it fakes (`test/fakes.mjs`); the page
  gives it `ApiService`, `UIManager` and `() => new Date()`.
- **`Task` is a discriminated union**: `type: 'habit' | 'daily' | 'todo' | 'reward'`. After `switch (task.type)` TypeScript
  knows which other fields exist, and an `unreachable: never` line makes a fifth kind a compile error.
- **`save.ts`** checks what comes out of `localStorage` at run time (`JSON.parse(...) as T` only *promises* a type to the
  compiler). A save of stage 3, a bare `{ level, xp, xpToNextLevel }`, is recognised by its shape and becomes a game of
  stage 4 on the first start; anything else starts a new game with a message on the page.

### One click in stage 4

```mermaid
sequenceDiagram
    actor U as You
    participant UI as ui.ts
    participant C as GameController
    participant G as game.ts
    participant S as ApiService
    participant L as localStorage
    U->>UI: click "+" on a habit
    UI->>C: scoreHabit(id, 'up')
    Note over C: ignored while a save is under way
    C->>G: rollOver(state, now) - is it a new day?
    C->>G: scoreHabit(state, id, 'up', now)
    G-->>C: a NEW state: +10 XP, +2 gold, a history line
    C->>UI: render(state, busy = true) - the new XP is on the page, the page is locked
    C->>S: await saveGame(state)
    S-->>S: setTimeout 500 ms
    S->>L: setItem(JSON)
    S-->>C: resolve({ status: 'ok' })
    C->>UI: render(state, busy = false)
    Note over C,UI: on an error: back to the last saved state and a message on the page
```

The page is locked while the save is under way and the forms are cleared **at once** (not after the save), so what you
type next is not wiped out.

### The code of stages 1 to 3

Stage 3 was three classes and a wiring file; most of it is still there (`Character`, `ApiService`), the page is now
drawn by a bigger `UIManager`, and `app.ts` only wires the parts. What happened on a click in stage 3:

```mermaid
sequenceDiagram
    actor U as You
    participant B as btnGood (UIManager)
    participant A as app.ts
    participant C as Character
    participant S as ApiService
    participant L as localStorage
    U->>B: click "+20 XP"
    B->>A: the click listener
    A->>C: addExperience(20)
    Note over C: while xp >= xpToNextLevel#59; level up, carry the rest over, the next level costs x1.5
    A->>B: updateStats() - the new XP is on the page at once
    A->>B: setLoading(true) - both buttons disabled
    A->>S: await saveCharacter(stats)
    S-->>S: setTimeout 500 ms
    S->>L: setItem(JSON)
    S-->>A: resolve({ status: 'ok' })
    A->>B: setLoading(false)
    Note over A,B: on an error (2026): back to the last saved stats and a message on the page
```

`ApiService` pretends to be a server: every call returns a `Promise` that settles after a delay (1000 ms to load, 500 ms
to save). That is why the code is full of `async`/`await` although there is no network at all — it is written exactly as
it would be for a real API.

### What TypeScript leaves for the browser

The browser cannot run `.ts` files. `npm run build` runs `tsc`, which checks the types and writes plain JavaScript to
`dist/`; `index.html` loads `dist/app.js`. Types exist only while compiling:

| Written (`src/`) | Generated by `tsc` (`dist/`) |
|---|---|
| `types.ts` — interfaces and type aliases | `types.js` — `export {};` (nothing is left) |
| `name: string;` `addExperience(points: number): void` | the same class without the types |
| `import { CharacterStats } from './types.js';` | the import of a type is removed completely |

The imports in `.ts` files end with **`.js`** (`from './character.js'`): they name the file `tsc` will write, because
that is what the browser loads. The page on GitHub Pages shows the generated files next to the sources.

![Stage 2 (JavaScript) next to stage 3 (TypeScript)](docs/images/js-vs-ts.png)

## Project structure

```
rpg-tracker-app/
├── index.html              the page: the hero, four forms and lists, the history (its styles are inside)
├── src/                    TypeScript sources
│   ├── types.ts            stage 3: CharacterStats, ApiResponse<T>, Action, LevelUpRules; stage 4: Task, GameState, ...
│   ├── character.ts        XP and levels (stage 3), xpNeededAt()
│   ├── game.ts             stage 4: the rules, RULES, the calendar helpers, the new day
│   ├── save.ts             stage 4: type guards for the saved data, the migration of a save of stage 3
│   ├── controller.ts       stage 4: GameController (state, save, rollback, the new day)
│   ├── api.ts              the fake server (localStorage + delays)
│   ├── ui.ts               the page: draws the state, reads the forms (textContent only)
│   └── app.ts              the entry point
├── test/                   unit tests (node:test) of the compiled dist/
├── e2e/                    stage 4: Playwright tests (their own package.json) that start the app themselves
├── site/                   build.mjs + under-the-hood.html — the GitHub Pages page
├── scripts/serve.mjs       a static server without dependencies (port 5500)
├── docs/images/            screenshots for this README
├── tsconfig.json
└── package.json            scripts: build, typecheck, test, e2e, site, start
```

`dist/` and `_site/` are generated and are not in git.

## How to run

**Requirements:** [Node.js](https://nodejs.org/) **22 or newer** (CI uses 22 and 24) and a browser.

```bash
npm ci        # installs TypeScript 5.9.3 (the only dependency)
npm start     # tsc -> dist/, builds _site/, serves it on http://127.0.0.1:5500/
```

Open <http://127.0.0.1:5500/>; `Ctrl+C` stops the server. The same commands work in PowerShell, Git Bash, Linux and
macOS.

| Command | What it does |
|---|---|
| `npm start` | build + `_site/` + a web server on port 5500 (another port: `PORT=8080 npm start`, PowerShell: `$env:PORT=8080; npm start`) |
| `npm test` | `tsc`, then 88 unit tests with the built-in runner of Node (`node --test`) |
| `npm run e2e` | the Playwright tests in `e2e/` (first: `npm ci --prefix e2e` and `npx playwright install chromium` in `e2e/`); they start `npm start` themselves, or reuse one that is running |
| `npm run typecheck` | `tsc --noEmit` with `--noUnusedLocals --noUnusedParameters` on top of `strict` |
| `npm run build` | only `tsc`: `src/*.ts` → `dist/*.js` |
| `npm run site` | build + `_site/` (the tracker + `under-the-hood.html`; the stages are read from the git history) |

**Why a server?** `index.html` loads an ES module, and browsers do not load modules from `file://` pages (a CORS
error in the console, the buttons do nothing). Any static server works — `scripts/serve.mjs`, the *Live Server*
extension of VS Code (used in 2026, port 5500 as well), `python -m http.server` — as long as `npm run build` ran first.

**Start over:** the progress is the key `rpg_character_data` in the localStorage of the page — clear the site data
in the browser, or run `localStorage.clear()` in the console.

## Tests

**Unit tests — 88, no test dependencies** (`node:test` on the compiled `dist/`):

| File | Tests | What it checks |
|---|---|---|
| `game.test.mjs` | 37 | every rule with numbers worked out by hand: XP, gold, HP, streaks, death, rewards, checklists, the calendar, the new day (a missed daily, done on the last day, days away, only due weekdays, death on the way, the 30-day limit), and that no rule changes the state it is given |
| `controller.test.mjs` | 18 | load, migration, a broken save, an action and its save, the page locked while saving, a failed save → back to the last saved state, the new day on an action / a refused action / `refresh()`, the form cleared as soon as the task is accepted |
| `save.test.mjs` | 7 | 24 kinds of broken save are rejected; every state the rules produce is accepted; the migration of a save of stage 3 |
| `character.test.mjs` | 10 | the level rules of stage 3 and `xpNeededAt` |
| `api.test.mjs` | 8 | the fake server: delays, storage errors, JSON that is not JSON |
| `page.test.mjs` | 4 | every id `ui.ts` looks up exists in `index.html` exactly once; the XP line; the forms |

**End-to-end tests — 24 (Playwright, Chromium, `e2e/`):** a page object (`pages/TrackerPage.ts`), everything found by
`data-testid`. They look at the **whole** XP line and **reload the page** — the two things the first test of this
project missed. `page.clock` makes the browser believe it is Thursday 17 December 2026 and moves it by a night or a
week; `addInitScript` puts an old save, a broken save or a character with 5 HP into the storage before the page starts.
Covered: every kind of task, the refusals with their messages, deleting, text that is not run as HTML, the keyboard
(Enter on “+” and the focus after the page is redrawn), the new day, death after a week away, the migration.

**Checked by breaking the code:** 23 deliberate mutations of the rules, the controller and the save checks (a wrong
number, `<` instead of `<=`, a removed rollback, a removed check…) — every one makes `npm test` fail; a 24th (the form
ignoring the ticked weekdays) is invisible to unit tests and caught by `e2e/`.

The fake server answers after half a second, and a page reloaded before that loses the change — like a request that
did not arrive. The page object waits for the save before it reloads or reads the storage.

## 2026 clean-up

Early December 2026, before stage 4. **Bugs** (marked `fix 2026` in the code; the stages above show the original):

- **“0 / 100 / 100” on the page.** `index.html` had ` / 100` typed after `<span id="xp-display">`, and
  `UIManager.updateStats` writes the whole “xp / next” into the span — on level 2 the page said “0 / 150 / 100”.
- **Every tenth save was lost, silently.** Stage 2 added `if (Math.random() < 0.1) throw new Error(...)` to practise
  `try`/`catch`; stage 3 dropped the `alert`, so the page showed the new XP, the storage kept the old one, and a reload
  lost it. The fake error is removed. A real storage error (a full storage, storage blocked in a private window) now
  puts the XP back to the last saved value and shows a message on the page.
- **A broken save froze the app.** With `{}` or a non-JSON value under `rpg_character_data`, the start failed before
  the click listeners were added: the buttons looked active and did nothing. `JSON.parse(data) as CharacterStats`
  only *promises* a type to the compiler — a type guard (`isCharacterStats()`, now in `save.ts`) checks the data at run
  time; a broken save starts a new character with a message.
- **One level per call at most.** `addExperience` used `if`, so +400 XP on level 1 gave level 2 with “300 / 150”
  (unreachable with the +20 button, but wrong) — now `while`.
- **`types.ts` declared `CharacterStats` and `ApiResponse` twice** (a copy-paste; TypeScript merges interfaces with the
  same name, so it compiled). `LevelUpRules` was declared “to get rid of magic numbers like 1.5” but never used —
  `Character` now takes its rules from `DEFAULT_RULES = { baseXp: 100, multiplier: 1.5 }`.

**Infrastructure:** unit tests with `node:test`, `npm run typecheck`, CI on Node 22 and 24 (type check, tests, the site,
the server, `git status` clean) and a job that deploys `_site/` to GitHub Pages on every push to `master`; `npm start`
with `scripts/serve.mjs` instead of the Live Server extension; `site/build.mjs` + `under-the-hood.html`;
`ApiService.readDelayMs` / `saveDelayMs` (1000 / 500 ms as before) so the tests can set them to 0; `dist/` out of git;
`package.json` with real scripts and `engines`; a Russian description comment in every source file.

**Stage 4 added to the CI** an `e2e` job (type check of the tests, Playwright on Chromium, the report kept when a test
fails); the Pages job waits for both.

## Known issues (not bugs)

- **No real server.** The data lives only in the browser where you play (localStorage): another browser or device
  starts from level 1.
- **No undo and no editing.** A done daily or to-do stays done until the day changes; a task can be deleted but not
  renamed. A daily created in the evening is charged the next morning like any other.
- **The numbers are fixed.** XP, gold and damage are the same for every task (no “hard” and “easy”); `RULES` is one
  place to change them.
- **Days are the days of the browser's clock.** A trip across time zones can make a day shorter or longer; setting the
  clock back changes nothing.
- The name of the character (`Тестировщик`) is fixed in the code. The page is in Russian; its explanation page is in English.
- While a save is under way (half a second, on purpose) the buttons are locked — it is the “optimistic UI” lesson of
  stage 2, kept.
- TypeScript **5.9.3** (the last 5.x). TypeScript 7 (the native compiler) is out; moving to it is a possible next step.

# RPG Habit Tracker — from vanilla JavaScript to TypeScript

[![CI](https://github.com/DmitryDerkach/rpg-tracker-app/actions/workflows/ci.yml/badge.svg)](https://github.com/DmitryDerkach/rpg-tracker-app/actions/workflows/ci.yml)
[![Under the hood](https://img.shields.io/badge/GitHub%20Pages-under%20the%20hood-F4C95D)](https://dmitryderkach.github.io/rpg-tracker-app/under-the-hood.html)
[![The tracker](https://img.shields.io/badge/GitHub%20Pages-open%20the%20tracker-9D8CFF)](https://dmitryderkach.github.io/rpg-tracker-app/)

[![RPG Habit Tracker, under the hood](docs/images/under-the-hood.png)](https://dmitryderkach.github.io/rpg-tracker-app/under-the-hood.html)

A character gets **+20 XP** for a good deed and loses **10 XP** for a weakness; every next level costs 1.5 times more.
A tiny app with a different real goal: to learn **how real JavaScript and TypeScript projects are written**, coming
from Java, before writing end-to-end tests for it with Playwright.

It was built on **11 March 2026, in one morning, in three stages** — one commit each — following a step-by-step
learning plan: vanilla JS → modules and async code → a move to TypeScript. The fourth stage, the Playwright tests,
lives in its own repository: **[rpg-tracker-qa](https://github.com/DmitryDerkach/rpg-tracker-qa)** (the app and its
tests are kept apart on purpose, like in a real team). In December 2026 the project got a clean-up: five bugs fixed,
unit tests, CI and a page on GitHub Pages.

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

> The commit hashes are those after December 2026: the author of the first commit was rewritten to the owner of the
> repository (it had been made on another computer with someone else's git settings). Dates, contents and messages
> are unchanged.

## Under the hood

### Three classes and a wiring file

```mermaid
flowchart LR
    html["index.html<br/>(the page)"] -->|"script type=module"| app
    subgraph src ["src/ (TypeScript)"]
        app["app.ts<br/>wiring: load, listen, save"]
        ch["Character<br/>the rules: XP, levels"]
        ui["UIManager<br/>the page: show, lock, messages"]
        api["ApiService<br/>a fake server"]
        types["types.ts<br/>CharacterStats, ApiResponse#60;T#62;,<br/>LevelUpRules, Action"]
    end
    app --> ch
    app --> ui
    app --> api
    api -->|"setTimeout + JSON"| ls[("localStorage<br/>rpg_character_data")]
    ch -.->|"uses types"| types
    api -.-> types
    ui -.-> types

    classDef page fill:#FFF3C4,stroke:#C99A2E,color:#3A2A00
    classDef code fill:#E8E4FF,stroke:#6E5BD6,color:#1D1940
    classDef store fill:#D9F5E7,stroke:#2E9E6B,color:#0F3B26
    class html page
    class app,ch,ui,api,types code
    class ls store
```

`Character` knows nothing about the page, `UIManager` knows nothing about the rules, and `ApiService` pretends to be a
server: every call returns a `Promise` that settles after a delay (1000 ms to load, 500 ms to save). That is why
`app.ts` is full of `async`/`await` although there is no network at all — it is written exactly as it would be for a
real API.

### One click, step by step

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

### What TypeScript leaves for the browser

The browser cannot run `.ts` files. `npm run build` runs `tsc`, which checks the types and writes plain JavaScript to
`dist/`; `index.html` loads `dist/app.js`. Types exist only while compiling:

| Written (`src/`) | Generated by `tsc` (`dist/`) |
|---|---|
| `types.ts` — four interfaces | `types.js` — `export {};` (nothing is left) |
| `name: string;` `addExperience(points: number): void` | the same class without the types |
| `import { CharacterStats } from './types.js';` | the import of a type is removed completely |

The imports in `.ts` files end with **`.js`** (`from './character.js'`): they name the file `tsc` will write, because
that is what the browser loads. The page on GitHub Pages shows the generated files next to the sources.

![Stage 2 (JavaScript) next to stage 3 (TypeScript)](docs/images/js-vs-ts.png)

## Project structure

```
rpg-tracker-app/
├── index.html              the page (loads dist/app.js)
├── src/                    TypeScript sources (the code of stage 3 + the 2026 fixes)
│   ├── types.ts            CharacterStats, ApiResponse<T>, Action, LevelUpRules
│   ├── character.ts        the rules
│   ├── api.ts              the fake server (localStorage + delays), isCharacterStats()
│   ├── ui.ts               the page
│   └── app.ts              the entry point
├── test/                   2026: unit tests (node:test) of the compiled dist/
├── site/                   2026: build.mjs + under-the-hood.html — the GitHub Pages page
├── scripts/serve.mjs       2026: a static server without dependencies (port 5500)
├── docs/images/            screenshots for this README
├── tsconfig.json
└── package.json            scripts: build, typecheck, test, site, start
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
| `npm test` | `tsc`, then 23 unit tests with the built-in runner of Node (`node --test`) |
| `npm run typecheck` | `tsc --noEmit` with `--noUnusedLocals --noUnusedParameters` on top of `strict` |
| `npm run build` | only `tsc`: `src/*.ts` → `dist/*.js` |
| `npm run site` | build + `_site/` (the tracker + `under-the-hood.html`; the stages are read from the git history) |

Example of `npm test` (the end):

```
# tests 23
# suites 0
# pass 23
# fail 0
```

**Why a server?** `index.html` loads an ES module, and browsers do not load modules from `file://` pages (a CORS
error in the console, the buttons do nothing). Any static server works — `scripts/serve.mjs`, the *Live Server*
extension of VS Code (used in 2026, port 5500 as well), `python -m http.server` — as long as `npm run build` ran first.

**The end-to-end tests** in [rpg-tracker-qa](https://github.com/DmitryDerkach/rpg-tracker-qa) open
`http://127.0.0.1:5500/index.html`: start the tracker with `npm start` and run them from that repository.

**Start over:** the progress is the key `rpg_character_data` in the localStorage of the page — clear the site data
in the browser, or run `localStorage.clear()` in the console.

## 2026 clean-up

**Bugs** (marked `fix 2026` in the code; the stages above show the original):

- **“0 / 100 / 100” on the page.** `index.html` had ` / 100` typed after `<span id="xp-display">`, and
  `UIManager.updateStats` writes the whole “xp / next” into the span — on level 2 the page said “0 / 150 / 100”.
- **Every tenth save was lost, silently.** Stage 2 added `if (Math.random() < 0.1) throw new Error(...)` to practise
  `try`/`catch`; stage 3 dropped the `alert`, so the page showed the new XP, the storage kept the old one, and a reload
  lost it. The fake error is removed. A real storage error (a full storage, storage blocked in a private window) now
  puts the XP back to the last saved value and shows a message on the page.
- **A broken save froze the app.** With `{}` or a non-JSON value under `rpg_character_data`, the start failed before
  the click listeners were added: the buttons looked active and did nothing. `JSON.parse(data) as CharacterStats`
  only *promises* a type to the compiler — a new type guard `isCharacterStats()` checks the data at run time; a broken
  save starts a new character with a message.
- **One level per call at most.** `addExperience` used `if`, so +400 XP on level 1 gave level 2 with “300 / 150”
  (unreachable with the +20 button, but wrong) — now `while`.
- **`types.ts` declared `CharacterStats` and `ApiResponse` twice** (a copy-paste; TypeScript merges interfaces with the
  same name, so it compiled). `LevelUpRules` was declared “to get rid of magic numbers like 1.5” but never used —
  `Character` now takes its rules from `DEFAULT_RULES = { baseXp: 100, multiplier: 1.5 }`.

**Infrastructure:**

- Unit tests: 23 tests with `node:test` on the compiled `dist/` — `Character` (8), `ApiService` (8) and the whole app on
  a fake page and storage (7, `test/fakes.mjs`); no test dependencies.
- `npm run typecheck`, CI on Node 22 and 24 (type check, tests, the site, the server, `git status` clean) and a job
  that deploys `_site/` to GitHub Pages on every push to `master`.
- `npm start` with `scripts/serve.mjs` instead of the Live Server extension; `site/build.mjs` + `under-the-hood.html`.
- `ApiService.readDelayMs` / `saveDelayMs` (1000 / 500 ms as before) so the tests can set them to 0;
  `app.ts` exports the start promise `ready` for the tests.

**Housekeeping:** `dist/` out of git (built by `tsc`), `.gitignore` for `dist/`, `_site/` and IDE files,
`package.json` (`"type": "module"`, a description, real scripts instead of the npm placeholder, `engines`, no
`"main": "index.js"` that pointed to nothing), a Russian description comment in every source file, this README.

## Known issues (not bugs)

- **No real server.** The data lives only in the browser where you play (localStorage): another browser or device
  starts from level 1.
- **`Action` is declared but unused** — a history of good and bad deeds was planned for later.
- The name of the character (`Тестировщик`) is fixed in the code and not shown on the page; only the “+20” button says
  “Сохраняю...” while saving. Kept as written.
- The page has no styles — it is the stage 3 page as written; the design went into the explanation page.
- TypeScript **5.9.3** (the last 5.x). TypeScript 7 (the native compiler) is out; moving to it is part of the roadmap
  of the next version.

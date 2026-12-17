// src/app.ts

/* Описание (2026): точка входа (контроллер). Загружает персонажа через ApiService, связывает кнопки
   с моделью Character и после каждого действия сохраняет прогресс. index.html подключает собранный dist/app.js.
   Stage 4: this file only wires the parts together (the game is in controller.ts and game.ts, the page in ui.ts)
   and watches the calendar, so that a tab left open over midnight starts the new day. */

import { ApiService } from './api.js';
import { GameController, Store } from './controller.js';
import { UIManager } from './ui.js';

// The "server" of stage 2 as the store of the game
const store: Store = {
    load: async () => (await ApiService.getSave()).data ?? null,
    save: async (state) => { await ApiService.saveGame(state); },
};

const ui = new UIManager(document);
const game = new GameController(store, ui);
ui.bind(game);

// A new day is noticed when the tab comes back to the front and once a minute while it stays open.
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void game.refresh();
});
setInterval(() => { void game.refresh(); }, 60_000);

// 2026: промис запуска экспортируется, чтобы тест мог дождаться окончания загрузки (test/app.test.mjs)
export const ready = game.start();

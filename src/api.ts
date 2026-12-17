// src/api.ts

/* Описание (2026): «сервер» приложения (стадия 2). Настоящего бэкенда нет: данные лежат в localStorage браузера,
   а setTimeout изображает сетевую задержку, чтобы код работал с Promise и async/await, как с настоящим API. */

import { ApiResponse, GameState } from './types.js';

// Stage 4: the key is the same as before, so a save of stage 3 is found and migrated (see save.ts).
export const STORAGE_KEY = 'rpg_character_data';

// Stage 4: the shape check (isCharacterStats of the fix 2026 for stage 3 and its stage 4 relatives) moved to save.ts.
// The "server" only stores and returns JSON; what the JSON means is decided by the code that reads it.

export class ApiService {
    // 2026: задержки «сети» вынесены в поля, чтобы тесты могли их обнулить (в приложении они те же: 1000 и 500 мс)
    static readDelayMs = 1000;
    static saveDelayMs = 500;

    // Stage 4: was getCharacter(). Returns whatever is stored, unchecked (null when nothing is stored yet);
    // only text that is not JSON at all is an error here.
    static getSave(): Promise<ApiResponse<unknown>> {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                try {
                    const data = localStorage.getItem(STORAGE_KEY);
                    const parsed: unknown = data ? JSON.parse(data) : null;
                    resolve({ status: 'ok', data: parsed });
                } catch (error) {
                    reject(new Error("Ошибка чтения данных"));
                }
            }, ApiService.readDelayMs);
        });
    }

    // Здесь мы ничего не возвращаем в data, поэтому передаем void (пустоту). Stage 4: was saveCharacter(CharacterStats).
    static saveGame(game: GameState): Promise<ApiResponse<void>> {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                try {
                    // fix 2026: здесь был искусственный сбой `if (Math.random() < 0.1) throw new Error("Сервер недоступен")`
                    // (на стадии 2 — для тренировки try/catch). Каждое десятое сохранение молча терялось: на экране
                    // новый опыт, после перезагрузки — старый. Сбой убран; try/catch остаётся для настоящих ошибок
                    // localStorage (переполнение, запрет хранилища в приватном режиме).
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
                    resolve({ status: 'ok' });
                } catch (error) {
                    reject(error);
                }
            }, ApiService.saveDelayMs);
        });
    }
}

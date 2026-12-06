// src/api.ts

/* Описание (2026): «сервер» приложения (стадия 2). Настоящего бэкенда нет: данные лежат в localStorage браузера,
   а setTimeout изображает сетевую задержку, чтобы код работал с Promise и async/await, как с настоящим API. */

import { CharacterStats, ApiResponse } from './types.js';

export const STORAGE_KEY = 'rpg_character_data';

// fix 2026: JSON.parse(...) as CharacterStats ничего не проверяет — `as` только обещает компилятору тип.
// Из localStorage мог прийти `{}` или `{"level":"abc"}`: персонаж получал undefined, и приложение падало при старте.
// Type guard проверяет форму данных во время выполнения.
export function isCharacterStats(value: unknown): value is CharacterStats {
    if (typeof value !== 'object' || value === null) return false;
    const v = value as Record<string, unknown>;
    return Number.isInteger(v.level) && (v.level as number) >= 1
        && Number.isInteger(v.xp) && (v.xp as number) >= 0
        && Number.isInteger(v.xpToNextLevel) && (v.xpToNextLevel as number) > 0;
}

export class ApiService {
    // 2026: задержки «сети» вынесены в поля, чтобы тесты могли их обнулить (в приложении они те же: 1000 и 500 мс)
    static readDelayMs = 1000;
    static saveDelayMs = 500;

    // Используем дженерик: Promise вернет ApiResponse, внутри которого будет CharacterStats (или null)
    static getCharacter(): Promise<ApiResponse<CharacterStats | null>> {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                try {
                    const data = localStorage.getItem(STORAGE_KEY);
                    // Явно указываем компилятору тип после парсинга JSON
                    const parsed: unknown = data ? JSON.parse(data) : null;
                    // fix 2026: проверка формы данных (см. isCharacterStats)
                    if (parsed !== null && !isCharacterStats(parsed)) {
                        throw new Error("Сохранение повреждено");
                    }

                    resolve({ status: 'ok', data: parsed });
                } catch (error) {
                    reject(new Error("Ошибка чтения данных"));
                }
            }, ApiService.readDelayMs);
        });
    }

    // Здесь мы ничего не возвращаем в data, поэтому передаем void (пустоту)
    static saveCharacter(characterData: CharacterStats): Promise<ApiResponse<void>> {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                try {
                    // fix 2026: здесь был искусственный сбой `if (Math.random() < 0.1) throw new Error("Сервер недоступен")`
                    // (на стадии 2 — для тренировки try/catch). Каждое десятое сохранение молча терялось: на экране
                    // новый опыт, после перезагрузки — старый. Сбой убран; try/catch остаётся для настоящих ошибок
                    // localStorage (переполнение, запрет хранилища в приватном режиме).
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(characterData));
                    resolve({ status: 'ok' });
                } catch (error) {
                    reject(error);
                }
            }, ApiService.saveDelayMs);
        });
    }
}

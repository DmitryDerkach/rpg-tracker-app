// src/types.ts

/* Описание (2026): типы данных приложения (стадия 3 — миграция на TypeScript).
   Интерфейсы существуют только во время компиляции: в dist/types.js от них ничего не остаётся. */

// 1. Описываем структуру данных персонажа (наш DTO)
export interface CharacterStats {
    level: number;
    xp: number;
    xpToNextLevel: number;
}

// 2. Используем Дженерики (Generics) для ответов сервера
// Прямо как Response<T> в Java!
export interface ApiResponse<T> {
    status: 'ok' | 'error';
    data?: T;         // Поле опционально (знак вопроса)
    error?: string;   // Поле опционально
}

// fix 2026: здесь же второй раз были объявлены CharacterStats и ApiResponse (копия блока выше).
// TypeScript молча сливает одноимённые интерфейсы (declaration merging), поэтому ошибки не было, — копия убрана.

// НОВОЕ: Интерфейс для конкретного действия (пригодится, если захотим делать историю)
// 2026: пока нигде не используется — история действий есть в roadmap (см. README).
export interface Action {
    id: number;
    type: 'good' | 'bad';
    points: number;
    description: string;
}

// НОВОЕ: Правила игры (чтобы избавиться от магических чисел вроде 1.5 в коде)
// 2026: теперь используются в Character (DEFAULT_RULES) — раньше 100 и 1.5 были зашиты в код.
export interface LevelUpRules {
    baseXp: number;
    multiplier: number;
}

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
// Stage 4 (December 2026): now used - one Action is one line of the history. `type` got a third value, 'info', for
// events that are neither good nor bad (a reward bought, a save migrated); `points` is the XP gained for 'good',
// the HP lost for 'bad' and 0 for 'info'.
export interface Action {
    id: number;
    type: 'good' | 'bad' | 'info';
    points: number;
    description: string;
}

// НОВОЕ: Правила игры (чтобы избавиться от магических чисел вроде 1.5 в коде)
// 2026: теперь используются в Character (DEFAULT_RULES) — раньше 100 и 1.5 были зашиты в код.
export interface LevelUpRules {
    baseXp: number;
    multiplier: number;
}

/* ---------------------------------------------------------------------------------------------------------------
   Stage 4 (December 2026): the habit tracker. Everything below is new; the types above are those of stage 3.
   --------------------------------------------------------------------------------------------------------------- */

// A day of the week the way JavaScript counts it: 0 = Sunday ... 6 = Saturday (Date.getDay()).
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// The four kinds of task. `type` is the discriminant: once it is checked, TypeScript knows which other fields exist.
// An exhaustive `switch (task.type)` ending in `const _never: never = task` stops compiling when a fifth kind is added.
interface TaskBase {
    id: string;
    title: string;
}

// A habit has no schedule: press `+` for a good repetition, `-` for a bad one (either button, or both, can be on).
export interface Habit extends TaskBase {
    type: 'habit';
    up: boolean;
    down: boolean;
    countUp: number;
    countDown: number;
}

// A daily repeats on chosen weekdays; `done` is about today only and is cleared by the day roll-over.
export interface Daily extends TaskBase {
    type: 'daily';
    days: Weekday[];
    done: boolean;
    streak: number;
}

export interface ChecklistItem {
    text: string;
    done: boolean;
}

// A to-do happens once. `due` is a local date, 'YYYY-MM-DD'.
export interface Todo extends TaskBase {
    type: 'todo';
    done: boolean;
    due: string | null;
    checklist: ChecklistItem[];
}

// A reward is bought with gold.
export interface Reward extends TaskBase {
    type: 'reward';
    cost: number;
}

export type Task = Habit | Daily | Todo | Reward;
export type TaskType = Task['type'];

// What the form sends: a task without the fields the game fills in (id, counters, streak, done).
export type TaskDraft =
    | { type: 'habit'; title: string; up: boolean; down: boolean }
    | { type: 'daily'; title: string; days: number[] }
    | { type: 'todo'; title: string; due: string | null; checklist: string[] }
    | { type: 'reward'; title: string; cost: number };

export interface Hero extends CharacterStats {
    name: string;
    hp: number;
    gold: number;
}

// One line of the history: an Action plus the moment it happened (ISO 8601).
export interface HistoryEntry extends Action {
    at: string;
}

// The whole saved game. `version` tells it apart from the saves of stage 3, which are a bare CharacterStats.
export interface GameState {
    version: 2;
    hero: Hero;
    tasks: Task[];
    history: HistoryEntry[];
    lastCron: string; // the local day ('YYYY-MM-DD') the dailies' `done` flags belong to
    nextId: number; // one counter for the ids of tasks and of history entries
}

// What a game rule returns: the new state, or the old one and a message for the player (the player's mistake, not a crash).
export interface Outcome {
    state: GameState;
    error?: string;
}

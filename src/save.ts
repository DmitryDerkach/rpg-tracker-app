// src/save.ts

/* Stage 4 (December 2026): what may be read back from localStorage. The browser storage holds whatever was ever
   written there (an old version of the app, a hand-edited value, a half-written one), and `JSON.parse(...) as T` only
   promises the compiler a type. These type guards check the real shape at run time.
   A save is either a game of stage 4 (version 2) or the bare character of stage 3 (version 1, migrated here). */

import { CharacterStats, GameState, Task } from './types.js';
import { DEFAULT_HERO_NAME, RULES, isValidDay, localDay } from './game.js';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

// fix 2026 (stage 3): the shape of the save of stage 3, used to recognise an old save.
export function isCharacterStats(value: unknown): value is CharacterStats {
    if (!isRecord(value)) return false;
    return isInt(value.level, 1) && isInt(value.xp, 0) && isInt(value.xpToNextLevel, 1);
}

function isTask(v: unknown): v is Task {
    if (!isRecord(v) || typeof v.id !== 'string' || typeof v.title !== 'string') return false;
    switch (v.type) {
        case 'habit':
            return typeof v.up === 'boolean' && typeof v.down === 'boolean' && isInt(v.countUp, 0) && isInt(v.countDown, 0);
        case 'daily':
            return Array.isArray(v.days) && v.days.length > 0 && v.days.every((d) => isInt(d, 0, 6))
                && typeof v.done === 'boolean' && isInt(v.streak, 0);
        case 'todo':
            return typeof v.done === 'boolean' && (v.due === null || isValidDay(v.due))
                && Array.isArray(v.checklist)
                && v.checklist.every((c) => isRecord(c) && typeof c.text === 'string' && typeof c.done === 'boolean');
        case 'reward':
            return isInt(v.cost, 1);
        default:
            return false;
    }
}

export function isGameState(value: unknown): value is GameState {
    if (!isRecord(value) || value.version !== 2) return false;
    const h = value.hero;
    if (!isRecord(h) || typeof h.name !== 'string' || !isInt(h.level, 1) || !isInt(h.xp, 0) || !isInt(h.xpToNextLevel, 1)
        || !isInt(h.hp, 1, RULES.maxHp) || !isInt(h.gold, 0)) return false;
    if (!Array.isArray(value.tasks) || !value.tasks.every(isTask)) return false;
    const ids = value.tasks.map((t: Task) => t.id);
    if (new Set(ids).size !== ids.length) return false; // two tasks with one id would make every action ambiguous
    if (!Array.isArray(value.history) || !value.history.every((e) =>
        isRecord(e) && isInt(e.id, 0) && (e.type === 'good' || e.type === 'bad' || e.type === 'info')
        && typeof e.points === 'number' && typeof e.description === 'string' && typeof e.at === 'string')) return false;
    return isValidDay(value.lastCron) && isInt(value.nextId, 1);
}

export interface Migrated {
    state: GameState;
    migrated: boolean; // true when the save came from an older version and has to be written back in the new form
}

// Returns the game for a raw value from the storage, or null when it is neither a version 2 game nor a version 1 save.
export function migrateSave(raw: unknown, now: Date): Migrated | null {
    if (isGameState(raw)) return { state: raw, migrated: false };
    if (isCharacterStats(raw)) {
        const state: GameState = {
            version: 2,
            hero: { name: DEFAULT_HERO_NAME, level: raw.level, xp: raw.xp, xpToNextLevel: raw.xpToNextLevel, hp: RULES.maxHp, gold: 0 },
            tasks: [],
            history: [{ id: 1, type: 'info', points: 0, description: `Сохранение перенесено из версии 1: уровень ${raw.level}, опыт ${raw.xp}`, at: now.toISOString() }],
            lastCron: localDay(now),
            nextId: 2,
        };
        return { state, migrated: true };
    }
    return null;
}

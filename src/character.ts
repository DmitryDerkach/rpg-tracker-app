// src/character.ts

/* Описание (2026): модель персонажа — уровень, опыт и сколько опыта нужно до следующего уровня.
   Чистая логика без DOM и localStorage, поэтому её легко проверять юнит-тестами (test/character.test.mjs). */

// Импортируем наш интерфейс
import { CharacterStats, LevelUpRules } from './types.js'; // Важно: в импортах мы всё равно пишем .js!

// 2026: правила из LevelUpRules вместо чисел 100 и 1.5 прямо в коде (интерфейс был объявлен, но не использовался)
export const DEFAULT_RULES: LevelUpRules = { baseXp: 100, multiplier: 1.5 };

// Stage 4: how much XP the way from `level` to the next one costs. It is the same chain addExperience walks
// (each step is the previous one times the multiplier, rounded down), so after a death the character gets exactly
// the cost it would have had on the way up.
export function xpNeededAt(level: number, rules: LevelUpRules = DEFAULT_RULES): number {
    let needed = rules.baseXp;
    for (let l = 1; l < level; l++) needed = Math.floor(needed * rules.multiplier);
    return needed;
}

export class Character {
    // Явно указываем типы полей класса
    name: string;
    level: number;
    xp: number;
    xpToNextLevel: number;
    rules: LevelUpRules;

    // В конструкторе указываем, что savedData может быть либо типа CharacterStats, либо null
    constructor(name: string, savedData: CharacterStats | null = null, rules: LevelUpRules = DEFAULT_RULES) {
        this.name = name;
        this.rules = rules;

        if (savedData) {
            this.level = savedData.level;
            this.xp = savedData.xp;
            this.xpToNextLevel = savedData.xpToNextLevel;
        } else {
            this.level = 1;
            this.xp = 0;
            this.xpToNextLevel = rules.baseXp;
        }
    }

    // Указываем тип принимаемого параметра (points: number) и тип возвращаемого значения (void)
    addExperience(points: number): void {
        this.xp += points;
        // fix 2026: было `if` — за один вызов поднимался максимум один уровень (400 XP с уровня 1 → уровень 2 и «300 / 150»).
        // `while` переносит остаток, пока его хватает на следующий уровень.
        while (this.xp >= this.xpToNextLevel) {
            this.level += 1;
            this.xp -= this.xpToNextLevel;
            this.xpToNextLevel = Math.floor(this.xpToNextLevel * this.rules.multiplier);
        }
    }

    removeExperience(points: number): void {
        this.xp -= points;
        if (this.xp < 0) this.xp = 0;
    }

    // Указываем, что метод строго возвращает объект структуры CharacterStats
    getStats(): CharacterStats {
        return {
            level: this.level,
            xp: this.xp,
            xpToNextLevel: this.xpToNextLevel
        };
    }
}

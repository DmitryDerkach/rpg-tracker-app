// test/character.test.mjs
// 2026: unit tests of the game rules (dist/character.js, built from src/character.ts by `npm test`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Character, DEFAULT_RULES, xpNeededAt } from '../dist/character.js';

test('a new character starts at level 1 with 0 / 100 XP', () => {
    const hero = new Character('Tester');
    assert.deepEqual(hero.getStats(), { level: 1, xp: 0, xpToNextLevel: 100 });
    assert.equal(hero.name, 'Tester');
});

test('five good deeds (+20 each) reach level 2, the next level costs 1.5 times more', () => {
    const hero = new Character('Tester');
    for (let i = 0; i < 4; i++) hero.addExperience(20);
    assert.deepEqual(hero.getStats(), { level: 1, xp: 80, xpToNextLevel: 100 });
    hero.addExperience(20);
    assert.deepEqual(hero.getStats(), { level: 2, xp: 0, xpToNextLevel: 150 });
});

test('the rest of the XP carries over to the next level', () => {
    const hero = new Character('Tester', { level: 1, xp: 90, xpToNextLevel: 100 });
    hero.addExperience(20);
    assert.deepEqual(hero.getStats(), { level: 2, xp: 10, xpToNextLevel: 150 });
});

test('a big amount of XP raises several levels at once (fix 2026: it used to stop after one)', () => {
    const hero = new Character('Tester');
    hero.addExperience(400); // 400 -> lvl 2 (300 left, needs 150) -> lvl 3 (150 left, needs 225)
    assert.deepEqual(hero.getStats(), { level: 3, xp: 150, xpToNextLevel: 225 });
});

test('a bad deed takes XP away, but never below 0 and never a level', () => {
    const hero = new Character('Tester', { level: 2, xp: 15, xpToNextLevel: 150 });
    hero.removeExperience(10);
    assert.deepEqual(hero.getStats(), { level: 2, xp: 5, xpToNextLevel: 150 });
    hero.removeExperience(10);
    assert.deepEqual(hero.getStats(), { level: 2, xp: 0, xpToNextLevel: 150 });
});

test('saved data restores the character', () => {
    const hero = new Character('Tester', { level: 4, xp: 33, xpToNextLevel: 337 });
    assert.deepEqual(hero.getStats(), { level: 4, xp: 33, xpToNextLevel: 337 });
});

test('the rules come from LevelUpRules (DEFAULT_RULES = 100 and 1.5), other rules can be passed', () => {
    assert.deepEqual(DEFAULT_RULES, { baseXp: 100, multiplier: 1.5 });
    const hero = new Character('Tester', null, { baseXp: 10, multiplier: 2 });
    assert.equal(hero.getStats().xpToNextLevel, 10);
    hero.addExperience(10);
    assert.deepEqual(hero.getStats(), { level: 2, xp: 0, xpToNextLevel: 20 });
});

test('getStats returns a copy: changing it does not change the character', () => {
    const hero = new Character('Tester');
    const stats = hero.getStats();
    stats.xp = 999;
    assert.equal(hero.getStats().xp, 0);
});

// Stage 4: what the way from a level to the next costs - the same chain addExperience walks, so a death takes the
// character back to exactly the price it paid on the way up.
test('xpNeededAt: 100, 150, 225, 337, 505, 757 - each step is 1.5 times the one before, rounded down', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6].map((level) => xpNeededAt(level)), [100, 150, 225, 337, 505, 757]);
});

test('xpNeededAt agrees with what a character really meets on the way up, and takes other rules', () => {
    const hero = new Character('Tester');
    for (let level = 1; level <= 8; level++) {
        assert.equal(hero.getStats().xpToNextLevel, xpNeededAt(level), `level ${level}`);
        hero.addExperience(hero.getStats().xpToNextLevel);
    }
    assert.equal(xpNeededAt(3, { baseXp: 10, multiplier: 2 }), 40);
});

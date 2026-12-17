// src/game.ts

/* Stage 4 (December 2026): the rules of the game, as pure functions. Each rule takes the state, the id of the thing
   it applies to and the current time, and returns a NEW state (the old one is never changed) or the old state with a
   message for the player. No DOM, no localStorage, no clock of its own: the time comes in as a parameter, so a test
   can "live through" a week in a second. */

import { Character, xpNeededAt } from './character.js';
import { Action, Daily, GameState, Outcome, Task, TaskDraft, Weekday } from './types.js';

export const RULES = {
    maxHp: 50,
    habitUp: { xp: 10, gold: 2 }, // the `+` button of a habit
    habitDownHp: 5, // the `-` button of a habit
    daily: { xp: 15, gold: 3, streakBonusMax: 10, missedHp: 8 }, // +1 XP for every day of the streak, at most +10
    todo: { xp: 25, gold: 5 },
    titleMax: 100,
    checklistMax: 20,
    rewardCostMax: 9999,
    tasksMax: 100,
    historyMax: 200,
    catchUpDays: 30, // after a longer absence only the last 30 days are charged
} as const;

export const DEFAULT_HERO_NAME = 'Тестировщик';

/* ---------------------------------------------------------------- days -------------------------------------- */

// Days are plain strings 'YYYY-MM-DD' in the player's local time. Calendar arithmetic goes through UTC, which has no
// daylight-saving shifts, so "the day after" is always exactly one calendar day.
const pad = (n: number, width = 2): string => String(n).padStart(width, '0');
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function localDay(date: Date): string {
    return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidDay(day: unknown): day is string {
    if (typeof day !== 'string') return false;
    const m = DAY.exec(day);
    if (!m) return false;
    const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return t.getUTCFullYear() === Number(m[1]) && t.getUTCMonth() === Number(m[2]) - 1 && t.getUTCDate() === Number(m[3]);
}

export function addDays(day: string, n: number): string {
    const m = DAY.exec(day);
    if (!m) throw new Error(`Not a day: ${day}`);
    const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
    return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function weekdayOf(day: string): Weekday {
    const m = DAY.exec(day);
    if (!m) throw new Error(`Not a day: ${day}`);
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay() as Weekday;
}

export function isDue(daily: Daily, day: string): boolean {
    return daily.days.includes(weekdayOf(day));
}

/* ---------------------------------------------------------------- a new game -------------------------------- */

export function newGame(now: Date, name: string = DEFAULT_HERO_NAME): GameState {
    return {
        version: 2,
        hero: { name, level: 1, xp: 0, xpToNextLevel: xpNeededAt(1), hp: RULES.maxHp, gold: 0 },
        tasks: [],
        history: [],
        lastCron: localDay(now),
        nextId: 1,
    };
}

/* ---------------------------------------------------------------- helpers (they change the copy they get) ---- */

function log(state: GameState, type: Action['type'], points: number, description: string, now: Date): void {
    state.history.push({ id: state.nextId++, type, points, description, at: now.toISOString() });
    if (state.history.length > RULES.historyMax) state.history.splice(0, state.history.length - RULES.historyMax);
}

// XP and gold for a good deed. The level rules are those of stage 3 (the Character class), reused as they are.
function reward(state: GameState, xp: number, gold: number, what: string, now: Date): void {
    const hero = state.hero;
    const levelBefore = hero.level;
    const character = new Character(hero.name, { level: hero.level, xp: hero.xp, xpToNextLevel: hero.xpToNextLevel });
    character.addExperience(xp);
    Object.assign(hero, character.getStats());
    hero.gold += gold;
    log(state, 'good', xp, `${what}: +${xp} XP, +${gold} золота`, now);
    if (hero.level > levelBefore) log(state, 'good', 0, `Новый уровень: ${hero.level}`, now);
}

// Damage. At 0 HP the character dies: a level and all the gold are lost, the health is full again.
function damage(state: GameState, hp: number, what: string, now: Date): boolean {
    const hero = state.hero;
    hero.hp -= hp;
    log(state, 'bad', hp, `${what}: −${hp} HP`, now);
    if (hero.hp > 0) return false;
    hero.level = Math.max(1, hero.level - 1);
    hero.xp = 0;
    hero.xpToNextLevel = xpNeededAt(hero.level);
    hero.gold = 0;
    hero.hp = RULES.maxHp;
    log(state, 'bad', 0, `Персонаж погиб: уровень ${hero.level}, золото потеряно, здоровье восстановлено`, now);
    return true;
}

function findTask<T extends Task['type']>(state: GameState, id: string, type: T): Extract<Task, { type: T }> | undefined {
    return state.tasks.find((t): t is Extract<Task, { type: T }> => t.id === id && t.type === type);
}

const fail = (state: GameState, error: string): Outcome => ({ state, error });

/* ---------------------------------------------------------------- the rules --------------------------------- */

export function addTask(state: GameState, draft: TaskDraft): Outcome {
    const title = draft.title.trim();
    if (!title) return fail(state, 'Введите название.');
    if (title.length > RULES.titleMax) return fail(state, `Название длиннее ${RULES.titleMax} знаков.`);
    if (state.tasks.length >= RULES.tasksMax) return fail(state, `Не больше ${RULES.tasksMax} задач.`);

    const s = structuredClone(state);
    const id = `t${s.nextId++}`;
    let task: Task;
    switch (draft.type) {
        case 'habit':
            if (!draft.up && !draft.down) return fail(state, 'Выберите хотя бы одну кнопку: «+» или «−».');
            task = { id, type: 'habit', title, up: draft.up, down: draft.down, countUp: 0, countDown: 0 };
            break;
        case 'daily': {
            const days = [...new Set(draft.days)].sort((a, b) => a - b);
            if (days.length === 0) return fail(state, 'Выберите хотя бы один день недели.');
            if (!days.every((d): d is Weekday => Number.isInteger(d) && d >= 0 && d <= 6)) return fail(state, 'Неверный день недели.');
            task = { id, type: 'daily', title, days, done: false, streak: 0 };
            break;
        }
        case 'todo': {
            if (draft.due !== null && !isValidDay(draft.due)) return fail(state, 'Неверная дата срока.');
            const items = draft.checklist.map((t) => t.trim()).filter((t) => t.length > 0);
            if (items.length > RULES.checklistMax) return fail(state, `В списке не больше ${RULES.checklistMax} пунктов.`);
            if (items.some((t) => t.length > RULES.titleMax)) return fail(state, `Пункт списка длиннее ${RULES.titleMax} знаков.`);
            task = { id, type: 'todo', title, done: false, due: draft.due, checklist: items.map((text) => ({ text, done: false })) };
            break;
        }
        case 'reward':
            if (!Number.isInteger(draft.cost) || draft.cost < 1 || draft.cost > RULES.rewardCostMax) {
                return fail(state, `Цена награды — целое число от 1 до ${RULES.rewardCostMax}.`);
            }
            task = { id, type: 'reward', title, cost: draft.cost };
            break;
        default: {
            const unreachable: never = draft; // adding a fifth kind of task makes this line a compile error
            return fail(state, `Неизвестный тип задачи: ${JSON.stringify(unreachable)}`);
        }
    }
    s.tasks.push(task);
    return { state: s };
}

export function removeTask(state: GameState, id: string): Outcome {
    if (!state.tasks.some((t) => t.id === id)) return fail(state, 'Задача не найдена.');
    const s = structuredClone(state);
    s.tasks = s.tasks.filter((t) => t.id !== id);
    return { state: s };
}

export function scoreHabit(state: GameState, id: string, direction: 'up' | 'down', now: Date): Outcome {
    const s = structuredClone(state);
    const habit = findTask(s, id, 'habit');
    if (!habit) return fail(state, 'Привычка не найдена.');
    if (direction === 'up') {
        if (!habit.up) return fail(state, 'У этой привычки нет кнопки «+».');
        habit.countUp += 1;
        reward(s, RULES.habitUp.xp, RULES.habitUp.gold, `Привычка «${habit.title}»`, now);
    } else {
        if (!habit.down) return fail(state, 'У этой привычки нет кнопки «−».');
        habit.countDown += 1;
        damage(s, RULES.habitDownHp, `Привычка «${habit.title}»`, now);
    }
    return { state: s };
}

export function completeDaily(state: GameState, id: string, now: Date): Outcome {
    const s = structuredClone(state);
    const daily = findTask(s, id, 'daily');
    if (!daily) return fail(state, 'Ежедневка не найдена.');
    if (daily.done) return fail(state, 'Эта ежедневка уже сделана сегодня.');
    if (!isDue(daily, localDay(now))) return fail(state, 'Сегодня эта ежедневка не по расписанию.');
    const bonus = Math.min(daily.streak, RULES.daily.streakBonusMax);
    daily.done = true;
    daily.streak += 1;
    reward(s, RULES.daily.xp + bonus, RULES.daily.gold, `Ежедневка «${daily.title}» (серия ${daily.streak})`, now);
    return { state: s };
}

export function completeTodo(state: GameState, id: string, now: Date): Outcome {
    const s = structuredClone(state);
    const todo = findTask(s, id, 'todo');
    if (!todo) return fail(state, 'Задача не найдена.');
    if (todo.done) return fail(state, 'Эта задача уже выполнена.');
    todo.done = true;
    reward(s, RULES.todo.xp, RULES.todo.gold, `Задача «${todo.title}»`, now);
    return { state: s };
}

// Ticking a checklist item gives nothing by itself: the reward is for finishing the to-do.
export function toggleChecklistItem(state: GameState, id: string, index: number): Outcome {
    const s = structuredClone(state);
    const todo = findTask(s, id, 'todo');
    if (!todo) return fail(state, 'Задача не найдена.');
    if (todo.done) return fail(state, 'Эта задача уже выполнена.');
    const item = todo.checklist[index];
    if (!item) return fail(state, 'Пункт списка не найден.');
    item.done = !item.done;
    return { state: s };
}

export function buyReward(state: GameState, id: string, now: Date): Outcome {
    const s = structuredClone(state);
    const prize = findTask(s, id, 'reward');
    if (!prize) return fail(state, 'Награда не найдена.');
    if (s.hero.gold < prize.cost) return fail(state, `Не хватает золота: нужно ${prize.cost}, есть ${s.hero.gold}.`);
    s.hero.gold -= prize.cost;
    log(s, 'info', 0, `Награда «${prize.title}»: −${prize.cost} золота`, now);
    return { state: s };
}

/* ---------------------------------------------------------------- the new day ("cron") ---------------------- */

export interface RollOver {
    state: GameState;
    changed: boolean;
    missed: number; // dailies that were due and not done
    hpLost: number;
    died: boolean;
}

// Called whenever the page is opened, focused or acted on. When the calendar day is a new one: every daily that was
// due on a day gone by and is not done costs HP and loses its streak, and all the "done" marks are cleared.
// `lastCron` is the day the current "done" marks belong to: on that day a done daily is safe; on every later day
// that passed while the app was closed nothing could have been done, so every due daily is missed.
export function rollOver(state: GameState, now: Date): RollOver {
    const today = localDay(now);
    // the same day, or a clock that went back: nothing happens (and nothing can be farmed by turning the clock back)
    if (state.lastCron >= today) return { state, changed: false, missed: 0, hpLost: 0, died: false };

    const s = structuredClone(state);
    const first = state.lastCron < addDays(today, -RULES.catchUpDays) ? addDays(today, -RULES.catchUpDays) : state.lastCron;
    let missed = 0;
    let hpLost = 0;
    let died = false;
    for (let day = first; day < today; day = addDays(day, 1)) {
        for (const task of s.tasks) {
            if (task.type !== 'daily' || !isDue(task, day)) continue;
            if (day === state.lastCron && task.done) continue;
            task.streak = 0;
            missed += 1;
            hpLost += RULES.daily.missedHp;
            if (damage(s, RULES.daily.missedHp, `Пропущена ежедневка «${task.title}» (${day})`, now)) died = true;
        }
    }
    for (const task of s.tasks) if (task.type === 'daily') task.done = false;
    s.lastCron = today;
    return { state: s, changed: true, missed, hpLost, died };
}

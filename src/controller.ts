// src/controller.ts

/* Stage 4 (December 2026): the game itself, without any HTML. It holds the state, applies the rules of game.ts to it,
   saves after every change and goes back to the last saved state when saving fails (what app.ts did for one number in
   stage 3). The store, the view and the clock are passed in, so the whole thing runs in a Node test with a fake
   storage, a fake view and a clock that is moved by hand. */

import { GameState, Outcome, TaskDraft } from './types.js';
import {
    RollOver, addTask, buyReward, completeDaily, completeTodo, localDay, newGame, removeTask, rollOver,
    scoreHabit, toggleChecklistItem,
} from './game.js';
import { migrateSave } from './save.js';

export interface Store {
    load(): Promise<unknown>; // what is stored, unchecked; null when nothing is stored
    save(state: GameState): Promise<void>;
}

export interface View {
    render(state: GameState, busy: boolean, today: string): void;
    showMessage(text: string): void;
}

export type Clock = () => Date;

export class GameController {
    state: GameState;
    busy = false; // true while a save is under way: the page is locked, further actions are ignored
    private lastSaved: GameState;

    constructor(private store: Store, private view: View, private clock: Clock = () => new Date()) {
        this.state = newGame(clock());
        this.lastSaved = this.state;
    }

    // Loads the save (migrating an old one), lets the new day happen and shows the page.
    async start(): Promise<void> {
        this.busy = true;
        this.draw();
        let migrated = false;
        let problem = '';
        try {
            const raw = await this.store.load();
            if (raw !== null) {
                const found = migrateSave(raw, this.clock());
                if (!found) throw new Error('Сохранение повреждено');
                this.state = found.state;
                this.lastSaved = found.state;
                migrated = found.migrated;
            }
        } catch (error) {
            console.error('Ошибка при старте:', error);
            // fix 2026 (stage 3): a broken save used to leave the page with buttons that did nothing and not a word
            // of explanation. The game starts again and the player is told what happened.
            problem = 'Не удалось прочитать сохранение — игра начата заново.';
            this.state = newGame(this.clock());
            this.lastSaved = this.state;
        }
        this.busy = false;
        const rolled = rollOver(this.state, this.clock());
        if (rolled.changed || migrated) {
            await this.commit(rolled.state);
            if (rolled.changed) this.say(describeRollOver(rolled));
        } else {
            this.draw();
        }
        if (problem) this.view.showMessage(problem);
    }

    // The common path of every action: the new day first, then the rule, then the save.
    // Resolves to true when the rule was applied (and saved), false when it was refused or the save failed.
    // `onAccepted` is called as soon as the rule has accepted the action, before the save (which takes half a second):
    // the page clears its form then, so what the player types meanwhile is not wiped out when the save is done.
    async act(rule: (state: GameState, now: Date) => Outcome, onAccepted?: () => void): Promise<boolean> {
        if (this.busy) return false;
        const now = this.clock();
        const rolled = rollOver(this.state, now);
        const result = rule(rolled.state, now);
        if (result.error) {
            // the player's mistake, not a failure: nothing changes, except a new day that has just begun
            if (rolled.changed) await this.commit(rolled.state);
            else this.draw();
            this.view.showMessage(result.error);
            return false;
        }
        onAccepted?.();
        if (result.state === this.state) { // nothing to do (the same day, nothing changed)
            this.draw();
            return true;
        }
        const saved = await this.commit(result.state);
        if (saved && rolled.changed) this.say(describeRollOver(rolled));
        return saved;
    }

    // Shows the new state at once ("optimistic UI"), saves it and, when saving fails, goes back to the last saved state.
    private async commit(next: GameState): Promise<boolean> {
        this.state = next;
        this.busy = true;
        this.draw();
        try {
            await this.store.save(next);
            this.lastSaved = next;
            this.view.showMessage('');
            return true;
        } catch (error: any) { // an unknown error is typed as any
            console.error('Сбой:', error);
            // fix 2026 (stage 3): the page kept the unsaved XP, which was gone after a reload. Now: back to the saved state.
            this.state = this.lastSaved;
            this.view.showMessage(`Ошибка сохранения: ${error?.message ?? error}. Прогресс не сохранён.`);
            return false;
        } finally {
            this.busy = false;
            this.draw();
        }
    }

    private draw(): void {
        this.view.render(this.state, this.busy, localDay(this.clock()));
    }

    private say(text: string): void {
        if (text) this.view.showMessage(text);
    }

    // What the page calls. A day change is noticed here too, so an open tab does not sleep through midnight.
    refresh(): Promise<boolean> { return this.act((state) => ({ state })); }
    addTask(draft: TaskDraft, onAccepted?: () => void): Promise<boolean> { return this.act((s) => addTask(s, draft), onAccepted); }
    removeTask(id: string): Promise<boolean> { return this.act((s) => removeTask(s, id)); }
    scoreHabit(id: string, direction: 'up' | 'down'): Promise<boolean> { return this.act((s, now) => scoreHabit(s, id, direction, now)); }
    completeDaily(id: string): Promise<boolean> { return this.act((s, now) => completeDaily(s, id, now)); }
    completeTodo(id: string): Promise<boolean> { return this.act((s, now) => completeTodo(s, id, now)); }
    toggleChecklistItem(id: string, index: number): Promise<boolean> { return this.act((s) => toggleChecklistItem(s, id, index)); }
    buyReward(id: string): Promise<boolean> { return this.act((s, now) => buyReward(s, id, now)); }
}

function describeRollOver(r: RollOver): string {
    if (r.missed === 0) return '';
    const base = `Новый день: пропущено ежедневок — ${r.missed} (−${r.hpLost} HP).`;
    return r.died ? `${base} Персонаж погиб: потерян уровень и золото.` : base;
}

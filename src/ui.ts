// src/ui.ts

/* Описание (2026): всё, что касается страницы: находит элементы по id, выводит уровень и опыт,
   блокирует кнопки на время «запроса» и показывает сообщения об ошибках. Логики игры здесь нет.
   Stage 4: the page became a tracker (four lists, a history, four forms). The lists are drawn from the state again
   after every change; the forms are plain HTML in index.html. Text typed by the player goes into the page only
   through textContent, never through innerHTML. Every element a test may need has a data-testid. */

import { Daily, GameState, Habit, HistoryEntry, Reward, Todo, TaskDraft, Weekday } from './types.js';
import { RULES, isDue } from './game.js';
import type { View } from './controller.js';

// What the page can ask the game to do. GameController implements it.
export interface Handlers {
    addTask(draft: TaskDraft, onAccepted?: () => void): Promise<boolean>;
    removeTask(id: string): Promise<boolean>;
    scoreHabit(id: string, direction: 'up' | 'down'): Promise<boolean>;
    completeDaily(id: string): Promise<boolean>;
    completeTodo(id: string): Promise<boolean>;
    toggleChecklistItem(id: string, index: number): Promise<boolean>;
    buyReward(id: string): Promise<boolean>;
}

const DAY_LABEL: Record<Weekday, string> = { 0: 'Вс', 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб' };
const WEEK: Weekday[] = [1, 2, 3, 4, 5, 6, 0]; // the week starts on Monday
const HISTORY_SHOWN = 20;

interface Options { text?: string; cls?: string; attrs?: Record<string, string> }

export class UIManager implements View {
    private handlers: Handlers | null = null;
    private focusKey: string | null = null;

    private levelDisplay: HTMLSpanElement;
    private hpDisplay: HTMLSpanElement;
    private xpDisplay: HTMLSpanElement;
    private goldDisplay: HTMLSpanElement;
    private hpBar: HTMLProgressElement;
    private xpBar: HTMLProgressElement;
    private statusMessage: HTMLParagraphElement;
    private lists: Record<'habit' | 'daily' | 'todo' | 'reward' | 'history', HTMLElement>;
    private forms: Record<'habit' | 'daily' | 'todo' | 'reward', HTMLFormElement>;

    constructor(private doc: Document) {
        this.levelDisplay = this.byId('level-display');
        this.hpDisplay = this.byId('hp-display');
        this.xpDisplay = this.byId('xp-display');
        this.goldDisplay = this.byId('gold-display');
        this.hpBar = this.byId('hp-bar');
        this.xpBar = this.byId('xp-bar');
        this.statusMessage = this.byId('status-message');
        this.lists = {
            habit: this.byId('list-habit'), daily: this.byId('list-daily'), todo: this.byId('list-todo'),
            reward: this.byId('list-reward'), history: this.byId('list-history'),
        };
        this.forms = {
            habit: this.byId('form-habit'), daily: this.byId('form-daily'),
            todo: this.byId('form-todo'), reward: this.byId('form-reward'),
        };
    }

    private byId<T extends HTMLElement>(id: string): T {
        const element = this.doc.getElementById(id);
        if (!element) throw new Error(`index.html has no element with id "${id}"`);
        return element as T;
    }

    private el<K extends keyof HTMLElementTagNameMap>(tag: K, options: Options = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
        const element = this.doc.createElement(tag);
        if (options.text !== undefined) element.textContent = options.text;
        if (options.cls) element.className = options.cls;
        for (const [name, value] of Object.entries(options.attrs ?? {})) element.setAttribute(name, value);
        for (const child of children) element.append(child);
        return element;
    }

    // Connects the forms to the game. Called once, after the game exists.
    bind(handlers: Handlers): void {
        this.handlers = handlers;
        const submit = (type: keyof UIManager['forms'], draft: (data: FormData) => TaskDraft): void => {
            const form = this.forms[type];
            form.addEventListener('submit', async (event) => {
                event.preventDefault();
                // cleared at once, not after the save: the player may already be typing the next one
                await handlers.addTask(draft(new FormData(form)), () => form.reset());
            });
        };
        const text = (data: FormData, name: string): string => String(data.get(name) ?? '');
        submit('habit', (d) => ({ type: 'habit', title: text(d, 'title'), up: d.has('up'), down: d.has('down') }));
        submit('daily', (d) => ({ type: 'daily', title: text(d, 'title'), days: d.getAll('day').map(Number) }));
        submit('todo', (d) => ({
            type: 'todo', title: text(d, 'title'), due: text(d, 'due') || null,
            checklist: text(d, 'checklist').split(';'),
        }));
        submit('reward', (d) => ({ type: 'reward', title: text(d, 'title'), cost: text(d, 'cost').trim() === '' ? NaN : Number(text(d, 'cost')) }));
    }

    render(state: GameState, busy: boolean, today: string): void {
        // Rebuilding the lists would drop the keyboard focus: remember which control had it and give it back.
        const focused = this.doc.activeElement?.getAttribute('data-focus-key');
        if (focused) this.focusKey = focused;

        const hero = state.hero;
        this.levelDisplay.textContent = hero.level.toString(); // textContent требует строку
        this.hpDisplay.textContent = `${hero.hp} / ${RULES.maxHp}`;
        this.xpDisplay.textContent = `${hero.xp} / ${hero.xpToNextLevel}`;
        this.goldDisplay.textContent = hero.gold.toString();
        this.hpBar.max = RULES.maxHp;
        this.hpBar.value = hero.hp;
        this.xpBar.max = hero.xpToNextLevel;
        this.xpBar.value = hero.xp;

        const habits = state.tasks.filter((t): t is Habit => t.type === 'habit');
        const dailies = state.tasks.filter((t): t is Daily => t.type === 'daily');
        const todos = state.tasks.filter((t): t is Todo => t.type === 'todo');
        const rewards = state.tasks.filter((t): t is Reward => t.type === 'reward');
        this.fill(this.lists.habit, habits.map((h) => this.habitRow(h, busy)), 'Пока нет привычек.');
        this.fill(this.lists.daily, dailies.map((d) => this.dailyRow(d, busy, today)), 'Пока нет ежедневок.');
        this.fill(this.lists.todo, todos.map((t) => this.todoRow(t, busy, today)), 'Пока нет задач.');
        this.fill(this.lists.reward, rewards.map((r) => this.rewardRow(r, busy)), 'Пока нет наград.');
        this.fill(this.lists.history, state.history.slice(-HISTORY_SHOWN).reverse().map((e) => this.historyRow(e)), 'История пуста.');

        for (const form of Object.values(this.forms)) {
            for (const button of form.querySelectorAll('button[type="submit"]')) (button as HTMLButtonElement).disabled = busy;
        }
        if (!busy && this.focusKey) {
            this.doc.querySelector<HTMLElement>(`[data-focus-key="${this.focusKey}"]`)?.focus();
            this.focusKey = null;
        }
    }

    // fix 2026: на стадии 2 ошибки показывались через alert, при переходе на TypeScript alert убрали —
    // и ошибки стали видны только в консоли. Теперь они выводятся строкой на странице (пустая строка — сообщения нет).
    showMessage(text: string): void {
        this.statusMessage.textContent = text;
    }

    private fill(list: HTMLElement, rows: HTMLElement[], emptyText: string): void {
        if (rows.length === 0) rows = [this.el('li', { text: emptyText, cls: 'empty', attrs: { 'data-testid': 'empty' } })];
        list.replaceChildren(...rows);
    }

    private row(type: string, id: string, ...children: Node[]): HTMLLIElement {
        return this.el('li', { cls: `task ${type}`, attrs: { 'data-testid': 'task', 'data-task-type': type, 'data-task-id': id } }, ...children);
    }

    private button(label: string, testId: string, focusKey: string, disabled: boolean, onClick: () => Promise<unknown>, ariaLabel?: string, cls = ''): HTMLButtonElement {
        const button = this.el('button', {
            text: label, cls,
            attrs: { type: 'button', 'data-testid': testId, 'data-focus-key': focusKey, ...(ariaLabel ? { 'aria-label': ariaLabel } : {}) },
        });
        button.disabled = disabled;
        button.addEventListener('click', () => { void onClick(); });
        return button;
    }

    private checkbox(checked: boolean, disabled: boolean, testId: string, focusKey: string, ariaLabel: string, onChange: () => Promise<unknown>): HTMLInputElement {
        const box = this.el('input', { attrs: { type: 'checkbox', 'data-testid': testId, 'data-focus-key': focusKey, 'aria-label': ariaLabel } });
        box.checked = checked;
        box.disabled = disabled;
        box.addEventListener('change', () => { void onChange(); });
        return box;
    }

    private deleteButton(id: string, title: string, busy: boolean): HTMLButtonElement {
        return this.button('✕', 'delete-task', `${id}:delete`, busy, () => this.handlers!.removeTask(id), `Удалить: ${title}`, 'delete');
    }

    private title(text: string, done = false): HTMLSpanElement {
        return this.el('span', { text, cls: done ? 'title done' : 'title', attrs: { 'data-testid': 'task-title' } });
    }

    private habitRow(habit: Habit, busy: boolean): HTMLLIElement {
        const controls = this.el('span', { cls: 'controls' });
        if (habit.up) controls.append(this.button('+', 'habit-up', `${habit.id}:up`, busy, () => this.handlers!.scoreHabit(habit.id, 'up'), `Плюс: ${habit.title}`, 'good'));
        if (habit.down) controls.append(this.button('−', 'habit-down', `${habit.id}:down`, busy, () => this.handlers!.scoreHabit(habit.id, 'down'), `Минус: ${habit.title}`, 'bad'));
        return this.row('habit', habit.id, controls, this.title(habit.title),
            this.el('span', { text: `+${habit.countUp} / −${habit.countDown}`, cls: 'meta', attrs: { 'data-testid': 'habit-counts' } }),
            this.deleteButton(habit.id, habit.title, busy));
    }

    private dailyRow(daily: Daily, busy: boolean, today: string): HTMLLIElement {
        const due = isDue(daily, today);
        const box = this.checkbox(daily.done, busy || daily.done || !due, 'daily-check', `${daily.id}:check`, `Сделано: ${daily.title}`, () => this.handlers!.completeDaily(daily.id));
        const days = WEEK.filter((d) => daily.days.includes(d)).map((d) => DAY_LABEL[d]).join(' ');
        return this.row('daily', daily.id, box, this.title(daily.title, daily.done),
            this.el('span', { text: `серия: ${daily.streak}`, cls: 'meta', attrs: { 'data-testid': 'daily-streak' } }),
            this.el('span', { text: due ? days : `${days} · сегодня не по расписанию`, cls: 'meta', attrs: { 'data-testid': 'daily-days' } }),
            this.deleteButton(daily.id, daily.title, busy));
    }

    private todoRow(todo: Todo, busy: boolean, today: string): HTMLLIElement {
        const box = this.checkbox(todo.done, busy || todo.done, 'todo-check', `${todo.id}:check`, `Выполнено: ${todo.title}`, () => this.handlers!.completeTodo(todo.id));
        const children: Node[] = [box, this.title(todo.title, todo.done)];
        if (todo.due) {
            const late = !todo.done && todo.due < today;
            children.push(this.el('span', { text: `срок: ${todo.due}${late ? ' — просрочено' : ''}`, cls: late ? 'meta late' : 'meta', attrs: { 'data-testid': 'todo-due' } }));
        }
        children.push(this.deleteButton(todo.id, todo.title, busy));
        if (todo.checklist.length > 0) {
            const items = todo.checklist.map((item, index) => this.el('li', {},
                this.checkbox(item.done, busy || todo.done, 'checklist-item', `${todo.id}:item${index}`, `Пункт: ${item.text}`, () => this.handlers!.toggleChecklistItem(todo.id, index)),
                this.el('span', { text: ` ${item.text}`, cls: item.done ? 'done' : '' })));
            children.push(this.el('ul', { cls: 'checklist', attrs: { 'data-testid': 'checklist' } }, ...items));
        }
        return this.row('todo', todo.id, ...children);
    }

    private rewardRow(prize: Reward, busy: boolean): HTMLLIElement {
        return this.row('reward', prize.id, this.title(prize.title),
            this.button(`Купить за ${prize.cost}`, 'reward-buy', `${prize.id}:buy`, busy, () => this.handlers!.buyReward(prize.id), `Купить: ${prize.title}`),
            this.deleteButton(prize.id, prize.title, busy));
    }

    private historyRow(entry: HistoryEntry): HTMLLIElement {
        const when = new Date(entry.at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
        return this.el('li', { cls: entry.type, attrs: { 'data-testid': 'history-entry' } },
            this.el('span', { text: when, cls: 'meta' }), this.el('span', { text: ` ${entry.description}` }));
    }
}

// src/ui.ts

/* Описание (2026): всё, что касается страницы: находит элементы по id, выводит уровень и опыт,
   блокирует кнопки на время «запроса» и показывает сообщения об ошибках. Логики игры здесь нет. */

import { CharacterStats } from './types.js';

export class UIManager {
    // Явно описываем типы HTML-элементов
    levelDisplay: HTMLSpanElement;
    xpDisplay: HTMLSpanElement;
    btnGood: HTMLButtonElement;
    btnBad: HTMLButtonElement;
    statusMessage: HTMLParagraphElement;

    constructor() {
        // as заставляет TS поверить, что элемент точно существует и является нужным тегом
        this.levelDisplay = document.getElementById('level-display') as HTMLSpanElement;
        this.xpDisplay = document.getElementById('xp-display') as HTMLSpanElement;
        this.btnGood = document.getElementById('btn-good') as HTMLButtonElement;
        this.btnBad = document.getElementById('btn-bad') as HTMLButtonElement;
        this.statusMessage = document.getElementById('status-message') as HTMLParagraphElement;
    }

    updateStats(stats: CharacterStats): void {
        this.levelDisplay.textContent = stats.level.toString(); // textContent требует строку
        this.xpDisplay.textContent = `${stats.xp} / ${stats.xpToNextLevel}`;
    }

    setLoading(isLoading: boolean): void {
        this.btnGood.disabled = isLoading;
        this.btnBad.disabled = isLoading;
        this.btnGood.textContent = isLoading ? "Сохраняю..." : "Сделал полезное дело (+20 XP)";
    }

    // fix 2026: на стадии 2 ошибки показывались через alert, при переходе на TypeScript alert убрали —
    // и ошибки стали видны только в консоли. Теперь они выводятся строкой на странице (пустая строка — сообщения нет).
    showMessage(text: string): void {
        this.statusMessage.textContent = text;
    }
}

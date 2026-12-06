// src/app.ts

/* Описание (2026): точка входа (контроллер). Загружает персонажа через ApiService, связывает кнопки
   с моделью Character и после каждого действия сохраняет прогресс. index.html подключает собранный dist/app.js. */

import { Character } from './character.js';
import { ApiService } from './api.js';
import { UIManager } from './ui.js';
import { CharacterStats } from './types.js';

const ui = new UIManager();
let myHero: Character; // Явно указываем, что тут будет лежать объект Character
let lastSaved: CharacterStats | null = null; // 2026: последнее состояние, которое точно лежит в хранилище

async function initApplication(): Promise<void> {
    try {
        ui.setLoading(true);

        // Получаем наш типизированный ответ
        const response = await ApiService.getCharacter();
        const savedData = response.data || null; // Если data нет, передаем null

        myHero = new Character('Тестировщик', savedData);
        lastSaved = savedData;
    } catch (error) {
        console.error("Ошибка при старте:", error);
        // fix 2026: раньше при битом сохранении (не JSON или `{}`) персонаж не создавался, обработчики не навешивались —
        // кнопки были активны, но ничего не делали, а на странице не было ни слова об ошибке.
        // Теперь игра начинается заново, и пользователь видит, что случилось.
        myHero = new Character('Тестировщик');
        ui.showMessage("Не удалось прочитать сохранение — персонаж начат заново.");
    } finally {
        ui.updateStats(myHero.getStats());
        setupEventListeners();
        ui.setLoading(false);
    }
}

function setupEventListeners(): void {
    ui.btnGood.addEventListener('click', async () => {
        myHero.addExperience(20);
        ui.updateStats(myHero.getStats());
        await saveProgress();
    });

    ui.btnBad.addEventListener('click', async () => {
        myHero.removeExperience(10);
        ui.updateStats(myHero.getStats());
        await saveProgress();
    });
}

async function saveProgress(): Promise<void> {
    ui.setLoading(true);
    try {
        const stats = myHero.getStats();
        await ApiService.saveCharacter(stats);
        lastSaved = stats;
        ui.showMessage("");
    } catch (error: any) { // Перехват неизвестных ошибок помечаем как any
        console.error("Сбой:", error);
        // fix 2026: раньше ошибка была видна только в консоли, а на экране оставался несохранённый опыт,
        // который пропадал после перезагрузки. Теперь — откат к сохранённому состоянию и сообщение
        // (на стадии 2 был комментарий «в реальном приложении здесь был бы откат состояния (rollback)»).
        myHero = new Character(myHero.name, lastSaved);
        ui.updateStats(myHero.getStats());
        ui.showMessage(`Ошибка сохранения: ${error?.message ?? error}. Прогресс не сохранён.`);
    } finally {
        ui.setLoading(false);
    }
}

// 2026: промис запуска экспортируется, чтобы тест мог дождаться окончания загрузки (test/app.test.mjs)
export const ready = initApplication();

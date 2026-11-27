/*
 * Palette presets: things that are hard or impossible to press while the
 * page listens (media keys, Win+..., F13-F24, browser shortcuts) plus the
 * common ones. Search matches Russian and English names and keywords at
 * once, whatever the UI language.
 *
 * A binding appears once, except that the plain-key categories ("keys",
 * "fkeys") also list keys (F2, F5...) that other categories offer under a
 * functional name.
 */

import { MOD, makeBinding } from "../hid/protocol.js";
import { bindingKeycaps } from "./keycodes.js";

export const CATEGORIES = ["media", "edit", "windows", "system", "browser", "keys", "fkeys"];
/* Plain keys under their own names; a functional name elsewhere wins. */
export const PLAIN_KEY_CATEGORIES = new Set(["keys", "fkeys"]);

const { LCTRL: C, LSHIFT: S, LALT: A, LGUI: W } = MOD;
const L = (ch) => 0x04 + ch.charCodeAt(0) - 65; /* letter usage */
const K = {
    enter: 0x28, esc: 0x29, bksp: 0x2A, tab: 0x2B, space: 0x2C, del: 0x4C, ins: 0x49,
    home: 0x4A, end: 0x4D, pgup: 0x4B, pgdn: 0x4E, right: 0x4F, left: 0x50, down: 0x51, up: 0x52,
    prtsc: 0x46, f: (n) => (n <= 12 ? 0x39 + n : 0x68 + n - 13), digit: (n) => (n === 0 ? 0x27 : 0x1D + n),
    semicolon: 0x33, slash: 0x38, period: 0x37, plus: 0x2E, minus: 0x2D, d0: 0x27
};

/* [id, category, modifiers, usages, en, ru, keywords] */
const RAW = [
    /* Media and sound */
    ["play", "media", 0, [0xE0], "Play / Pause", "Пуск / пауза", "media music track музыка трек плей"],
    ["next", "media", 0, [0xE1], "Next track", "Следующий трек", "media music skip музыка вперёд"],
    ["prev", "media", 0, [0xE2], "Previous track", "Предыдущий трек", "media music back музыка назад"],
    ["stop", "media", 0, [0xE3], "Stop", "Стоп", "media music музыка остановить"],
    ["ffwd", "media", 0, [0xE4], "Fast forward", "Перемотка вперёд", "media seek музыка"],
    ["rewind", "media", 0, [0xE5], "Rewind", "Перемотка назад", "media seek музыка"],
    ["mute", "media", 0, [0xE6], "Mute", "Без звука", "sound volume audio звук громкость выключить"],
    ["vol-up", "media", 0, [0xE7], "Volume up", "Громкость +", "sound audio louder звук громче"],
    ["vol-down", "media", 0, [0xE8], "Volume down", "Громкость −", "sound audio quieter звук тише"],

    /* Editing */
    ["copy", "edit", C, [L("C")], "Copy", "Копировать", "clipboard буфер"],
    ["paste", "edit", C, [L("V")], "Paste", "Вставить", "clipboard буфер"],
    ["cut", "edit", C, [L("X")], "Cut", "Вырезать", "clipboard буфер"],
    ["undo", "edit", C, [L("Z")], "Undo", "Отменить", "back отмена"],
    ["redo", "edit", C, [L("Y")], "Redo", "Повторить", "вернуть"],
    ["redo-shift", "edit", C | S, [L("Z")], "Redo (Ctrl+Shift+Z)", "Повторить (Ctrl+Shift+Z)", "вернуть"],
    ["save", "edit", C, [L("S")], "Save", "Сохранить", "file файл"],
    ["save-as", "edit", C | S, [L("S")], "Save as", "Сохранить как", "file файл"],
    ["select-all", "edit", C, [L("A")], "Select all", "Выделить всё", "select выделение"],
    ["find", "edit", C, [L("F")], "Find", "Найти", "search поиск"],
    ["replace", "edit", C, [L("H")], "Find and replace", "Заменить", "search поиск замена"],
    ["new", "edit", C, [L("N")], "New", "Создать", "file новый файл"],
    ["open", "edit", C, [L("O")], "Open", "Открыть", "file файл"],
    ["print", "edit", C, [L("P")], "Print", "Печать", "printer принтер"],
    ["bold", "edit", C, [L("B")], "Bold", "Жирный", "text format word текст шрифт"],
    ["italic", "edit", C, [L("I")], "Italic", "Курсив", "text format word текст шрифт"],
    ["underline", "edit", C, [L("U")], "Underline", "Подчёркнутый", "text format word текст шрифт"],
    ["rename", "edit", 0, [K.f(2)], "Rename / edit cell", "Переименовать / ячейка", "file excel файл"],
    ["word-left", "edit", C, [K.left], "Word left", "Слово влево", "cursor navigation курсор"],
    ["word-right", "edit", C, [K.right], "Word right", "Слово вправо", "cursor navigation курсор"],
    ["doc-start", "edit", C, [K.home], "Start of document", "В начало документа", "cursor navigation top курсор"],
    ["doc-end", "edit", C, [K.end], "End of document", "В конец документа", "cursor navigation bottom курсор"],
    ["delete-word", "edit", C, [K.bksp], "Delete word", "Удалить слово", "backspace"],
    ["comment", "edit", C, [K.slash], "Toggle comment", "Комментировать", "code ide vscode код закомментировать комментарий"],
    ["zoom-in", "edit", C, [K.plus], "Zoom in", "Увеличить масштаб", "scale масштаб крупнее"],
    ["zoom-out", "edit", C, [K.minus], "Zoom out", "Уменьшить масштаб", "scale масштаб мельче"],
    ["zoom-reset", "edit", C, [K.d0], "Reset zoom", "Сбросить масштаб", "scale масштаб 100"],

    /* Windows and desktops (Windows shortcuts) */
    ["alt-tab", "windows", A, [K.tab], "Switch app", "Переключить окно", "window alt tab окна"],
    ["close-window", "windows", A, [K.f(4)], "Close window", "Закрыть окно", "window quit окна выход"],
    ["show-desktop", "windows", W, [L("D")], "Show desktop", "Показать рабочий стол", "windows minimize свернуть"],
    ["minimize", "windows", W, [K.down], "Minimize / restore", "Свернуть окно", "windows window окна"],
    ["maximize", "windows", W, [K.up], "Maximize", "Развернуть окно", "windows window окна"],
    ["snap-left", "windows", W, [K.left], "Snap left", "Окно влево", "windows window split окна половина"],
    ["snap-right", "windows", W, [K.right], "Snap right", "Окно вправо", "windows window split окна половина"],
    ["task-view", "windows", W, [K.tab], "Task view", "Представление задач", "windows desktops рабочие столы"],
    ["desk-next", "windows", W | C, [K.right], "Next desktop", "Следующий рабочий стол", "windows virtual desktop виртуальный"],
    ["desk-prev", "windows", W | C, [K.left], "Previous desktop", "Предыдущий рабочий стол", "windows virtual desktop виртуальный"],
    ["desk-new", "windows", W | C, [L("D")], "New desktop", "Новый рабочий стол", "windows virtual desktop виртуальный"],
    ["desk-close", "windows", W | C, [K.f(4)], "Close desktop", "Закрыть рабочий стол", "windows virtual desktop виртуальный"],
    ["monitor-move", "windows", W | S, [K.right], "Move to next monitor", "На другой монитор", "windows screen display экран"],

    /* System and apps */
    ["lock", "system", W, [L("L")], "Lock screen", "Заблокировать", "windows lock блокировка экран"],
    ["explorer", "system", W, [L("E")], "File Explorer", "Проводник", "windows files файлы"],
    ["run", "system", W, [L("R")], "Run dialog", "Выполнить", "windows command команда"],
    ["search", "system", W, [L("S")], "Search", "Поиск Windows", "windows find найти"],
    ["settings", "system", W, [L("I")], "Settings", "Параметры", "windows options настройки"],
    ["clipboard-history", "system", W, [L("V")], "Clipboard history", "Журнал буфера обмена", "windows paste буфер"],
    ["emoji", "system", W, [K.period], "Emoji panel", "Панель эмодзи", "windows smile смайлы"],
    ["task-manager", "system", C | S, [K.esc], "Task Manager", "Диспетчер задач", "windows processes процессы"],
    ["security", "system", C | A, [K.del], "Ctrl+Alt+Del", "Ctrl+Alt+Del", "windows security безопасность"],
    ["snip", "system", W | S, [L("S")], "Screenshot area", "Скриншот области", "screenshot snip capture снимок экрана ножницы"],
    ["prtsc", "system", 0, [K.prtsc], "Screenshot", "Скриншот экрана", "screenshot print screen снимок"],
    ["prtsc-window", "system", A, [K.prtsc], "Screenshot window", "Скриншот окна", "screenshot снимок"],
    ["prtsc-file", "system", W, [K.prtsc], "Screenshot to file", "Скриншот в файл", "screenshot save снимок сохранить"],
    ["calc", "system", 0, [0xE9], "Calculator", "Калькулятор", "app calc приложение"],
    ["mail", "system", 0, [0xEB], "Mail", "Почта", "app email приложение"],
    ["bright-up", "system", 0, [0xEC], "Brightness up", "Яркость +", "screen display экран ярче"],
    ["bright-down", "system", 0, [0xED], "Brightness down", "Яркость −", "screen display экран темнее"],
    ["sleep", "system", 0, [0xFC], "Sleep", "Сон", "power standby питание спящий"],
    ["power", "system", 0, [0xFB], "Power off", "Выключение", "power shutdown питание выключить"],
    ["wake", "system", 0, [0xFD], "Wake up", "Пробуждение", "power питание"],

    /* Browser and calls */
    ["new-tab", "browser", C, [L("T")], "New tab", "Новая вкладка", "browser tab браузер"],
    ["close-tab", "browser", C, [L("W")], "Close tab", "Закрыть вкладку", "browser tab браузер"],
    ["reopen-tab", "browser", C | S, [L("T")], "Reopen closed tab", "Вернуть вкладку", "browser tab restore браузер"],
    ["next-tab", "browser", C, [K.tab], "Next tab", "Следующая вкладка", "browser tab браузер"],
    ["prev-tab", "browser", C | S, [K.tab], "Previous tab", "Предыдущая вкладка", "browser tab браузер"],
    ["address", "browser", C, [L("L")], "Address bar", "Адресная строка", "browser url браузер"],
    ["refresh", "browser", 0, [K.f(5)], "Refresh", "Обновить страницу", "browser reload браузер"],
    ["hard-refresh", "browser", C, [K.f(5)], "Hard refresh", "Обновить без кэша", "browser reload cache браузер кэш"],
    ["fullscreen", "browser", 0, [K.f(11)], "Fullscreen", "Полный экран", "browser screen браузер экран"],
    ["back", "browser", A, [K.left], "Back", "Назад", "browser history браузер"],
    ["forward", "browser", A, [K.right], "Forward", "Вперёд", "browser history браузер"],
    ["incognito", "browser", C | S, [L("N")], "Incognito window", "Окно инкогнито", "browser private браузер приватное"],
    ["devtools", "browser", C | S, [L("I")], "Developer tools", "Инструменты разработчика", "browser devtools console консоль"],
    ["browser-home", "browser", 0, [0xEA], "Browser home", "Домашняя страница", "browser app браузер"],
    ["zoom-mic", "browser", A, [L("A")], "Zoom: mute mic", "Zoom: микрофон", "zoom call mute microphone зум звонок созвон"],
    ["zoom-video", "browser", A, [L("V")], "Zoom: camera", "Zoom: камера", "zoom call video зум звонок созвон видео"],
    ["teams-mic", "browser", C | S, [L("M")], "Teams: mute mic", "Teams: микрофон", "teams call mute microphone тимс звонок созвон"],
    ["teams-video", "browser", C | S, [L("O")], "Teams: camera", "Teams: камера", "teams call video тимс звонок созвон видео"],
    ["meet-mic", "browser", C, [L("D")], "Google Meet: mic", "Google Meet: микрофон", "meet call mute microphone мит гугл звонок созвон"],
    ["meet-video", "browser", C, [L("E")], "Google Meet: camera", "Google Meet: камера", "meet call video мит гугл звонок созвон видео"],

    /* Keys */
    ["enter", "keys", 0, [K.enter], "Enter", "Enter", "return ввод"],
    ["esc", "keys", 0, [K.esc], "Escape", "Escape", "esc отмена"],
    ["tab", "keys", 0, [K.tab], "Tab", "Tab", "табуляция"],
    ["backspace", "keys", 0, [K.bksp], "Backspace", "Backspace", "удалить стереть"],
    ["space", "keys", 0, [K.space], "Space", "Пробел", "space пробел"],
    ["delete", "keys", 0, [K.del], "Delete", "Delete", "del удалить"],
    ["insert", "keys", 0, [K.ins], "Insert", "Insert", "ins вставка"],
    ["left", "keys", 0, [K.left], "Left arrow", "Стрелка влево", "arrow стрелка"],
    ["right", "keys", 0, [K.right], "Right arrow", "Стрелка вправо", "arrow стрелка"],
    ["up", "keys", 0, [K.up], "Up arrow", "Стрелка вверх", "arrow стрелка"],
    ["down", "keys", 0, [K.down], "Down arrow", "Стрелка вниз", "arrow стрелка"],
    ["home", "keys", 0, [K.home], "Home", "Home", "начало строки"],
    ["end", "keys", 0, [K.end], "End", "End", "конец строки"],
    ["pgup", "keys", 0, [K.pgup], "Page Up", "Page Up", "страница вверх"],
    ["pgdn", "keys", 0, [K.pgdn], "Page Down", "Page Down", "страница вниз"],
    ["caps", "keys", 0, [0x39], "Caps Lock", "Caps Lock", "lock регистр"],
    ["numlock", "keys", 0, [0x53], "Num Lock", "Num Lock", "lock numpad цифры"],
    ["scrolllock", "keys", 0, [0x47], "Scroll Lock", "Scroll Lock", "lock"],
    ["pause", "keys", 0, [0x48], "Pause / Break", "Pause / Break", "break"],
    ["menu", "keys", 0, [0x65], "Context menu", "Контекстное меню", "menu app меню"]
];

for (let n = 1; n <= 24; n += 1) {
    RAW.push([`f${n}`, "fkeys", 0, [K.f(n)], `F${n}`, `F${n}`, n > 12 ? "function extra функциональная дополнительная" : "function функциональная"]);
}
for (let n = 0; n <= 9; n += 1) {
    RAW.push([`digit${n}`, "keys", 0, [K.digit(n)], `${n}`, `${n}`, "digit number цифра"]);
}
for (let n = 0; n <= 9; n += 1) {
    RAW.push([`num${n}`, "keys", 0, [n === 0 ? 0x62 : 0x58 + n], `Numpad ${n}`, `Num ${n}`, "numpad keypad цифровой блок"]);
}

export const PRESETS = RAW.map(([id, category, modifiers, usages, en, ru, keywords]) => ({
        id,
        category,
        binding: makeBinding(modifiers, ...usages),
        name: { en, ru },
        keywords
    }));

export const POPULAR = [
    "play", "vol-up", "vol-down", "mute", "next", "copy", "paste", "undo",
    "snip", "lock", "show-desktop", "calc", "f13", "zoom-mic"
];

const byId = new Map(PRESETS.map((p) => [p.id, p]));

export function presetById(id) {
    return byId.get(id) || null;
}

export function presetsIn(category) {
    return PRESETS.filter((p) => p.category === category);
}

const sameBinding = (a, b) => a.modifiers === b.modifiers && a.usages.every((u, i) => u === b.usages[i]);

/* The named preset for a binding, preferring functional names over plain keys. */
export function presetForBinding(binding) {
    return PRESETS.find((p) => !PLAIN_KEY_CATEGORIES.has(p.category) && sameBinding(p.binding, binding))
        || PRESETS.find((p) => sameBinding(p.binding, binding))
        || null;
}

export function normalize(text) {
    return text.toLowerCase().replaceAll("ё", "е");
}

function words(text) {
    return normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/* Search index: name words per language, keyword words and keycap labels. */
const INDEX = PRESETS.map((p) => {
    const caps = bindingKeycaps(p.binding).flatMap(words);
    return {
        preset: p,
        en: words(p.name.en),
        ru: words(p.name.ru),
        other: [...words(p.keywords), ...caps],
        caps: [...caps].sort().join(" ")
    };
});

/*
 * Every query word must be a prefix of some indexed word. Matches in the
 * name (current language first) rank above keyword matches; ties keep
 * catalog order. A query that spells the exact keys ("ctrl+shift+t") wins.
 * "громк", "volume", "f15" all work.
 */
export function search(query, lang = "en") {
    const terms = words(query);
    if (terms.length === 0) {
        return [];
    }
    const combo = [...terms].sort().join(" ");
    const other = lang === "ru" ? "en" : "ru";
    const scored = [];
    for (const entry of INDEX) {
        let score = 0;
        for (const term of terms) {
            const hit = (list) => list.some((w) => w.startsWith(term));
            if (entry[lang][0]?.startsWith(term)) score += 4;
            else if (hit(entry[lang])) score += 3;
            else if (hit(entry[other])) score += 2;
            else if (hit(entry.other)) score += 1;
            else { score = 0; break; }
        }
        if (score > 0 && entry.caps === combo) {
            score += 100;
        }
        if (score > 0) {
            scored.push({ preset: entry.preset, score });
        }
    }
    return scored.sort((a, b) => b.score - a.score).map((s) => s.preset);
}

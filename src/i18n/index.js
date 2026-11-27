/*
 * t("key", { n: 3 }) with {name} placeholders. A message may be an object of
 * Intl.PluralRules forms ({ one, few, many, other }), picked by params.n.
 */

import en from "./en.js";
import ru from "./ru.js";

export const LANGS = { en, ru };
const STORAGE_KEY = "unit9.lang";

let lang = "en";
const listeners = new Set();

export function detectLang(nav = globalThis.navigator, storage = globalThis.localStorage) {
    try {
        const saved = storage?.getItem(STORAGE_KEY);
        if (saved && LANGS[saved]) return saved;
    } catch {
        /* storage blocked: fall through */
    }
    const prefs = nav?.languages || [nav?.language || ""];
    return prefs.some((l) => /^(ru|be|uk|kk)\b/i.test(l)) ? "ru" : "en";
}

export function getLang() {
    return lang;
}

export function setLang(next, storage = globalThis.localStorage) {
    if (!LANGS[next] || next === lang) return;
    lang = next;
    try {
        storage?.setItem(STORAGE_KEY, next);
    } catch {
        /* not persisted, still switched */
    }
    for (const fn of listeners) fn(lang);
}

export function onLangChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export function t(key, params = {}, language = lang) {
    let msg = LANGS[language][key] ?? LANGS.en[key];
    if (msg === undefined) {
        return key;
    }
    if (typeof msg === "object") {
        const form = new Intl.PluralRules(language).select(params.n ?? 0);
        msg = msg[form] ?? msg.other;
    }
    return msg.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}

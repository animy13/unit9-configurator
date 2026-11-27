/*
 * The live test panel, in the place of the key panel while testing: what to
 * do and the last presses the pad reported (newest first): which key and
 * which gesture, bindings aside.
 */

import { t } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { ACTION_GLYPHS, UI_ICONS } from "./icons.js";

export function createTestPanel({ onStop }) {
    const title = el("h2", { class: "panel-title", id: "test-title" });
    const close = el("button", { type: "button", class: "icon-button", onclick: onStop }, markup(UI_ICONS.close));
    const lead = el("p", { class: "test-lead" });
    const log = el("ol", { class: "test-log" });
    const empty = el("p", { class: "test-empty" });
    const quiet = el("p", { class: "setting-hint test-quiet" });
    const root = el("aside", { class: "panel test-panel", "aria-labelledby": "test-title", hidden: true },
        el("header", { class: "panel-head" }, title, close), lead,
        el("div", { role: "log", "aria-live": "polite", "aria-labelledby": "test-title" }, log), empty, quiet);

    function entry({ key, action }) {
        return el("li", { class: "test-entry" },
            el("span", { class: "test-hit" }, markup(ACTION_GLYPHS[action]),
                `${t("key.title", { n: key + 1 })} · ${t(`action.${action}`)}`));
    }

    /*
     * New entries are prepended rather than the list redrawn, so a screen
     * reader announces each press once. A language change redraws it all.
     */
    let shownIds = [];
    let shownLang = "";

    function renderLog(entries) {
        const lang = document.documentElement.lang;
        const known = new Set(shownIds);
        const fresh = entries.findIndex((e) => known.has(e.id));
        const added = fresh < 0 ? entries.length : fresh;
        /* The rest must be what is shown already, minus the oldest that fell off. */
        const kept = entries.slice(added).every((e, i) => e.id === shownIds[i]);
        if (lang === shownLang && kept) {
            log.prepend(...entries.slice(0, added).map(entry));
            while (log.children.length > entries.length) log.lastElementChild.remove();
        } else {
            log.replaceChildren(...entries.map(entry));
        }
        shownIds = entries.map((e) => e.id);
        shownLang = lang;
    }

    /* entries: newest first, { id, key, action } */
    function update({ active, demo, entries }) {
        root.hidden = !active;
        if (!active) return;
        title.textContent = t("test.title");
        close.setAttribute("aria-label", t("test.stop"));
        lead.textContent = demo ? t("test.leadDemo") : t("test.lead");
        renderLog(entries);
        empty.hidden = entries.length > 0;
        empty.textContent = t("test.empty");
        quiet.textContent = t("test.quiet");
    }

    return { root, update };
}

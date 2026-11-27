/*
 * The one place to save. Shown while there are unsaved changes, a save
 * result or a short notice (a layout file was loaded or refused) to report.
 */

import { t } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { UI_ICONS } from "./icons.js";

export function createSaveBar({ onDiscard, onSave }) {
    const text = el("p", { class: "savebar-text", role: "status" });
    const discard = el("button", { type: "button", class: "text-button", onclick: onDiscard });
    const save = el("button", { type: "button", class: "primary-button", onclick: onSave });
    const root = el("div", { class: "savebar", hidden: true }, text, el("div", { class: "savebar-actions" }, discard, save));
    /* Kept, not rebuilt: a re-inserted check would pop again on every update. */
    const check = el("span", { class: "savebar-check", "aria-hidden": "true" }, markup(UI_ICONS.check));
    const savedText = document.createTextNode("");

    /*
     * save: { status: "idle" | "saving" | "saved" | "ramOnly" | "error", message }
     * notice: null | { kind: "info" | "error", text }, wins over all but saving
     */
    function update({ count, save: s, offline, notice }) {
        const busy = s.status === "saving";
        const report = s.status === "saved" || s.status === "ramOnly" || s.status === "error";
        root.hidden = count === 0 && !busy && !report && !notice;
        if (root.hidden) return;
        root.dataset.state = !busy && notice?.kind === "error" ? "error" : offline ? "offline" : s.status;
        if (busy) text.textContent = t("save.saving");
        else if (notice) text.textContent = notice.text;
        else if (offline && count) text.textContent = t("save.offline");
        else if (s.status === "error") text.textContent = s.message;
        else if (s.status === "ramOnly") text.textContent = t("save.ramOnly");
        else if (count) text.textContent = t("save.changes", { n: count });
        else {
            savedText.data = t("save.saved");
            if (check.parentNode !== text) text.replaceChildren(check, savedText);
        }
        discard.textContent = t("save.discard");
        save.textContent = busy ? t("save.saving") : t("save.save");
        discard.hidden = count === 0;
        save.hidden = count === 0 && !busy;
        discard.disabled = busy;
        save.disabled = busy || offline;
    }

    return { root, update };
}

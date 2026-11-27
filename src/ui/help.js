/*
 * Keyboard shortcuts, opened with ? or the header button. Labels follow the
 * platform: Ctrl on a PC, Cmd on a Mac (main.js takes either).
 */

import { t } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { UI_ICONS } from "./icons.js";

/* Each row: [keys, message]; OR separates alternatives. */
const OR = null;

function groups(platform) {
    const mod = platform === "mac" ? "⌘ Cmd" : "Ctrl";
    return [
        ["help.groupPad", [
            [["1 … 9"], "help.selectKey"],
            [[t("help.arrows")], "help.move"],
            [["Enter", OR, t("help.space")], "help.open"]
        ]],
        ["help.groupKey", [
            [["T", "H", "D"], "help.action"],
            [["↑", "↓"], "help.slots"],
            [["Enter"], "help.capture"],
            [["/"], "help.palette"],
            [platform === "mac" ? ["⌫"] : ["Delete", OR, "Backspace"], "help.clear"]
        ]],
        ["help.groupAll", [
            [[mod, "Z", OR, mod, "Shift", "Z"], "help.undo"],
            [[mod, "S"], "help.save"],
            [["Esc"], "help.close"],
            [["?"], "help.help"]
        ]]
    ];
}

function keys(list) {
    return el("span", { class: "help-keys" }, list.map((k) => (k === OR
        ? el("span", { class: "help-or" }, "/")
        : el("kbd", { class: "keycap" }, k))));
}

export function openHelp({ platform }) {
    const close = el("button", { type: "button", class: "icon-button", "aria-label": t("common.close"), onclick: () => dialog.close() },
        markup(UI_ICONS.close));
    const dialog = el("dialog", { class: "settings help", "aria-labelledby": "help-title", closedby: "any" },
        el("header", { class: "settings-head" }, el("h2", { id: "help-title", class: "dialog-title" }, t("help.title")), close),
        groups(platform).map(([name, rows]) => el("section", { class: "help-group" },
            el("h3", { class: "setting-name" }, t(name)),
            el("dl", { class: "help-list" }, rows.flatMap(([list, what]) => [
                el("dt", {}, keys(list)),
                el("dd", {}, t(what))
            ])))));

    document.body.append(dialog);
    return new Promise((resolve) => {
        dialog.addEventListener("close", () => {
            dialog.remove();
            resolve();
        });
        dialog.showModal();
        close.focus();
    });
}

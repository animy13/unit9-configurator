/*
 * "What color is your pad?": shown once when the pad has no case color
 * stored. Resolves with the color id (1..4) or null when dismissed.
 */

import { CASE_COLORS } from "../hid/protocol.js";
import { t } from "../i18n/index.js";
import { el } from "./dom.js";
import { artUrl } from "./pad.js";

export function askCaseColor() {
    const title = el("h2", { id: "color-title", class: "dialog-title" }, t("color.ask"));
    const choices = CASE_COLORS.map((name, i) =>
        el("button", { type: "submit", class: "swatch", value: String(i + 1), autofocus: i === 0 },
            el("img", { src: artUrl(name), alt: "" }),
            el("span", {}, t(`color.${i + 1}`))));
    const dialog = el("dialog", { class: "color-dialog", "aria-labelledby": "color-title", closedby: "any" },
        el("form", { method: "dialog" }, title, el("div", { class: "swatches" }, choices)));
    document.body.append(dialog);

    return new Promise((resolve) => {
        dialog.addEventListener("close", () => {
            const value = Number(dialog.returnValue) || null;
            dialog.remove();
            resolve(value);
        });
        dialog.showModal();
    });
}

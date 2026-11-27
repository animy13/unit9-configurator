/* Before a pad is read: connect, try the demo, or why WebHID is missing. */

import { t } from "../i18n/index.js";
import { el } from "./dom.js";

export function createStart({ onConnect, onDemo }) {
    const hint = el("p", { class: "start-hint" });
    const error = el("p", { class: "start-error", role: "alert" });
    const connect = el("button", { type: "button", class: "solid-button", onclick: onConnect });
    const demo = el("button", { type: "button", class: "text-button", onclick: onDemo });
    const root = el("div", { class: "start" }, hint, el("div", { class: "start-actions" }, connect, demo), error);

    function update({ conn, supported, startError }) {
        root.hidden = conn !== "none";
        if (root.hidden) return;
        hint.textContent = supported ? t("start.hint") : t("start.unsupported");
        connect.textContent = t("start.connect");
        connect.hidden = !supported;
        demo.textContent = t("start.demo");
        error.textContent = startError || "";
    }

    return { root, update };
}

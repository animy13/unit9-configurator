/* Top bar: name, connection status, RU | EN, theme, shortcuts, settings. */

import { LANGS, t, getLang } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { UI_ICONS } from "./icons.js";
import { isDark } from "./theme.js";

export function createHeader({ onLang, onTheme, onHelp, onSettings, onReconnect }) {
    const status = el("p", { class: "status", role: "status" });
    const reconnect = el("button", { type: "button", class: "text-button", onclick: onReconnect });
    const langButtons = Object.keys(LANGS).map((code) =>
        el("button", { type: "button", class: "lang-button", lang: code, onclick: () => onLang(code) }, t(`lang.${code}`)));
    const langs = el("div", { class: "langs", role: "group" }, langButtons);
    /* Shows the theme on screen; its name says what pressing it does. */
    const theme = el("button", { type: "button", class: "icon-button", onclick: onTheme });
    const help = el("button", { type: "button", class: "icon-button", onclick: onHelp }, markup(UI_ICONS.keyboard));
    const settings = el("button", { type: "button", class: "icon-button", onclick: onSettings }, markup(UI_ICONS.gear));
    const root = el("header", { class: "topbar" },
        el("h1", { class: "wordmark" }, "UNIT9"), el("div", { class: "topbar-status" }, status, reconnect),
        el("div", { class: "topbar-end" }, langs, theme, help, settings));

    /* conn: "none" | "reading" | "hid" | "demo" | "lost" */
    function update({ conn, canReconnect }) {
        reconnect.hidden = !canReconnect;
        reconnect.textContent = t("conn.reconnect");
        status.dataset.state = conn;
        status.textContent = {
            none: "",
            reading: t("conn.reading"),
            hid: t("conn.connected"),
            demo: t("conn.demo"),
            lost: t("conn.disconnected")
        }[conn];
        langs.setAttribute("aria-label", t("lang.label"));
        langButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.lang === getLang())));
        const dark = isDark();
        theme.replaceChildren(markup(dark ? UI_ICONS.moon : UI_ICONS.sun));
        theme.setAttribute("aria-label", t(dark ? "theme.toLight" : "theme.toDark"));
        theme.title = t(dark ? "theme.toLight" : "theme.toDark");
        help.setAttribute("aria-label", t("help.title"));
        help.title = t("help.title");
        help.hidden = conn === "none";
        settings.setAttribute("aria-label", t("settings.title"));
        settings.title = t("settings.title");
        settings.hidden = conn === "none";
    }

    return { root, update };
}

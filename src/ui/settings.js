/*
 * Settings: tapping term, case color, layout files, disconnect. Term and
 * color edit the draft like any binding, so they are saved from the same
 * save bar.
 */

import { CASE_COLORS, TERM_MAX_MS, TERM_MIN_MS, TERM_STEP_MS } from "../hid/protocol.js";
import { t } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { UI_ICONS } from "./icons.js";
import { artUrl } from "./pad.js";

/*
 * store: the app store; demo: true in demo mode.
 * onExport() saves the draft to a file; onImport(file) is called with the
 * chosen file once the dialog has closed, so its result shows on the page.
 * onDisconnect() is called after the user confirmed (if needed).
 */
export function openSettings({ store, demo, onExport, onImport, onDisconnect }) {
    const { draft } = store.getState();
    const dirtyMark = () => el("span", { class: "slot-dirty" }, t("slot.changed"));

    const termValue = el("output", { class: "term-value", for: "term" });
    const termDirty = el("span", { class: "setting-dirty" });
    const slider = el("input", {
        id: "term",
        type: "range",
        class: "term-slider",
        min: TERM_MIN_MS,
        max: TERM_MAX_MS,
        step: TERM_STEP_MS,
        value: draft.termMs,
        "aria-describedby": "term-hint"
    });

    const swatches = CASE_COLORS.map((name, i) => el("button", {
        type: "button",
        class: "swatch swatch-small",
        value: String(i + 1),
        onclick: () => { store.setCaseColor(i + 1); refresh(); }
    }, el("img", { src: artUrl(name), alt: "" }), el("span", {}, t(`color.${i + 1}`))));
    const colorDirty = el("span", { class: "setting-dirty" });

    const picker = el("input", { type: "file", accept: ".json,application/json", hidden: true });
    picker.addEventListener("change", () => {
        const [file] = picker.files;
        if (!file) return;
        dialog.close();
        onImport(file);
    });
    const exportButton = el("button", { type: "button", class: "file-button", onclick: onExport },
        markup(UI_ICONS.fileSave), t("settings.export"));
    const importButton = el("button", { type: "button", class: "file-button", onclick: () => picker.click() },
        markup(UI_ICONS.fileOpen), t("settings.import"));

    /* Space is reserved (visibility), so showing it never moves the button. */
    const warn = el("p", { class: "settings-warn", id: "settings-warn" }, t("settings.discardWarn"));
    const leaveLabel = demo ? t("settings.leaveDemo") : t("conn.disconnect");
    const leave = el("button", { type: "button", class: "text-button danger-button" }, leaveLabel);

    const close = el("button", { type: "button", class: "icon-button", "aria-label": t("common.close"), onclick: () => dialog.close() },
        markup(UI_ICONS.close));
    const dialog = el("dialog", { class: "settings", "aria-labelledby": "settings-title", closedby: "any" },
        el("header", { class: "settings-head" }, el("h2", { id: "settings-title", class: "dialog-title" }, t("settings.title")), close),
        el("section", { class: "setting" },
            el("div", { class: "setting-head" },
                el("label", { for: "term", class: "setting-name" }, t("settings.term")), termDirty, termValue),
            slider,
            el("p", { class: "setting-hint", id: "term-hint" }, t("settings.termHint"))),
        el("section", { class: "setting" },
            el("div", { class: "setting-head" }, el("h3", { class: "setting-name", id: "color-name" }, t("settings.color")), colorDirty),
            el("div", { class: "swatches swatches-small", role: "group", "aria-labelledby": "color-name" }, swatches),
            el("p", { class: "setting-hint" }, t("settings.colorHint"))),
        el("section", { class: "setting" },
            el("div", { class: "setting-head" }, el("h3", { class: "setting-name" }, t("settings.layout"))),
            el("div", { class: "file-buttons" }, exportButton, importButton, picker),
            el("p", { class: "setting-hint" }, t("settings.layoutHint"))),
        el("footer", { class: "settings-foot" }, warn, leave));

    function refresh() {
        const { device, draft: d } = store.getState();
        termValue.textContent = t("settings.termValue", { ms: d.termMs });
        termDirty.replaceChildren(...(d.termMs !== device.termMs ? [dirtyMark()] : []));
        colorDirty.replaceChildren(...(d.caseColor !== device.caseColor ? [dirtyMark()] : []));
        swatches.forEach((b, i) => b.setAttribute("aria-pressed", String(d.caseColor === i + 1)));
        /* Fill the track up to the thumb. */
        slider.style.setProperty("--fill", `${((d.termMs - TERM_MIN_MS) / (TERM_MAX_MS - TERM_MIN_MS)) * 100}%`);
    }

    slider.addEventListener("input", () => { store.setTerm(Number(slider.value), { coalesce: true }); refresh(); });
    slider.addEventListener("change", () => store.settle());

    leave.addEventListener("click", () => {
        if (store.changeCount() > 0 && !warn.classList.contains("is-shown")) {
            /* Ask once: the warning appears and the button says what will happen. */
            warn.classList.add("is-shown");
            leave.textContent = t("settings.disconnectAnyway");
            leave.setAttribute("aria-describedby", "settings-warn");
            return;
        }
        dialog.close();
        onDisconnect();
    });

    document.body.append(dialog);
    refresh();
    return new Promise((resolve) => {
        dialog.addEventListener("close", () => {
            store.settle();
            dialog.remove();
            resolve();
        });
        dialog.showModal();
        slider.focus();
    });
}

/*
 * The panel for the selected key: three slots (Tap, Hold, Double tap).
 * Clicking a slot's binding starts capture; while capturing, the slot shows
 * the chord held so far; Choose... opens the palette; "+ Modifiers" under
 * the binding opens a row of the 8 modifiers (left / right apart) to toggle
 * by hand, for chords the browser or the system takes before capture can
 * see them (Win+E...).
 *
 * Keyboard: Up / Down move between the slots, Enter on a binding starts
 * capture (it is a button), Delete / Backspace clears the focused Hold or
 * Double (main.js clears the active slot when the focus is elsewhere).
 */

import { ACTIONS, MOD, isEmptyBinding } from "../hid/protocol.js";
import { bindingKeycaps, modifierLabels } from "../model/keycodes.js";
import { presetForBinding } from "../model/catalog.js";
import { t, getLang } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { ACTION_GLYPHS, UI_ICONS } from "./icons.js";
import { keycaps } from "./keycaps.js";

const MOD_ROWS = [
    ["slot.modsLeft", [MOD.LCTRL, MOD.LSHIFT, MOD.LALT, MOD.LGUI]],
    ["slot.modsRight", [MOD.RCTRL, MOD.RSHIFT, MOD.RALT, MOD.RGUI]]
];

/* onModifier(action, bit) toggles one modifier of that slot's binding. */
export function createKeyPanel({ onClose, onCapture, onClear, onChoose, onAction, onModifier }) {
    const title = el("h2", { class: "panel-title", id: "panel-title" });
    const close = el("button", { type: "button", class: "icon-button", onclick: onClose }, markup(UI_ICONS.close));
    const slots = el("div", { class: "slots" });
    const root = el("aside", { class: "panel", "aria-labelledby": "panel-title", hidden: true },
        el("header", { class: "panel-head" }, title, close), slots);

    const focusSlot = (action) => slots.querySelector(`[data-focus="binding-${action}"]`)?.focus();
    /* Which slot shows its modifier row; per key, closed when the key changes. */
    let modsOpen = null;
    let shownKey = null;
    let lastView = null;

    function toggleMods(action) {
        modsOpen = modsOpen === action ? null : action;
        update(lastView);
    }

    /* The last modifier of a Tap with no keys cannot go: Tap is never empty. */
    function modifierRow(action, binding, labelOpts) {
        const lone = action === 0 && binding.usages.every((u) => u === 0);
        return el("div", { class: "slot-mods", id: `mods-${action}`, role: "group", "aria-label": t("slot.modifiers") },
            MOD_ROWS.map(([label, bits]) => el("div", { class: "slot-mods-row" },
                el("span", { class: "slot-mods-label" }, t(label)),
                bits.map((bit) => {
                    const on = (binding.modifiers & bit) !== 0;
                    const locked = on && lone && binding.modifiers === bit;
                    return el("button", {
                        type: "button",
                        class: "mod-chip",
                        "aria-pressed": String(on),
                        "data-focus": `mod-${action}-${bit}`,
                        disabled: locked,
                        title: locked ? t("slot.tapRequired") : null,
                        onclick: () => onModifier(action, bit)
                    }, modifierLabels(bit, labelOpts)[0]);
                }))));
    }

    slots.addEventListener("keydown", (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const action = ACTIONS.indexOf(event.target.closest?.(".slot")?.dataset.action);
        if (action < 0) return;
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (step) {
            event.preventDefault();
            const next = action + step;
            if (next < 0 || next >= ACTIONS.length) return;
            onAction(next);
            focusSlot(next);
        } else if ((event.key === "Delete" || event.key === "Backspace") && action !== 0) {
            event.preventDefault();
            onClear(action);
            focusSlot(action);
        }
    });

    function bindingBody(binding, { listening, preview, labelOpts }) {
        if (listening) {
            return [
                isEmptyBinding(preview)
                    ? el("span", { class: "slot-listening" }, t("capture.listening"))
                    : keycaps(preview, labelOpts),
                el("span", { class: "slot-hint" }, t("capture.cancel"))
            ];
        }
        if (isEmptyBinding(binding)) {
            return [el("span", { class: "slot-empty" }, t("slot.empty"))];
        }
        /* The preset name, unless it only repeats the keycaps ("F15"). */
        const name = presetForBinding(binding)?.name[getLang()];
        const caps = bindingKeycaps(binding, labelOpts).join(" ");
        return [keycaps(binding, labelOpts), name && name !== caps ? el("span", { class: "slot-preset" }, name) : null];
    }

    function slot(action, binding, { active, dirty, listening, preview, labelOpts }) {
        const empty = isEmptyBinding(binding);
        const preset = empty ? null : presetForBinding(binding);
        const name = t(`action.${action}`);
        const label = listening ? t("capture.listening")
            : empty ? t("slot.empty")
            : preset?.name[getLang()] || bindingKeycaps(binding, labelOpts).join(" ");
        return el("section", {
            class: `slot${active ? " is-active" : ""}${dirty ? " is-dirty" : ""}${listening ? " is-listening" : ""}`,
            "data-action": ACTIONS[action]
        },
        el("div", { class: "slot-head" },
            el("h3", { class: "slot-name" }, markup(ACTION_GLYPHS[action]), name,
                dirty ? el("span", { class: "slot-dirty" }, t("slot.changed")) : null),
            el("div", { class: "slot-tools" },
                el("button", { type: "button", class: "text-button", "data-focus": `choose-${action}`, onclick: () => onChoose(action) }, t("slot.choose")),
                action !== 0 && !empty
                    ? el("button", { type: "button", class: "icon-button", "data-focus": `clear-${action}`, "aria-label": t("slot.clear"), title: t("slot.clear"), onclick: () => onClear(action) }, markup(UI_ICONS.close))
                    : null)),
        el("button", {
            type: "button",
            class: "slot-binding",
            "data-focus": `binding-${action}`,
            "aria-label": `${name}: ${label}`,
            "aria-pressed": String(listening),
            onclick: () => onCapture(action)
        }, bindingBody(binding, { listening, preview, labelOpts })),
        el("button", {
            type: "button",
            class: "mods-toggle",
            "data-focus": `mods-${action}`,
            "aria-expanded": String(modsOpen === action),
            "aria-controls": `mods-${action}`,
            onclick: () => toggleMods(action)
        }, markup(modsOpen === action ? UI_ICONS.minus : UI_ICONS.plus), t("slot.modifiers")),
        modsOpen === action ? modifierRow(action, binding, labelOpts) : null,
        listening ? el("p", { class: "slot-note" }, t("capture.blocked")) : null);
    }

    /* capture: null | { action, preview } for the selected key */
    function update(view) {
        const { draft, selection, isDirty, labelOpts, capture } = view;
        lastView = view;
        const key = selection.key;
        root.hidden = key === null || !draft;
        if (key !== shownKey) modsOpen = null;
        shownKey = key;
        if (root.hidden) return;
        const focused = root.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
        title.textContent = t("key.title", { n: key + 1 });
        close.setAttribute("aria-label", t("common.close"));
        slots.replaceChildren(...draft.keys[key].map((binding, action) => slot(action, binding, {
            active: selection.action === action,
            dirty: isDirty(key, action),
            listening: capture?.action === action,
            preview: capture?.preview,
            labelOpts
        })));
        if (focused) {
            (slots.querySelector(`[data-focus="${focused}"]`) || slots.querySelector(`[data-focus="binding-${selection.action}"]`))?.focus();
        }
    }

    return { root, update, focusSlot };
}

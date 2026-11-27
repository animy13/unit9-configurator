/*
 * The pad: the top-view image with one button per keycap laid over it.
 * Each cap shows its Tap binding as a legend (an icon for media/system
 * aliases), timing glyphs when Hold / Double are set, and a dot while the
 * key has unsaved changes.
 *
 * The caps are one Tab stop (roving tabindex): arrows move between them,
 * Home / End jump to the first / last key.
 *
 * While testing, caps the pad reports held look pressed, hit() flashes the
 * cap that fired with the action's name, and pointer presses go to
 * onPress(index, down) (the demo presses its simulated keys).
 */

import { CASE_COLORS, KEY_COUNT, isEmptyBinding } from "../hid/protocol.js";
import { ALIASES, modifierLabels, usageLabel } from "../model/keycodes.js";
import { t } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { ACTION_GLYPHS, ALIAS_ICONS } from "./icons.js";
import { spokenBinding } from "./keycaps.js";

export const DEFAULT_COLOR = "black";
const COLUMNS = 3;
const HIT_MS = 900;

export function colorName(caseColor) {
    return CASE_COLORS[caseColor - 1] || DEFAULT_COLOR;
}

export function artUrl(color) {
    return `assets/pad/${color}/base.svg`;
}

/* What to print on a cap: an alias icon, or modifiers above the key names. */
function legend(binding, opts) {
    const usages = binding.usages.filter(Boolean);
    if (binding.modifiers === 0 && usages.length === 1 && ALIASES[usages[0]]) {
        return el("span", { class: "legend legend-icon" }, markup(ALIAS_ICONS[ALIASES[usages[0]].id]));
    }
    const mods = modifierLabels(binding.modifiers, opts);
    const keys = usages.map((u) => (ALIASES[u] ? ALIASES[u].label : usageLabel(u, opts)));
    const main = keys.join(" ") || mods.pop() || "";
    return el("span", { class: `legend${main.length > 4 ? " legend-long" : ""}` },
        mods.length ? el("span", { class: "legend-mods" }, mods.join(" ")) : null,
        el("span", { class: "legend-main" }, main));
}

/* Text for screen readers: "Key 4: Copy, Ctrl C" */
function describe(index, binding, opts) {
    return `${t("key.title", { n: index + 1 })}: ${spokenBinding(binding, opts)}`;
}

/* Where an arrow key goes from `index` on the 3 x 3 grid; no wrapping. */
function step(index, key) {
    const col = index % COLUMNS;
    switch (key) {
        case "ArrowLeft": return col > 0 ? index - 1 : index;
        case "ArrowRight": return col < COLUMNS - 1 ? index + 1 : index;
        case "ArrowUp": return index >= COLUMNS ? index - COLUMNS : index;
        case "ArrowDown": return index + COLUMNS < KEY_COUNT ? index + COLUMNS : index;
        case "Home": return 0;
        case "End": return KEY_COUNT - 1;
        default: return null;
    }
}

/* onMove(index): focus moved to another cap with the keyboard. */
export function createPad({ layout, onSelect, onMove, onPress }) {
    const art = el("img", { class: "pad-art", alt: "", draggable: "false", decoding: "async" });
    const caps = layout.keys.map((rect, index) => el("button", {
        type: "button",
        class: "cap",
        style: {
            left: `${rect.x * 100}%`, top: `${rect.y * 100}%`,
            width: `${rect.w * 100}%`, height: `${rect.h * 100}%`
        },
        onclick: () => onSelect(index),
        onfocus: () => { current = index; syncTabStop(); },
        onpointerdown: (event) => {
            if (!testing || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            onPress(index, true);
        },
        onpointerup: () => { if (testing) onPress(index, false); },
        onpointercancel: () => { if (testing) onPress(index, false); }
    }));
    const hitTimers = [];
    const grid = el("div", { class: "pad-caps", role: "group" }, caps);
    const root = el("div", { class: "pad" }, art, grid);
    let shownColor = null;
    let current = 0;
    let testing = false;

    function syncTabStop() {
        caps.forEach((cap, i) => { cap.tabIndex = i === current ? 0 : -1; });
    }

    grid.addEventListener("keydown", (event) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const from = caps.indexOf(event.target);
        const to = from < 0 ? null : step(from, event.key);
        if (to === null) return;
        event.preventDefault();
        if (to === from) return;
        caps[to].focus();
        onMove(to);
    });

    function update({ draft, selection, isDirty, interactive, labelOpts, caseColor, testing: test, pressed }) {
        testing = Boolean(test);
        root.classList.toggle("is-testing", testing);
        const color = colorName(caseColor);
        if (color !== shownColor) {
            art.src = artUrl(color);
            root.dataset.color = color;
            shownColor = color;
        }
        root.classList.toggle("is-idle", !interactive);
        /* No pad yet: the caps are only a picture, out of focus and the a11y tree. */
        grid.inert = !interactive;
        grid.setAttribute("aria-label", t("pad.label"));
        /* The Tab stop follows the selection, otherwise the last focused cap. */
        if (selection.key !== null) current = selection.key;
        syncTabStop();
        caps.forEach((cap, index) => {
            cap.disabled = !interactive;
            if (!draft) {
                cap.replaceChildren();
                cap.removeAttribute("aria-label");
                return;
            }
            cap.classList.toggle("is-down", testing && Boolean(pressed & (1 << index)));
            /* The key test is about gestures, not bindings: just the number the log uses. */
            if (testing) {
                cap.replaceChildren(el("span", { class: "legend legend-number", "aria-hidden": "true" }, String(index + 1)));
                cap.setAttribute("aria-label", t("key.title", { n: index + 1 }));
                cap.setAttribute("aria-pressed", "false");
                return;
            }
            const [tap, hold, double] = draft.keys[index];
            cap.replaceChildren(...[
                legend(tap, labelOpts),
                el("span", { class: "cap-glyphs" },
                    isEmptyBinding(hold) ? null : markup(ACTION_GLYPHS[1]),
                    isEmptyBinding(double) ? null : markup(ACTION_GLYPHS[2])),
                isDirty(index) ? el("span", { class: "cap-dirty", title: t("slot.changed") }) : null
            ].filter(Boolean));
            cap.setAttribute("aria-label", describe(index, tap, labelOpts));
            cap.setAttribute("aria-pressed", String(selection.key === index));
        });
    }

    /* The cap that fired in the live test: a ring and the action's name. */
    function hit(index, action) {
        const cap = caps[index];
        clearTimeout(hitTimers[index]);
        cap.classList.remove("is-hit");
        void cap.offsetWidth;
        cap.dataset.hit = t(`action.${action}`);
        cap.classList.add("is-hit");
        hitTimers[index] = setTimeout(() => cap.classList.remove("is-hit"), HIT_MS);
    }

    /* A short press-and-release, played when a binding is assigned. */
    function press(index) {
        const cap = caps[index];
        cap.classList.remove("is-pressed");
        void cap.offsetWidth;
        cap.classList.add("is-pressed");
    }

    return { root, update, press, hit, focus: (i) => caps[i]?.focus() };
}

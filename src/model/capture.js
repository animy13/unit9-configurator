/*
 * Turns a key chord from the computer keyboard into a binding.
 * Feed it KeyboardEvent.code values (AGENTS.md rule 8: never event.key).
 *
 * Hold any modifiers and press up to three other keys; the binding is fixed
 * when every key is released. A modifier alone (press and release Ctrl) is a
 * binding too. Escape cancels; Escape itself is assigned from the palette.
 */

import { USAGES_PER_KEY, makeBinding } from "../hid/protocol.js";
import { CODE_TO_MODIFIER, CODE_TO_USAGE } from "./keycodes.js";
import { MOD } from "../hid/protocol.js";

/* Windows sends AltGr as a fake ControlLeft right before AltRight. */
const ALTGR_WINDOW_MS = 10;

export function createCapture() {
    const held = new Set();
    let modifiers = 0;
    const usages = [];
    let ctrlDownAt = -Infinity;

    const binding = () => makeBinding(modifiers, ...usages);
    const empty = () => modifiers === 0 && usages.length === 0;

    return {
        get binding() {
            return binding();
        },

        /*
         * Returns { type: "cancel" } | { type: "update", binding } |
         * { type: "ignore" } (unknown key or auto-repeat).
         */
        keydown(code, { repeat = false, timeStamp = 0 } = {}) {
            if (code === "Escape") {
                return { type: "cancel" };
            }
            if (repeat || held.has(code)) {
                return { type: "ignore" };
            }
            const bit = CODE_TO_MODIFIER[code];
            if (bit) {
                if (code === "AltRight" && held.has("ControlLeft") && timeStamp - ctrlDownAt <= ALTGR_WINDOW_MS) {
                    held.delete("ControlLeft");
                    modifiers &= ~MOD.LCTRL;
                }
                if (code === "ControlLeft") {
                    ctrlDownAt = timeStamp;
                }
                held.add(code);
                modifiers |= bit;
                return { type: "update", binding: binding() };
            }
            const usage = CODE_TO_USAGE[code];
            if (!usage) {
                return { type: "ignore" };
            }
            held.add(code);
            if (!usages.includes(usage) && usages.length < USAGES_PER_KEY) {
                usages.push(usage);
            }
            return { type: "update", binding: binding() };
        },

        /* Returns { type: "done", binding } once everything is released. */
        keyup(code) {
            if (!held.delete(code)) {
                return { type: "ignore" };
            }
            if (held.size === 0 && !empty()) {
                return { type: "done", binding: binding() };
            }
            return { type: "update", binding: binding() };
        }
    };
}

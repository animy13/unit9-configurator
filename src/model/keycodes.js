/*
 * HID usages <-> KeyboardEvent.code, and keycap labels.
 * Capture always goes through event.code (AGENTS.md rule 8), so the stored
 * usage never depends on the keyboard layout; only the label does.
 */

import { MOD } from "../hid/protocol.js";

/* KeyboardEvent.code -> HID keyboard usage (page 0x07). */
export const CODE_TO_USAGE = {
    KeyA: 0x04, KeyB: 0x05, KeyC: 0x06, KeyD: 0x07, KeyE: 0x08, KeyF: 0x09,
    KeyG: 0x0A, KeyH: 0x0B, KeyI: 0x0C, KeyJ: 0x0D, KeyK: 0x0E, KeyL: 0x0F,
    KeyM: 0x10, KeyN: 0x11, KeyO: 0x12, KeyP: 0x13, KeyQ: 0x14, KeyR: 0x15,
    KeyS: 0x16, KeyT: 0x17, KeyU: 0x18, KeyV: 0x19, KeyW: 0x1A, KeyX: 0x1B,
    KeyY: 0x1C, KeyZ: 0x1D,
    Digit1: 0x1E, Digit2: 0x1F, Digit3: 0x20, Digit4: 0x21, Digit5: 0x22,
    Digit6: 0x23, Digit7: 0x24, Digit8: 0x25, Digit9: 0x26, Digit0: 0x27,
    Enter: 0x28, Escape: 0x29, Backspace: 0x2A, Tab: 0x2B, Space: 0x2C,
    Minus: 0x2D, Equal: 0x2E, BracketLeft: 0x2F, BracketRight: 0x30,
    Backslash: 0x31, Semicolon: 0x33, Quote: 0x34, Backquote: 0x35,
    Comma: 0x36, Period: 0x37, Slash: 0x38, CapsLock: 0x39,
    F1: 0x3A, F2: 0x3B, F3: 0x3C, F4: 0x3D, F5: 0x3E, F6: 0x3F,
    F7: 0x40, F8: 0x41, F9: 0x42, F10: 0x43, F11: 0x44, F12: 0x45,
    PrintScreen: 0x46, ScrollLock: 0x47, Pause: 0x48,
    Insert: 0x49, Home: 0x4A, PageUp: 0x4B, Delete: 0x4C, End: 0x4D, PageDown: 0x4E,
    ArrowRight: 0x4F, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52,
    NumLock: 0x53,
    NumpadDivide: 0x54, NumpadMultiply: 0x55, NumpadSubtract: 0x56,
    NumpadAdd: 0x57, NumpadEnter: 0x58,
    Numpad1: 0x59, Numpad2: 0x5A, Numpad3: 0x5B, Numpad4: 0x5C,
    Numpad5: 0x5D, Numpad6: 0x5E, Numpad7: 0x5F, Numpad8: 0x60, Numpad9: 0x61,
    Numpad0: 0x62, NumpadDecimal: 0x63,
    IntlBackslash: 0x64, ContextMenu: 0x65, NumpadEqual: 0x67,
    F13: 0x68, F14: 0x69, F15: 0x6A, F16: 0x6B, F17: 0x6C, F18: 0x6D,
    F19: 0x6E, F20: 0x6F, F21: 0x70, F22: 0x71, F23: 0x72, F24: 0x73
};

export const USAGE_TO_CODE = Object.fromEntries(
    Object.entries(CODE_TO_USAGE).map(([code, usage]) => [usage, code]));

/* Modifier keys only set a bit; they are never stored as a usage. */
export const CODE_TO_MODIFIER = {
    ControlLeft: MOD.LCTRL, ShiftLeft: MOD.LSHIFT, AltLeft: MOD.LALT, MetaLeft: MOD.LGUI, OSLeft: MOD.LGUI,
    ControlRight: MOD.RCTRL, ShiftRight: MOD.RSHIFT, AltRight: MOD.RALT, MetaRight: MOD.RGUI, OSRight: MOD.RGUI
};

/* Display order: Ctrl, Shift, Alt, Win; left before right. */
const MODIFIER_ORDER = [
    [MOD.LCTRL, "ctrl", false], [MOD.RCTRL, "ctrl", true],
    [MOD.LSHIFT, "shift", false], [MOD.RSHIFT, "shift", true],
    [MOD.LALT, "alt", false], [MOD.RALT, "alt", true],
    [MOD.LGUI, "gui", false], [MOD.RGUI, "gui", true]
];

const MODIFIER_NAMES = {
    pc: { ctrl: "Ctrl", shift: "Shift", alt: "Alt", gui: "Win" },
    mac: { ctrl: "⌃ Ctrl", shift: "⇧ Shift", alt: "⌥ Opt", gui: "⌘ Cmd" }
};

/* Labels for usages that are the same in every layout. */
const FIXED_LABELS = {
    0x28: "Enter", 0x29: "Esc", 0x2A: "Backspace", 0x2B: "Tab", 0x2C: "Space",
    0x39: "Caps Lock",
    0x46: "PrtSc", 0x47: "Scroll Lock", 0x48: "Pause",
    0x49: "Insert", 0x4A: "Home", 0x4B: "PgUp", 0x4C: "Delete", 0x4D: "End", 0x4E: "PgDn",
    0x4F: "→", 0x50: "←", 0x51: "↓", 0x52: "↑",
    0x53: "Num Lock",
    0x54: "Num /", 0x55: "Num *", 0x56: "Num −", 0x57: "Num +", 0x58: "Num Enter",
    0x59: "Num 1", 0x5A: "Num 2", 0x5B: "Num 3", 0x5C: "Num 4", 0x5D: "Num 5",
    0x5E: "Num 6", 0x5F: "Num 7", 0x60: "Num 8", 0x61: "Num 9", 0x62: "Num 0",
    0x63: "Num .", 0x65: "Menu", 0x67: "Num =",
    /* Keyboard-page volume keys: valid, but Windows ignores them; shown for old bindings. */
    0x7F: "Mute (kbd)", 0x80: "Vol+ (kbd)", 0x81: "Vol− (kbd)"
};
for (let n = 1; n <= 12; n += 1) FIXED_LABELS[0x39 + n] = `F${n}`;
for (let n = 13; n <= 24; n += 1) FIXED_LABELS[0x68 + n - 13] = `F${n}`;

/* US-layout characters, the fallback when the layout map is unavailable. */
const US_LABELS = {
    0x2D: "-", 0x2E: "=", 0x2F: "[", 0x30: "]", 0x31: "\\", 0x33: ";", 0x34: "'",
    0x35: "`", 0x36: ",", 0x37: ".", 0x38: "/", 0x64: "\\"
};
for (let u = 0x04; u <= 0x1D; u += 1) US_LABELS[u] = String.fromCharCode(0x41 + u - 0x04);
for (let u = 0x1E; u <= 0x26; u += 1) US_LABELS[u] = String(u - 0x1D);
US_LABELS[0x27] = "0";

/* Consumer (0xE0..0xED) and System (0xFB..0xFD) aliases, see protocol.md. */
export const ALIASES = {
    0xE0: { id: "play", label: "⏯" },
    0xE1: { id: "next", label: "⏭" },
    0xE2: { id: "prev", label: "⏮" },
    0xE3: { id: "stop", label: "⏹" },
    0xE4: { id: "ffwd", label: "⏩" },
    0xE5: { id: "rewind", label: "⏪" },
    0xE6: { id: "mute", label: "🔇" },
    0xE7: { id: "volUp", label: "🔊+" },
    0xE8: { id: "volDown", label: "🔉−" },
    0xE9: { id: "calc", label: "Calc" },
    0xEA: { id: "browserHome", label: "Web" },
    0xEB: { id: "mail", label: "Mail" },
    0xEC: { id: "brightUp", label: "☀+" },
    0xED: { id: "brightDown", label: "☀−" },
    0xFB: { id: "power", label: "⏻" },
    0xFC: { id: "sleep", label: "Sleep" },
    0xFD: { id: "wake", label: "Wake" }
};

export function usageKind(usage) {
    if (usage >= 0xE0 && usage <= 0xED) return "consumer";
    if (usage >= 0xFB && usage <= 0xFD) return "system";
    return "keyboard";
}

export function detectPlatform(nav = globalThis.navigator) {
    const p = nav?.userAgentData?.platform || nav?.platform || "";
    return /mac/i.test(p) ? "mac" : "pc";
}

/*
 * Label for one usage. layoutMap is the result of
 * navigator.keyboard.getLayoutMap() (a Map of code -> character) or null.
 */
export function usageLabel(usage, { layoutMap = null } = {}) {
    if (ALIASES[usage]) return ALIASES[usage].label;
    if (FIXED_LABELS[usage]) return FIXED_LABELS[usage];
    const code = USAGE_TO_CODE[usage];
    const local = code && layoutMap?.get(code);
    if (local) return local.toUpperCase();
    return US_LABELS[usage] || `0x${usage.toString(16).toUpperCase().padStart(2, "0")}`;
}

export function modifierLabels(mask, { platform = "pc" } = {}) {
    const names = MODIFIER_NAMES[platform] || MODIFIER_NAMES.pc;
    return MODIFIER_ORDER
        .filter(([bit]) => mask & bit)
        .map(([, name, right]) => {
            if (!right) return names[name];
            return platform === "pc" && name === "alt" ? "AltGr" : `R${names[name]}`;
        });
}

/* Keycaps for a binding: modifiers first, then the usages. Empty -> []. */
export function bindingKeycaps(binding, options = {}) {
    return [
        ...modifierLabels(binding.modifiers, options),
        ...binding.usages.filter(Boolean).map((u) => usageLabel(u, options))
    ];
}

/* Loads the layout map where the browser supports it. */
export async function loadLayoutMap(nav = globalThis.navigator) {
    try {
        return (await nav?.keyboard?.getLayoutMap?.()) || null;
    } catch {
        return null;
    }
}

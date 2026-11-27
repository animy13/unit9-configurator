/*
 * Layout files: the 27 bindings and the tapping term as JSON, for backups
 * and sharing. The case color stays out: it belongs to the pad, not the
 * layout. Pure, so Node tests can use it.
 *
 *   { "format": "unit9-keymap", "version": 1, "termMs": 200,
 *     "keys": [ { "tap": { "mods": ["LCtrl"], "usages": [6], "label": "Ctrl C" },
 *                 "hold": null, "double": null }, ... 9 keys ] }
 *
 * "label" is only there for people reading the file; import ignores it.
 */

import {
    ACTIONS, KEY_COUNT, MOD, TERM_MAX_MS, TERM_MIN_MS, TERM_STEP_MS, USAGES_PER_KEY,
    isEmptyBinding, isValidBinding, isValidUsageSlot, makeBinding
} from "../hid/protocol.js";
import { bindingKeycaps } from "./keycodes.js";

export const FILE_FORMAT = "unit9-keymap";
export const FILE_VERSION = 1;

const MOD_NAMES = [
    ["LCtrl", MOD.LCTRL], ["LShift", MOD.LSHIFT], ["LAlt", MOD.LALT], ["LGui", MOD.LGUI],
    ["RCtrl", MOD.RCTRL], ["RShift", MOD.RSHIFT], ["RAlt", MOD.RALT], ["RGui", MOD.RGUI]
];
const MOD_BITS = Object.fromEntries(MOD_NAMES);

export class KeymapFileError extends Error {
    /* code: "json" | "format" | "version" | "binding" | "term"; binding errors carry key, action */
    constructor(code, message, detail = {}) {
        super(message);
        this.name = "KeymapFileError";
        this.code = code;
        Object.assign(this, detail);
    }
}

function bindingToFile(binding) {
    if (isEmptyBinding(binding)) return null;
    return {
        mods: MOD_NAMES.filter(([, bit]) => binding.modifiers & bit).map(([name]) => name),
        usages: binding.usages.filter(Boolean),
        label: bindingKeycaps(binding).join(" ")
    };
}

/* JSON with spaces but on one line: { "mods": ["LCtrl"], "usages": [6] } */
function inline(value) {
    if (value === null) return "null";
    const parts = Object.entries(value).map(([k, v]) =>
        `${JSON.stringify(k)}: ${Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(", ")}]` : JSON.stringify(v)}`);
    return `{ ${parts.join(", ")} }`;
}

/* snapshot: { keys: [9][3] bindings, termMs } -> the file's text, one line per binding */
export function serializeKeymap(snapshot) {
    const keys = snapshot.keys.map((key) => {
        const lines = ACTIONS.map((name, action) => `      ${JSON.stringify(name)}: ${inline(bindingToFile(key[action]))}`);
        return `    {\n${lines.join(",\n")}\n    }`;
    });
    return [
        "{",
        `  "format": ${JSON.stringify(FILE_FORMAT)},`,
        `  "version": ${FILE_VERSION},`,
        `  "termMs": ${snapshot.termMs},`,
        `  "keys": [\n${keys.join(",\n")}\n  ]`,
        "}",
        ""
    ].join("\n");
}

function bindingFromFile(value, key, action) {
    const bad = (why) => new KeymapFileError("binding", `Key ${key + 1} ${ACTIONS[action]}: ${why}`, { key, action });
    if (value === null || value === undefined) {
        if (action === 0) throw bad("Tap cannot be empty");
        return makeBinding();
    }
    if (typeof value !== "object" || Array.isArray(value)) throw bad("not an object");
    const mods = value.mods ?? [];
    const usages = value.usages ?? [];
    if (!Array.isArray(mods) || !mods.every((m) => m in MOD_BITS)) throw bad("unknown modifier");
    if (!Array.isArray(usages) || usages.length > USAGES_PER_KEY
        || !usages.every((u) => Number.isInteger(u) && isValidUsageSlot(u))) {
        throw bad("bad usages");
    }
    const binding = makeBinding(mods.reduce((mask, m) => mask | MOD_BITS[m], 0), ...usages);
    if (!isValidBinding(action, binding)) throw bad("Tap cannot be empty");
    return binding;
}

/*
 * The file's text -> { keys, termMs }. termMs is undefined when the file
 * has none (the draft keeps its own). Throws KeymapFileError.
 */
export function parseKeymap(text) {
    let file;
    try {
        file = JSON.parse(text);
    } catch (error) {
        throw new KeymapFileError("json", `Not JSON: ${error.message}`);
    }
    if (!file || typeof file !== "object" || file.format !== FILE_FORMAT) {
        throw new KeymapFileError("format", "Not a UNIT9 layout file");
    }
    if (!Number.isInteger(file.version) || file.version < 1) {
        throw new KeymapFileError("format", `Bad version: ${file.version}`);
    }
    if (file.version > FILE_VERSION) {
        throw new KeymapFileError("version", `File version ${file.version} is newer than ${FILE_VERSION}`, { got: file.version });
    }
    if (!Array.isArray(file.keys) || file.keys.length !== KEY_COUNT) {
        throw new KeymapFileError("format", `Expected ${KEY_COUNT} keys`);
    }
    const keys = file.keys.map((entry, key) => {
        if (!entry || typeof entry !== "object") {
            throw new KeymapFileError("binding", `Key ${key + 1}: not an object`, { key, action: 0 });
        }
        return ACTIONS.map((name, action) => bindingFromFile(entry[name], key, action));
    });
    let termMs;
    if (file.termMs !== undefined) {
        termMs = file.termMs;
        if (!(Number.isInteger(termMs) && termMs >= TERM_MIN_MS && termMs <= TERM_MAX_MS && termMs % TERM_STEP_MS === 0)) {
            throw new KeymapFileError("term", `Bad tapping term: ${file.termMs}`);
        }
    }
    return { keys, termMs };
}

/* unit9-keymap-2026-11-07.json, in local time */
export function keymapFileName(date = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${FILE_FORMAT}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

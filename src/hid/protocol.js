/*
 * WebHID protocol v8: 8-byte feature reports, byte 7 = XOR of bytes 0..6.
 * Pure functions only (no DOM, no WebHID), so Node tests can use them.
 * Reference: docs/en/protocol.md. Firmware: firmware/src/platform_ch552_weact.c.
 */

export const PROTOCOL_VERSION = 8;

export const VENDOR_ID = 0x1209;
export const PRODUCT_ID = 0x5529;
/* The feature report lives on interface 0, the boot keyboard collection. */
export const KEYBOARD_USAGE_PAGE = 0x01;
export const KEYBOARD_USAGE = 0x06;
export const DEVICE_FILTERS = [
    { vendorId: VENDOR_ID, productId: PRODUCT_ID, usagePage: KEYBOARD_USAGE_PAGE, usage: KEYBOARD_USAGE }
];

export const REPORT_ID = 0;
export const REPORT_SIZE = 8;

export const KEY_COUNT = 9;
export const USAGES_PER_KEY = 3;
export const ACTIONS = ["tap", "hold", "double"];

export const CMD = {
    READ_KEY: 0x10,
    WRITE_KEY: 0x11,
    COMMIT: 0x13,
    ENTER_BOOTLOADER: 0x14,
    SET_CONFIG: 0x16,
    TEST_MODE: 0x17
};

export const SETTINGS_INDEX = 0x0F;
/* The key test's view: pressed keys and the last two resolved actions. */
export const TEST_INDEX = 0x0E;
export const TEST_SEQ_MASK = 0x3F;
export const PARAM = { TAPPING_TERM: 0, CASE_COLOR: 1 };

export const RESULT = {
    OK: 0,
    BAD_COMMAND: 1,
    STORAGE_ERROR: 2,
    BAD_INDEX: 3,
    BAD_USAGE: 4,
    BUSY: 5,
    BAD_PAYLOAD: 6
};

/* Tapping term travels in 10 ms units. */
export const TERM_MIN_MS = 100;
export const TERM_MAX_MS = 1000;
export const TERM_STEP_MS = 10;
export const TERM_DEFAULT_MS = 200;

/* Case color ids stored in settings param 1; 0 = not set, up to 15 allowed. */
export const CASE_COLORS = ["black", "white", "green", "purple"];
export const CASE_COLOR_MAX = 15;

export const MOD = {
    LCTRL: 0x01, LSHIFT: 0x02, LALT: 0x04, LGUI: 0x08,
    RCTRL: 0x10, RSHIFT: 0x20, RALT: 0x40, RGUI: 0x80
};

export class ProtocolError extends Error {
    /* code: "short" | "checksum" | "version" */
    constructor(code, message, detail = {}) {
        super(message);
        this.name = "ProtocolError";
        this.code = code;
        Object.assign(this, detail);
    }
}

export function xor(bytes, length = REPORT_SIZE - 1) {
    let x = 0;
    for (let i = 0; i < length; i += 1) {
        x ^= bytes[i];
    }
    return x & 0xFF;
}

/* [command, args..., 0 padding, xor] */
export function encode(command, args = []) {
    if (args.length > REPORT_SIZE - 2) {
        throw new RangeError(`Too many args: ${args.length}`);
    }
    const out = new Uint8Array(REPORT_SIZE);
    out[0] = command & 0xFF;
    args.forEach((value, i) => { out[i + 1] = value & 0xFF; });
    out[REPORT_SIZE - 1] = xor(out);
    return out;
}

export function readKey(index, action) {
    return encode(CMD.READ_KEY, [index, action]);
}

export function readSetting(param) {
    return encode(CMD.READ_KEY, [SETTINGS_INDEX, param]);
}

export function writeKey(index, action, binding) {
    const [u1, u2, u3] = binding.usages;
    return encode(CMD.WRITE_KEY, [index, binding.modifiers, u1, u2, u3, action]);
}

export function setConfig(param, value) {
    return encode(CMD.SET_CONFIG, [param, value]);
}

export function commit() {
    return encode(CMD.COMMIT);
}

/* On: the pad goes quiet and reports its keys; also a keep-alive poll. */
export function testMode(on) {
    return encode(CMD.TEST_MODE, [on ? 1 : 0]);
}

export function enterBootloader() {
    return encode(CMD.ENTER_BOOTLOADER, [0x42, 0x4F, 0x4F, 0x54]); /* "BOOT" */
}

/*
 * GET_REPORT: [version, packed_result, sel, b3, b4, b5, b6, xor]
 *   packed_result: bit 7 = pending, bits 0..6 = result code
 *   sel: index | action << 4 (key) or 0x0F | param << 4 (settings) or 0x0E (test)
 *   key: b3 = modifiers, b4..b6 = usages; settings: b3 = value
 *   test: b3 = keys 1..8 held, b4 = key 9 | seq << 1 | on << 7,
 *         b5 / b6 = latest / previous event (0x80 | action << 4 | key, 0 = none)
 */
export function parseReport(bytes) {
    if (!bytes || bytes.length < REPORT_SIZE) {
        throw new ProtocolError("short", `Feature report too short (${bytes ? bytes.length : 0} bytes)`);
    }
    const b = Array.from(bytes.slice(0, REPORT_SIZE));
    if (b[7] !== xor(b)) {
        throw new ProtocolError("checksum", `Checksum mismatch: ${hex(b)}`);
    }
    if (b[0] !== PROTOCOL_VERSION) {
        throw new ProtocolError("version", `Protocol v${b[0]}, expected v${PROTOCOL_VERSION}`, { got: b[0] });
    }
    const index = b[2] & 0x0F;
    const sel = (b[2] >> 4) & 0x0F;
    return {
        version: b[0],
        pending: (b[1] & 0x80) !== 0,
        result: b[1] & 0x7F,
        isSetting: index === SETTINGS_INDEX,
        index,
        sel,
        binding: makeBinding(b[3], b[4], b[5], b[6]),
        value: b[3],
        test: index === TEST_INDEX ? parseTestView(b) : null
    };
}

function testEvent(byte) {
    return byte & 0x80 ? { key: byte & 0x0F, action: (byte >> 4) & 0x03 } : null;
}

/* { pressed: 9-bit mask, seq: 0..63, on, events: [latest, previous] (null = none) } */
function parseTestView(b) {
    return {
        pressed: b[3] | ((b[4] & 0x01) << 8),
        seq: (b[4] >> 1) & TEST_SEQ_MASK,
        on: (b[4] & 0x80) !== 0,
        events: [testEvent(b[5]), testEvent(b[6])]
    };
}

export function hex(bytes) {
    return Array.from(bytes, (v) => v.toString(16).padStart(2, "0").toUpperCase()).join(" ");
}

/* ---- Bindings: { modifiers, usages: [u1, u2, u3] } ---- */

export function makeBinding(modifiers = 0, ...usages) {
    const padded = [0, 0, 0];
    usages.slice(0, USAGES_PER_KEY).forEach((u, i) => { padded[i] = u & 0xFF; });
    return { modifiers: modifiers & 0xFF, usages: padded };
}

export const EMPTY_BINDING = Object.freeze(makeBinding());

export function cloneBinding(b) {
    return { modifiers: b.modifiers, usages: b.usages.slice(0, USAGES_PER_KEY) };
}

export function bindingsEqual(a, b) {
    return a.modifiers === b.modifiers && a.usages.every((u, i) => u === b.usages[i]);
}

export function isEmptyBinding(b) {
    return b.modifiers === 0 && b.usages.every((u) => u === 0);
}

/* Mirrors keymap_is_valid_usage_slot(): empty, keyboard, consumer or system alias. */
export function isValidUsageSlot(u) {
    return u === 0
        || (u >= 0x04 && u <= 0xA4)
        || (u >= 0xE0 && u <= 0xED)
        || (u >= 0xFB && u <= 0xFD);
}

/* Mirrors keymap_is_valid_action(): Hold and Double may be empty, Tap may not. */
export function isValidBinding(action, b) {
    if (!b.usages.every(isValidUsageSlot)) {
        return false;
    }
    return action !== 0 || !isEmptyBinding(b);
}

export function termToWire(ms) {
    return Math.round(ms / TERM_STEP_MS);
}

export function termFromWire(value) {
    return value * TERM_STEP_MS;
}

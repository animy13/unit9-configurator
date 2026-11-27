/*
 * A software UNIT9 that speaks protocol v8 byte for byte, behind the same
 * interface as HidTransport. Used by the demo mode and by the tests.
 *
 * It mirrors webhid_handle_feature_out_payload() and the main-loop commit in
 * the firmware: a staged copy that READ/WRITE/SET_CONFIG work on, a pending
 * commit that rejects writes with BUSY, and a "flash" copy that survives
 * reconnects. The save finishes after `pollsToSave` GET_REPORTs instead of
 * after real time, so tests are deterministic.
 *
 * Test mode works as in the firmware too: press(key, down) stands for a
 * finger on a key, resolved into Tap / Hold / Double like taphold.c does
 * (without "hold on other key press"; in test mode as if every key had all
 * three bound), and reported in the test view.
 */

import {
    ACTIONS, CASE_COLOR_MAX, CMD, KEY_COUNT, PARAM, PROTOCOL_VERSION, REPORT_SIZE, RESULT,
    SETTINGS_INDEX, TERM_DEFAULT_MS, TERM_MAX_MS, TERM_MIN_MS, TEST_INDEX, TEST_SEQ_MASK,
    cloneBinding, isEmptyBinding, isValidBinding, makeBinding, termFromWire, termToWire, xor
} from "./protocol.js";
import { TransportError } from "./transport.js";

const PARAM_COUNT = 2;
const TERM_MIN = termToWire(TERM_MIN_MS);
const TERM_MAX = termToWire(TERM_MAX_MS);
/* MACROPAD_TEST_TIMEOUT_MS in app_config.h */
export const TEST_TIMEOUT_MS = 1000;

/* Firmware defaults: Tap = F13..F21, Hold/Double empty, 200 ms, color not set. */
export function defaultPadState() {
    return {
        keys: Array.from({ length: KEY_COUNT }, (_, i) =>
            ACTIONS.map((_, a) => (a === 0 ? makeBinding(0, 0x68 + i) : makeBinding()))),
        term: termToWire(TERM_DEFAULT_MS),
        color: 0
    };
}

function cloneState(s) {
    return { keys: s.keys.map((k) => k.map(cloneBinding)), term: s.term, color: s.color };
}

/*
 * taphold.c for presses: onFire(key, action) once per resolved press.
 * getState() -> the active keymap ({ keys, term }); allActions() -> true
 * to resolve every key as if Hold and Double were bound.
 */
function createTapHold({ getState, allActions, onFire, timers }) {
    const pending = new Map(); /* key -> { state: "down" | "upWait", timer } */
    const has = (key, action) => allActions() || !isEmptyBinding(getState().keys[key][action]);

    function wait(key, state, then) {
        const timer = timers.setTimeout(() => { pending.delete(key); then(); }, termFromWire(getState().term));
        pending.set(key, { state, timer });
    }

    return {
        down(key) {
            const p = pending.get(key);
            if (p?.state === "upWait") {
                timers.clearTimeout(p.timer);
                pending.delete(key);
                onFire(key, 2);
            } else if (!p) {
                if (!has(key, 1) && !has(key, 2)) onFire(key, 0);
                else wait(key, "down", () => onFire(key, has(key, 1) ? 1 : 0));
            }
        },

        up(key) {
            const p = pending.get(key);
            if (p?.state !== "down") return;
            timers.clearTimeout(p.timer);
            pending.delete(key);
            if (has(key, 2)) wait(key, "upWait", () => onFire(key, 0));
            else onFire(key, 0);
        },

        reset() {
            for (const p of pending.values()) timers.clearTimeout(p.timer);
            pending.clear();
        }
    };
}

export class SimulatedPad {
    /*
     * options.state       initial flash contents (defaults otherwise)
     * options.version     protocol version to answer with (test old firmware)
     * options.pollsToSave GET_REPORTs a commit stays pending
     * options.onSave      called with a copy of the flash after each save
     * options.now / timers  clock and timers (tests pass fakes)
     * faults (mutable):   storageError, stuckPending, corruptReadback,
     *                     unplugOnCommit
     */
    constructor({
        state = defaultPadState(), version = PROTOCOL_VERSION, pollsToSave = 2, onSave = null,
        now = () => Date.now(), timers = globalThis
    } = {}) {
        this.version = version;
        this.pollsToSave = pollsToSave;
        this.onSave = onSave;
        this.faults = { storageError: false, stuckPending: false, corruptReadback: false, unplugOnCommit: false };
        this.log = [];
        this.#now = now;
        this.#flash = cloneState(state);
        this.#tapHold = createTapHold({
            getState: () => this.#active,
            allActions: () => this.#testOn,
            onFire: (key, action) => this.#pushEvent(key, action),
            timers
        });
        this.#reset();
    }

    #now;
    #tapHold;
    #flash;
    #active;   /* what the keys do: the last committed map, saved or not */
    #staged;
    #pressed = 0;
    #test = { on: false, seen: 0, seq: 0, events: [0, 0] };
    #selIndex = 0;
    #selSel = 0;
    #lastResult = RESULT.OK;
    #dirty = false;
    #pendingPolls = -1; /* -1 = no commit pending */
    #connected = true;
    #listeners = new Set();

    get connected() {
        return this.#connected;
    }

    get name() {
        return "UNIT9 (demo)";
    }

    /* What is stored in "flash" right now. */
    get stored() {
        return cloneState(this.#flash);
    }

    onDisconnect(fn) {
        this.#listeners.add(fn);
        return () => this.#listeners.delete(fn);
    }

    /* Simulate unplugging. */
    unplug() {
        if (!this.#connected) {
            return;
        }
        this.#connected = false;
        for (const fn of this.#listeners) {
            fn();
        }
    }

    /* A finger on key `key` (0..8) goes down or up. */
    press(key, down) {
        const bit = 1 << key;
        if (Boolean(this.#pressed & bit) === down) return;
        this.#pressed = down ? this.#pressed | bit : this.#pressed & ~bit;
        if (down) this.#tapHold.down(key); else this.#tapHold.up(key);
    }

    /* Simulate plugging back in: RAM state is lost, flash stays. */
    replug() {
        this.#connected = true;
        this.#reset();
    }

    async send(payload) {
        this.#check();
        this.log.push(["send", Array.from(payload)]);
        this.#handle(payload);
    }

    async receive() {
        this.#check();
        const report = this.#report();
        this.log.push(["recv", Array.from(report)]);
        return report;
    }

    async exchange(payload) {
        await this.send(payload);
        return this.receive();
    }

    async close() {
        this.#connected = false;
    }

    #check() {
        if (!this.#connected) {
            throw new TransportError("disconnected", "Device disconnected");
        }
    }

    #reset() {
        this.#active = cloneState(this.#flash);
        this.#staged = cloneState(this.#flash);
        this.#test = { on: false, seen: 0, seq: 0, events: [0, 0] };
        this.#pressed = 0;
        this.#tapHold.reset();
        this.#selIndex = 0;
        this.#selSel = 0;
        this.#lastResult = RESULT.OK;
        this.#dirty = false;
        this.#pendingPolls = -1;
    }

    get #pending() {
        return this.#pendingPolls >= 0;
    }

    #handle(p) {
        if (p.length !== REPORT_SIZE) {
            this.#lastResult = RESULT.BAD_PAYLOAD;
            return;
        }
        this.#lastResult = this.#command(p);
    }

    #command(p) {
        const [cmd, a1, a2, a3, a4, a5, a6] = p;

        if (cmd === CMD.READ_KEY) {
            const bad = a1 === TEST_INDEX ? a2 !== 0
                : a1 === SETTINGS_INDEX ? a2 >= PARAM_COUNT : (a1 >= KEY_COUNT || a2 >= ACTIONS.length);
            if (bad) {
                return RESULT.BAD_INDEX;
            }
            if (a1 === TEST_INDEX) {
                this.#test.seen = this.#now();
            }
            this.#selIndex = a1;
            this.#selSel = a2;
            return RESULT.OK;
        }

        if (cmd === CMD.TEST_MODE) {
            if (a1 > 1) {
                return RESULT.BAD_PAYLOAD;
            }
            if (a1 && !this.#testOn) {
                this.#test.seq = 0;
                this.#test.events = [0, 0];
            }
            if ((a1 === 1) !== this.#testOn) this.#tapHold.reset();
            this.#test.on = a1 === 1;
            this.#test.seen = this.#now();
            this.#selIndex = TEST_INDEX;
            this.#selSel = 0;
            return RESULT.OK;
        }

        if (cmd === CMD.SET_CONFIG) {
            if (a1 >= PARAM_COUNT) {
                return RESULT.BAD_INDEX;
            }
            const bad = a1 === PARAM.CASE_COLOR ? a2 > CASE_COLOR_MAX : (a2 < TERM_MIN || a2 > TERM_MAX);
            if (bad) {
                return RESULT.BAD_PAYLOAD;
            }
            if (this.#pending) {
                return RESULT.BUSY;
            }
            if (a1 === PARAM.CASE_COLOR) {
                this.#staged.color = a2;
            } else {
                this.#staged.term = a2;
            }
            this.#dirty = true;
            return RESULT.OK;
        }

        if (cmd === CMD.WRITE_KEY) {
            /* [0x11, index, modifiers, u1, u2, u3, action, xor] */
            const index = a1;
            const action = a6;
            const binding = makeBinding(a2, a3, a4, a5);
            if (index >= KEY_COUNT || action >= ACTIONS.length) {
                return RESULT.BAD_INDEX;
            }
            if (this.#pending) {
                return RESULT.BUSY;
            }
            if (!isValidBinding(action, binding)) {
                return RESULT.BAD_USAGE;
            }
            this.#staged.keys[index][action] = binding;
            this.#selIndex = index;
            this.#selSel = action;
            this.#dirty = true;
            return RESULT.OK;
        }

        if (cmd === CMD.COMMIT) {
            if (this.#pending) {
                return RESULT.BUSY;
            }
            if (this.#dirty) {
                this.#pendingPolls = this.pollsToSave;
            }
            if (this.faults.unplugOnCommit) {
                queueMicrotask(() => this.unplug());
            }
            return RESULT.OK;
        }

        if (cmd === CMD.ENTER_BOOTLOADER) {
            if (a1 !== 0x42 || a2 !== 0x4F || a3 !== 0x4F || a4 !== 0x54) {
                return RESULT.BAD_PAYLOAD;
            }
            queueMicrotask(() => this.unplug());
            return RESULT.OK;
        }

        return RESULT.BAD_COMMAND;
    }

    /* The main loop's side of a commit. */
    #tick() {
        if (!this.#pending || this.faults.stuckPending) {
            return;
        }
        if (this.#pendingPolls > 0) {
            this.#pendingPolls -= 1;
            return;
        }
        this.#pendingPolls = -1;
        /* The main loop switches to the new map whether or not it saves. */
        this.#active = cloneState(this.#staged);
        this.#tapHold.reset();
        if (this.faults.storageError) {
            this.#lastResult = RESULT.STORAGE_ERROR;
            return;
        }
        this.#flash = cloneState(this.#staged);
        this.#dirty = false;
        this.#lastResult = RESULT.OK;
        this.onSave?.(cloneState(this.#flash));
    }

    /* platform_test_mode_poll(): ends itself without a poll for a while. */
    get #testOn() {
        if (this.#test.on && this.#now() - this.#test.seen >= TEST_TIMEOUT_MS) {
            this.#test.on = false;
            this.#tapHold.reset();
        }
        return this.#test.on;
    }

    #pushEvent(key, action) {
        if (!this.#testOn) return;
        this.#test.events = [0x80 | (action << 4) | key, this.#test.events[0]];
        this.#test.seq = (this.#test.seq + 1) & TEST_SEQ_MASK;
    }

    #report() {
        this.#tick();
        const out = new Uint8Array(REPORT_SIZE);
        out[0] = this.version;
        out[1] = (this.#pending ? 0x80 : 0) | (this.#lastResult & 0x7F);
        out[2] = this.#selIndex | (this.#selSel << 4);
        if (this.#selIndex === TEST_INDEX) {
            out[3] = this.#pressed & 0xFF;
            out[4] = ((this.#pressed >> 8) & 0x01) | (this.#test.seq << 1) | (this.#testOn ? 0x80 : 0);
            out[5] = this.#test.events[0];
            out[6] = this.#test.events[1];
        } else if (this.#selIndex === SETTINGS_INDEX) {
            out[3] = this.#selSel === PARAM.CASE_COLOR ? this.#staged.color : this.#staged.term;
        } else {
            const b = this.#staged.keys[this.#selIndex][this.#selSel];
            out[3] = b.modifiers;
            out.set(b.usages, 4);
            if (this.faults.corruptReadback) {
                out[4] ^= 0x01;
            }
        }
        out[7] = xor(out);
        return out;
    }
}

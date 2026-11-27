/*
 * Demo pad contents: a realistic layout instead of F13..F21, so the demo
 * shows media icons, combos and Hold / Double right away.
 */

import { MOD, makeBinding, termToWire } from "./hid/protocol.js";
import { SimulatedPad } from "./hid/sim.js";

const { LCTRL: C, LSHIFT: S, LGUI: W } = MOD;
const none = makeBinding();

export function demoState(caseColor = 0) {
    return {
        keys: [
            [makeBinding(0, 0xE0), makeBinding(0, 0xE1), makeBinding(0, 0xE2)],
            [makeBinding(0, 0xE7), none, none],
            [makeBinding(0, 0xE8), makeBinding(0, 0xE6), none],
            [makeBinding(C, 0x06), makeBinding(C, 0x1B), none],
            [makeBinding(C, 0x19), none, makeBinding(W, 0x19)],
            [makeBinding(W | S, 0x16), none, none],
            [makeBinding(C | S, 0x17), none, none],
            [makeBinding(W, 0x0F), makeBinding(0, 0xFC), none],
            [makeBinding(0, 0x6A), none, none]
        ],
        term: termToWire(200),
        color: caseColor
    };
}

export function createDemoPad(caseColor) {
    return new SimulatedPad({ state: demoState(caseColor) });
}

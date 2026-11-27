/*
 * The pad as the app sees it: read everything, save a set of changes.
 * Works on any transport with exchange()/receive() (HidTransport or
 * SimulatedPad). The only module that talks to the device.
 */

import * as P from "./protocol.js";

export const POLL_INTERVAL_MS = 30;
export const COMMIT_TIMEOUT_MS = 1500;

export class PadError extends Error {
    /*
     * code: "version"      firmware speaks another protocol (detail.got)
     *       "protocol"     malformed report (bad checksum or size)
     *       "invalid"      change refused locally before sending (detail.target)
     *       "rejected"     device answered a non-OK result (detail.result, detail.target)
     *       "timeout"      commit stayed pending
     *       "verify"       read-back differs from what was written (detail.target)
     *       "disconnected" / "io"  transport failure
     * target: { kind: "key", index, action } | { kind: "term" } | { kind: "color" }
     */
    constructor(code, message, detail = {}) {
        super(message);
        this.name = "PadError";
        this.code = code;
        Object.assign(this, detail);
    }
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export class Pad {
    #t;
    #sleep;

    constructor(transport, { sleepFn = sleep } = {}) {
        this.#t = transport;
        this.#sleep = sleepFn;
    }

    get connected() {
        return this.#t.connected;
    }

    get name() {
        return this.#t.name;
    }

    get transport() {
        return this.#t;
    }

    onDisconnect(fn) {
        return this.#t.onDisconnect(fn);
    }

    close() {
        return this.#t.close();
    }

    /* { keys: [9][3] bindings (tap, hold, double), termMs, caseColor } */
    async readAll() {
        const termMs = P.termFromWire((await this.#readSetting(P.PARAM.TAPPING_TERM)).value);
        const caseColor = (await this.#readSetting(P.PARAM.CASE_COLOR)).value;
        const keys = [];
        for (let i = 0; i < P.KEY_COUNT; i += 1) {
            const actions = [];
            for (let a = 0; a < P.ACTIONS.length; a += 1) {
                actions.push(await this.#readKey(i, a));
            }
            keys.push(actions);
        }
        return { keys, termMs, caseColor };
    }

    /*
     * changes: { keys?: [{ index, action, binding }], termMs?, caseColor? }
     * Stages everything, commits, waits for the save and reads it back.
     * Resolves { stored: true } or { stored: false } when the pad reports a
     * storage error (the new map works until power-off).
     */
    async save({ keys = [], termMs, caseColor } = {}) {
        const term = termMs === undefined ? undefined : P.termToWire(termMs);
        this.#validate(keys, term, caseColor);

        for (const { index, action, binding } of keys) {
            await this.#stage(P.writeKey(index, action, binding), { kind: "key", index, action });
        }
        if (term !== undefined) {
            await this.#stage(P.setConfig(P.PARAM.TAPPING_TERM, term), { kind: "term" });
        }
        if (caseColor !== undefined) {
            await this.#stage(P.setConfig(P.PARAM.CASE_COLOR, caseColor), { kind: "color" });
        }
        if (keys.length === 0 && term === undefined && caseColor === undefined) {
            return { stored: true };
        }

        const result = await this.#commit();

        for (const { index, action, binding } of keys) {
            const got = await this.#readKey(index, action);
            if (!P.bindingsEqual(got, binding)) {
                throw new PadError("verify", `Key ${index + 1} ${P.ACTIONS[action]} reads back differently`,
                    { target: { kind: "key", index, action } });
            }
        }
        if (term !== undefined && (await this.#readSetting(P.PARAM.TAPPING_TERM)).value !== term) {
            throw new PadError("verify", "Tapping term reads back differently", { target: { kind: "term" } });
        }
        if (caseColor !== undefined && (await this.#readSetting(P.PARAM.CASE_COLOR)).value !== caseColor) {
            throw new PadError("verify", "Case color reads back differently", { target: { kind: "color" } });
        }
        return { stored: result === P.RESULT.OK };
    }

    /*
     * Live key test: starts test mode (or keeps it alive) and returns the
     * test view. Poll well within the pad's 1 s timeout; never in the middle
     * of a save, whose result this command would overwrite.
     */
    async pollTest() {
        const report = await this.#exchange(P.testMode(true));
        if (report.result !== P.RESULT.OK || !report.test) {
            throw new PadError("rejected", `Test mode refused (result ${report.result})`, { result: report.result });
        }
        return report.test;
    }

    async stopTest() {
        await this.#exchange(P.testMode(false));
    }

    async enterBootloader() {
        await this.#io(() => this.#t.send(P.enterBootloader()));
    }

    #validate(keys, term, caseColor) {
        for (const { index, action, binding } of keys) {
            const target = { kind: "key", index, action };
            if (!(index >= 0 && index < P.KEY_COUNT && action >= 0 && action < P.ACTIONS.length)) {
                throw new PadError("invalid", `Bad key ${index} / action ${action}`, { target });
            }
            if (!P.isValidBinding(action, binding)) {
                throw new PadError("invalid", `Key ${index + 1} ${P.ACTIONS[action]}: invalid binding`, { target });
            }
        }
        if (term !== undefined && !(term >= P.termToWire(P.TERM_MIN_MS) && term <= P.termToWire(P.TERM_MAX_MS))) {
            throw new PadError("invalid", `Tapping term out of range`, { target: { kind: "term" } });
        }
        if (caseColor !== undefined && !(Number.isInteger(caseColor) && caseColor >= 0 && caseColor <= P.CASE_COLOR_MAX)) {
            throw new PadError("invalid", `Case color out of range`, { target: { kind: "color" } });
        }
    }

    async #readKey(index, action) {
        return (await this.#select(P.readKey(index, action), { kind: "key", index, action })).binding;
    }

    #readSetting(param) {
        const kind = param === P.PARAM.CASE_COLOR ? "color" : "term";
        return this.#select(P.readSetting(param), { kind });
    }

    async #select(payload, target) {
        const report = await this.#exchange(payload);
        if (report.result !== P.RESULT.OK) {
            throw new PadError("rejected", `Read refused (result ${report.result})`, { result: report.result, target });
        }
        return report;
    }

    async #stage(payload, target) {
        const report = await this.#exchange(payload);
        if (report.result !== P.RESULT.OK) {
            throw new PadError("rejected", `Change refused (result ${report.result})`, { result: report.result, target });
        }
    }

    /* COMMIT, then poll until pending clears. Returns OK or STORAGE_ERROR. */
    async #commit() {
        let report = await this.#exchange(P.commit());
        if (report.result !== P.RESULT.OK) {
            throw new PadError("rejected", `Commit refused (result ${report.result})`, { result: report.result });
        }
        const maxPolls = Math.ceil(COMMIT_TIMEOUT_MS / POLL_INTERVAL_MS);
        for (let polls = 0; report.pending; polls += 1) {
            if (polls >= maxPolls) {
                throw new PadError("timeout", "The pad did not finish saving");
            }
            await this.#sleep(POLL_INTERVAL_MS);
            report = this.#parse(await this.#io(() => this.#t.receive()));
        }
        if (report.result !== P.RESULT.OK && report.result !== P.RESULT.STORAGE_ERROR) {
            throw new PadError("rejected", `Commit failed (result ${report.result})`, { result: report.result });
        }
        return report.result;
    }

    async #exchange(payload) {
        return this.#parse(await this.#io(() => this.#t.exchange(payload)));
    }

    #parse(bytes) {
        try {
            return P.parseReport(bytes);
        } catch (error) {
            if (error.code === "version") {
                throw new PadError("version", error.message, { got: error.got });
            }
            throw new PadError("protocol", error.message);
        }
    }

    async #io(fn) {
        try {
            return await fn();
        } catch (error) {
            if (error instanceof PadError) {
                throw error;
            }
            throw new PadError(error.code === "disconnected" ? "disconnected" : "io", error.message);
        }
    }
}

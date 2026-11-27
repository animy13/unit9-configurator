/*
 * WebHID transport: one HIDDevice, feature reports only.
 *
 * Every transfer goes through one queue, so a send and the receive that reads
 * its result can never interleave with another caller's pair. Before each
 * transfer we wait TRANSFER_GAP_MS (see "Timing notes" in docs/en/protocol.md).
 */

import { DEVICE_FILTERS, KEYBOARD_USAGE, KEYBOARD_USAGE_PAGE, PRODUCT_ID, REPORT_ID, VENDOR_ID } from "./protocol.js";

export const TRANSFER_GAP_MS = 2;

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export class TransportError extends Error {
    /* code: "unsupported" | "cancelled" | "no-feature" | "disconnected" | "io" */
    constructor(code, message, cause) {
        super(message, cause ? { cause } : undefined);
        this.name = "TransportError";
        this.code = code;
    }
}

function hasFeatureReport(device) {
    return (device.collections || []).some((c) => (c.featureReports || []).length > 0);
}

function isKeyboardCollection(device) {
    return (device.collections || []).some((c) => c.usagePage === KEYBOARD_USAGE_PAGE && c.usage === KEYBOARD_USAGE);
}

/*
 * On Windows every top-level collection is its own HIDDevice; only the
 * keyboard one owns the feature report. Prefer it, then the keyboard
 * collection, then anything with our IDs.
 */
export function pickDevice(devices) {
    const ours = (devices || []).filter((d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID);
    return ours.find(hasFeatureReport) || ours.find(isKeyboardCollection) || ours[0] || null;
}

export class HidTransport {
    static isSupported(nav = globalThis.navigator) {
        return Boolean(nav && nav.hid);
    }

    /* Shows the browser chooser; must run from a user gesture. */
    static async request(nav = globalThis.navigator) {
        if (!HidTransport.isSupported(nav)) {
            throw new TransportError("unsupported", "WebHID is not available");
        }
        const device = pickDevice(await nav.hid.requestDevice({ filters: DEVICE_FILTERS }));
        if (!device) {
            throw new TransportError("cancelled", "No device selected");
        }
        return HidTransport.#open(device, nav);
    }

    /* Reopens a device the user already granted, or returns null. */
    static async findKnown(nav = globalThis.navigator) {
        if (!HidTransport.isSupported(nav)) {
            return null;
        }
        const device = pickDevice(await nav.hid.getDevices());
        return device ? HidTransport.#open(device, nav) : null;
    }

    static async #open(device, nav) {
        if (!hasFeatureReport(device)) {
            throw new TransportError("no-feature", "This interface has no feature report: pick the Keyboard entry");
        }
        if (!device.opened) {
            await device.open();
        }
        return new HidTransport(device, nav);
    }

    #device;
    #nav;
    #queue = Promise.resolve();
    #connected = true;
    #listeners = new Set();
    #onDisconnect = (event) => {
        if (event.device === this.#device) {
            this.#markDisconnected();
        }
    };

    constructor(device, nav = globalThis.navigator, { gapMs = TRANSFER_GAP_MS } = {}) {
        this.#device = device;
        this.#nav = nav;
        this.gapMs = gapMs;
        nav?.hid?.addEventListener?.("disconnect", this.#onDisconnect);
    }

    get connected() {
        return this.#connected;
    }

    get name() {
        return this.#device.productName || "UNIT9";
    }

    /* Returns an unsubscribe function. */
    onDisconnect(fn) {
        this.#listeners.add(fn);
        return () => this.#listeners.delete(fn);
    }

    send(payload) {
        return this.#run(async () => {
            await this.#device.sendFeatureReport(REPORT_ID, payload);
        });
    }

    receive() {
        return this.#run(() => this.#receiveNow());
    }

    /* send + receive as one queued unit. */
    exchange(payload) {
        return this.#run(async () => {
            await this.#device.sendFeatureReport(REPORT_ID, payload);
            await sleep(this.gapMs);
            return this.#receiveNow();
        });
    }

    async close() {
        this.#nav?.hid?.removeEventListener?.("disconnect", this.#onDisconnect);
        this.#connected = false;
        await this.#queue.catch(() => {});
        if (this.#device.opened) {
            await this.#device.close();
        }
    }

    async #receiveNow() {
        const view = await this.#device.receiveFeatureReport(REPORT_ID);
        return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
    }

    #run(task) {
        const next = this.#queue.then(async () => {
            if (!this.#connected) {
                throw new TransportError("disconnected", "Device disconnected");
            }
            await sleep(this.gapMs);
            try {
                return await task();
            } catch (error) {
                if (!this.#device.opened) {
                    this.#markDisconnected();
                    throw new TransportError("disconnected", "Device disconnected", error);
                }
                throw new TransportError("io", error.message, error);
            }
        });
        this.#queue = next.catch(() => {});
        return next;
    }

    #markDisconnected() {
        if (!this.#connected) {
            return;
        }
        this.#connected = false;
        this.#nav?.hid?.removeEventListener?.("disconnect", this.#onDisconnect);
        for (const fn of this.#listeners) {
            fn();
        }
    }
}

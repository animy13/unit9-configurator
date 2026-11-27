/*
 * Wires the store, the pad and the UI. The only place that calls the Pad.
 *
 * Dev URL options: ?demo (start in demo), ?color=green (demo case color),
 * ?key=5 (select a key), ?mock=dirty (demo with unsaved edits), ?lang=ru,
 * ?fault=storage|timeout|verify|unplug (demo pad fails its saves that way).
 */

import { CASE_COLORS, MOD, PROTOCOL_VERSION, RESULT, TEST_SEQ_MASK, makeBinding } from "./hid/protocol.js";
import { HidTransport } from "./hid/transport.js";
import { Pad } from "./hid/device.js";
import { createStore } from "./model/store.js";
import { createCapture } from "./model/capture.js";
import { keymapFileName, parseKeymap, serializeKeymap } from "./model/keymap-file.js";
import { detectPlatform, loadLayoutMap } from "./model/keycodes.js";
import { detectLang, getLang, setLang, t, onLangChange } from "./i18n/index.js";
import { createDemoPad } from "./demo.js";
import { el, markup } from "./ui/dom.js";
import { createHeader } from "./ui/header.js";
import { createPad } from "./ui/pad.js";
import { createKeyPanel } from "./ui/key-panel.js";
import { createSaveBar } from "./ui/savebar.js";
import { createStart } from "./ui/start.js";
import { askCaseColor } from "./ui/color-dialog.js";
import { openPalette } from "./ui/palette.js";
import { openSettings } from "./ui/settings.js";
import { openHelp } from "./ui/help.js";
import { createTestPanel } from "./ui/test-panel.js";
import { announce, announcer } from "./ui/announce.js";
import { spokenBinding } from "./ui/keycaps.js";
import { onThemeChange, toggleTheme } from "./ui/theme.js";
import { UI_ICONS } from "./ui/icons.js";

const params = new URLSearchParams(location.search);
const COLOR_KEY = "unit9.caseColor";

const store = createStore();
const app = {
    conn: "none",          /* none | reading | hid | demo | lost */
    mode: null,            /* hid | demo, kept while lost */
    pad: null,
    save: { status: "idle" },
    startError: "",
    capture: null,         /* { key, action, session, preview } while listening */
    test: null,            /* { entries } while the live test runs */
    notice: null,          /* { kind: info | error, text } for a few seconds */
    dropping: false,       /* a file is being dragged over the page */
    labelOpts: { layoutMap: null, platform: detectPlatform() }
};

setLang(params.get("lang") || detectLang());
document.documentElement.lang = getLang();

function rememberedColor() {
    try {
        return Number(localStorage.getItem(COLOR_KEY)) || 0;
    } catch {
        return 0;
    }
}

function remember(color) {
    try {
        if (color) localStorage.setItem(COLOR_KEY, String(color));
    } catch {
        /* not remembered, fine */
    }
}

function errorText(error) {
    if (error.code === "rejected" && error.result === RESULT.BUSY) return t("error.busy");
    const key = `error.${error.code}`;
    const text = t(key, { got: error.got, want: PROTOCOL_VERSION, result: error.result, message: error.message });
    return text === key ? error.message : text;
}

/* ---- UI ---- */

const layout = await fetch("assets/pad/layout.json").then((r) => r.json());

const header = createHeader({
    onLang: (code) => setLang(code),
    onTheme: () => toggleTheme(render),
    onHelp: () => showHelp(),
    onSettings: () => showSettings(),
    onReconnect: () => reconnectByHand()
});
const pad = createPad({
    layout,
    onSelect: (key) => {
        if (app.test) return;
        stopCapture();
        store.select(store.getState().selection.key === key ? null : key);
    },
    /* With the panel open, the selection follows the arrows. */
    onMove: (key) => {
        if (store.getState().selection.key === null) return;
        stopCapture();
        store.select(key);
    },
    /* Demo: a finger on the simulated pad, which resolves it like the firmware. */
    onPress: (key, down) => {
        if (app.mode === "demo") app.pad?.transport.press(key, down);
    }
});
const panel = createKeyPanel({
    onClose: () => { stopCapture(); store.select(null); },
    onCapture: (action) => toggleCapture(action),
    onClear: (action) => { stopCapture(); clearBinding(store.getState().selection.key, action); },
    onChoose: (action) => choosePreset(action),
    onAction: (action) => store.selectAction(action),
    onModifier: (action, bit) => {
        stopCapture();
        const key = store.getState().selection.key;
        const binding = store.getState().draft.keys[key][action];
        store.selectAction(action);
        if (store.setBinding(key, action, { ...binding, modifiers: binding.modifiers ^ bit })) announceBinding(key, action);
    }
});
const savebar = createSaveBar({ onDiscard: () => store.revertAll(), onSave: save });
const start = createStart({ onConnect: connectHid, onDemo: connectDemo });
const dropHint = el("div", { class: "drop-hint", hidden: true }, el("p", {}));
const testPanel = createTestPanel({ onStop: () => stopTest() });
const testLabel = el("span");
const testButton = el("button", { type: "button", class: "test-button", onclick: () => toggleTest() },
    markup(UI_ICONS.test), testLabel);

const stage = el("main", { class: "stage" },
    el("div", { class: "pad-area" }, el("div", { class: "pad-tools" }, testButton), pad.root, start.root, dropHint),
    panel.root, testPanel.root);
document.getElementById("app").append(header.root, stage, savebar.root, announcer);
document.getElementById("narrow").textContent = t("start.narrow");

/*
 * Opening or closing the side panel and changing the case color animate
 * through a view transition (the pad slides, the panel comes in from the
 * right, the colors cross-fade); everything else paints at once. The
 * transition only animates snapshots, so focus is untouched.
 */
const motionOff = matchMedia("(prefers-reduced-motion: reduce)");
let painted = null;

function render() {
    const state = store.getState();
    const next = {
        hasPanel: Boolean(state.draft) && (state.selection.key !== null || Boolean(app.test)),
        color: state.draft?.caseColor || rememberedColor()
    };
    const moves = painted !== null && (next.hasPanel !== painted.hasPanel || next.color !== painted.color);
    painted = next;
    if (moves && document.startViewTransition && !motionOff.matches && document.visibilityState === "visible") {
        /* A newer transition skips this one; that rejection is expected. */
        document.startViewTransition(paint).ready.catch(() => {});
    } else {
        paint();
    }
}

function paint() {
    const state = store.getState();
    const caseColor = state.draft?.caseColor || rememberedColor();
    const ready = app.conn === "hid" || app.conn === "demo" || app.conn === "lost";
    const view = {
        ...state,
        caseColor,
        isDirty: store.isDirty,
        interactive: ready && Boolean(state.draft),
        labelOpts: app.labelOpts,
        capture: app.capture && app.capture.key === state.selection.key ? app.capture : null,
        testing: Boolean(app.test),
        pressed: app.test?.pressed || 0
    };
    stage.classList.toggle("has-panel", painted.hasPanel);
    header.update({ conn: app.conn, canReconnect: app.conn === "lost" && app.mode === "hid" });
    pad.update(view);
    panel.update(view);
    testPanel.update({ active: Boolean(app.test), demo: app.mode === "demo", entries: app.test?.entries || [] });
    /* Space stays reserved while not connected, so the pad does not jump. */
    testButton.parentElement.classList.toggle("is-off", !view.interactive || app.conn === "lost");
    testButton.disabled = !view.interactive || app.conn === "lost";
    testButton.setAttribute("aria-pressed", String(Boolean(app.test)));
    testLabel.textContent = app.test ? t("test.stop") : t("test.start");
    start.update({ conn: app.conn, supported: HidTransport.isSupported(), startError: app.startError });
    /* Reading a pad that came back: the old one is gone, so no saving yet. */
    const offline = app.conn === "lost" || (app.conn === "reading" && app.pad !== null);
    savebar.update({ count: store.changeCount(), save: app.save, offline, notice: app.notice });
    dropHint.hidden = !(app.dropping && state.draft);
    dropHint.firstChild.textContent = t("file.drop");
}

store.subscribe(render);
onThemeChange(render);
onLangChange((lang) => {
    document.documentElement.lang = lang;
    document.getElementById("narrow").textContent = t("start.narrow");
    render();
});

/* ---- Connection ---- */

/*
 * Reads a freshly opened pad and makes it the current one. Resolves true on
 * success. When it fails while the old pad is lost, the page stays "lost"
 * (unsaved edits intact) instead of pretending to be connected.
 */
async function attach(transport, mode) {
    const wasLost = app.conn === "lost";
    app.conn = "reading";
    app.startError = "";
    render();
    const next = new Pad(transport);
    try {
        const snapshot = await next.readAll();
        app.pad?.close().catch(() => {});
        app.pad = next;
        app.mode = mode;
        app.conn = mode;
        app.save = { status: "idle" };
        next.onDisconnect(() => {
            if (app.pad !== next) return;
            stopTest();
            app.conn = "lost";
            render();
        });
        store.loaded(snapshot);
        remember(snapshot.caseColor);
        if (snapshot.caseColor === 0 && !params.has("color")) {
            await chooseColor();
        }
        /* The start screen's button that had the focus is gone: go to the pad. */
        if (!document.activeElement || document.activeElement === document.body) {
            pad.focus(0);
        }
        return true;
    } catch (error) {
        await next.close().catch(() => {});
        if (wasLost) {
            app.conn = "lost";
            console.warn("UNIT9: reading the pad again failed:", error);
        } else {
            app.conn = app.pad ? app.mode : "none";
            app.startError = errorText(error);
        }
        render();
        return false;
    }
}

async function connectHid() {
    try {
        await attach(await HidTransport.request(), "hid");
    } catch (error) {
        if (error.code !== "cancelled") {
            app.startError = errorText(error);
            render();
        }
    }
}

const DEMO_FAULTS = { storage: "storageError", timeout: "stuckPending", verify: "corruptReadback", unplug: "unplugOnCommit" };

function connectDemo() {
    const color = CASE_COLORS.indexOf(params.get("color")) + 1;
    const sim = createDemoPad(color);
    const fault = DEMO_FAULTS[params.get("fault")];
    if (fault) sim.faults[fault] = true;
    return attach(sim, "demo");
}

/* Back to the start screen; unsaved edits are dropped (settings asked first). */
async function disconnect() {
    stopCapture();
    stopTest();
    const closing = app.pad;
    app.pad = null;
    app.mode = null;
    app.conn = "none";
    app.save = { status: "idle" };
    store.reset();
    render();
    await closing?.close().catch(() => {});
}

async function showHelp() {
    stopCapture();
    stopTest();
    await openHelp({ platform: app.labelOpts.platform });
}

async function showSettings() {
    if (!store.getState().draft) return;
    stopCapture();
    stopTest();
    await openSettings({
        store,
        demo: app.mode === "demo",
        onExport: exportKeymap,
        onImport: importKeymap,
        onDisconnect: disconnect
    });
}

/*
 * A pad that comes back after being unplugged: read it again, keep the draft.
 * The connect event can come before the pad answers (udev permissions, the
 * firmware still booting), so try a few times. One event per HID interface
 * arrives; the flag makes them one attempt.
 */
const RECONNECT_TRIES = 10;
const RECONNECT_GAP_MS = 400;
let reconnecting = false;

async function reconnect() {
    if (reconnecting || app.conn !== "lost" || app.mode !== "hid") return false;
    reconnecting = true;
    try {
        for (let i = 0; i < RECONNECT_TRIES && app.conn === "lost"; i += 1) {
            const transport = await HidTransport.findKnown().catch((error) => {
                console.warn(`UNIT9: reconnect attempt ${i + 1} failed:`, error);
                return null;
            });
            if (transport && await attach(transport, "hid")) return true;
            await new Promise((resolve) => { setTimeout(resolve, RECONNECT_GAP_MS); });
        }
        return false;
    } finally {
        reconnecting = false;
    }
}

navigator.hid?.addEventListener("connect", reconnect);

/* The "Reconnect" button: a granted pad first, otherwise the chooser. */
async function reconnectByHand() {
    if (await reconnect()) return;
    if (app.conn !== "lost") return;
    try {
        await attach(await HidTransport.request(), "hid");
    } catch (error) {
        if (error.code !== "cancelled") console.warn("UNIT9: reconnect failed:", error);
    }
}

async function chooseColor() {
    if (!app.pad || app.conn === "lost") return;
    const color = await askCaseColor();
    if (!color) return;
    try {
        await app.pad.save({ caseColor: color });
        store.adopt({ caseColor: color });
        remember(color);
    } catch (error) {
        app.save = { status: "error", message: errorText(error) };
        render();
    }
}

/* ---- Save ---- */

let savedTimer = 0;

async function save() {
    const changes = store.changes();
    if (!changes || !app.pad || app.save.status === "saving") return;
    clearTimeout(savedTimer);
    app.save = { status: "saving" };
    render();
    try {
        const result = await app.pad.save(changes);
        /* RAM only: keep the changes unsaved so Save can try the flash again. */
        if (result.stored) store.saved(changes);
        app.save = { status: result.stored ? "saved" : "ramOnly" };
        if (result.stored) {
            savedTimer = setTimeout(() => { app.save = { status: "idle" }; render(); }, 2500);
        }
    } catch (error) {
        app.save = { status: "error", message: errorText(error) };
    }
    render();
}

/* ---- Notices ---- */

const NOTICE_MS = 5000;
let noticeTimer = 0;

function notify(kind, text) {
    clearTimeout(noticeTimer);
    app.notice = { kind, text };
    noticeTimer = setTimeout(() => { app.notice = null; render(); }, NOTICE_MS);
    render();
}

/* ---- Layout files ---- */

const MAX_FILE_BYTES = 64 * 1024;

/* The draft, unsaved edits included: what the page shows is what gets saved. */
async function exportKeymap() {
    const { draft } = store.getState();
    if (!draft) return;
    const text = serializeKeymap(draft);
    const name = keymapFileName();
    if (!window.showSaveFilePicker) {
        const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        el("a", { href: url, download: name }).click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        return;
    }
    try {
        const handle = await window.showSaveFilePicker({
            suggestedName: name,
            types: [{ description: t("file.type"), accept: { "application/json": [".json"] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
    } catch (error) {
        if (error.name !== "AbortError") notify("error", t("file.writeError", { message: error.message }));
    }
}

function fileErrorText(error) {
    if (error.code === "binding") {
        return t("error.file.binding", { n: error.key + 1, action: t(`action.${error.action}`).toLowerCase() });
    }
    const key = `error.file.${error.code}`;
    const text = t(key);
    return text === key ? t("error.file.read") : text;
}

/* Into the draft as one undo step; saved from the save bar like any edit. */
async function importKeymap(file) {
    if (!store.getState().draft) return;
    stopCapture();
    let parsed;
    try {
        if (file.size > MAX_FILE_BYTES) throw Object.assign(new Error("too big"), { code: "format" });
        parsed = parseKeymap(await file.text());
    } catch (error) {
        console.warn("UNIT9: layout file refused:", error);
        notify("error", fileErrorText(error));
        return;
    }
    notify("info", store.importKeymap(parsed) ? t("file.loaded") : t("file.same"));
}

/* Files dropped anywhere: never let the browser open them instead of the page. */
const hasFiles = (event) => event.dataTransfer?.types.includes("Files");

document.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const usable = Boolean(store.getState().draft) && !document.querySelector("dialog[open]");
    event.dataTransfer.dropEffect = usable ? "copy" : "none";
    if (app.dropping !== usable) {
        app.dropping = usable;
        render();
    }
});
document.addEventListener("dragleave", (event) => {
    if (event.relatedTarget === null && app.dropping) {
        app.dropping = false;
        render();
    }
});
document.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const usable = app.dropping;
    app.dropping = false;
    render();
    const [file] = event.dataTransfer.files;
    if (usable && file) importKeymap(file);
});

/* Closing the tab with unsaved edits asks first. */
window.addEventListener("beforeunload", (event) => {
    if (store.changeCount() > 0) event.preventDefault();
});

/* ---- Live test ---- */

/*
 * The pad's test mode: it goes quiet and reports its keys, so every key
 * shows, media and system ones included. Polled well within its 1 s
 * timeout, and paused while saving (the poll would overwrite the save's
 * result code).
 */
const TEST_POLL_MS = 25;
const TEST_LOG_SIZE = 8;
let testEntryId = 0;
let testRun = 0;       /* bumps on every start / stop, so an old poll loop ends */
let testTimer = 0;

function report(key, action) {
    app.test.entries = [{ id: ++testEntryId, key, action }, ...app.test.entries].slice(0, TEST_LOG_SIZE);
    pad.hit(key, action);
}

/* view: the pad's test view; seq counts events, the last two are given */
function takeTestView(view) {
    const test = app.test;
    let changed = view.pressed !== test.pressed;
    test.pressed = view.pressed;
    if (test.seq === null || !view.events[0]) {
        /* First poll, or test mode restarted (it timed out during a long save). */
        test.seq = view.seq;
    } else {
        const count = (view.seq - test.seq) & TEST_SEQ_MASK;
        test.seq = view.seq;
        if (count > 2) console.warn(`UNIT9: the key test missed ${count - 2} presses`);
        const fresh = count >= 2 ? [view.events[1], view.events[0]] : count === 1 ? [view.events[0]] : [];
        for (const e of fresh.filter(Boolean)) report(e.key, e.action);
        changed ||= fresh.length > 0;
    }
    if (changed) render();
}

async function pollTest(run) {
    if (run !== testRun || !app.pad) return;
    if (app.save.status !== "saving") {
        try {
            const view = await app.pad.pollTest();
            if (run !== testRun) return;
            takeTestView(view);
        } catch (error) {
            /* An unplug ends the test through onDisconnect; anything else retries. */
            if (error.code === "disconnected") return;
            console.warn("UNIT9: key test poll failed:", error);
        }
    }
    if (run === testRun) testTimer = setTimeout(() => pollTest(run), TEST_POLL_MS);
}

function startTest() {
    if (app.test || !store.getState().device || !(app.conn === "hid" || app.conn === "demo")) return;
    stopCapture();
    store.select(null);
    app.test = { entries: [], pressed: 0, seq: null };
    testRun += 1;
    pollTest(testRun);
    render();
}

function stopTest() {
    if (!app.test) return;
    app.test = null;
    testRun += 1;
    clearTimeout(testTimer);
    /* The pad also ends it by itself a second after the last poll, which is
       all a save in progress gets: the command would overwrite its result. */
    if (app.pad?.connected && app.save.status !== "saving") app.pad.stopTest().catch(() => {});
    render();
}

function toggleTest() {
    if (app.test) stopTest(); else startTest();
}

/* ---- Binding news ---- */

/* "Key 4, Hold: Copy, Ctrl C" for screen readers, after the draft changed. */
function announceBinding(key, action) {
    const what = spokenBinding(store.getState().draft.keys[key][action], app.labelOpts) || t("slot.empty");
    announce(t("announce.binding", { n: key + 1, action: t(`action.${action}`), what }));
}

function clearBinding(key, action) {
    if (store.clearBinding(key, action)) announceBinding(key, action);
}

/* ---- Capture ---- */

function toggleCapture(action) {
    const { selection } = store.getState();
    if (app.capture && app.capture.action === action) {
        stopCapture();
        return;
    }
    store.selectAction(action);
    app.capture = { key: selection.key, action, session: createCapture(), preview: makeBinding() };
    announce(t("announce.listening"));
    render();
}

function stopCapture() {
    if (!app.capture) return;
    app.capture = null;
    render();
}

/*
 * While listening, every key goes to the capture and nowhere else: capture
 * phase on window, so the shortcuts below and the page never see it.
 */
function onCaptureKey(event) {
    const capture = app.capture;
    if (!capture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const result = event.type === "keydown"
        ? capture.session.keydown(event.code, { repeat: event.repeat, timeStamp: event.timeStamp })
        : capture.session.keyup(event.code);
    if (result.type === "cancel") {
        stopCapture();
    } else if (result.type === "done") {
        app.capture = null;
        if (store.setBinding(capture.key, capture.action, result.binding)) announceBinding(capture.key, capture.action);
        else render();
        pad.press(capture.key);
    } else if (result.type === "update") {
        capture.preview = result.binding;
        render();
    }
}

window.addEventListener("keydown", onCaptureKey, { capture: true });
window.addEventListener("keyup", onCaptureKey, { capture: true });
/* Win, Alt+Tab and friends take the focus away; key-ups would never arrive. */
window.addEventListener("blur", stopCapture);
document.addEventListener("pointerdown", (event) => {
    if (app.capture && !event.target.closest?.(".slot.is-listening")) stopCapture();
}, { capture: true });

/* ---- Palette ---- */

async function choosePreset(action) {
    stopCapture();
    const { selection, draft } = store.getState();
    const key = selection.key;
    if (key === null || !draft) return;
    store.selectAction(action);
    const preset = await openPalette({
        title: t("palette.title", { n: key + 1, action: t(`action.${action}`) }),
        current: draft.keys[key][action],
        labelOpts: app.labelOpts
    });
    if (preset && store.setBinding(key, action, preset.binding)) {
        announceBinding(key, action);
        pad.press(key);
    }
    /* The dialog gives the focus back, unless the panel redrew that button. */
    if (!document.activeElement || document.activeElement === document.body) {
        panel.focusSlot(action);
    }
}

/* ---- Keyboard ---- */

document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.target.closest?.("input, textarea, select")) return;
    const { selection, draft } = store.getState();
    const ctrl = event.ctrlKey || event.metaKey;
    const plain = !ctrl && !event.altKey && !event.shiftKey;
    /* While testing, the pad's keys only light up the picture: Esc stops, Ctrl+S saves. */
    if (app.test) {
        if (event.code === "Escape") {
            stopTest();
            testButton.focus();
        } else if (ctrl && event.code === "KeyS") {
            event.preventDefault();
            save();
        }
        return;
    }
    /* "?" by character: Shift+/ on a US layout, Shift+7 on a Russian one. */
    if (event.key === "?" && !ctrl && !event.altKey && draft) {
        event.preventDefault();
        showHelp();
    } else if (ctrl && event.code === "KeyS") {
        event.preventDefault();
        save();
    } else if (ctrl && event.code === "KeyZ") {
        event.preventDefault();
        if (event.shiftKey) store.redo(); else store.undo();
    } else if (ctrl && event.code === "KeyY") {
        event.preventDefault();
        store.redo();
    } else if (plain && draft && /^Digit[1-9]$/.test(event.code)) {
        const key = Number(event.code.slice(5)) - 1;
        store.select(key);
        pad.focus(key);
    } else if (plain && selection.key !== null && event.code === "Slash") {
        event.preventDefault();
        choosePreset(selection.action);
    } else if (plain && selection.key !== null && ["KeyT", "KeyH", "KeyD"].includes(event.code)) {
        const action = { KeyT: 0, KeyH: 1, KeyD: 2 }[event.code];
        store.selectAction(action);
        if (panel.root.contains(document.activeElement)) panel.focusSlot(action);
    } else if (plain && selection.key !== null && selection.action !== 0 && (event.key === "Delete" || event.key === "Backspace")) {
        /* Clears the active slot (the one T / H / D picked), wherever the focus is. */
        event.preventDefault();
        clearBinding(selection.key, selection.action);
    } else if (event.code === "Escape" && selection.key !== null) {
        store.select(null);
        pad.focus(selection.key);
    }
});

/* ---- Start ---- */

async function refreshLayoutMap() {
    app.labelOpts = { ...app.labelOpts, layoutMap: await loadLayoutMap() };
    render();
}
window.addEventListener("focus", refreshLayoutMap);

render();
await refreshLayoutMap();

if (params.has("demo") || params.has("mock") || params.has("color")) {
    await connectDemo();
    if (params.get("mock") === "dirty") {
        store.setBinding(5, 0, makeBinding(MOD.LALT, 0x2B));
        store.setBinding(8, 1, makeBinding(MOD.LCTRL | MOD.LALT, 0x4C));
        store.setTerm(300);
    }
} else {
    const known = await HidTransport.findKnown().catch(() => null);
    if (known) await attach(known, "hid");
}
if (params.has("key")) {
    store.select(Number(params.get("key")) - 1);
}

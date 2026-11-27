/*
 * App state. Knows nothing about the DOM or the device; UI calls the actions,
 * the store notifies subscribers, main.js moves data between the store and
 * the Pad.
 *
 *   device    what the pad holds (last read or saved), null when never read
 *   draft     what the user is editing; diff(device, draft) = unsaved changes
 *   selection { key: 0..8 | null, action: 0 tap | 1 hold | 2 double }
 *
 * Snapshots are { keys: [9][3] bindings, termMs, caseColor } and are never
 * mutated: every change builds a new one, so subscribers can compare refs.
 */

import {
    ACTIONS, CASE_COLOR_MAX, KEY_COUNT, TERM_MAX_MS, TERM_MIN_MS, TERM_STEP_MS,
    bindingsEqual, cloneBinding, isValidBinding
} from "../hid/protocol.js";

export const HISTORY_LIMIT = 100;

export function cloneSnapshot(s) {
    return { keys: s.keys.map((k) => k.map(cloneBinding)), termMs: s.termMs, caseColor: s.caseColor };
}

/* Changes in the shape Pad.save() takes, or null when there are none. */
export function diff(device, draft) {
    if (!device || !draft) {
        return null;
    }
    const keys = [];
    for (let index = 0; index < KEY_COUNT; index += 1) {
        for (let action = 0; action < ACTIONS.length; action += 1) {
            const binding = draft.keys[index][action];
            if (!bindingsEqual(device.keys[index][action], binding)) {
                keys.push({ index, action, binding: cloneBinding(binding) });
            }
        }
    }
    const out = { keys };
    if (draft.termMs !== device.termMs) out.termMs = draft.termMs;
    if (draft.caseColor !== device.caseColor) out.caseColor = draft.caseColor;
    return keys.length || "termMs" in out || "caseColor" in out ? out : null;
}

export function changeCount(changes) {
    if (!changes) return 0;
    return changes.keys.length + ("termMs" in changes ? 1 : 0) + ("caseColor" in changes ? 1 : 0);
}

function applyChanges(snapshot, changes) {
    const next = cloneSnapshot(snapshot);
    for (const { index, action, binding } of changes.keys || []) {
        next.keys[index][action] = cloneBinding(binding);
    }
    if ("termMs" in changes) next.termMs = changes.termMs;
    if ("caseColor" in changes) next.caseColor = changes.caseColor;
    return next;
}

export function createStore() {
    let state = { device: null, draft: null, selection: { key: null, action: 0 } };
    let past = [];
    let future = [];
    let lastTag = null;
    const listeners = new Set();

    const notify = () => { for (const fn of listeners) fn(state); };
    const set = (patch) => { state = { ...state, ...patch }; notify(); };

    /* Records the current draft for undo, then installs `draft`. */
    function commitDraft(draft, tag = null) {
        if (!(tag && tag === lastTag)) {
            past.push(state.draft);
            if (past.length > HISTORY_LIMIT) past.shift();
        }
        future = [];
        lastTag = tag;
        set({ draft });
    }

    function editDraft(fn, tag) {
        if (!state.draft) return false;
        const draft = cloneSnapshot(state.draft);
        if (fn(draft) === false) return false;
        commitDraft(draft, tag);
        return true;
    }

    return {
        getState: () => state,

        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        },

        /*
         * A fresh read from the pad. Unsaved edits survive a reconnect (only
         * the baseline changes); otherwise the draft starts from the pad.
         */
        loaded(snapshot) {
            const device = cloneSnapshot(snapshot);
            if (diff(state.device, state.draft)) {
                set({ device });
                return;
            }
            past = [];
            future = [];
            lastTag = null;
            set({ device, draft: cloneSnapshot(snapshot) });
        },

        /* After Pad.save(changes) succeeded: those changes are now on the pad. */
        saved(changes) {
            if (state.device && changes) {
                set({ device: applyChanges(state.device, changes) });
            }
        },

        /*
         * Changes written to the pad outside the draft (the case color asked
         * on first connect): applied everywhere, history included, so undo
         * never brings the old value back.
         */
        adopt(changes) {
            if (!state.device) return;
            past = past.map((s) => applyChanges(s, changes));
            future = future.map((s) => applyChanges(s, changes));
            set({ device: applyChanges(state.device, changes), draft: applyChanges(state.draft, changes) });
        },

        changes: () => diff(state.device, state.draft),
        changeCount: () => changeCount(diff(state.device, state.draft)),

        isDirty(key, action) {
            const { device, draft } = state;
            if (!device || !draft) return false;
            const actions = action === undefined ? [0, 1, 2] : [action];
            return actions.some((a) => !bindingsEqual(device.keys[key][a], draft.keys[key][a]));
        },

        /* False (and no change) for an invalid binding, e.g. an empty Tap. */
        setBinding(key, action, binding) {
            if (!isValidBinding(action, binding)) return false;
            return editDraft((d) => {
                if (bindingsEqual(d.keys[key][action], binding)) return false;
                d.keys[key][action] = cloneBinding(binding);
                return true;
            });
        },

        clearBinding(key, action) {
            return this.setBinding(key, action, { modifiers: 0, usages: [0, 0, 0] });
        },

        /* Ends a coalesced run (the slider was released). */
        settle() {
            lastTag = null;
        },

        /* Forget everything: the pad was disconnected on purpose. */
        reset() {
            past = [];
            future = [];
            lastTag = null;
            set({ device: null, draft: null, selection: { key: null, action: 0 } });
        },

        /* coalesce: slider drags merge into one undo step until settle(). */
        setTerm(ms, { coalesce = false } = {}) {
            const value = Math.round(ms / TERM_STEP_MS) * TERM_STEP_MS;
            if (!(value >= TERM_MIN_MS && value <= TERM_MAX_MS)) return false;
            return editDraft((d) => {
                if (d.termMs === value) return false;
                d.termMs = value;
                return true;
            }, coalesce ? "term" : null);
        },

        setCaseColor(color) {
            if (!(Number.isInteger(color) && color >= 0 && color <= CASE_COLOR_MAX)) return false;
            return editDraft((d) => {
                if (d.caseColor === color) return false;
                d.caseColor = color;
                return true;
            });
        },

        /*
         * A layout from a file (already validated by parseKeymap): one undo
         * step. The case color stays. False when it changes nothing.
         */
        importKeymap({ keys, termMs }) {
            return editDraft((d) => {
                const next = { ...d, keys: keys.map((k) => k.map(cloneBinding)), termMs: termMs ?? d.termMs };
                if (!diff(d, next)) return false;
                d.keys = next.keys;
                d.termMs = next.termMs;
                return true;
            });
        },

        /* "Discard all": back to what the pad holds; undoable. */
        revertAll() {
            if (!diff(state.device, state.draft)) return false;
            commitDraft(cloneSnapshot(state.device));
            return true;
        },

        canUndo: () => past.length > 0,
        canRedo: () => future.length > 0,

        undo() {
            if (past.length === 0) return false;
            future.push(state.draft);
            lastTag = null;
            set({ draft: past.pop() });
            return true;
        },

        redo() {
            if (future.length === 0) return false;
            past.push(state.draft);
            lastTag = null;
            set({ draft: future.pop() });
            return true;
        },

        select(key) {
            if (key !== null && !(key >= 0 && key < KEY_COUNT)) return;
            set({ selection: { key, action: key === state.selection.key ? state.selection.action : 0 } });
        },

        selectAction(action) {
            if (!(action >= 0 && action < ACTIONS.length)) return;
            set({ selection: { ...state.selection, action } });
        }
    };
}

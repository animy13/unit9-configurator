/*
 * The page's one polite live region, for news that has no visible line of
 * its own: a binding was assigned or cleared, capture started. Lines that
 * show their own news (connection status, the save bar, the test log)
 * announce themselves.
 */

import { el } from "./dom.js";

export const announcer = el("p", { class: "visually-hidden", "aria-live": "polite" });

let timer = 0;

/* Cleared first, so the same text twice is read twice. */
export function announce(text) {
    clearTimeout(timer);
    announcer.textContent = "";
    timer = setTimeout(() => { announcer.textContent = text; }, 80);
}

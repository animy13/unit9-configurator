/* A binding as a row of keycaps; media/system aliases show their icon. */

import { ALIASES, modifierLabels, usageLabel } from "../model/keycodes.js";
import { presetForBinding } from "../model/catalog.js";
import { t, getLang } from "../i18n/index.js";
import { el, markup } from "./dom.js";
import { ALIAS_ICONS } from "./icons.js";

export function keycaps(binding, labelOpts, { small = false } = {}) {
    const mods = modifierLabels(binding.modifiers, labelOpts).map((label) => el("kbd", { class: "keycap" }, label));
    const keys = binding.usages.filter(Boolean).map((u) => (ALIASES[u]
        ? el("kbd", { class: "keycap keycap-icon", title: t(`alias.${ALIASES[u].id}`) }, markup(ALIAS_ICONS[ALIASES[u].id]))
        : el("kbd", { class: "keycap" }, usageLabel(u, labelOpts))));
    return el("span", { class: `keycaps${small ? " keycaps-small" : ""}` }, mods, keys);
}

/*
 * A binding as words for screen readers: "Copy, Ctrl C", "Play / Pause"
 * (media keys by name, not by symbol), "Ctrl Q"; "" when empty.
 */
export function spokenBinding(binding, labelOpts) {
    const keys = [
        ...modifierLabels(binding.modifiers, labelOpts),
        ...binding.usages.filter(Boolean).map((u) => (ALIASES[u] ? t(`alias.${ALIASES[u].id}`) : usageLabel(u, labelOpts)))
    ].join(" ");
    const name = presetForBinding(binding)?.name[getLang()];
    return !name || name === keys ? keys : `${name}, ${keys}`;
}

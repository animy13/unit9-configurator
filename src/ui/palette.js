/*
 * The palette: search or browse presets and assign one to the active slot.
 * A modal <dialog> with a combobox search field over a listbox of tiles,
 * sized so every category fits without scrolling. With an empty query it
 * shows Popular or one category; typing searches Russian and English names
 * at once. Up / Down move a row, Left / Right a tile (while the query is
 * empty, so they still move the caret when typing), Enter assigns, Esc
 * clears the query and then closes.
 *
 * openPalette(...) resolves with the chosen preset, or null.
 */

import { bindingsEqual } from "../hid/protocol.js";
import { CATEGORIES, POPULAR, presetById, presetsIn, search } from "../model/catalog.js";
import { bindingKeycaps } from "../model/keycodes.js";
import { t, getLang } from "../i18n/index.js";
import { el } from "./dom.js";
import { keycaps } from "./keycaps.js";

const TABS = ["popular", ...CATEGORIES];

export function openPalette({ title, current, labelOpts }) {
    let tab = "popular";
    let items = [];
    let active = 0;

    const heading = el("h2", { id: "palette-title", class: "palette-title" }, title);
    const input = el("input", {
        type: "search",
        class: "palette-search",
        placeholder: t("palette.placeholder"),
        "aria-label": t("palette.search"),
        role: "combobox",
        "aria-expanded": "true",
        "aria-controls": "palette-list",
        "aria-autocomplete": "list",
        autocomplete: "off",
        spellcheck: "false",
        autofocus: true
    });
    const tabs = TABS.map((id) => el("button", {
        type: "button",
        class: "chip",
        onclick: () => { tab = id; input.value = ""; refresh(); input.focus(); }
    }, id === "popular" ? t("palette.popular") : t(`cat.${id}`)));
    const tabRow = el("div", { class: "chips" }, tabs);
    const list = el("ul", { id: "palette-list", class: "palette-list", role: "listbox", "aria-labelledby": "palette-title" });
    const empty = el("p", { class: "palette-empty", hidden: true }, t("palette.nothing"));
    const dialog = el("dialog", { class: "palette", "aria-labelledby": "palette-title", closedby: "any" },
        el("header", { class: "palette-head" }, heading, input), tabRow, list, empty);

    let chosen = null;

    /* Keycaps on top, the name under them unless it only repeats them ("F15"). */
    function tile(preset, index, searching) {
        const isCurrent = current && bindingsEqual(preset.binding, current);
        const name = preset.name[getLang()];
        const labels = bindingKeycaps(preset.binding, labelOpts);
        const caps = labels.join(" ");
        /* Long key names (Ctrl Alt Delete) get tighter keycaps to fit the tile. */
        const tight = labels.join("").length > 8;
        return el("li", {
            id: `palette-${preset.id}`,
            class: `palette-tile${isCurrent ? " is-current" : ""}${tight ? " is-tight" : ""}`,
            role: "option",
            "aria-selected": String(index === active),
            title: searching ? `${name} · ${t(`cat.${preset.category}`)}` : null,
            onpointermove: () => { if (active !== index) { active = index; markActive(); } },
            onclick: () => choose(index)
        },
        keycaps(preset.binding, labelOpts, { small: true }),
        name !== caps ? el("span", { class: "palette-name" }, name) : null,
        isCurrent ? el("span", { class: "palette-current", title: t("palette.current") }, "✓") : null);
    }

    function refresh() {
        const query = input.value.trim();
        const searching = query.length > 0;
        items = searching ? search(query, getLang())
            : tab === "popular" ? POPULAR.map(presetById)
            : presetsIn(tab);
        active = 0;
        tabRow.hidden = searching;
        tabs.forEach((b, i) => b.setAttribute("aria-pressed", String(!searching && TABS[i] === tab)));
        list.replaceChildren(...items.map((p, i) => tile(p, i, searching)));
        list.scrollTop = 0;
        empty.hidden = items.length > 0;
        markActive();
    }

    function markActive() {
        [...list.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
        const li = list.children[active];
        if (li) {
            input.setAttribute("aria-activedescendant", li.id);
            li.scrollIntoView({ block: "nearest" });
        } else {
            input.removeAttribute("aria-activedescendant");
        }
    }

    function choose(index) {
        if (!items[index]) return;
        chosen = items[index];
        dialog.close();
    }

    input.addEventListener("input", refresh);
    /* Tiles per row, as the grid laid them out. */
    const columns = () => getComputedStyle(list).gridTemplateColumns.split(" ").length || 1;

    input.addEventListener("keydown", (event) => {
        const sideways = input.value === "" ? { ArrowLeft: -1, ArrowRight: 1 }[event.key] : undefined;
        const step = { ArrowDown: columns(), ArrowUp: -columns() }[event.key] ?? sideways;
        if (step && items.length) {
            event.preventDefault();
            active = Math.max(0, Math.min(items.length - 1, active + step));
            markActive();
        } else if (event.key === "Enter") {
            event.preventDefault();
            choose(active);
        } else if (event.key === "Escape" && input.value) {
            /* First Esc clears the query, the next one closes. */
            event.preventDefault();
            input.value = "";
            refresh();
        }
    });

    document.body.append(dialog);
    refresh();
    return new Promise((resolve) => {
        dialog.addEventListener("close", () => {
            dialog.remove();
            resolve(chosen);
        });
        dialog.showModal();
    });
}

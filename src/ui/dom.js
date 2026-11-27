/*
 * el("button", { class: "x", onclick: fn, "aria-label": "Close" }, child, "text")
 * Attributes: on* -> listener, true -> empty attribute, false/null -> skipped.
 * Strings become text nodes; use markup() only for our own constant SVG.
 */

export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === false || value === null || value === undefined) continue;
        if (key.startsWith("on") && typeof value === "function") {
            node.addEventListener(key.slice(2), value);
        } else if (key === "class") {
            node.className = value;
        } else if (key === "style" && typeof value === "object") {
            for (const [prop, v] of Object.entries(value)) node.style.setProperty(prop, v);
        } else {
            node.setAttribute(key, value === true ? "" : String(value));
        }
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return node;
}

const template = document.createElement("template");

export function markup(svgString) {
    template.innerHTML = svgString;
    return template.content.firstElementChild.cloneNode(true);
}

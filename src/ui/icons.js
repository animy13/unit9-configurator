/*
 * Inline SVG icons (24x24) as markup strings: media/system aliases, the
 * Tap / Hold / Double timing glyphs and a few controls. Constants only, so
 * they are safe to parse as markup.
 */

const S = (body, fill = false) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" class="icon" ${fill ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'}>${body}</svg>`;

const speaker = '<path d="M3.5 9.2h3.6L12 5.3v13.4l-4.9-3.9H3.5z" fill="currentColor" stroke="none"/>';

/* Keyed by the alias id in keycodes.js ALIASES. */
export const ALIAS_ICONS = {
    play: S('<path d="M3 5.5v13l8.5-6.5z"/><rect x="14" y="5.5" width="2.8" height="13" rx=".6"/><rect x="19" y="5.5" width="2.8" height="13" rx=".6"/>', true),
    next: S('<path d="M3 5.5v13l7.5-6.5z"/><path d="M10.5 5.5v13l7.5-6.5z"/><rect x="18.6" y="5.5" width="2.6" height="13" rx=".6"/>', true),
    prev: S('<path d="M21 5.5v13l-7.5-6.5z"/><path d="M13.5 5.5v13L6 12z"/><rect x="2.8" y="5.5" width="2.6" height="13" rx=".6"/>', true),
    stop: S('<rect x="5.5" y="5.5" width="13" height="13" rx="1.5"/>', true),
    ffwd: S('<path d="M2.5 5.5v13l9.5-6.5z"/><path d="M12 5.5v13l9.5-6.5z"/>', true),
    rewind: S('<path d="M21.5 5.5v13L12 12z"/><path d="M12 5.5v13L2.5 12z"/>', true),
    mute: S(`${speaker}<path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>`),
    volUp: S(`${speaker}<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>`),
    volDown: S(`${speaker}<path d="M15.5 9a4.2 4.2 0 0 1 0 6"/>`),
    calc: S('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 12h0M12 12h0M15.5 12h0M8.5 15.5h0M12 15.5h0M15.5 15.5h0M8.5 18h0M12 18h3.5"/>'),
    browserHome: S('<path d="M4 11l8-6.5 8 6.5M6.5 9.5V19h11V9.5"/><path d="M10.2 19v-5h3.6v5"/>'),
    mail: S('<rect x="3.5" y="6" width="17" height="12" rx="1.8"/><path d="M4 7l8 6 8-6"/>'),
    brightUp: S('<circle cx="12" cy="12" r="3.6"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
    brightDown: S('<circle cx="12" cy="12" r="3.6"/><path d="M12 5.6v.4M12 18v.4M5.6 12h.4M18 12h.4M7.5 7.5l.3.3M16.2 16.2l.3.3M7.5 16.5l.3-.3M16.2 7.8l.3-.3"/>'),
    power: S('<path d="M12 3.5v8"/><path d="M7.2 6.5a7.5 7.5 0 1 0 9.6 0"/>'),
    sleep: S('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
    wake: S('<path d="M5 17.5a7 7 0 0 1 14 0M3 17.5h18M12 4v4.5M9.5 6.5L12 4l2.5 2.5M5.6 10.8l1.4 1M18.4 10.8l-1.4 1"/>')
};

/* Timing diagrams: a signal line that goes high while the key is down. */
export const ACTION_GLYPHS = [
    '<svg viewBox="0 0 24 12" aria-hidden="true" class="glyph"><path d="M1 10h7V3h4v7h11"/></svg>',
    '<svg viewBox="0 0 24 12" aria-hidden="true" class="glyph"><path d="M1 10h4V3h14v7h4"/></svg>',
    '<svg viewBox="0 0 24 12" aria-hidden="true" class="glyph"><path d="M1 10h4V3h3v7h3V3h3v7h9"/></svg>'
];

/* 8 teeth: each tooth spans 40% of its sector at the outer radius. */
function gearPath(teeth = 8, outer = 9.6, inner = 7.4) {
    const pts = [];
    for (let i = 0; i < teeth; i += 1) {
        const a = (i / teeth) * Math.PI * 2;
        const step = (Math.PI * 2) / teeth;
        for (const [da, r] of [[-0.3, inner], [-0.18, outer], [0.18, outer], [0.3, inner]]) {
            const t = a + da * step * 1.4;
            pts.push(`${(12 + r * Math.cos(t)).toFixed(2)} ${(12 + r * Math.sin(t)).toFixed(2)}`);
        }
    }
    return `M${pts.join("L")}Z`;
}

export const UI_ICONS = {
    gear: S(`<path d="${gearPath()}"/><circle cx="12" cy="12" r="3"/>`),
    close: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    undo: S('<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>'),
    redo: S('<path d="M15 7l4.5 4.5L15 16"/><path d="M19 11.5h-9a5 5 0 0 0 0 10h2"/>'),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
    moon: S('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
    plus: S('<path d="M12 6v12M6 12h12"/>'),
    minus: S('<path d="M6 12h12"/>'),
    check: S('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    test: S('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M7 12.5h2.2l1.6-3.5 2.4 6.5 1.6-3h2.2"/>'),
    keyboard: S('<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 9.5h0M9.5 9.5h0M13 9.5h0M16.5 9.5h0M6 12.5h0M9.5 12.5h0M13 12.5h0M16.5 12.5h0M8 15.3h8"/>'),
    fileSave: S('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>'),
    fileOpen: S('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>')
};

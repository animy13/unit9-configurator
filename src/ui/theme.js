/*
 * Light / dark theme. Two states, as a header toggle should have: follow the
 * system (nothing stored), or the opposite of it (stored literally). The
 * <meta name="color-scheme"> carries it and tokens.css maps the meta to
 * color-scheme; index.html applies the stored value before the first paint.
 */

const KEY = "unit9.theme";
const SYSTEM = "light dark";
const meta = document.querySelector('meta[name="color-scheme"]');
const systemDark = matchMedia("(prefers-color-scheme: dark)");

export function isDark() {
    return meta.content === "dark" || (meta.content === SYSTEM && systemDark.matches);
}

/* after() redraws what shows the theme, inside the same transition. */
function apply(value, after) {
    const change = () => {
        meta.content = value;
        after();
    };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        document.startViewTransition(change).ready.catch(() => {});
    } else {
        change();
    }
}

/*
 * The opposite of what shows now. Back to what the system has means "undo
 * my override": nothing is stored, so the page follows the system again.
 * A stored value is never dropped later just because the system came to
 * match it (an OS that switches by time of day would otherwise unpin it).
 */
export function toggleTheme(after = () => {}) {
    const target = isDark() ? "light" : "dark";
    const followSystem = target === (systemDark.matches ? "dark" : "light");
    try {
        if (followSystem) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, target);
    } catch {
        /* not remembered, still switched */
    }
    apply(followSystem ? SYSTEM : target, after);
}

/* fn() whenever the shown theme may have changed: another tab or the system. */
export function onThemeChange(fn) {
    window.addEventListener("storage", (event) => {
        if (event.key === KEY) {
            meta.content = event.newValue || SYSTEM;
            fn();
        }
    });
    systemDark.addEventListener("change", fn);
}

// The site's colour themes. The choice lives on <html data-theme>; src/styles/app.css re-points the
// colour tokens from there, so components never branch on the theme themselves.

export const THEMES = ['neo', 'melee'] as const;
export type Theme = (typeof THEMES)[number];

/** Neo green, used until a visitor picks another theme. Has no `data-theme` rules of its own: it's the tokens' defaults. */
export const DEFAULT_THEME: Theme = 'neo';

/**
 * A window's colour in themes that give each window its own: in Melee, a player port's colour.
 * Themes that don't (neo) ignore it.
 */
export type Tone = 'red' | 'blue' | 'yellow' | 'green';

const STORAGE_KEY = 'theme';

const isTheme = (value: unknown): value is Theme => THEMES.includes(value as Theme);

export function getTheme(): Theme {
    const theme = document.documentElement.dataset.theme;
    return isTheme(theme) ? theme : DEFAULT_THEME;
}

export function setTheme(theme: Theme) {
    document.documentElement.dataset.theme = theme;
    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {
        // Storage is blocked (e.g. some private windows): the theme still applies, it just isn't remembered.
    }
}

/** Calls `onChange` whenever the theme changes. Returns an unsubscribe function. */
export function subscribeTheme(onChange: () => void) {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
}

/**
 * Inline <head> script that applies the saved theme before the first paint. Pages are prerendered
 * without one, so applying it after hydration would flash the default colours first.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(STORAGE_KEY)});if(${JSON.stringify(THEMES)}.indexOf(t)>-1)document.documentElement.dataset.theme=t}catch(e){}`;

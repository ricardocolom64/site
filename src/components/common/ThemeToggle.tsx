import { useSyncExternalStore } from 'react';

import { DEFAULT_THEME, getTheme, setTheme, subscribeTheme } from '@/lib/theme';

// The four port colours, lit when the Melee theme is on. They show the palette itself,
// so they name it directly rather than going through the accent token.
const PORTS = ['bg-melee-red', 'bg-melee-blue', 'bg-melee-yellow', 'bg-melee-green'];

/** Flips between the default neo green and the Melee colours. The choice is remembered by the browser. */
export default function ThemeToggle({ className = '' }: { className?: string }) {
    // Prerendered as the default; the real theme (applied before paint by THEME_SCRIPT) takes over on hydration.
    const theme = useSyncExternalStore(subscribeTheme, getTheme, () => DEFAULT_THEME);
    const melee = theme === 'melee';

    return (
        <button
            type="button"
            aria-pressed={melee}
            title={melee ? 'Switch to neo green' : 'Switch to Melee colours'}
            onClick={() => setTheme(melee ? 'neo' : 'melee')}
            className={`${className} group flex items-center gap-2 rounded-sm border-2 bg-surface/80 px-2 py-1 font-folk text-xs transition-colors duration-200 hover:border-accent ${melee ? 'border-accent text-dark-text' : 'border-neutral-500 text-neutral-400'}`}
        >
            <span aria-hidden className="flex gap-0.5">
                {PORTS.map((port) => (
                    <span key={port} className={`size-2 rounded-full transition-colors duration-200 ${melee ? port : 'bg-neutral-600'}`} />
                ))}
            </span>
            Melee
        </button>
    );
}

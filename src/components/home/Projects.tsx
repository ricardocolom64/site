import { Link } from '@tanstack/react-router';
import { CSSProperties, KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

import Window from '../common/Window';

// The projects window, laid out like Melee's main menu: a stack of pointed option
// bars on the left (the selected one lit, with the orb inside it), a preview
// panel tilted in 3D on the right, and the selected project's caption on the
// window's bottom edge.

const projectData = [
    {
        type: 'web',
        title: 'Personal Site',
        description: "You're on it. Deployed onto my VPS.",
        // The line in the window's caption box: short enough to sit on its edge.
        caption: "You're on it. Deployed onto my VPS.",
        year: '2025',
        tools: ['Caddy', 'TanStack Start', 'React', 'TypeScript', 'Tailwind CSS'],
        href: '/projects/site',
    },
    {
        type: 'web',
        title: 'HHA Pay',
        description: 'Proprietary healthcare payroll web app for a local family business.',
        caption: 'Healthcare payroll for a local family business.',
        year: '2024',
        tools: ['Laravel', 'PHP', 'React', 'TypeScript'],
        href: '/projects/hha-pay',
    },
    {
        type: 'mobile',
        title: 'Truth or Drink (Unofficial)',
        description: 'The viral Truth or Drink card game by Cut, now as an unofficial mobile port. Played with friends at a few parties.',
        caption: 'Played with friends at a few parties.',
        year: '2022',
        tools: ['React Native', 'JavaScript'],
        href: '/projects/truth-or-drink',
    },
    {
        type: 'web',
        title: 'Aliens Took My Friend',
        description: 'Your fellow astronaut friend has been kidnapped and taken onboard an alien spaceship. Developed in under 36 hours.',
        caption: 'Developed in under 36 hours.',
        year: '2021',
        tools: ['Unity', 'C#', 'Blender'],
        href: '/projects/atmf',
    },
] as const;

const BAR_HEIGHT = 46;
// How far each bar sits in from the left on wide screens, so the stack looks staggered; repeats.
const STAGGER = [8, 30, 0, 18];

/** Tracks an element's rendered width, padding included. */
function useWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.borderBoxSize[0].inlineSize)));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

/**
 * One option bar: a chevron at the left end and a round cap at the right.
 * Unselected bars are dark inside a green rim, with a "P" mark (ring and stem)
 * by the cap; the selected bar is lit, with the glowing orb inside its cap.
 */
function OptionShape({ width: w, selected }: { width: number; selected: boolean }) {
    const id = useId();
    const H = BAR_HEIGHT,
        r = H / 2,
        notch = 13,
        rim = 4.5,
        cx = w - r,
        cy = H / 2;
    const outer = `M${notch},0 L${cx},0 A${r},${r} 0 0 1 ${cx},${H} L${notch},${H} L0,${cy} Z`;

    if (w <= H) return null;

    if (selected) {
        return (
            <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden className="absolute top-0 left-0 overflow-visible">
                <defs>
                    <radialGradient id={`${id}orb`}>
                        <stop offset="0" stopColor="#ffffff" />
                        <stop offset=".34" stopColor="#f2fff9" />
                        <stop offset=".55" stopColor="#a8ffdf" />
                        <stop offset=".8" stopColor="#2dffb0" stopOpacity=".7" />
                        <stop offset="1" stopColor="#00ff9e" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={`${id}bar`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#5dffc2" />
                        <stop offset=".45" stopColor="#00ff9e" />
                        <stop offset="1" stopColor="#00d986" />
                    </linearGradient>
                </defs>
                <path d={outer} fill={`url(#${id}bar)`} />
                <g className="origin-center animate-orb [transform-box:fill-box] motion-reduce:animate-none">
                    <circle cx={cx - 2} cy={cy} r={r * 1.4} fill={`url(#${id}orb)`} />
                    <circle cx={cx} cy={cy} r={r * 0.95} fill="none" stroke="rgba(255,255,255,.75)" strokeWidth="2.5" />
                    <circle cx={cx} cy={cy} r={r * 0.5} fill="none" stroke="rgba(0,160,100,.35)" strokeWidth="1.5" />
                </g>
            </svg>
        );
    }

    const innerEnd = w - H * 1.3,
        pr = H * 0.23,
        px = w - H * 0.97,
        py = H * 0.42;
    return (
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden className="absolute top-0 left-0 overflow-visible">
            <path d={outer} fill="#12b878" />
            <path
                d={`M${notch + 2},${rim} L${innerEnd},${rim} L${innerEnd},${H - rim} L${notch + 2},${H - rim} L${rim * 1.4},${cy} Z`}
                fill="#06110c"
            />
            <path d={`M${notch + 2},${rim} L${innerEnd},${rim}`} stroke="rgba(0,0,0,.5)" strokeWidth="1.5" />
            <circle cx={px} cy={py} r={pr} fill="none" stroke="#04140d" strokeWidth="3.5" />
            <path d={`M${px - pr},${py} L${px - pr},${H + 2}`} stroke="#04140d" strokeWidth="3.5" />
        </svg>
    );
}

function Option({
    project,
    index,
    selected,
    onSelect,
    onKeyDown,
}: {
    project: (typeof projectData)[number];
    index: number;
    selected: boolean;
    onSelect: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLAnchorElement>) => void;
}) {
    const [ref, width] = useWidth<HTMLAnchorElement>();
    return (
        <Link
            ref={ref}
            to={project.href}
            role="option"
            aria-selected={selected}
            onMouseEnter={onSelect}
            onFocus={onSelect}
            onKeyDown={onKeyDown}
            style={
                {
                    '--x': `${STAGGER[index % STAGGER.length] + (selected ? 24 : 0)}px`,
                    '--xm': `${(index % 2) * 4 + (selected ? 10 : 0)}px`,
                } as CSSProperties
            }
            // Phones: every bar spans the column. Wide screens: each bar fits its title, leaving room
            // at the right for the P mark, or the orb (a little longer) when selected.
            className={`group relative block w-[calc(100%-14px)] translate-x-(--xm) transition-[translate,padding] duration-150 ease-[cubic-bezier(.2,.9,.25,1.15)] outline-none motion-reduce:transition-none lg:w-fit lg:min-w-65 lg:translate-x-(--x) ${
                selected ? 'pr-18 drop-shadow-[0_0_8px_rgb(0_255_158/0.55)] lg:pr-29' : 'pr-18 drop-shadow-[0_0_3px_rgb(0_255_158/0.35)] lg:pr-22'
            }`}
        >
            <OptionShape width={width} selected={selected} />
            <span
                className={`relative block truncate pl-5 font-folk text-[13.5px] leading-[46px] whitespace-nowrap [paint-order:stroke] group-focus-visible:underline group-focus-visible:underline-offset-4 lg:pl-[34px] lg:text-[21px] ${
                    selected ? 'text-[#03140d]' : 'text-[#6ff0bd] [-webkit-text-stroke:4px_#03100b]'
                }`}
            >
                {project.title}
            </span>
        </Link>
    );
}

function BrowserPreview({ phone }: { phone: boolean }) {
    return (
        <div className="relative my-4 h-33 overflow-hidden rounded-lg border-2 border-neutral-500 bg-dark/85">
            <div className="h-5 border-b-2 border-neutral-500 bg-neo-grey-secondary" />
            <i className="absolute top-10 left-6.5 h-3.5 w-27.5 rounded-[7px_3px_3px_7px] bg-neo" />
            <i className="absolute top-15.5 left-6.5 h-3.5 w-23 rounded-[7px_3px_3px_7px] bg-[#2e4d40]" />
            <i className="absolute top-21 left-6.5 h-3.5 w-25 rounded-[7px_3px_3px_7px] bg-[#2e4d40]" />
            <i
                className={`absolute border-2 border-neo shadow-[0_0_10px_rgb(0_255_158/0.3)] ${
                    phone
                        ? 'top-7.5 right-1/2 h-21.5 w-11.5 translate-x-1/2 rounded-[9px]'
                        : 'top-9 right-4.5 h-18.5 w-22.5 rounded-md sm:right-6 sm:w-32.5'
                }`}
            />
        </div>
    );
}

export default function Projects() {
    const [selected, setSelected] = useState(0);
    const stackRef = useRef<HTMLDivElement>(null);
    const project = projectData[selected];

    const step = (from: number) => (e: KeyboardEvent<HTMLAnchorElement>) => {
        const move = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!move) return;
        e.preventDefault();
        const next = (from + move + projectData.length) % projectData.length;
        (stackRef.current?.children[next] as HTMLElement | undefined)?.focus();
    };

    return (
        <Window name="Projects" caption={project.caption}>
            <div className="grid w-full gap-6 px-3 pt-5 pb-12 lg:grid-cols-[400px_1fr] lg:gap-5.5 lg:px-6 lg:pt-6 lg:pb-14">
                {/* Pinned to the top, not centred: the preview changes height with each project, and a centred
                    stack would shift under the pointer and select a different bar. */}
                <div ref={stackRef} role="listbox" aria-label="Projects" className="grid content-start gap-[3px] py-2.5 lg:pt-25">
                    {projectData.map((p, i) => (
                        <Option key={p.href} project={p} index={i} selected={i === selected} onSelect={() => setSelected(i)} onKeyDown={step(i)} />
                    ))}
                </div>

                {/* The preview: panel and outline tilt together; the outline has no fill of its own. */}
                <div className="flex items-center py-6.5 pr-4 pl-5.5 perspective-[900px] perspective-origin-[20%_50%] lg:pr-5.5 lg:pl-7.5">
                    <div className="relative w-full origin-right rotate-y-[-10deg] transform-3d lg:rotate-y-[-20deg] lg:rotate-z-[-0.6deg]">
                        <svg
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            aria-hidden
                            className="pointer-events-none absolute -top-3 -right-2.5 -bottom-3 -left-3.5 h-[calc(100%+24px)] w-[calc(100%+24px)] overflow-visible drop-shadow-[0_0_4px_rgb(0_255_158/0.4)]"
                        >
                            <path
                                d="M3 4 L8 0 L95 0 Q100 0 100 5 L100 95 Q100 100 95 100 L6 100 L0 93 L0 7 Z"
                                fill="none"
                                stroke="rgb(205 255 232 / 0.7)"
                                strokeWidth="2.5"
                                vectorEffect="non-scaling-stroke"
                            />
                        </svg>
                        <div
                            aria-live="polite"
                            className="relative rounded-[10px] border-[1.5px] border-neo/30 bg-[linear-gradient(160deg,rgb(0_255_158/0.13),rgb(0_160_100/0.07)_60%,rgb(0_255_158/0.05))] px-6.5 py-5.5 shadow-[inset_0_0_22px_rgb(0_255_158/0.1),0_18px_30px_rgb(0_0_0/0.35)] backdrop-blur-[2px]"
                        >
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-2">
                                <h3 className="font-folk text-2xl text-dark-text italic [-webkit-text-stroke:4px_rgb(0_0_0/0.6)] [paint-order:stroke] lg:text-[26px]">
                                    {project.title}
                                </h3>
                                <span className="font-code text-lg font-medium text-dark-text">{project.year}</span>
                            </div>
                            <BrowserPreview phone={project.type === 'mobile'} />
                            <p className="mb-3 text-[15px] leading-normal text-[#ddffee]">{project.description}</p>
                            <ul className="mb-3.5 columns-2 font-code text-[13px] leading-[22px] font-medium text-[#b9c9c1]">
                                {project.tools.map((tool) => (
                                    <li key={tool}>{tool}</li>
                                ))}
                            </ul>
                            <Link to={project.href} className="font-code text-[13px] font-semibold text-neo hover:underline">
                                Learn more.
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </Window>
    );
}

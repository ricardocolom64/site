import { PropsWithChildren } from 'react';

import { Plane } from '@/lib/scene/react';
import { DEPTH } from '@/lib/scene/tokens';
import type { Tone } from '@/lib/theme';

interface WindowProps {
    name: string;
    /** The window's colour in themes that colour each window (Melee). Everything inside takes it as its accent. */
    tone: Tone;
}

const LINE = 'absolute bg-accent';
const BORDER = 'absolute border-accent';

// 2.6px wide so the stripe measures ~2px across the slant.
const DIAGONAL = 'absolute h-[26px] w-[2.6px] bg-accent origin-bottom-left -skew-x-[39.3deg]';

export default function Window({ name, tone, children }: PropsWithChildren<WindowProps>) {
    return (
        <div data-no-orbit data-tone={tone} className="sm:min-w-93 h-full flex flex-col flex-1">
            <div className="relative w-full pt-[34px] px-2.5 pb-2.5">
                <Plane pose={{ z: DEPTH.content }} className="relative flex flex-col justify-center items-center w-full">
                    <div className="absolute inset-0 -z-5 bg-dark/50 rounded-b-xl rounded-tr-xl mask-t-from-95%" />
                    {children}
                </Plane>
                <WindowFrame name={name} />
            </div>
        </div>
    );
}

// The frame is split into three columns (title tab, 50px step, rest) that meet
// along straight horizontal edges, so the joins don't show.
function WindowFrame({ name }: { name: string }) {
    return (
        <Plane pose={{ z: DEPTH.frame }} className="pointer-events-none absolute inset-0 flex drop-shadow-glow drop-shadow-accent/50">
            <div className="relative min-w-0">
                <div className="-mt-2.5 pl-3 pr-1 truncate text-xl font-bold font-folk text-shadow-sm text-shadow-accent/25">{name}</div>
                <div className={`${BORDER} inset-x-0 top-6 bottom-0 border-2 border-r-0 rounded-l-xl`} />
                <div className={`${BORDER} left-1.5 right-0 top-[30px] bottom-1.5 border-2 border-r-0 rounded-l-lg`} />
            </div>

            <div className="relative w-[50px] shrink-0">
                <div className={`${LINE} left-0 top-6 h-0.5 w-[25px]`} />
                <div className={`${DIAGONAL} top-0 left-[-1.1px]`} />
                <div className={`${DIAGONAL} top-0 left-[6.9px]`} />
                <div className={`${DIAGONAL} top-0 left-[14.9px]`} />
                <div className={`${DIAGONAL} top-0 left-[22.9px]`} />
                <div className={`${LINE} left-5 right-0 top-0 h-0.5`} />
                <div className={`${LINE} inset-x-0 bottom-0 h-0.5`} />
                <div className={`${LINE} left-0 top-[30px] h-0.5 w-[30px]`} />
                <div className={`${DIAGONAL} top-1.5 left-[26.9px]`} />
                <div className={`${LINE} left-12 right-0 top-1.5 h-0.5`} />
                <div className={`${LINE} inset-x-0 bottom-1.5 h-0.5`} />
            </div>

            <div className="relative flex-1 min-w-4">
                <div className={`${BORDER} inset-0 border-2 border-l-0 rounded-r-xl`} />
                <div className={`${BORDER} left-0 top-1.5 right-1.5 bottom-1.5 border-2 border-l-0 rounded-r-lg`} />
            </div>
        </Plane>
    );
}

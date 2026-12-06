import { useEffect, useRef } from 'react';

import gridSvg from '@/assets/cylindrical-grid.svg';
import { animateBackground } from '@/lib/background';

// The fixed backdrop: the cylindrical grid, soft rotating light bands, and thin
// loops with sparks running along them. All three drift apart slightly on scroll.
export default function Background() {
    const gridRef = useRef<HTMLImageElement>(null);
    const bandsRef = useRef<HTMLCanvasElement>(null);
    const linesRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const [grid, bands, lines] = [gridRef.current, bandsRef.current, linesRef.current];
        if (!grid || !bands || !lines) return;
        return animateBackground({ grid, bands, lines });
    }, []);

    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <div className="absolute inset-0 flex justify-center">
                <img
                    ref={gridRef}
                    src={gridSvg}
                    alt=""
                    style={{ transform: 'scale(1.08)' }}
                    className="w-svw mask-[radial-gradient(ellipse_50%_50%_at_50%_50%,#000_50%,transparent_100%)] mask-center mask-no-repeat object-cover will-change-transform"
                />
            </div>
            <canvas
                ref={bandsRef}
                className="absolute mask-[radial-gradient(closest-side,#000_40%,transparent_72%)] mask-no-repeat will-change-transform"
            />
            <canvas
                ref={linesRef}
                className="absolute inset-0 size-full mask-[radial-gradient(62%_62%_at_52%_56%,#000_60%,transparent_100%)] mask-no-repeat will-change-transform"
            />
        </div>
    );
}

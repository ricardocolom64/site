import { useEffect, useRef } from 'react';

import gridSvg from '@/assets/cylindrical-grid.svg';
import { animateBackground, GRID_CAMERA_DEPTH, GRID_SCALE } from '@/lib/background';

export default function Background() {
    const gridRef = useRef<HTMLImageElement>(null);
    const auroraRef = useRef<HTMLDivElement>(null);
    const linesRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const [grid, aurora, lines] = [gridRef.current, auroraRef.current, linesRef.current];
        if (!grid || !aurora || !lines) return;
        return animateBackground({ grid, aurora, lines });
    }, []);

    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <div data-camera-depth={GRID_CAMERA_DEPTH} className="absolute inset-0 flex justify-center">
                <img
                    ref={gridRef}
                    src={gridSvg}
                    alt=""
                    style={{ transform: `scale(${GRID_SCALE})` }}
                    className="w-svw object-cover opacity-70 will-change-transform"
                />
            </div>
            <div ref={auroraRef} className="absolute inset-0" />
            <canvas ref={linesRef} className="absolute inset-0 size-full" />
            {/* Fixed vignette over all layers. */}
            <div className="absolute inset-0 bg-radial-[ellipse_70%_55%_at_50%_50%] from-transparent from-35% to-dark to-100%" />
        </div>
    );
}

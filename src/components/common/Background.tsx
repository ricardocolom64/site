import { useEffect, useRef } from 'react';

import gridSvg from '@/assets/cylindrical-grid.svg';
import { animateBackground, GRID_OVERSCAN } from '@/lib/background';
import { Plane } from '@/lib/scene/react';
import { DEPTH } from '@/lib/scene/tokens';

export default function Background({ covered = false }: { covered?: boolean }) {
    const auroraRef = useRef<HTMLDivElement>(null);
    const linesRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const [aurora, lines] = [auroraRef.current, linesRef.current];
        if (!aurora || !lines) return;
        return animateBackground({ aurora, lines });
    }, []);

    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <Plane pose={{ z: DEPTH.grid }} parallax className="absolute inset-0 flex justify-center">
                <img src={gridSvg} alt="" style={{ scale: GRID_OVERSCAN }} className="w-svw object-cover opacity-70" />
            </Plane>
            <div ref={auroraRef} className="absolute inset-0" />
            <canvas ref={linesRef} className="absolute inset-0 size-full" />
            {/* Fixed vignette over all layers. */}
            <div className="absolute inset-0 bg-radial-[ellipse_70%_55%_at_50%_50%] from-transparent from-35% to-dark to-100%" />
            <div className={`absolute inset-0 bg-dark ${covered ? 'opacity-100' : 'opacity-0 transition-opacity duration-400'}`} />
        </div>
    );
}

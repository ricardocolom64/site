// Light arcs over the background grid, after the loops in Melee's menus: thin
// ellipses with sparks running along them and soft blurred bands behind.
//
// Kept cheap on purpose:
// - the blurred bands are drawn once, at 1/3 resolution, and only rotated with a
//   CSS transform, so the compositor does that work;
// - each frame redraws a few thin strokes and sparks, capped at ~30 fps, with no
//   canvas filters, and one glow sprite drawn once and stamped for every spark;
// - the edge fade is a CSS mask, not a per-frame fill;
// - requestAnimationFrame stops on its own while the tab is hidden.
// Under prefers-reduced-motion it draws one still frame and skips the parallax.

const SPIN = (2 * Math.PI) / 240; // bands: one full turn every 4 minutes
const TRAIL = 1.6; // radians of loop lit up behind each spark
const SEG = 7; // trail segments
const FRAME_MS = 33; // ~30 fps

// Soft bands: rx, ry (share of the screen diagonal), tilt, start angle, length, width, colour, alpha, blur.
const BANDS: [number, number, number, number, number, number, string, number, number][] = [
    [0.46, 0.2, -0.35, 3.4, 2.3, 70, '#0b7a52', 0.34, 26],
    [0.38, 0.3, 0.55, 0.2, 1.9, 46, '#00c98a', 0.16, 18],
    [0.52, 0.14, 0.15, 1.0, 2.6, 22, '#00ff9e', 0.12, 8],
    [0.58, 0.3, 0.3, 0.6, 1.2, 34, '#05402c', 0.5, 22],
];

interface Loop {
    rx: number;
    ry: number;
    tilt: number;
    ox?: number; // centre offset, share of width
    oy?: number; // centre offset, share of height
    colour: string;
    alpha: number;
    phase: number;
    sparks: [speed: number, offset: number][];
    faint?: boolean;
}

const LOOPS: Loop[] = [
    { rx: 0.4, ry: 0.25, tilt: 0.95, colour: '#9dffd9', alpha: 0.34, phase: 0, sparks: [[0.95, 0]] },
    // The middle loop, leaning left and set right of centre, with a fainter companion
    // overlapping it at its lower right, as on the sound-test screen.
    { rx: 0.23, ry: 0.15, tilt: -0.55, ox: 0.07, colour: '#7dffcf', alpha: 0.3, phase: 2, sparks: [[-1.25, 2]] },
    { rx: 0.15, ry: 0.085, tilt: -0.5, ox: 0.25, oy: 0.24, colour: '#7dffcf', alpha: 0.16, phase: 3.5, sparks: [[-0.8, 4]], faint: true },
    {
        rx: 0.48,
        ry: 0.18,
        tilt: -0.4,
        colour: '#3dffc0',
        alpha: 0.2,
        phase: 4,
        sparks: [
            [0.7, 4],
            [0.7, 1],
        ],
    },
    { rx: 0.3, ry: 0.27, tilt: -1.1, colour: '#9dffd9', alpha: 0.22, phase: 1, sparks: [] },
];

// Scroll parallax depths: the grid is farthest, the thin lines nearest.
const DEPTH = { grid: 0.015, bands: 0.03, lines: 0.045 };

function makeGlowSprite() {
    const glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    const g = glow.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(200,255,232,.95)');
    r.addColorStop(0.45, 'rgba(0,255,158,.35)');
    r.addColorStop(1, 'rgba(0,255,158,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return glow;
}

export interface BackgroundLayers {
    /** The grid image, farthest back. */
    grid: HTMLElement;
    /** Soft bands: drawn once, then only rotated. */
    bands: HTMLCanvasElement;
    /** Thin loops and sparks: redrawn every frame. */
    lines: HTMLCanvasElement;
}

/** Starts the background's motion; returns a function that stops it. */
export function animateBackground({ grid, bands, lines }: BackgroundLayers): () => void {
    const lc = lines.getContext('2d');
    const bc = bands.getContext('2d');
    if (!lc || !bc) return () => {};

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const depth = reduced ? { grid: 0, bands: 0, lines: 0 } : DEPTH;
    const glow = makeGlowSprite();

    let W = 0,
        H = 0,
        R = 0,
        cx = 0,
        cy = 0,
        dpr = 1,
        rot = 0;

    const size = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        W = window.innerWidth;
        H = window.innerHeight;
        R = Math.hypot(W, H);
        cx = W * 0.52;
        cy = H * 0.56;
        lines.width = W * dpr;
        lines.height = H * dpr;

        // Square, big enough to cover the screen while it turns; low resolution, since it's blurred anyway.
        const side = Math.ceil(R * 1.25),
            k = 1 / 3;
        bands.style.width = bands.style.height = `${side}px`;
        bands.style.left = `${cx - side / 2}px`;
        bands.style.top = `${cy - side / 2}px`;
        bands.width = bands.height = Math.ceil(side * k);
        bc.setTransform(k, 0, 0, k, 0, 0);
        bc.globalCompositeOperation = 'lighter';
        bc.lineCap = 'round';
        for (const [rx, ry, tilt, a0, len, lw, c, a, blur] of BANDS) {
            bc.save();
            bc.filter = `blur(${blur}px)`;
            bc.globalAlpha = a;
            bc.strokeStyle = c;
            bc.lineWidth = lw;
            bc.beginPath();
            bc.ellipse(side / 2, side / 2, rx * R, ry * R, tilt, a0, a0 + len);
            bc.stroke();
            bc.restore();
        }
    };

    const placeBands = () => {
        bands.style.transform = `translate3d(0,${-window.scrollY * depth.bands}px,0) rotate(${rot}rad)`;
    };

    let queued = false;
    const parallax = () => {
        queued = false;
        const y = window.scrollY;
        grid.style.transform = `translate3d(0,${-y * depth.grid}px,0) scale(1.08)`;
        placeBands();
        lines.style.transform = `translate3d(0,${-y * depth.lines}px,0)`;
    };
    const onScroll = () => {
        if (!queued) {
            queued = true;
            requestAnimationFrame(parallax);
        }
    };

    const frame = (t: number) => {
        rot = t * SPIN;
        placeBands();
        lc.setTransform(dpr, 0, 0, dpr, 0, 0);
        lc.clearRect(0, 0, W, H);
        lc.globalCompositeOperation = 'lighter';
        lc.lineCap = 'round';
        for (const l of LOOPS) {
            // Loops sway around their set angle rather than spinning, so the layout holds.
            const tilt = l.tilt + 0.12 * Math.sin(t * 0.06 + l.phase);
            const rx = l.rx * R,
                ry = l.ry * R;
            const x0 = cx + (l.ox ?? 0) * W,
                y0 = cy + (l.oy ?? 0) * H;
            const breathe = 0.55 + 0.45 * Math.sin(t * 0.35 + l.phase);
            lc.globalAlpha = l.alpha * breathe;
            lc.strokeStyle = l.colour;
            lc.lineWidth = 1.4;
            lc.beginPath();
            lc.ellipse(x0, y0, rx, ry, tilt, 0, Math.PI * 2);
            lc.stroke();

            for (const [speed, offset] of l.sparks) {
                const head = offset + t * speed,
                    dir = Math.sign(speed);
                for (let i = 0; i < SEG; i++) {
                    const a1 = head - (dir * TRAIL * i) / SEG,
                        a2 = head - (dir * TRAIL * (i + 1)) / SEG,
                        f = 1 - i / SEG;
                    lc.globalAlpha = 0.9 * f * f * breathe * (l.faint ? 0.55 : 1);
                    lc.lineWidth = 1.2 + 2.2 * f;
                    lc.beginPath();
                    lc.ellipse(x0, y0, rx, ry, tilt, Math.min(a1, a2), Math.max(a1, a2));
                    lc.stroke();
                }
                const ct = Math.cos(tilt),
                    st = Math.sin(tilt),
                    ex = rx * Math.cos(head),
                    ey = ry * Math.sin(head);
                lc.globalAlpha = breathe * (l.faint ? 0.5 : 1);
                lc.drawImage(glow, x0 + ex * ct - ey * st - 16, y0 + ex * st + ey * ct - 16, 32, 32);
            }
        }
    };

    size();
    parallax();

    if (reduced) {
        const still = () => {
            size();
            frame(6);
        };
        frame(6);
        window.addEventListener('resize', still);
        return () => window.removeEventListener('resize', still);
    }

    window.addEventListener('resize', size);
    window.addEventListener('scroll', onScroll, { passive: true });

    const t0 = performance.now();
    let last = 0,
        raf = 0;
    const loop = (now: number) => {
        if (now - last >= FRAME_MS) {
            last = now;
            frame((now - t0) / 1000);
        }
        raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', size);
        window.removeEventListener('scroll', onScroll);
    };
}

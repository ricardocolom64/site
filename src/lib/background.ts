// Melee-style background effects: glowing loops with sparks, and aurora rays from the left.
// Rays are drawn once and moved by the compositor; loops redraw at ~60 fps without canvas filters.
// Reduced motion: one still frame, no parallax.

import { cameraProjector } from '@/lib/camera';
import { DEPTH, depthFor, parallaxFor } from '@/lib/scene/depths';
import { addPlane } from '@/lib/scene/scene';

const TRAIL = 1.6; // trail length, radians
const SEG = 7; // trail segments
const STEPS_PER_RAD = 24; // polyline resolution of a loop
const FRAME_MS = 1000 / 60 - 2; // slack so 60 Hz never drops frames

interface Loop {
    rx: number; // share of screen diagonal
    ry: number;
    tilt: number;
    ox?: number; // share of width
    oy?: number; // share of height
    colour: string;
    alpha: number;
    phase: number;
    depth: number; // px moved per px scrolled
    sparks: [speed: number, offset: number][];
    faint?: boolean;
}

const LOOPS: Loop[] = [
    { rx: 0.4, ry: 0.25, tilt: 0.95, colour: '#9dffd9', alpha: 0.16, phase: 0, depth: 0.05, sparks: [[0.222, 0]] },
    { rx: 0.23, ry: 0.15, tilt: -0.55, ox: 0.07, colour: '#7dffcf', alpha: 0.144, phase: 2, depth: 0.085, sparks: [[-0.292, 2]] },
    {
        rx: 0.15,
        ry: 0.085,
        tilt: 0.5,
        ox: 0.25,
        oy: 0.24,
        colour: '#7dffcf',
        alpha: 0.08,
        phase: 3.5,
        depth: 0.11,
        sparks: [[0.187, 4]],
        faint: true,
    },
    {
        rx: 0.48,
        ry: 0.18,
        tilt: -0.4,
        colour: '#3dffc0',
        alpha: 0.112,
        phase: 4,
        depth: 0.065,
        sparks: [
            [0.163, 4],
            [0.163, 1],
        ],
    },
    { rx: 0.3, ry: 0.27, tilt: -1.1, colour: '#9dffd9', alpha: 0.112, phase: 1, depth: 0.04, sparks: [] },
];

interface Ray {
    y: number; // share of height
    angle: number; // radians; negative climbs to the right
    len: number; // share of width
    width: number; // px
    colour: string;
    alpha: number;
    strands: number;
    duration: number; // s
    delay: number; // s
    reach: number; // share of width
    depth: number; // px moved per px scrolled
}

const RAYS: Ray[] = [
    { y: 0.62, angle: -0.3, len: 0.75, width: 120, colour: '#00b377', alpha: 0.176, strands: 6, duration: 44.8, delay: 0, reach: 0.7, depth: 0.045 },
    {
        y: 0.95,
        angle: -0.15,
        len: 0.7,
        width: 100,
        colour: '#00c98a',
        alpha: 0.136,
        strands: 5,
        duration: 53.2,
        delay: 9.8,
        reach: 0.62,
        depth: 0.05,
    },
    {
        y: 0.72,
        angle: -0.22,
        len: 0.65,
        width: 80,
        colour: '#0b9e6a',
        alpha: 0.128,
        strands: 4,
        duration: 58.8,
        delay: 16.8,
        reach: 0.66,
        depth: 0.04,
    },
    {
        y: 0.6,
        angle: -0.25,
        len: 0.55,
        width: 34,
        colour: '#3dffc0',
        alpha: 0.248,
        strands: 3,
        duration: 25.2,
        delay: 3.5,
        reach: 0.66,
        depth: 0.08,
    },
    { y: 0.7, angle: -0.18, len: 0.45, width: 24, colour: '#5affd0', alpha: 0.208, strands: 2, duration: 22.4, delay: 7, reach: 0.58, depth: 0.1 },
    { y: 1, angle: -0.12, len: 0.6, width: 38, colour: '#00ff9e', alpha: 0.224, strands: 3, duration: 30.8, delay: 1.4, reach: 0.52, depth: 0.07 },
    { y: 0.4, angle: -0.35, len: 0.5, width: 26, colour: '#7dffcf', alpha: 0.184, strands: 2, duration: 33.6, delay: 4, reach: 0.58, depth: 0.12 },
    { y: 0.85, angle: -0.2, len: 0.4, width: 20, colour: '#9dffd9', alpha: 0.176, strands: 2, duration: 28, delay: 5.6, reach: 0.5, depth: 0.09 },
];

const GRID_DEPTH = parallaxFor(DEPTH.grid);
const SPARK_ALPHA = 0.48;
const HEAD_ALPHA = 0.85;
export const GRID_SCALE = 1.2; // overscan, so the grid's edges stay hidden when the camera turns

function makeGlowSprite() {
    const glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    const g = glow.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(210,255,236,1)');
    r.addColorStop(0.08, 'rgba(110,255,200,1)');
    r.addColorStop(0.2, 'rgba(0,255,158,1)');
    r.addColorStop(0.27, 'rgba(0,255,158,.85)');
    r.addColorStop(0.4, 'rgba(0,255,158,.12)');
    r.addColorStop(1, 'rgba(0,255,158,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return glow;
}

const rayWidth = (ray: Ray, W: number) => ray.width * Math.min(1, W / 1280);

function drawRay(canvas: HTMLCanvasElement, ray: Ray, W: number) {
    const len = ray.len * W,
        width = rayWidth(ray, W),
        pad = width, // keeps the blur off the edge
        h = width * 3,
        mid = h / 2,
        sag = width * 0.35,
        k = 0.5;
    canvas.style.width = `${len + 2 * pad}px`;
    canvas.style.height = `${h}px`;
    canvas.style.marginLeft = `${-pad}px`;
    canvas.width = Math.ceil((len + 2 * pad) * k);
    canvas.height = Math.ceil(h * k);
    const c = canvas.getContext('2d')!;
    c.setTransform(k, 0, 0, k, pad * k, 0);
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';

    const glowFade = c.createLinearGradient(0, 0, len, 0);
    glowFade.addColorStop(0, 'transparent');
    glowFade.addColorStop(0.5, ray.colour + '40');
    glowFade.addColorStop(0.88, ray.colour);
    glowFade.addColorStop(1, 'transparent');
    const lineFade = c.createLinearGradient(0, 0, len, 0);
    lineFade.addColorStop(0, 'transparent');
    lineFade.addColorStop(0.6, ray.colour + '80');
    lineFade.addColorStop(0.92, '#b8ffe4');
    lineFade.addColorStop(1, 'transparent');

    const curve = (dy: number) => {
        c.beginPath();
        c.moveTo(0, mid + sag + dy);
        c.quadraticCurveTo(len * 0.55, mid - sag + dy, len, mid + dy * 0.4);
    };
    const stroke = (style: CanvasGradient, width: number, alpha: number, blur: number, dy = 0) => {
        c.filter = blur ? `blur(${blur * k}px)` : 'none'; // filters ignore the transform
        c.globalAlpha = alpha;
        c.strokeStyle = style;
        c.lineWidth = width;
        curve(dy);
        c.stroke();
    };

    stroke(glowFade, width, 0.6, width * 0.4);
    stroke(glowFade, width * 0.35, 0.5, width * 0.12);
    for (let i = 0; i < ray.strands; i++) {
        const dy = (i - (ray.strands - 1) / 2) * width * 0.28;
        stroke(lineFade, 1.5, 0.25 + (0.35 * ((i * 7) % 3)) / 2, 1, dy);
    }
}

export interface BackgroundLayers {
    grid: HTMLElement;
    aurora: HTMLElement;
    lines: HTMLCanvasElement;
}

/** Returns a cleanup function. */
export function animateBackground({ grid, aurora, lines }: BackgroundLayers): () => void {
    const lc = lines.getContext('2d');
    if (!lc) return () => {};

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const glow = makeGlowSprite();
    // Each ray sits on a plane of its own, so the camera can move it without touching its flight.
    const removePlanes: (() => void)[] = [];
    const rays = RAYS.map((ray) => {
        const layer = document.createElement('div');
        layer.className = 'absolute inset-0';
        removePlanes.push(addPlane({ el: layer, pose: { z: depthFor(ray.depth) } }));
        const canvas = document.createElement('canvas');
        canvas.className = 'absolute top-0 left-0 origin-left will-change-transform';
        layer.append(canvas);
        aurora.append(layer);
        return canvas;
    });
    let flights: Animation[] = [];

    let W = 0,
        H = 0,
        R = 0,
        cx = 0,
        cy = 0,
        dpr = 1,
        scroll = 0;

    const launchRays = () => {
        flights.forEach((f) => f.cancel());
        flights = [];
        RAYS.forEach((ray, i) => {
            const el = rays[i];
            drawRay(el, ray, W);
            const len = ray.len * W,
                y = ray.y * H - rayWidth(ray, W) * 1.5,
                cos = Math.cos(ray.angle),
                sin = Math.sin(ray.angle);
            const at = (d: number) => `translate(${d * cos}px, ${y + d * sin}px) rotate(${ray.angle}rad)`;
            const from = -len,
                to = ray.reach * W - len;
            if (reduced) {
                el.style.transform = at(from + (to - from) * 0.6);
                el.style.opacity = String(ray.alpha * 0.6);
                return;
            }
            const flight = el.animate(
                [
                    { transform: at(from), opacity: 0 },
                    { transform: at(from + (to - from) * 0.2), opacity: ray.alpha, offset: 0.2 },
                    { transform: at(from + (to - from) * 0.75), opacity: ray.alpha * 0.85, offset: 0.75 },
                    { transform: at(to), opacity: 0 },
                ],
                {
                    duration: ray.duration * 1000,
                    delay: ray.delay * 1000,
                    iterations: Infinity,
                    easing: 'cubic-bezier(.35,0,.6,1)',
                    fill: 'backwards',
                },
            );
            flights.push(flight);
        });
    };

    const size = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        W = window.innerWidth;
        H = window.innerHeight;
        R = Math.hypot(W, H);
        cx = W * 0.6;
        cy = H * 0.52;
        lines.width = W * dpr;
        lines.height = H * dpr;
        launchRays();
    };

    let queued = false;
    const parallax = () => {
        queued = false;
        scroll = window.scrollY;
        grid.style.transform = `translate3d(0,${-scroll * GRID_DEPTH}px,0) scale(${GRID_SCALE})`;
        // `translate` composes with the animated `transform`.
        RAYS.forEach((ray, i) => (rays[i].style.translate = `0 ${-scroll * ray.depth}px`));
    };
    const onScroll = () => {
        if (!queued) {
            queued = true;
            requestAnimationFrame(parallax);
        }
    };

    let resizeQueued = false;
    const onResize = () => {
        if (!resizeQueued) {
            resizeQueued = true;
            requestAnimationFrame(() => {
                resizeQueued = false;
                size();
            });
        }
    };

    const frame = (t: number) => {
        lc.setTransform(dpr, 0, 0, dpr, 0, 0);
        lc.clearRect(0, 0, W, H);
        lc.globalCompositeOperation = 'lighter';
        lc.lineCap = 'round';
        for (const l of LOOPS) {
            const tilt = l.tilt + 0.12 * Math.sin(t * 0.015 + l.phase);
            const rx = l.rx * R,
                ry = l.ry * R;
            const x0 = cx + (l.ox ?? 0) * W,
                y0 = cy + (l.oy ?? 0) * H - scroll * l.depth;
            const ct = Math.cos(tilt),
                st = Math.sin(tilt);
            // Each loop is a circle of radius rx, leaned back about its long axis until it
            // looks like the rx × ry ellipse, at its own depth: turning the camera reveals it.
            const lean = Math.sqrt(1 - (ry / rx) ** 2);
            const project = cameraProjector(depthFor(l.depth));
            const at = (a: number) => {
                const ex = rx * Math.cos(a),
                    ey = ry * Math.sin(a);
                return project(x0 + ex * ct - ey * st, y0 + ex * st + ey * ct, rx * Math.sin(a) * lean);
            };
            const arc = (a0: number, a1: number) => {
                const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * STEPS_PER_RAD));
                lc.beginPath();
                lc.moveTo(...at(a0));
                for (let i = 1; i <= n; i++) lc.lineTo(...at(a0 + ((a1 - a0) * i) / n));
            };
            const breathe = 0.6 + 0.4 * Math.sin(t * 0.08 + l.phase);
            lc.strokeStyle = l.colour;
            // Wide faint strokes fake a blur.
            arc(0, Math.PI * 2);
            lc.closePath();
            lc.globalAlpha = l.alpha * breathe * 0.14;
            lc.lineWidth = 11;
            lc.stroke();
            lc.globalAlpha = l.alpha * breathe * 0.26;
            lc.lineWidth = 4;
            lc.stroke();
            lc.globalAlpha = l.alpha * breathe;
            lc.lineWidth = 1.4;
            lc.stroke();

            for (const [speed, offset] of l.sparks) {
                const head = offset + t * speed,
                    dir = Math.sign(speed);
                for (let i = 0; i < SEG; i++) {
                    const a1 = head - (dir * TRAIL * i) / SEG,
                        a2 = head - (dir * TRAIL * (i + 1)) / SEG,
                        f = 1 - i / SEG;
                    lc.globalAlpha = SPARK_ALPHA * f * f * breathe * (l.faint ? 0.55 : 1);
                    lc.lineWidth = 1.2 + 2.2 * f;
                    arc(a1, a2);
                    lc.stroke();
                }
                const [sx, sy] = at(head);
                lc.globalAlpha = HEAD_ALPHA * breathe * (l.faint ? 0.5 : 1);
                lc.drawImage(glow, sx - 20, sy - 20, 40, 40);
            }
        }
    };

    size();

    const stopRays = () => {
        flights.forEach((f) => f.cancel());
        removePlanes.forEach((remove) => remove());
        rays.forEach((el) => el.parentElement?.remove());
    };

    if (reduced) {
        const still = () => {
            size();
            frame(6);
        };
        frame(6);
        window.addEventListener('resize', still);
        return () => {
            window.removeEventListener('resize', still);
            stopRays();
        };
    }

    parallax();
    window.addEventListener('resize', onResize);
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
        window.removeEventListener('resize', onResize);
        window.removeEventListener('scroll', onScroll);
        stopRays();
    };
}

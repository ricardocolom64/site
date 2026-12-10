// Melee-style background effects: glowing loops with sparks, and aurora rays from the left.
// Rays are drawn once and moved by the compositor; loops redraw at ~60 fps without canvas filters.
// Reduced motion: one still frame, no parallax.
// Every colour is a tint of the theme's --color-glow token, so a theme change recolours the lot.

import { camera } from '@/lib/scene/camera';
import { liftedProjector } from '@/lib/scene/math';
import type { Pose } from '@/lib/scene/pose';
import { addPlane, parallaxOffset } from '@/lib/scene/planes';
import { subscribeTheme } from '@/lib/theme';

const TRAIL = 1.6; // trail length, radians
const SEG = 7; // trail segments
const STEPS_PER_RAD = 24; // polyline resolution of a loop
const FRAME_MS = 1000 / 60 - 2; // slack so 60 Hz never drops frames

interface Loop {
    /** A circle in 3D: `tiltX` leans it back from facing the viewer, `roll` turns it about the view axis. */
    pose: Pose;
    radius: number; // share of screen diagonal
    ox?: number; // centre offset, share of width
    oy?: number; // centre offset, share of height
    tint: number; // of the glow colour; see `tint`
    alpha: number;
    phase: number;
    sparks: [speed: number, offset: number][];
    faint?: boolean;
}

const LOOPS: Loop[] = [
    { pose: { z: -200, tiltX: 51.3, roll: 54.4 }, radius: 0.4, tint: 0.62, alpha: 0.16, phase: 0, sparks: [[0.222, 0]] },
    { pose: { z: -130, tiltX: 49.3, roll: -31.5 }, radius: 0.23, ox: 0.07, tint: 0.49, alpha: 0.144, phase: 2, sparks: [[-0.292, 2]] },
    {
        pose: { z: -80, tiltX: 55.5, roll: 28.6 },
        radius: 0.15,
        ox: 0.25,
        oy: 0.24,
        tint: 0.49,
        alpha: 0.08,
        phase: 3.5,
        sparks: [[0.187, 4]],
        faint: true,
    },
    {
        pose: { z: -170, tiltX: 68, roll: -22.9 },
        radius: 0.48,
        tint: 0.24,
        alpha: 0.112,
        phase: 4,
        sparks: [
            [0.163, 4],
            [0.163, 1],
        ],
    },
    { pose: { z: -220, tiltX: 25.8, roll: -63 }, radius: 0.3, tint: 0.62, alpha: 0.112, phase: 1, sparks: [] },
];

const SWAY = 6.9; // deg: loops rock about their roll rather than spinning, so the layout holds
const SWAY_RATE = 0.015; // rad/s

/** Scales every loop stroke (its glow, core and sparks) together. */
const LOOP_WEIGHT = 2.5;

interface Ray {
    y: number; // share of height
    angle: number; // radians; negative climbs to the right
    len: number; // share of width
    width: number; // px
    tint: number; // of the glow colour; see `tint`
    alpha: number;
    strands: number;
    duration: number; // s
    delay: number; // s
    reach: number; // share of width
    z: number; // depth, px
}

const RAYS: Ray[] = [
    { y: 0.62, angle: -0.3, len: 0.75, width: 120, tint: -0.3, alpha: 0.176, strands: 6, duration: 44.8, delay: 0, reach: 0.7, z: -210 },
    {
        y: 0.95,
        angle: -0.15,
        len: 0.7,
        width: 100,
        tint: -0.21,
        alpha: 0.136,
        strands: 5,
        duration: 53.2,
        delay: 4.9,
        reach: 0.62,
        z: -200,
    },
    {
        y: 0.72,
        angle: -0.22,
        len: 0.65,
        width: 80,
        tint: -0.38,
        alpha: 0.128,
        strands: 4,
        duration: 58.8,
        delay: 8.4,
        reach: 0.66,
        z: -220,
    },
    {
        y: 0.6,
        angle: -0.25,
        len: 0.55,
        width: 34,
        tint: 0.24,
        alpha: 0.248,
        strands: 3,
        duration: 25.2,
        delay: 1.75,
        reach: 0.66,
        z: -140,
    },
    { y: 0.7, angle: -0.18, len: 0.45, width: 24, tint: 0.35, alpha: 0.208, strands: 2, duration: 22.4, delay: 3.5, reach: 0.58, z: -100 },
    { y: 1, angle: -0.12, len: 0.6, width: 38, tint: 0, alpha: 0.224, strands: 3, duration: 30.8, delay: 0.7, reach: 0.52, z: -160 },
    { y: 0.4, angle: -0.35, len: 0.5, width: 26, tint: 0.49, alpha: 0.184, strands: 2, duration: 33.6, delay: 2, reach: 0.58, z: -60 },
    { y: 0.85, angle: -0.2, len: 0.4, width: 20, tint: 0.62, alpha: 0.176, strands: 2, duration: 28, delay: 2.8, reach: 0.5, z: -120 },
];

const SPARK_ALPHA = 0.48;
const HEAD_ALPHA = 0.85;
/**
 * How much the grid is scaled up so its edges stay under the vignette's dark rim when the
 * camera turns to its limits. Tuned by eye: covering the bare viewport would take about 1.5×,
 * which would visibly enlarge the grid.
 */
export const GRID_OVERSCAN = 1.2;

type Rgb = [r: number, g: number, b: number];

/** Reads the theme's glow colour. Painting it on a 1px canvas turns any CSS colour syntax into RGB. */
function readGlow(): Rgb {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-glow').trim();
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
}

/** `base` moved toward white by `amount` (0 to 1), or toward black by a negative amount, as `#rrggbb`. */
function tint(base: Rgb, amount: number, alpha = 1) {
    const toward = amount >= 0 ? 255 : 0;
    const t = Math.abs(amount);
    const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
    const rgb = base.map((v) => hex(v + (toward - v) * t)).join('');
    return alpha < 1 ? `#${rgb}${hex(alpha * 255)}` : `#${rgb}`;
}

function makeGlowSprite(base: Rgb) {
    const glow = document.createElement('canvas');
    glow.width = glow.height = 64;
    const g = glow.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, tint(base, 0.82));
    r.addColorStop(0.08, tint(base, 0.43));
    r.addColorStop(0.2, tint(base, 0));
    r.addColorStop(0.27, tint(base, 0, 0.85));
    r.addColorStop(0.4, tint(base, 0, 0.12));
    r.addColorStop(1, tint(base, 0, 0));
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return glow;
}

const rayWidth = (ray: Ray, W: number) => ray.width * Math.min(1, W / 1280);

function drawRay(canvas: HTMLCanvasElement, ray: Ray, W: number, base: Rgb) {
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
    glowFade.addColorStop(0.5, tint(base, ray.tint, 0.25));
    glowFade.addColorStop(0.88, tint(base, ray.tint));
    glowFade.addColorStop(1, 'transparent');
    const lineFade = c.createLinearGradient(0, 0, len, 0);
    lineFade.addColorStop(0, 'transparent');
    lineFade.addColorStop(0.6, tint(base, ray.tint, 0.5));
    lineFade.addColorStop(0.92, tint(base, 0.72));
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
    aurora: HTMLElement;
    lines: HTMLCanvasElement;
}

/** Returns a cleanup function. */
export function animateBackground({ aurora, lines }: BackgroundLayers): () => void {
    const lc = lines.getContext('2d');
    if (!lc) return () => {};

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let base = readGlow();
    let glow = makeGlowSprite(base);
    let loopColours = LOOPS.map((l) => tint(base, l.tint));
    // Each ray sits on a plane of its own, so the camera can move it without touching its flight.
    const removePlanes: (() => void)[] = [];
    const rays = RAYS.map((ray) => {
        const layer = document.createElement('div');
        layer.className = 'absolute inset-0';
        removePlanes.push(addPlane({ el: layer, pose: { z: ray.z }, parallax: true }));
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
        dpr = 1;

    const launchRays = () => {
        flights.forEach((f) => f.cancel());
        flights = [];
        RAYS.forEach((ray, i) => {
            const el = rays[i];
            drawRay(el, ray, W, base);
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
        LOOPS.forEach((l, li) => {
            const r = l.radius * R,
                x0 = cx + (l.ox ?? 0) * W,
                y0 = cy + (l.oy ?? 0) * H + parallaxOffset(l.pose.z);
            const pose = { ...l.pose, roll: (l.pose.roll ?? 0) + SWAY * Math.sin(t * SWAY_RATE + l.phase) };
            const project = liftedProjector(pose, camera.view, { x: W / 2, y: H / 2 }, { x: x0, y: y0 });
            const at = (a: number) => project(x0 + r * Math.cos(a), y0 + r * Math.sin(a));
            const arc = (a0: number, a1: number) => {
                const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * STEPS_PER_RAD));
                lc.beginPath();
                lc.moveTo(...at(a0));
                for (let i = 1; i <= n; i++) lc.lineTo(...at(a0 + ((a1 - a0) * i) / n));
            };
            const breathe = 0.6 + 0.4 * Math.sin(t * 0.08 + l.phase);
            lc.strokeStyle = loopColours[li];
            // Wide faint strokes fake a blur.
            arc(0, Math.PI * 2);
            lc.closePath();
            lc.globalAlpha = l.alpha * breathe * 0.14;
            lc.lineWidth = 11 * LOOP_WEIGHT;
            lc.stroke();
            lc.globalAlpha = l.alpha * breathe * 0.26;
            lc.lineWidth = 4 * LOOP_WEIGHT;
            lc.stroke();
            lc.globalAlpha = l.alpha * breathe;
            lc.lineWidth = 1.4 * LOOP_WEIGHT;
            lc.stroke();

            for (const [speed, offset] of l.sparks) {
                const head = offset + t * speed,
                    dir = Math.sign(speed);
                for (let i = 0; i < SEG; i++) {
                    const a1 = head - (dir * TRAIL * i) / SEG,
                        a2 = head - (dir * TRAIL * (i + 1)) / SEG,
                        f = 1 - i / SEG;
                    lc.globalAlpha = SPARK_ALPHA * f * f * breathe * (l.faint ? 0.55 : 1);
                    lc.lineWidth = (1.2 + 2.2 * f) * LOOP_WEIGHT;
                    arc(a1, a2);
                    lc.stroke();
                }
                const [sx, sy] = at(head);
                lc.globalAlpha = HEAD_ALPHA * breathe * (l.faint ? 0.5 : 1);
                lc.drawImage(glow, sx - 20, sy - 20, 40, 40);
            }
        });
    };

    size();

    // Recolour in place: rays keep flying, loops pick the new colours up on their next frame.
    const stopTheme = subscribeTheme(() => {
        base = readGlow();
        glow = makeGlowSprite(base);
        loopColours = LOOPS.map((l) => tint(base, l.tint));
        RAYS.forEach((ray, i) => drawRay(rays[i], ray, W, base));
        if (reduced) frame(6);
    });

    const stopRays = () => {
        stopTheme();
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

    window.addEventListener('resize', onResize);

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
        stopRays();
    };
}

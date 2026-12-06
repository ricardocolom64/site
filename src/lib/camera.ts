// Click and drag to orbit the "camera" around the page, as in Melee's menus.
// Elements opt in with `data-camera-depth` (px, positive is nearer). A layer inside another
// only shifts by the depth between them, since its parent already turns.
// Releasing eases back to rest. Mouse and pen only; off under reduced motion.

const PERSPECTIVE = 1400; // px
const DEG_PER_PX = 0.05;
const MAX_YAW = 16; // deg
const MAX_PITCH = 10; // deg
const DRAG_THRESHOLD = 4; // px before a press becomes a drag
const FOLLOW = 0.65; // share of the gap closed per 60 Hz frame while dragging
const RETURN = 0.14; // ...and while easing back to rest
const INTERACTIVE = 'a, button, input, textarea, select, label, [role="button"], [role="option"], [tabindex]';

interface Layer {
    el: HTMLElement;
    depth: number;
    parent?: number; // depth of the nearest enclosing layer
}

/** The camera's current angles, in degrees, for effects drawn outside the DOM. */
export const cameraView = { yaw: 0, pitch: 0 };

/**
 * Projects viewport points on a plane at `depth` the way the camera's CSS transform
 * projects a top-level layer, so canvas drawings turn as planes rather than billboards.
 * `z` lifts a point off that plane: it turns rigidly but shares the plane's perspective,
 * so the resting view is unchanged.
 */
export function cameraProjector(depth: number): (x: number, y: number, z?: number) => [number, number] {
    const { yaw, pitch } = cameraView;
    if (!yaw && !pitch) return (x, y) => [x, y];
    const rad = Math.PI / 180,
        sy = Math.sin(yaw * rad),
        cy = Math.cos(yaw * rad),
        sp = Math.sin(pitch * rad),
        cp = Math.cos(pitch * rad),
        ox = innerWidth / 2,
        oy = innerHeight / 2;
    return (x, y, z = 0) => {
        // perspective · translateZ(-depth) · rotateX · rotateY · translateZ(depth)
        const px = x - ox,
            pz = depth + z,
            x1 = px * cy + pz * sy,
            z1 = -px * sy + pz * cy,
            y2 = (y - oy) * cp - z1 * sp,
            z2 = (y - oy) * sp + z1 * cp - depth,
            k = PERSPECTIVE / (PERSPECTIVE - (z2 - z));
        return [ox + x1 * k, oy + y2 * k];
    };
}

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** Returns a cleanup function. */
export function orbitCamera(): () => void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

    let layers: Layer[] = [];
    let start: { x: number; y: number } | null = null;
    let dragging = false;
    let target = { yaw: 0, pitch: 0 };
    const view = cameraView;
    let raf = 0,
        last = 0,
        stale = false; // pivots need re-measuring (scroll or resize mid-move)

    const collect = () => {
        for (const { el } of layers) el.style.transform = '';
        layers = [...document.querySelectorAll<HTMLElement>('[data-camera-depth]')].map((el) => {
            el.style.willChange = 'transform';
            const parent = el.parentElement?.closest<HTMLElement>('[data-camera-depth]');
            return { el, depth: Number(el.dataset.cameraDepth), parent: parent ? Number(parent.dataset.cameraDepth) : undefined };
        });
        measure();
    };

    // Each layer pivots on the centre of the viewport, wherever it sits now. Measured with
    // transforms cleared; the caller re-applies them in the same frame, so nothing flickers.
    const measure = () => {
        stale = false;
        for (const { el } of layers) el.style.transform = '';
        for (const { el } of layers) {
            const r = el.getBoundingClientRect();
            el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`;
        }
    };
    const onLayout = () => {
        if (layers.length) stale = true;
    };

    const apply = () => {
        const rad = Math.PI / 180;
        for (const { el, depth, parent } of layers) {
            if (parent === undefined) {
                el.style.transform =
                    `perspective(${PERSPECTIVE}px) translateZ(${-depth}px) ` +
                    `rotateX(${view.pitch}deg) rotateY(${view.yaw}deg) translateZ(${depth}px)`;
            } else {
                const h = depth - parent;
                el.style.transform = `translate(${h * Math.tan(view.yaw * rad)}px, ${-h * Math.tan(view.pitch * rad)}px)`;
            }
        }
    };

    const reset = () => {
        for (const { el } of layers) el.style.transform = el.style.transformOrigin = el.style.willChange = '';
        layers = [];
    };

    const tick = (now: number) => {
        const k = 1 - (1 - (dragging ? FOLLOW : RETURN)) ** (Math.min(now - (last || now - 16.7), 100) / 16.7);
        last = now;
        view.yaw += (target.yaw - view.yaw) * k;
        view.pitch += (target.pitch - view.pitch) * k;
        if (!dragging && Math.abs(view.yaw) < 0.01 && Math.abs(view.pitch) < 0.01) {
            raf = last = view.yaw = view.pitch = 0;
            reset();
            return;
        }
        if (stale) measure();
        apply();
        raf = requestAnimationFrame(tick);
    };

    const onDown = (e: PointerEvent) => {
        if (e.pointerType === 'touch' || e.button !== 0) return;
        if ((e.target as Element).closest(INTERACTIVE)) return;
        start = { x: e.clientX, y: e.clientY };
    };

    const onMove = (e: PointerEvent) => {
        if (!start) return;
        const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
        if (!dragging) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
            dragging = true;
            window.getSelection()?.removeAllRanges();
            document.documentElement.classList.add('select-none', 'cursor-grabbing');
            collect();
            apply();
            if (!raf) raf = requestAnimationFrame(tick);
        }
        target = { yaw: clamp(dx * DEG_PER_PX, MAX_YAW), pitch: clamp(-dy * DEG_PER_PX, MAX_PITCH) };
    };

    const onUp = () => {
        start = null;
        if (!dragging) return;
        dragging = false;
        target = { yaw: 0, pitch: 0 };
        document.documentElement.classList.remove('select-none', 'cursor-grabbing');
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    window.addEventListener('scroll', onLayout, { passive: true });
    window.addEventListener('resize', onLayout);

    return () => {
        cancelAnimationFrame(raf);
        reset();
        onUp();
        window.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        window.removeEventListener('blur', onUp);
        window.removeEventListener('scroll', onLayout);
        window.removeEventListener('resize', onLayout);
    };
}

// The scene's camera: its current angles, and the drag control that moves them.
// It never touches the scene's elements; whatever renders the scene subscribes.

import { isRest, REST, type View } from '@/lib/scene/pose';
import { CAMERA } from '@/lib/scene/tokens';

type Listener = (view: View) => void;

let current: View = REST;
const listeners = new Set<Listener>();

export const camera = {
    get view(): View {
        return current;
    },
    /** Calls `listener` on every change of view; returns a function that unsubscribes. */
    subscribe(listener: Listener): () => void {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
};

function setView(view: View) {
    current = view;
    for (const listener of listeners) listener(view);
}

const FRAME_MS = 1000 / 60; // easing rates are given per 60 Hz frame
const MAX_STEP_MS = 100; // longer gaps (a background tab) ease as if this long
const REST_EPSILON = 0.01; // deg: closer than this to rest counts as rest
const PRIMARY_BUTTON = 0;
const INTERACTIVE = 'a, button, input, textarea, select, label, [role="button"], [role="option"], [tabindex]';
// Drags start on the backdrop only: never on interactive elements, nor inside anything marked `data-no-orbit` (e.g. windows).
const NO_DRAG = `${INTERACTIVE}, [data-no-orbit]`;
const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/**
 * Leans slightly toward the mouse; dragging the backdrop orbits further. Off under reduced motion;
 * drags never start on interactive elements or inside `data-no-orbit`. Returns a cleanup function.
 */
export function orbitControl(): () => void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};

    let start: { x: number; y: number } | null = null;
    let dragging = false;
    let target: View = REST;
    let lean: View = REST;
    let base: View = REST; // lean when the drag began
    let raf = 0,
        last = 0;

    const leanAt = (x: number, y: number): View => ({
        yaw: ((x / innerWidth) * 2 - 1) * CAMERA.passiveLeanYaw,
        pitch: -((y / innerHeight) * 2 - 1) * CAMERA.passiveLeanPitch,
    });
    const aim = (view: View) => {
        target = view;
        if (!raf) raf = requestAnimationFrame(tick);
    };

    const tick = (now: number) => {
        // Frame-rate independent easing toward the target.
        const k = 1 - (1 - (dragging ? CAMERA.follow : CAMERA.settle)) ** (Math.min(now - (last || now - FRAME_MS), MAX_STEP_MS) / FRAME_MS);
        last = now;
        const view = { yaw: current.yaw + (target.yaw - current.yaw) * k, pitch: current.pitch + (target.pitch - current.pitch) * k };
        if (!dragging && Math.abs(target.yaw - view.yaw) < REST_EPSILON && Math.abs(target.pitch - view.pitch) < REST_EPSILON) {
            raf = last = 0;
            setView(isRest(target) ? REST : target);
            return;
        }
        setView(view);
        raf = requestAnimationFrame(tick);
    };

    const onDown = (e: PointerEvent) => {
        if (e.pointerType === 'touch' || e.button !== PRIMARY_BUTTON) return;
        if ((e.target as Element).closest(NO_DRAG)) return;
        start = { x: e.clientX, y: e.clientY };
        base = lean;
        document.documentElement.classList.add('cursor-grabbing');
    };

    const onMove = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        lean = CAMERA.passiveLean ? leanAt(e.clientX, e.clientY) : REST;
        if (!start) return aim(lean);
        const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
        if (!dragging) {
            if (Math.hypot(dx, dy) < CAMERA.dragThreshold) return;
            dragging = true;
            window.getSelection()?.removeAllRanges();
            document.documentElement.classList.add('select-none');
            if (!raf) raf = requestAnimationFrame(tick);
        }
        aim({ yaw: clamp(base.yaw + dx * CAMERA.degPerPx, CAMERA.maxYaw), pitch: clamp(base.pitch - dy * CAMERA.degPerPx, CAMERA.maxPitch) });
    };

    const onUp = () => {
        start = null;
        document.documentElement.classList.remove('select-none', 'cursor-grabbing');
        if (!dragging) return;
        dragging = false;
        aim(lean);
    };

    const onLeave = (e: PointerEvent) => {
        if (e.relatedTarget || dragging) return;
        lean = REST;
        aim(REST);
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    document.addEventListener('pointerout', onLeave);

    return () => {
        cancelAnimationFrame(raf);
        onUp();
        if (!isRest(current)) setView(REST);
        window.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        window.removeEventListener('blur', onUp);
        document.removeEventListener('pointerout', onLeave);
    };
}

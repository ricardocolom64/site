// The registry of DOM planes. It follows the camera and writes each plane's transform;
// at rest it clears them all, so a still page costs nothing.
//
// A top-level plane turns in 3D about the viewport's centre. A plane nested in another
// can't: browsers flatten nested 3D onto the parent, so it shifts in 2D to where its own
// depth would put it instead (one level of nesting is exact).
//
// Planes fixed to the viewport (the background) can opt into scroll parallax: the scene
// drifts them by `parallaxFor(z)` through CSS `translate`, which composes with the camera's
// `transform`. Off under reduced motion.

import { camera } from '@/lib/scene/camera';
import { nestedShift, poseCss, worldMatrix, type Point } from '@/lib/scene/math';
import { isRest, type Pose, type View } from '@/lib/scene/pose';
import { parallaxFor } from '@/lib/scene/tokens';

export interface PlaneNode {
    el?: HTMLElement;
    pose: Pose;
    parent?: PlaneNode;
    /** Fixed to the viewport, so it drifts with scroll by its depth. */
    parallax?: boolean;
    /** The element's box at rest, in viewport px. */
    rest?: DOMRect;
}

const nodes = new Set<PlaneNode>();
let stale = true; // rests need measuring: on start, scroll, resize, or a new plane
let moving = false;
let drifting = false; // scroll parallax is on (not under reduced motion)
let scrollY = 0;

/** Adds a plane to the scene; returns a function that removes it. */
export function addPlane(node: PlaneNode): () => void {
    nodes.add(node);
    stale = true;
    drift(node);
    if (moving) render(camera.view);
    return () => {
        nodes.delete(node);
        clear(node);
        if (node.el) node.el.style.translate = '';
    };
}

/** How far something fixed to the viewport at depth `z` has drifted with scroll, in px. */
export function parallaxOffset(z: number): number {
    return drifting ? -scrollY * parallaxFor(z) : 0;
}

function drift({ el, pose, parallax }: PlaneNode) {
    if (el && parallax) el.style.translate = `0 ${parallaxOffset(pose.z)}px`;
}

const centre = (): Point => ({ x: innerWidth / 2, y: innerHeight / 2 });

function clear({ el }: PlaneNode) {
    if (el) el.style.transform = el.style.transformOrigin = el.style.willChange = '';
}

// Read every box with transforms cleared; the caller writes them back in the same frame.
function measure() {
    stale = false;
    for (const node of nodes) clear(node);
    for (const node of nodes) node.rest = node.el?.getBoundingClientRect();
}

function render(view: View) {
    if (isRest(view)) {
        moving = false;
        nodes.forEach(clear);
        return;
    }
    if (!moving || stale) measure();
    moving = true;

    const origin = centre();
    for (const node of nodes) {
        const { el, rest, pose, parent } = node;
        if (!el || !rest) continue;
        el.style.willChange = 'transform';
        if (!parent) {
            el.style.transformOrigin = `${origin.x - rest.x}px ${origin.y - rest.y}px`;
            el.style.transform = poseCss(pose, view);
        } else {
            const anchor = { x: rest.x + rest.width / 2, y: rest.y + rest.height / 2 };
            const { x, y } = nestedShift(worldMatrix(parent.pose, view, origin), worldMatrix(pose, view, origin), anchor);
            el.style.transform = `translate(${x}px, ${y}px)`;
        }
    }
}

/** Starts rendering the scene from the camera and scroll; returns a cleanup function. */
export function startScene(): () => void {
    drifting = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let queued = false;
    const onScroll = () => {
        stale = true;
        if (queued || !drifting) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            scrollY = window.scrollY;
            nodes.forEach(drift);
            // Re-pivot a tilted page on the new viewport centre.
            if (moving) render(camera.view);
        });
    };
    const onResize = () => (stale = true);
    const unsubscribe = camera.subscribe(render);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    scrollY = window.scrollY;
    nodes.forEach(drift);
    return () => {
        unsubscribe();
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onResize);
        moving = drifting = false;
        nodes.forEach(clear);
    };
}

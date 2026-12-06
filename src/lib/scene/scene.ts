// The registry of DOM planes. It follows the camera and writes each plane's transform;
// at rest it clears them all, so a still page costs nothing.
//
// A top-level plane turns in 3D about the viewport's centre. A plane nested in another
// can't: browsers flatten nested 3D onto the parent, so it shifts in 2D to where its own
// depth would put it instead (one level of nesting is exact).

import { camera } from '@/lib/scene/camera';
import { nestedShift, poseCss, worldMatrix, type Point } from '@/lib/scene/math';
import { isRest, type Pose, type View } from '@/lib/scene/pose';

export interface PlaneNode {
    el?: HTMLElement;
    pose: Pose;
    parent?: PlaneNode;
    /** The element's box at rest, in viewport px. */
    rest?: DOMRect;
}

const nodes = new Set<PlaneNode>();
let stale = true; // rests need measuring: on start, scroll, resize, or a new plane
let moving = false;

/** Adds a plane to the scene; returns a function that removes it. */
export function addPlane(node: PlaneNode): () => void {
    nodes.add(node);
    stale = true;
    if (moving) render(camera.view);
    return () => {
        nodes.delete(node);
        clear(node);
    };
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

/** Starts rendering the scene from the camera; returns a cleanup function. */
export function startScene(): () => void {
    const markStale = () => (stale = true);
    const unsubscribe = camera.subscribe(render);
    window.addEventListener('scroll', markStale, { passive: true });
    window.addEventListener('resize', markStale);
    return () => {
        unsubscribe();
        window.removeEventListener('scroll', markStale);
        window.removeEventListener('resize', markStale);
        moving = false;
        nodes.forEach(clear);
    };
}

// Scene maths on the browser's own DOMMatrix, built from the same CSS the page uses,
// so DOM planes and canvas drawings agree by construction. Browser-only: call from
// effects or animation frames, never during prerender.

import { CAMERA } from '@/lib/scene/depths';
import type { Pose, View } from '@/lib/scene/pose';

export interface Point {
    x: number;
    y: number;
}

/** The CSS transform for a plane at `pose`, seen by the camera at `view`, pivoting on its origin. */
export function poseCss({ z, tiltX = 0, tiltY = 0, roll = 0 }: Pose, { yaw, pitch }: View): string {
    const parts = [`perspective(${CAMERA.perspective}px)`, `translateZ(${-z}px)`, `rotateX(${pitch}deg)`, `rotateY(${yaw}deg)`, `translateZ(${z}px)`];
    if (tiltX) parts.push(`rotateX(${tiltX}deg)`);
    if (tiltY) parts.push(`rotateY(${tiltY}deg)`);
    if (roll) parts.push(`rotate(${roll}deg)`);
    return parts.join(' ');
}

/** The plane's transform in viewport px, pivoting on `origin` (usually the viewport's centre). */
export function worldMatrix(pose: Pose, view: View, origin: Point): DOMMatrix {
    return new DOMMatrix()
        .translate(origin.x, origin.y)
        .multiply(new DOMMatrix(poseCss(pose, view)))
        .translate(-origin.x, -origin.y);
}

/** Projects points of a plane to the viewport; reads the matrix once, allocates nothing per point. */
export function projector(m: DOMMatrix): (x: number, y: number, z?: number) => [number, number] {
    const { m11, m12, m14, m21, m22, m24, m31, m32, m34, m41, m42, m44 } = m;
    return (x, y, z = 0) => {
        const w = m14 * x + m24 * y + m34 * z + m44;
        return [(m11 * x + m21 * y + m31 * z + m41) / w, (m12 * x + m22 * y + m32 * z + m42) / w];
    };
}

/** Where a viewport point lands on a plane: the inverse of `projector` for points with z = 0. */
export function unproject(m: DOMMatrix, p: Point): Point {
    // The plane's z = 0 points map to the viewport by a 3×3 homography; invert it.
    const [a, b, c, d, e, f, g, h, i] = [m.m11, m.m21, m.m41, m.m12, m.m22, m.m42, m.m14, m.m24, m.m44];
    const A = e * i - f * h,
        B = c * h - b * i,
        C = b * f - c * e,
        D = f * g - d * i,
        E = a * i - c * g,
        F = c * d - a * f,
        G = d * h - e * g,
        H = b * g - a * h,
        I = a * e - b * d;
    const w = G * p.x + H * p.y + I;
    return { x: (A * p.x + B * p.y + C) / w, y: (D * p.x + E * p.y + F) / w };
}

/**
 * The 2D shift that makes a nested plane look as if it sat at its own depth. Browsers
 * flatten nested 3D transforms onto the parent's plane, so instead of its own 3D
 * transform the child moves within the parent, to where its anchor should appear.
 */
export function nestedShift(parent: DOMMatrix, child: DOMMatrix, anchor: Point): Point {
    const [x, y] = projector(child)(anchor.x, anchor.y);
    const onParent = unproject(parent, { x, y });
    return { x: onParent.x - anchor.x, y: onParent.y - anchor.y };
}

// Scene maths on the browser's own DOMMatrix, built from the same CSS the page uses,
// so DOM planes and canvas drawings agree by construction. Browser-only: call from
// effects or animation frames, never during prerender.

import type { Pose, View } from '@/lib/scene/pose';
import { CAMERA } from '@/lib/scene/tokens';

export interface Point {
    x: number;
    y: number;
}

const cameraCss = (z: number, { yaw, pitch }: View) => `translateZ(${-z}px) rotateX(${pitch}deg) rotateY(${yaw}deg) translateZ(${z}px)`;
const perspectiveCss = `perspective(${CAMERA.perspective}px)`;

/** The plane's own orientation: leaned back about X, then Y, then rolled about the view axis. */
const orientationCss = ({ tiltX = 0, tiltY = 0, roll = 0 }: Pose) => `rotate(${roll}deg) rotateY(${tiltY}deg) rotateX(${tiltX}deg)`;

/** `m` applied about `pivot` rather than about the viewport's corner. */
const about = (m: DOMMatrix, pivot: Point) => new DOMMatrix().translate(pivot.x, pivot.y).multiply(m).translate(-pivot.x, -pivot.y);

/** The CSS transform for a plane at `pose`, seen by the camera at `view`; it pivots on the element's transform origin. */
export function poseCss(pose: Pose, view: View): string {
    return `${perspectiveCss} ${cameraCss(pose.z, view)} ${orientationCss(pose)}`;
}

/**
 * The plane's transform in viewport px: the camera turns it about `origin` (the viewport's
 * centre), and its own orientation turns it about `anchor` (its centre; `origin` by default).
 */
export function worldMatrix(pose: Pose, view: View, origin: Point, anchor = origin): DOMMatrix {
    return about(new DOMMatrix(`${perspectiveCss} ${cameraCss(pose.z, view)}`), origin).multiply(about(new DOMMatrix(orientationCss(pose)), anchor));
}

/**
 * Like `projector(worldMatrix(...))`, but points the orientation lifts off the plane take the
 * perspective of the plane beneath them rather than their own. Tilts then read as drawn,
 * without the near side bulging, while the camera still turns them rigidly in 3D.
 */
export function liftedProjector(pose: Pose, view: View, origin: Point, anchor: Point): (x: number, y: number) => [number, number] {
    const o = about(new DOMMatrix(orientationCss(pose)), anchor);
    const r = about(new DOMMatrix(cameraCss(pose.z, view)), origin);
    const p = CAMERA.perspective;
    return (x, y) => {
        const ox = o.m11 * x + o.m21 * y + o.m41,
            oy = o.m12 * x + o.m22 * y + o.m42,
            lift = o.m13 * x + o.m23 * y + o.m43;
        const ax = r.m11 * ox + r.m21 * oy + r.m31 * lift + r.m41,
            ay = r.m12 * ox + r.m22 * oy + r.m32 * lift + r.m42,
            az = r.m13 * ox + r.m23 * oy + r.m33 * lift + r.m43;
        const k = p / (p - (az - lift));
        return [origin.x + (ax - origin.x) * k, origin.y + (ay - origin.y) * k];
    };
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

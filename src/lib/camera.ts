// The loops' projection while they still draw outside the scene (until they become scene drawables).

import { camera } from '@/lib/scene/camera';
import { CAMERA } from '@/lib/scene/depths';

/**
 * Projects viewport points on a plane at `depth` the way the scene projects a top-level
 * plane, so canvas drawings turn as planes rather than billboards. `z` lifts a point off
 * that plane: it turns rigidly but shares the plane's perspective, so the resting view
 * is unchanged.
 */
export function cameraProjector(depth: number): (x: number, y: number, z?: number) => [number, number] {
    const { yaw, pitch } = camera.view;
    if (!yaw && !pitch) return (x, y) => [x, y];
    const rad = Math.PI / 180,
        sy = Math.sin(yaw * rad),
        cy = Math.cos(yaw * rad),
        sp = Math.sin(pitch * rad),
        cp = Math.cos(pitch * rad),
        ox = innerWidth / 2,
        oy = innerHeight / 2,
        p = CAMERA.perspective;
    return (x, y, z = 0) => {
        // perspective · translateZ(-depth) · rotateX · rotateY · translateZ(depth)
        const px = x - ox,
            pz = depth + z,
            x1 = px * cy + pz * sy,
            z1 = -px * sy + pz * cy,
            y2 = (y - oy) * cp - z1 * sp,
            z2 = (y - oy) * sp + z1 * cp - depth,
            k = p / (p - (z2 - z));
        return [ox + x1 * k, oy + y2 * k];
    };
}

// Where a plane sits in the scene, and how it is oriented at rest.

export interface Pose {
    /** px along the view axis; positive is nearer. */
    z: number;
    /** deg; the plane's own orientation at rest. */
    tiltX?: number;
    tiltY?: number;
    /** deg, about the view axis. */
    roll?: number;
}

/** The camera's angles, in deg. */
export interface View {
    yaw: number;
    pitch: number;
}

export const REST: View = { yaw: 0, pitch: 0 };

export const isRest = (view: View) => !view.yaw && !view.pitch;

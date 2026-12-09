// The scene's shared tuning: where things sit, and how the camera behaves.
// Depth is in px along the view axis; positive is nearer the viewer.

export const DEPTH = {
    grid: -240,
    frame: -25,
    page: 0,
    content: 25,
} as const;

export const CAMERA = {
    perspective: 1400, // px
    degPerPx: 0.05, // drag sensitivity
    maxYaw: 16, // deg
    maxPitch: 10, // deg
    passiveLean: true, // lean toward the mouse without a drag; false = only drags move the camera
    passiveLeanYaw: 1, // deg of lean toward the mouse at the window's edges
    passiveLeanPitch: 0.6, // deg
    dragThreshold: 4, // px before a press becomes a drag
    follow: 0.65, // share of the gap closed per 60 Hz frame while dragging
    settle: 0.14, // ...and otherwise
} as const;

// Scroll parallax rises linearly with depth, from none at STILL_DEPTH.
const STILL_DEPTH = -300; // px: a plane this far back doesn't drift at all
const DEPTH_PER_PARALLAX = 2000; // px of depth per unit of drift

/** How far a plane moves per px scrolled: farther planes drift less. The one scroll rule. */
export const parallaxFor = (z: number) => (z - STILL_DEPTH) / DEPTH_PER_PARALLAX;

/** The depth whose plane drifts `parallax` px per px scrolled; the inverse of `parallaxFor`. */
export const depthFor = (parallax: number) => STILL_DEPTH + parallax * DEPTH_PER_PARALLAX;

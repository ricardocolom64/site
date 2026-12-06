import { createContext, useContext, useEffect, useRef, useState, type HTMLAttributes, type PropsWithChildren } from 'react';

import { orbitControl } from '@/lib/scene/camera';
import { addPlane, startScene, type PlaneNode } from '@/lib/scene/planes';
import type { Pose } from '@/lib/scene/pose';

const ParentPlane = createContext<PlaneNode | undefined>(undefined);

/** Renders the scene's planes from the camera, and lets the visitor drag to orbit it. */
export function Scene({ children }: PropsWithChildren) {
    useEffect(() => {
        const stopScene = startScene();
        const stopOrbit = orbitControl();
        return () => {
            stopOrbit();
            stopScene();
        };
    }, []);
    return children;
}

type PlaneProps = PropsWithChildren<{ pose: Pose; as?: 'div' | 'main'; parallax?: boolean } & HTMLAttributes<HTMLElement>>;

/** An element placed in the scene at `pose`. Planes inside it are nested in it; `parallax` makes a fixed plane drift with scroll. */
export function Plane({ pose, as: Tag = 'div', parallax, children, ...props }: PlaneProps) {
    const parent = useContext(ParentPlane);
    const [node] = useState<PlaneNode>(() => ({ pose, parent, parallax }));
    const ref = useRef<HTMLDivElement>(null);
    const { z, tiltX, tiltY, roll } = pose;

    useEffect(() => {
        node.el = ref.current ?? undefined;
        return addPlane(node);
    }, [node]);

    useEffect(() => {
        node.pose = { z, tiltX, tiltY, roll };
    }, [node, z, tiltX, tiltY, roll]);

    return (
        <ParentPlane.Provider value={node}>
            <Tag ref={ref} {...props}>
                {children}
            </Tag>
        </ParentPlane.Provider>
    );
}

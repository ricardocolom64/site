import { Link } from "@tanstack/react-router";
import { createContext, PropsWithChildren, useContext, useEffect, useState } from "react";

import Background from '@/components/common/Background';
import ThemeToggle from '@/components/common/ThemeToggle';
import TypeWriter from "@/components/home/TypeWriter";
import { Plane, Scene } from '@/lib/scene/react';
import { DEPTH } from '@/lib/scene/tokens';

interface WindowProps {
    hideHeader?: boolean;
}

const HideBackground = createContext<(hidden: boolean) => void>(() => { });

export function useHideBackground(hidden: boolean) {
    const setHidden = useContext(HideBackground);
    useEffect(() => {
        setHidden(hidden);
        return () => setHidden(false);
    }, [setHidden, hidden]);
}

export default function SiteLayout({ children, hideHeader = false }: PropsWithChildren<WindowProps>) {
    const [contentVisible, setContentVisible] = useState(false);
    const [backgroundHidden, setBackgroundHidden] = useState(false);

    const visibilityDelay = 50;

    useEffect(() => {
        const timeout = setTimeout(() => setContentVisible(true), visibilityDelay);
        return () => clearTimeout(timeout);
    }, []);

    return (
        <div className="relative flex flex-col items-center justify-start min-h-svh px-6 pt-20 pb-3 sm:pb-20">
            <div
                className={`fixed inset-0 bg-dark z-50 transition-opacity duration-500 ${contentVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
            />

            <ThemeToggle className="absolute top-4 right-4 z-20 sm:top-6 sm:right-6" />

            <HideBackground.Provider value={setBackgroundHidden}>
                <Scene>
                    <Background covered={backgroundHidden} />

                    <Plane as="main" pose={{ z: DEPTH.page }} className="flex flex-col gap-4 lg:gap-16 items-center sm:items-start z-10 flex-1">
                        {
                            !hideHeader && <Link
                                className="w-min h-min flex justify-center sm:justify-start -mt-10 text-xs lg:text-sm transition-all duration-400 ease-in-out z-10"
                                to="/"
                            >
                                <TypeWriter isStatic />
                            </Link>
                        }
                        {children}
                    </Plane>
                </Scene>
            </HideBackground.Provider>
        </div>
    );
}

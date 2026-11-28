'use client';

import { ReactNode, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ReactLenis, useLenis } from 'lenis/react';
import type Lenis from 'lenis';
import type { LenisOptions } from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
}

// Stable module-level options object so ReactLenis never tears down on re-render.
// Driven by gsap.ticker (autoRaf: false) so Lenis and ScrollTrigger share one frame clock.
const LENIS_OPTIONS: LenisOptions = {
  lerp: 0.085,
  smoothWheel: true,
  wheelMultiplier: 0.95,
  syncTouch: false,
  touchMultiplier: 1.15,
  allowNestedScroll: true,
  stopInertiaOnNavigate: true,
  respectReducedMotion: true,
  autoRaf: false,
};

interface SmoothScrollProps {
  children: ReactNode;
}

type WindowWithLenis = Window & {
  lenis?: Lenis;
  lenisVersion?: string;
};

function LenisGsapBridge() {
  const lenis = useLenis();
  const pathname = usePathname();

  // Single unified RAF loop: GSAP ticker drives Lenis, Lenis scroll updates ScrollTrigger.
  useEffect(() => {
    if (typeof window === 'undefined' || !lenis) return;

    const win = window as unknown as WindowWithLenis;
    win.lenis = lenis;
    win.lenisVersion = '1.3.27';

    const update = (time: number) => {
      lenis.raf(time * 1000);
    };

    const onScroll = () => {
      ScrollTrigger.update();
    };

    lenis.on('scroll', onScroll);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    // Keep ScrollTrigger geometry aligned when dynamic panels (FAQ, Credential Folders, fonts) change page height.
    let refreshTimer: number | undefined;
    let lastHeight = document.documentElement.scrollHeight;
    const scheduleRefresh = () => {
      const nextHeight = document.documentElement.scrollHeight;
      if (Math.abs(nextHeight - lastHeight) < 2) return;
      lastHeight = nextHeight;
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        ScrollTrigger.refresh();
      }, 180);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleRefresh) : null;
    resizeObserver?.observe(document.body);

    const rafId = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      resizeObserver?.disconnect();
      gsap.ticker.remove(update);
      lenis.off('scroll', onScroll);
    };
  }, [lenis]);

  // Recalibrate scroll limits & ScrollTrigger metrics cleanly across App Router navigations.
  useEffect(() => {
    if (!lenis) return;
    const rafId = requestAnimationFrame(() => {
      lenis.resize();
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(rafId);
  }, [pathname, lenis]);

  return null;
}

export default function SmoothScroll({ children }: SmoothScrollProps) {
  return (
    <ReactLenis root autoRaf={false} options={LENIS_OPTIONS}>
      <LenisGsapBridge />
      {children}
    </ReactLenis>
  );
}

export { useLenis };

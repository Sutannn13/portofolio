'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useLenis } from 'lenis/react';
import {
  fetchGitHubDashboardData,
  getLatest55ContributionTiers,
} from '@/content/github-activity';
import GitHubActivity3DTransition from './GitHubActivity3DTransition';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

type PullDirection = 'forward' | 'back';

interface PagePullTransitionContextValue {
  triggerPagePull: (targetHref: string, direction?: PullDirection, label?: string) => void;
  isPulling: boolean;
}

const PagePullTransitionContext = createContext<PagePullTransitionContextValue | null>(null);

export function usePagePullTransition() {
  const ctx = useContext(PagePullTransitionContext);
  if (!ctx) {
    throw new Error('usePagePullTransition must be used within PagePullTransitionProvider');
  }
  return ctx;
}

type TransitionWindow = Window & { __pptInFlight?: boolean; __pptArrived?: boolean };

const ROUTE_TIMEOUT_MS = 2200;
const SAFETY_3D_MS = 12000;
const SAFETY_3D_POST_COVER_MS = 7800;
const SAFETY_BACK_MS = 2800;

export function PagePullTransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const lenis = useLenis();
  const lenisRef = useRef(lenis);

  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  const [isPulling, setIsPulling] = useState(false);
  const [active3DRun, setActive3DRun] = useState<{
    id: number;
    targetHref: string;
    tiers: number[];
  } | null>(null);

  const backOverlayRef = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);
  const runIdRef = useRef(0);
  const targetPathRef = useRef<string | null>(null);
  const routeResolveRef = useRef<(() => void) | null>(null);
  const watchdogRef = useRef<number | undefined>(undefined);
  const unmountTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    pathnameRef.current = pathname;
    if (targetPathRef.current === pathname && routeResolveRef.current) {
      routeResolveRef.current();
      routeResolveRef.current = null;
    }
  }, [pathname]);

  // Prefetch both primary routes once mounted so client-side navigation is instant behind WebGL.
  useEffect(() => {
    router.prefetch('/activity');
    router.prefetch('/');
  }, [router]);

  useEffect(() => {
    return () => {
      if (watchdogRef.current) window.clearTimeout(watchdogRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  const finishTransition = useCallback(() => {
    if (watchdogRef.current) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = undefined;
    }
    busyRef.current = false;
    setIsPulling(false);
    const w = window as TransitionWindow;
    w.__pptArrived = true;
    w.__pptInFlight = false;
    lenisRef.current?.start();
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }, []);

  const navigateSilently = useCallback(
    (targetHref: string): Promise<void> => {
      const targetPath = targetHref.split(/[?#]/)[0] || '/';
      targetPathRef.current = targetPath;

      if (targetPath === window.location.pathname && pathnameRef.current === targetPath) {
        window.scrollTo(0, 0);
        lenisRef.current?.scrollTo(0, { immediate: true, force: true });
        return Promise.resolve();
      }

      return new Promise<void>((resolve) => {
        let settled = false;
        let timer = 0;
        const done = () => {
          if (settled) return;
          settled = true;
          if (timer) window.clearTimeout(timer);
          routeResolveRef.current = null;
          targetPathRef.current = null;
          window.scrollTo(0, 0);
          lenisRef.current?.scrollTo(0, { immediate: true, force: true });
          resolve();
        };

        routeResolveRef.current = done;
        timer = window.setTimeout(done, ROUTE_TIMEOUT_MS);
        router.push(targetHref, { scroll: false });

        const pollStart = performance.now();
        const checkCommitted = () => {
          if (settled) return;
          if (
            pathnameRef.current === targetPath ||
            window.location.pathname === targetPath ||
            performance.now() - pollStart > ROUTE_TIMEOUT_MS
          ) {
            done();
            return;
          }
          requestAnimationFrame(checkCommitted);
        };
        requestAnimationFrame(checkCommitted);
      });
    },
    [router]
  );

  // Handlers for the zero-jank 3D GitHub Activity transition.
  // Returns the route commit promise so the 3D scene begins moving ONLY after /activity is mounted behind the veil.
  const handle3DCovered = useCallback((): Promise<void> => {
    if (!active3DRun) return Promise.resolve();
    const coveredRunId = active3DRun.id;
    return navigateSilently(active3DRun.targetHref).then(() => {
      if (!busyRef.current || coveredRunId !== runIdRef.current) return;
      if (watchdogRef.current) window.clearTimeout(watchdogRef.current);
      watchdogRef.current = window.setTimeout(() => {
        if (!busyRef.current || coveredRunId !== runIdRef.current) return;
        setActive3DRun(null);
        finishTransition();
      }, SAFETY_3D_POST_COVER_MS);
    });
  }, [active3DRun, finishTransition, navigateSilently]);

  const handle3DHandoff = useCallback(() => {
    window.scrollTo(0, 0);
    lenisRef.current?.scrollTo(0, { immediate: true, force: true });
    // Defer ScrollTrigger.refresh() to finishTransition() so it never triggers a layout reflow mid-dissolve.
    window.dispatchEvent(new Event('ppt:arrive'));
  }, []);

  const handle3DComplete = useCallback(() => {
    finishTransition();
    // Defer WebGL unmount slightly so /activity's entrance stays locked at 60fps
    unmountTimerRef.current = window.setTimeout(() => {
      setActive3DRun(null);
    }, 180);
  }, [finishTransition]);

  const triggerPagePull = useCallback(
    (targetHref: string, direction: PullDirection = 'forward') => {
      if (busyRef.current) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        router.push(targetHref);
        return;
      }

      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = undefined;
      }

      busyRef.current = true;
      const runId = ++runIdRef.current;
      setIsPulling(true);
      lenisRef.current?.stop();
      router.prefetch(targetHref);

      const w = window as TransitionWindow;
      w.__pptInFlight = true;
      w.__pptArrived = false;

      // Forward transition into /activity -> Bespoke 2.8-second Three.js Studio Motion ("MY GITHUB ACTIVITY")
      if (direction === 'forward' && targetHref.startsWith('/activity')) {
        // Warm live telemetry in parallel with the 3D transition so /activity mounts hydrated without a double fetch
        void fetchGitHubDashboardData(false).catch(() => {});
        const tiers = getLatest55ContributionTiers();
        setActive3DRun({ id: runId, targetHref, tiers });
        watchdogRef.current = window.setTimeout(() => {
          if (!busyRef.current || runId !== runIdRef.current) return;
          setActive3DRun(null);
          finishTransition();
        }, SAFETY_3D_MS);
        return;
      }

      // Return transition to portfolio home -> Crisp, restrained ~0.78s obsidian depth dissolve (no AI-slop slices)
      const overlay = backOverlayRef.current;
      if (!overlay) {
        void navigateSilently(targetHref).then(() => {
          window.dispatchEvent(new Event('ppt:arrive'));
          finishTransition();
        });
        return;
      }

      watchdogRef.current = window.setTimeout(() => {
        if (!busyRef.current || runId !== runIdRef.current) return;
        gsap.killTweensOf(overlay);
        gsap.set(overlay, { autoAlpha: 0 });
        finishTransition();
      }, SAFETY_BACK_MS);

      gsap.set(overlay, { autoAlpha: 0, scale: 1.02 });
      gsap.to(overlay, {
        autoAlpha: 1,
        scale: 1,
        duration: 0.34,
        ease: 'power3.inOut',
        force3D: true,
        onComplete: async () => {
          await navigateSilently(targetHref);
          if (!busyRef.current || runId !== runIdRef.current) return;
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
          window.dispatchEvent(new Event('ppt:arrive'));
          ScrollTrigger.refresh();

          gsap.to(overlay, {
            autoAlpha: 0,
            scale: 1.03,
            duration: 0.44,
            ease: 'power3.out',
            force3D: true,
            onComplete: () => {
              gsap.set(overlay, { clearProps: 'transform' });
              finishTransition();
            },
          });
        },
      });
    },
    [router, finishTransition, navigateSilently]
  );

  const contextValue = useMemo(
    () => ({ triggerPagePull, isPulling }),
    [triggerPagePull, isPulling]
  );

  return (
    <PagePullTransitionContext.Provider value={contextValue}>
      <div className="relative min-h-screen w-full bg-[#070707]">{children}</div>

      {/* 2.8-Second Three.js 3D Studio Transition when entering /activity */}
      {active3DRun && (
        <GitHubActivity3DTransition
          key={active3DRun.id}
          contributionTiers={active3DRun.tiers}
          onCovered={handle3DCovered}
          onHandoff={handle3DHandoff}
          onComplete={handle3DComplete}
        />
      )}

      {/* Restrained obsidian depth veil for fast return navigation to Home */}
      <div
        ref={backOverlayRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[9998] bg-[#050505] will-change-[transform,opacity]"
        style={{
          visibility: 'hidden',
          opacity: 0,
          backgroundImage:
            'radial-gradient(56% 48% at 50% 50%, rgba(240, 100, 13, 0.14) 0%, rgba(5, 5, 5, 0) 75%)',
        }}
      />
    </PagePullTransitionContext.Provider>
  );
}

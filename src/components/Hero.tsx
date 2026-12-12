'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import TechText from './TechText';
import { useLenis } from 'lenis/react';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

const PORTFOLIO_COL_1 = [
  '/ai-pure-icons/docker.png',
  '/ai-pure-icons/openai.png',
  '/ai-pure-icons/cloudflare.png',
  '/ai-pure-icons/gemini.png',
  '/ai-pure-icons/laragon.png',
  '/ai-pure-icons/deepseek.png',
  '/ai-pure-icons/supabase.png',
  '/ai-pure-icons/netlify.png',
];

const PORTFOLIO_COL_CENTER = [
  '/ai-pure-icons/laragon.png',
  '/ai-pure-icons/react.png',
  '/ai-pure-icons/docker.png',
  '/ai-pure-icons/9router.png',
  '/ai-pure-icons/netlify.png',
  '/ai-pure-icons/zedai.png',
  '/ai-pure-icons/cloudflare.png',
  '/ai-pure-icons/tailwindcss.png',
];

const PORTFOLIO_COL_2 = [
  '/ai-pure-icons/cloudflare.png',
  '/ai-pure-icons/copilot.png',
  '/ai-pure-icons/netlify.png',
  '/ai-pure-icons/anthropic.png',
  '/ai-pure-icons/docker.png',
  '/ai-pure-icons/zhipu.png',
  '/ai-pure-icons/laragon.png',
  '/ai-pure-icons/github.png',
];

const PORTFOLIO_MOBILE = [
  '/ai-pure-icons/docker.png',
  '/ai-pure-icons/netlify.png',
  '/ai-pure-icons/cloudflare.png',
  '/ai-pure-icons/laragon.png',
  '/ai-pure-icons/openai.png',
  '/ai-pure-icons/anthropic.png',
  '/ai-pure-icons/gemini.png',
  '/ai-pure-icons/copilot.png',
  '/ai-pure-icons/deepseek.png',
  '/ai-pure-icons/react.png',
  '/ai-pure-icons/supabase.png',
  '/ai-pure-icons/9router.png',
  '/ai-pure-icons/tailwindcss.png',
  '/ai-pure-icons/github.png',
  '/ai-pure-icons/zedai.png',
  '/ai-pure-icons/zhipu.png',
];

const MARQUEE_COLUMNS = [
  { key: 'left', className: 'marquee-1', desktopIcons: PORTFOLIO_COL_1 },
  { key: 'center', className: 'marquee-3', desktopIcons: PORTFOLIO_COL_CENTER },
  { key: 'right', className: 'marquee-2', desktopIcons: PORTFOLIO_COL_2 },
] as const;

let hasHeroIntroPlayedOnce = false;

export default function Hero() {
  const heroRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgParallaxRef = useRef<HTMLDivElement | null>(null);
  const textParallaxRef = useRef<HTMLDivElement | null>(null);
  const line1Ref = useRef<HTMLDivElement | null>(null);
  const line2Ref = useRef<HTMLDivElement | null>(null);
  const subCopyRef = useRef<HTMLDivElement | null>(null);
  const revealImgRef = useRef<HTMLDivElement | null>(null);
  const marqueeRef = useRef<HTMLDivElement | null>(null);
  const marqueeInnerRef = useRef<HTMLDivElement | null>(null);
  const introRunRef = useRef(false);

  const [isMobile, setIsMobile] = useState(false);
  const [skipIntroAnim, setSkipIntroAnim] = useState(() => hasHeroIntroPlayedOnce);
  const [startH1, setStartH1] = useState(() => hasHeroIntroPlayedOnce);
  const [startH2, setStartH2] = useState(() => hasHeroIntroPlayedOnce);

  const lenis = useLenis();
  const lenisRef = useRef(lenis);

  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1025px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (hasHeroIntroPlayedOnce || introRunRef.current) {
      lenis?.start();
    }
  }, [lenis]);

  // Choreographed Intro Timeline (synchronized with Preloader Act 4 Z-axis portal fly-through)
  useEffect(() => {
    let tl: gsap.core.Timeline | null = null;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getSubCopyItems = () =>
      subCopyRef.current ? Array.from(subCopyRef.current.children) : [];

    const restoreInstantHero = () => {
      introRunRef.current = true;
      hasHeroIntroPlayedOnce = true;
      setSkipIntroAnim(true);
      if (containerRef.current) gsap.set(containerRef.current, { scale: 1 });
      if (stageRef.current) gsap.set(stageRef.current, { scale: 1, y: 0, clearProps: 'willChange' });
      if (line1Ref.current) gsap.set(line1Ref.current, { opacity: 1, y: 0, clearProps: 'willChange' });
      if (line2Ref.current) gsap.set(line2Ref.current, { opacity: 1, y: 0, clearProps: 'willChange' });
      if (subCopyRef.current) gsap.set(subCopyRef.current, { opacity: 1, y: 0, clearProps: 'willChange' });
      const items = getSubCopyItems();
      if (items.length) gsap.set(items, { opacity: 1, y: 0 });
      if (revealImgRef.current) {
        gsap.set(revealImgRef.current, { opacity: 1, scale: 1, y: 0, clearProps: 'willChange' });
      }
      setStartH1(true);
      setStartH2(true);
      const headerEl = document.getElementById('header');
      if (headerEl) {
        gsap.set(headerEl, { y: 0, yPercent: 0, opacity: 1 });
      }
      lenisRef.current?.start();
      requestAnimationFrame(() => ScrollTrigger.refresh());
    };

    if (hasHeroIntroPlayedOnce) {
      restoreInstantHero();
      const onArrive = () => {
        restoreInstantHero();
      };
      window.addEventListener('ppt:arrive', onArrive);
      return () => {
        window.removeEventListener('ppt:arrive', onArrive);
      };
    }

    // Stage initial hidden state on GPU-only properties aligned to forward Z-axis arrival (scale < 1 -> 1).
    if (stageRef.current && !prefersReducedMotion) {
      gsap.set(stageRef.current, {
        scale: 0.94,
        y: 12,
        force3D: true,
        willChange: 'transform',
      });
    }
    if (line1Ref.current) {
      gsap.set(line1Ref.current, { opacity: 0, y: prefersReducedMotion ? 0 : 18, force3D: true });
    }
    if (line2Ref.current) {
      gsap.set(line2Ref.current, { opacity: 0, y: prefersReducedMotion ? 0 : 14, force3D: true });
    }
    if (subCopyRef.current) {
      gsap.set(subCopyRef.current, { opacity: 1 });
      const items = getSubCopyItems();
      if (items.length) {
        gsap.set(items, { opacity: 0, y: prefersReducedMotion ? 0 : 12, force3D: true });
      }
    }
    if (revealImgRef.current) {
      gsap.set(revealImgRef.current, {
        opacity: 0,
        scale: prefersReducedMotion ? 1 : 0.93,
        y: prefersReducedMotion ? 0 : 24,
        force3D: true,
        willChange: 'transform,opacity',
      });
    }
    // Keep header staged hidden up front so it never flashes at opacity 1 before animating in.
    const initialHeaderEl = document.getElementById('header');
    if (initialHeaderEl) {
      gsap.set(initialHeaderEl, {
        y: prefersReducedMotion ? 0 : -10,
        yPercent: 0,
        opacity: 0,
      });
    }

    type HandoffMode = 'portal' | 'quick' | 'reduced';

    const startHeroIntro = (mode: HandoffMode = 'portal') => {
      if (introRunRef.current) return;
      introRunRef.current = true;
      hasHeroIntroPlayedOnce = true;

      if (prefersReducedMotion || mode === 'reduced') {
        setSkipIntroAnim(true);
        setStartH1(true);
        setStartH2(true);
        if (stageRef.current) gsap.set(stageRef.current, { scale: 1, y: 0, clearProps: 'willChange,transform' });
        if (revealImgRef.current) gsap.set(revealImgRef.current, { scale: 1, y: 0 });
        if (line1Ref.current) gsap.set(line1Ref.current, { y: 0 });
        if (line2Ref.current) gsap.set(line2Ref.current, { y: 0 });
        const items = getSubCopyItems();
        if (items.length) gsap.set(items, { y: 0 });
        const headerEl = document.getElementById('header');
        if (headerEl) gsap.set(headerEl, { y: 0, yPercent: 0 });

        tl = gsap.timeline({
          onComplete: () => {
            lenisRef.current?.start();
            ScrollTrigger.refresh();
          },
        });
        const targets = [
          revealImgRef.current,
          line1Ref.current,
          line2Ref.current,
          ...items,
          headerEl,
        ].filter(Boolean);
        tl.to(targets, { opacity: 1, duration: 0.26, ease: 'power2.out' }, 0);
        return;
      }

      const isQuick = mode === 'quick';
      const subItems = getSubCopyItems();

      // When arriving via quick reload or Skip, tighten initial travel slightly so ~0.95s feels crisp.
      if (isQuick && stageRef.current) {
        gsap.set(stageRef.current, { scale: 0.96, y: 8, force3D: true });
      }
      if (isQuick && revealImgRef.current) {
        gsap.set(revealImgRef.current, { scale: 0.96, y: 16, force3D: true });
      }

      tl = gsap.timeline({
        onComplete: () => {
          if (stageRef.current) {
            gsap.set(stageRef.current, { clearProps: 'willChange,transform' });
          }
          if (revealImgRef.current) {
            gsap.set(revealImgRef.current, { clearProps: 'willChange' });
          }
          if (line1Ref.current) {
            gsap.set(line1Ref.current, { clearProps: 'willChange' });
          }
          if (line2Ref.current) {
            gsap.set(line2Ref.current, { clearProps: 'willChange' });
          }
          if (subCopyRef.current) {
            gsap.set(subCopyRef.current, { clearProps: 'willChange' });
          }
          requestAnimationFrame(() => ScrollTrigger.refresh());
        },
      });

      // 1. Forward Z-axis stage arrival (0.94 -> 1.0) continuing Preloader camera momentum seamlessly.
      if (stageRef.current) {
        tl.to(
          stageRef.current,
          {
            scale: 1,
            y: 0,
            duration: isQuick ? 0.68 : 0.88,
            ease: 'expo.out',
            force3D: true,
          },
          0
        );
      }

      // 2. Hero portrait rides forward right through the opening portal before TechText wakes up.
      if (revealImgRef.current) {
        tl.to(
          revealImgRef.current,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: isQuick ? 0.76 : 0.94,
            ease: 'expo.out',
            force3D: true,
          },
          0.04
        );
      }

      // On portal handoff, wait until WebGL stops rendering (t = 0.42s) before starting 2D Canvas TechText
      // so WebGL PBR and TechText particles never compete for GPU frames.
      const typeBase = isQuick ? 0.12 : 0.42;

      // 3. Primary headline ("SUTAN ARLIE") enters cleanly after WebGL has fully stopped.
      tl.call(() => setStartH1(true), undefined, typeBase);
      if (line1Ref.current) {
        tl.to(
          line1Ref.current,
          {
            opacity: 1,
            y: 0,
            duration: isQuick ? 0.64 : 0.72,
            ease: 'expo.out',
            force3D: true,
          },
          typeBase
        );
      }

      // 4. Secondary headline ("FULL-STACK & AI") assembles using pre-warmed cells.
      const h2At = typeBase + 0.12;
      tl.call(() => setStartH2(true), undefined, h2At);
      if (line2Ref.current) {
        tl.to(
          line2Ref.current,
          {
            opacity: 1,
            y: 0,
            duration: isQuick ? 0.64 : 0.72,
            ease: 'expo.out',
            force3D: true,
          },
          h2At
        );
      }

      // 5. Right editorial sub-copy settles in with restrained stagger.
      const subAt = typeBase + 0.18;
      if (subItems.length) {
        tl.to(
          subItems,
          {
            opacity: 1,
            y: 0,
            duration: isQuick ? 0.58 : 0.68,
            stagger: 0.07,
            ease: 'expo.out',
            force3D: true,
          },
          subAt
        );
      }

      // 6. Top navigation bar glides smoothly into place (already staged at opacity 0 -> zero flash).
      const headerAt = typeBase + 0.24;
      const headerEl = document.getElementById('header');
      if (headerEl) {
        tl.to(
          headerEl,
          {
            y: 0,
            yPercent: 0,
            opacity: 1,
            duration: isQuick ? 0.58 : 0.68,
            ease: 'expo.out',
            overwrite: 'auto',
            force3D: true,
          },
          headerAt
        );
      }

      // 7. Guarantee Lenis smooth scroll is unlocked immediately once portal handoff completes.
      tl.call(() => lenisRef.current?.start(), undefined, isQuick ? 0.05 : 0.44);
    };

    const onHandoff = (e: Event) => {
      const mode = (e as CustomEvent<{ mode?: HandoffMode }>).detail?.mode ?? 'portal';
      startHeroIntro(mode);
    };
    const onComplete = (e: Event) => {
      const mode = (e as CustomEvent<{ mode?: HandoffMode }>).detail?.mode ?? 'quick';
      startHeroIntro(mode);
    };
    const onArrive = () => startHeroIntro('quick');

    let fallbackTimer = window.setTimeout(() => {
      if (!introRunRef.current) {
        startHeroIntro('quick');
      }
    }, 12000);

    const onPreloaderReady = () => {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        if (!introRunRef.current) {
          startHeroIntro('quick');
        }
      }, 12000);
    };

    window.addEventListener('preloader:ready', onPreloaderReady);
    window.addEventListener('preloader:handoff', onHandoff);
    window.addEventListener('preloader:complete', onComplete);
    window.addEventListener('ppt:arrive', onArrive);

    return () => {
      window.removeEventListener('preloader:ready', onPreloaderReady);
      window.removeEventListener('preloader:handoff', onHandoff);
      window.removeEventListener('preloader:complete', onComplete);
      window.removeEventListener('ppt:arrive', onArrive);
      window.clearTimeout(fallbackTimer);
      tl?.kill();
    };
  }, []);

  // Scroll Scrub Scale & Blur (keeps marquee active through the full #hero lifetime until #portfolio covers it)
  useEffect(() => {
    if (!containerRef.current || !heroRef.current) return;

    const marqueeEl = marqueeRef.current;
    const marqueeInnerEl = marqueeInnerRef.current;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let marqueeActive = false;

    const setMarqueeActive = (active: boolean) => {
      if (!marqueeEl || active === marqueeActive) return;
      marqueeActive = active;
      marqueeEl.dataset.paused = active ? 'false' : 'true';
      marqueeEl.style.visibility = active ? 'visible' : 'hidden';
    };

    if (marqueeEl) {
      marqueeEl.dataset.paused = 'true';
      marqueeEl.style.visibility = 'hidden';
    }

    const visibilityTrigger = ScrollTrigger.create({
      trigger: heroRef.current,
      start: 'top+=2 top',
      end: 'bottom top',
      invalidateOnRefresh: true,
      onEnter: () => setMarqueeActive(true),
      onLeave: () => setMarqueeActive(false),
      onEnterBack: () => setMarqueeActive(true),
      onLeaveBack: () => setMarqueeActive(false),
      onRefresh: (self) => setMarqueeActive(self.isActive),
    });
    setMarqueeActive(visibilityTrigger.isActive);

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: heroRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        invalidateOnRefresh: true,
      },
    });

    tl.to(
      containerRef.current,
      {
        scale: 0.5,
        ease: 'power2.inOut',
        duration: 1,
        force3D: true,
      },
      0
    );

    if (marqueeInnerEl) {
      if (prefersReduced) {
        gsap.set(marqueeInnerEl, { filter: 'none', opacity: 1, scale: 1 });
      } else {
        gsap.set(marqueeInnerEl, {
          filter: 'blur(8px)',
          opacity: 0.25,
          scale: 0.97,
          force3D: true,
        });
        tl.to(
          marqueeInnerEl,
          {
            filter: 'blur(0px)',
            opacity: 1,
            scale: 1,
            ease: 'power2.out',
            duration: 0.32,
            force3D: true,
          },
          0.06
        );
      }
    }

    return () => {
      visibilityTrigger.kill();
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, []);

  // Mouse Parallax (Desktop > 1024px) — runs on-demand only while Hero is in view & cursor is moving
  useEffect(() => {
    let animId = 0;
    if (
      typeof window === 'undefined' ||
      window.innerWidth <= 1024 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const state = {
      targetImgX: 0,
      currentImgX: 0,
      targetTextX: 0,
      currentTextX: 0,
      targetImgY: 0,
      currentImgY: 0,
      targetTextY: 0,
      currentTextY: 0,
    };

    const tick = () => {
      animId = 0;
      if (window.scrollY > window.innerHeight * 2.6) {
        return;
      }

      const dImgX = state.targetImgX - state.currentImgX;
      const dImgY = state.targetImgY - state.currentImgY;
      const dTextX = state.targetTextX - state.currentTextX;
      const dTextY = state.targetTextY - state.currentTextY;

      state.currentImgX += dImgX * 0.08;
      state.currentImgY += dImgY * 0.08;
      state.currentTextX += dTextX * 0.08;
      state.currentTextY += dTextY * 0.08;

      if (imgParallaxRef.current) {
        gsap.set(imgParallaxRef.current, {
          x: state.currentImgX,
          y: state.currentImgY,
          force3D: true,
        });
      }
      if (textParallaxRef.current) {
        gsap.set(textParallaxRef.current, {
          x: state.currentTextX,
          y: state.currentTextY,
          force3D: true,
        });
      }

      if (
        Math.abs(dImgX) > 0.05 ||
        Math.abs(dImgY) > 0.05 ||
        Math.abs(dTextX) > 0.05 ||
        Math.abs(dTextY) > 0.05
      ) {
        animId = requestAnimationFrame(tick);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (window.scrollY > window.innerHeight * 2.6) return;
      const normX = (e.clientX / window.innerWidth) * 2 - 1;
      const normY = (e.clientY / window.innerHeight) * 2 - 1;
      state.targetImgX = -(30 * normX);
      state.targetTextX = -(12 * normX);
      state.targetImgY = -(30 * normY);
      state.targetTextY = -(12 * normY);
      if (!animId) {
        animId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      if (animId) cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <section ref={heroRef} className="relative w-full h-[300vh]" id="hero">
      <div
        ref={containerRef}
        className="w-full h-dvh sticky top-0 hero-container z-2 overflow-hidden"
        style={{
          backgroundColor: '#180d08',
          backgroundImage: `
            radial-gradient(65% 55% at 92% 6%, #F0640D 0%, rgba(240,100,13,0) 65%),
            radial-gradient(60% 55% at 4% 82%, #EC690F 0%, rgba(236,105,15,0) 65%),
            radial-gradient(75% 80% at 48% 42%, #B01205 0%, rgba(176,18,5,0) 70%),
            linear-gradient(180deg, #D8470A 0%, #C0300A 28%, #B01205 46%, #7A1C08 68%, #2A1108 88%, #180D08 100%)
          `,
        }}
      >
        {/* Inner Depth Stage — owns forward Z-axis portal arrival without colliding with ScrollTrigger scale */}
        <div
          ref={stageRef}
          className="relative z-[2] w-full h-full flex justify-between items-center px-[4vw] max-[1025px]:px-[5vw] max-[1025px]:items-start max-[1025px]:pt-[clamp(80px,18dvh,220px)] [@media(max-height:500px)]:items-center [@media(max-height:500px)]:pt-14"
        >
          <div
            ref={textParallaxRef}
            className="w-full h-fit flex justify-between relative z-10 pointer-events-none max-[1025px]:flex-col max-[1025px]:gap-8 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-4"
          >
            <div className="w-[42vw] max-w-[520px] max-[1025px]:w-[56%] max-md:w-full [@media(max-height:500px)]:w-[44%] flex flex-col gap-1 pointer-events-auto select-none">
              <div
                ref={line1Ref}
                className="w-full h-[110px] sm:h-[130px] md:h-[150px] lg:h-[170px] [@media(max-height:500px)]:h-[76px] opacity-0 will-change-[transform,opacity]"
              >
                <TechText
                  text="SUTAN ARLIE"
                  fontWeight={700}
                  fontSize={135}
                  align="left"
                  color="#ffffff"
                  accentColor="#F0640D"
                  reveal="letter"
                  dashLength={4}
                  dashGap={2}
                  specks={16}
                  intro={skipIntroAnim ? 'none' : startH1 ? 'type' : 'none'}
                  introDuration={0.88}
                  introDelay={0.01}
                  paused={!skipIntroAnim && !startH1}
                  clickKick
                  draggable
                  sweep
                  labels
                />
              </div>
              <div
                ref={line2Ref}
                className="w-full h-[55px] sm:h-[65px] md:h-[80px] lg:h-[95px] [@media(max-height:500px)]:h-[44px] opacity-0 will-change-[transform,opacity]"
              >
                <TechText
                  text="FULL-STACK & AI"
                  fontWeight={600}
                  fontSize={75}
                  align="left"
                  color="#ffffff"
                  accentColor="#F0640D"
                  reveal="letter"
                  dashLength={4}
                  dashGap={2}
                  specks={12}
                  intro={skipIntroAnim ? 'none' : startH2 ? 'assemble' : 'none'}
                  introDuration={0.94}
                  introDelay={0.01}
                  paused={!skipIntroAnim && !startH2}
                  prewarmAssemble={!skipIntroAnim}
                  clickKick
                  draggable
                  sweep
                  labels
                />
              </div>
            </div>
            <div
              ref={subCopyRef}
              className="w-[12%] min-w-[140px] flex flex-col justify-between text-end text-[1.25vw] leading-[1.15] py-[2vw] max-[1025px]:w-[50%] max-[1025px]:text-[3.5vw] max-[1025px]:text-start max-[1025px]:flex-col-reverse max-md:text-[4.5vw] max-md:gap-[7vw] max-[1025px]:gap-20 max-md:py-0 [@media(max-height:500px)]:w-auto [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:text-sm [@media(max-height:500px)]:text-end will-change-[transform,opacity]"
            >
              <p className="text-white">
                Scalable Web &
                <br />
                AI Systems
              </p>
              <p className="text-white">
                Full-Stack &
                <br />
                <span className="whitespace-nowrap">Software Engineer</span>
              </p>
            </div>
          </div>

          <div
            ref={revealImgRef}
            className="absolute bottom-[-64%] left-1/2 translate-x-[-49.5%] size-[180%] z-0 max-[1025px]:w-full max-[1025px]:translate-x-[-30%] max-md:w-[160%] max-md:top-auto max-md:bottom-[-30%] max-md:h-auto max-md:translate-x-[-40%] [@media(max-height:500px)]:w-[44vw] [@media(max-height:500px)]:max-w-[270px] [@media(max-height:500px)]:h-auto [@media(max-height:500px)]:bottom-[-16%] [@media(max-height:500px)]:left-[54%] [@media(max-height:500px)]:-translate-x-1/2 hero-av-img opacity-0"
          >
            <div ref={imgParallaxRef} className="w-full h-full">
              <Image
                src="/hero-bg-full-img.webp"
                alt="Johann Portrait"
                width={1142}
                height={1378}
                priority
                loading="eager"
                className="w-full h-full object-contain select-none pointer-events-none"
                draggable={false}
              />
            </div>
          </div>
        </div>
      </div>

      <div
        ref={marqueeRef}
        data-paused="true"
        className="absolute inset-0 w-full h-full bg-[#070707]"
      >
        <div className="w-full h-dvh sticky top-0 px-[4vw] overflow-hidden">
          <div ref={marqueeInnerRef} className="w-full h-full flex justify-between">
            {MARQUEE_COLUMNS.map((col) => {
              const icons = isMobile ? PORTFOLIO_MOBILE : col.desktopIcons;
              return (
                <div
                  key={col.key}
                  className={`w-[18vw] max-[1025px]:w-[24vw] max-md:w-[28vw] h-fit flex flex-col ${col.className}`}
                >
                  {[0, 1].map((copyIdx) => (
                    <div
                      key={copyIdx}
                      aria-hidden={copyIdx === 1 || undefined}
                      className="flex flex-col gap-[3vw] pb-[3vw]"
                    >
                      {icons.map((src, i) => (
                        <div
                          key={`${copyIdx}-${i}`}
                          className="w-full h-[18vw] max-[1025px]:h-[28vw] max-md:h-[36vw] flex items-center justify-center select-none pointer-events-none"
                        >
                          <div className="relative w-[11vw] h-[11vw] max-w-[140px] max-h-[140px] min-w-[64px] min-h-[64px] flex items-center justify-center">
                            <Image
                              src={src}
                              alt="ai-icon"
                              width={256}
                              height={256}
                              unoptimized
                              loading="eager"
                              className="w-full h-full object-contain filter drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

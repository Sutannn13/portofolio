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

let hasHeroIntroPlayedOnce = false;

export default function Hero() {
  const heroRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const introScrimRef = useRef<HTMLDivElement | null>(null);
  const imgParallaxRef = useRef<HTMLDivElement | null>(null);
  const textParallaxRef = useRef<HTMLDivElement | null>(null);
  const line1Ref = useRef<HTMLDivElement | null>(null);
  const line2Ref = useRef<HTMLDivElement | null>(null);
  const subCopyRef = useRef<HTMLDivElement | null>(null);
  const revealImgRef = useRef<HTMLDivElement | null>(null);
  const marqueeRef = useRef<HTMLDivElement | null>(null);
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
    if (!hasHeroIntroPlayedOnce) {
      lenis?.stop();
    } else {
      lenis?.start();
    }
  }, [lenis]);

  // Choreographed Intro Timeline (synchronized directly with Preloader Act 4 optical dissolve)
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
      if (introScrimRef.current) {
        gsap.set(introScrimRef.current, { opacity: 0, display: 'none' });
      }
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

    // Stage initial hidden state cleanly on GPU-only properties (zero layout/mask thrash)
    if (stageRef.current && !prefersReducedMotion) {
      gsap.set(stageRef.current, {
        scale: 1.038,
        y: 18,
        force3D: true,
        willChange: 'transform',
      });
    }
    if (introScrimRef.current) {
      gsap.set(introScrimRef.current, {
        opacity: prefersReducedMotion ? 0 : 0.72,
        display: prefersReducedMotion ? 'none' : 'block',
      });
    }
    if (line1Ref.current) {
      gsap.set(line1Ref.current, { opacity: 0, y: prefersReducedMotion ? 0 : 22, force3D: true });
    }
    if (line2Ref.current) {
      gsap.set(line2Ref.current, { opacity: 0, y: prefersReducedMotion ? 0 : 18, force3D: true });
    }
    if (subCopyRef.current) {
      gsap.set(subCopyRef.current, { opacity: 1 });
      const items = getSubCopyItems();
      if (items.length) {
        gsap.set(items, { opacity: 0, y: prefersReducedMotion ? 0 : 14, force3D: true });
      }
    }
    if (revealImgRef.current) {
      gsap.set(revealImgRef.current, {
        opacity: 0,
        scale: prefersReducedMotion ? 1 : 1.045,
        y: prefersReducedMotion ? 0 : 38,
        force3D: true,
        willChange: 'transform,opacity',
      });
    }

    const startHeroIntro = () => {
      if (introRunRef.current) return;
      introRunRef.current = true;
      hasHeroIntroPlayedOnce = true;

      if (prefersReducedMotion) {
        setSkipIntroAnim(true);
        setStartH1(true);
        setStartH2(true);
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
          ...getSubCopyItems(),
          document.getElementById('header'),
        ].filter(Boolean);
        tl.to(targets, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 0);
        return;
      }

      const subItems = getSubCopyItems();

      tl = gsap.timeline({
        onComplete: () => {
          if (stageRef.current) {
            gsap.set(stageRef.current, { clearProps: 'willChange,transform' });
          }
          if (introScrimRef.current) {
            gsap.set(introScrimRef.current, { display: 'none' });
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

      // 1. Atmospheric obsidian scrim exhales into warm ember radiance in lockstep with 3D canvas dissolve
      if (introScrimRef.current) {
        tl.to(
          introScrimRef.current,
          {
            opacity: 0,
            duration: 0.96,
            ease: 'power2.out',
          },
          0
        );
      }

      // 2. Continuous Z-axis telephoto & upward settle — matches outgoing 3D camera drift vector
      if (stageRef.current) {
        tl.to(
          stageRef.current,
          {
            scale: 1,
            y: 0,
            duration: 1.38,
            ease: 'expo.out',
            force3D: true,
          },
          0
        );
      }

      // 3. Portrait emerges on pure GPU transform+opacity (zero per-frame mask re-rasterization)
      if (revealImgRef.current) {
        tl.to(
          revealImgRef.current,
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 1.45,
            ease: 'expo.out',
            force3D: true,
          },
          0.16
        );
      }

      // 4. Primary headline ("SUTAN ARLIE") glides in & types right as the 3D scene clears
      tl.call(() => setStartH1(true), undefined, 0.26);
      if (line1Ref.current) {
        tl.to(
          line1Ref.current,
          {
            opacity: 1,
            y: 0,
            duration: 1.1,
            ease: 'expo.out',
            force3D: true,
          },
          0.26
        );
      }

      // 5. Secondary headline ("FULL-STACK & AI") assembles seamlessly using pre-warmed particle cells
      tl.call(() => setStartH2(true), undefined, 0.38);
      if (line2Ref.current) {
        tl.to(
          line2Ref.current,
          {
            opacity: 1,
            y: 0,
            duration: 1.1,
            ease: 'expo.out',
            force3D: true,
          },
          0.38
        );
      }

      // 6. Top navigation bar glides softly into frame with restrained vertical travel
      tl.call(
        () => {
          const headerEl = document.getElementById('header');
          if (!headerEl) return;
          gsap.fromTo(
            headerEl,
            { y: -12, yPercent: 0, opacity: 0 },
            {
              y: 0,
              yPercent: 0,
              opacity: 1,
              duration: 1.0,
              ease: 'expo.out',
              overwrite: 'auto',
              force3D: true,
            }
          );
        },
        undefined,
        0.42
      );

      // 7. Right editorial sub-copy settles in with crisp rhythmic stagger
      if (subItems.length) {
        tl.to(
          subItems,
          {
            opacity: 1,
            y: 0,
            duration: 0.95,
            stagger: 0.09,
            ease: 'expo.out',
            force3D: true,
          },
          0.48
        );
      }

      // 8. Unlock Lenis smooth scroll cleanly once the optical handoff is complete
      tl.call(() => lenisRef.current?.start(), undefined, 0.76);
    };

    window.addEventListener('preloader:handoff', startHeroIntro);
    window.addEventListener('preloader:complete', startHeroIntro);
    window.addEventListener('ppt:arrive', startHeroIntro);

    const fallbackTimer = setTimeout(() => {
      if (!introRunRef.current) {
        startHeroIntro();
      }
    }, 9500);

    return () => {
      window.removeEventListener('preloader:handoff', startHeroIntro);
      window.removeEventListener('preloader:complete', startHeroIntro);
      window.removeEventListener('ppt:arrive', startHeroIntro);
      clearTimeout(fallbackTimer);
      tl?.kill();
    };
  }, []);

  // Scroll Scrub Scale & Blur (keeps offscreen marquee paused & hidden at scrollY=0 for 60fps intro)
  useEffect(() => {
    if (!containerRef.current || !heroRef.current) return;

    const marqueeEl = marqueeRef.current;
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

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: heroRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.35,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          setMarqueeActive(self.progress > 0.002 && self.progress < 0.998);
        },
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

    if (marqueeEl) {
      gsap.set(marqueeEl, {
        filter: 'blur(10px)',
        opacity: 0.35,
        scale: 0.97,
        force3D: true,
      });
      tl.to(
        marqueeEl,
        {
          filter: 'blur(0px)',
          opacity: 1,
          scale: 1,
          ease: 'power2.out',
          duration: 0.22,
          force3D: true,
        },
        0.28
      );
    }

    return () => {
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
        className="w-full h-screen sticky top-0 hero-container z-2 overflow-hidden"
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
        {/* Obsidian-to-Ember Atmospheric Scrim — dissolves smoothly in lockstep with Preloader Act 4 */}
        <div
          ref={introScrimRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-[#050505] opacity-0"
        />

        {/* Inner Depth Stage — owns intro telephoto settle without colliding with ScrollTrigger scale */}
        <div
          ref={stageRef}
          className="relative z-[2] w-full h-full flex justify-between items-center px-[4vw] max-[1025px]:px-[5vw] max-[1025px]:items-start max-[1025px]:pt-[30vw]"
        >
          <div
            ref={textParallaxRef}
            className="w-full h-fit flex justify-between relative z-10 pointer-events-none max-[1025px]:flex-col max-[1025px]:gap-8"
          >
            <div className="w-[42vw] max-w-[520px] max-[1025px]:w-[65%] max-md:w-full flex flex-col gap-1 pointer-events-auto select-none">
              <div
                ref={line1Ref}
                className="w-full h-[110px] sm:h-[130px] md:h-[150px] lg:h-[170px] opacity-0 will-change-[transform,opacity]"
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
                  introDuration={1.25}
                  introDelay={0.02}
                  paused={!skipIntroAnim && !startH1}
                  clickKick
                  draggable
                  sweep
                  labels
                />
              </div>
              <div
                ref={line2Ref}
                className="w-full h-[55px] sm:h-[65px] md:h-[80px] lg:h-[95px] opacity-0 will-change-[transform,opacity]"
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
                  introDuration={1.35}
                  introDelay={0.02}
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
              className="w-[12%] min-w-[140px] flex flex-col justify-between text-end text-[1.25vw] leading-[1.15] py-[2vw] max-[1025px]:w-[50%] max-[1025px]:text-[3.5vw] max-[1025px]:text-start max-[1025px]:flex-col-reverse max-md:text-[4.5vw] max-md:gap-[7vw] max-[1025px]:gap-20 max-md:py-0 will-change-[transform,opacity]"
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
            className="absolute bottom-[-64%] left-1/2 translate-x-[-49.5%] size-[180%] z-0 max-[1025px]:w-full max-[1025px]:translate-x-[-40%] max-md:w-[160%] max-md:top-auto max-md:bottom-[-30%] max-md:h-auto max-md:translate-x-[-40%] hero-av-img opacity-0"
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
        <div className="w-full h-screen sticky top-0 px-[4vw] flex justify-between overflow-hidden">
          {/* Kolom Kiri */}
          <div className="w-[18vw] max-[1025px]:w-[24vw] max-md:w-[28vw] h-fit flex flex-col gap-[3vw] marquee-1">
            {(isMobile ? PORTFOLIO_MOBILE : PORTFOLIO_COL_1).map((src, i) => (
              <div
                key={i}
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

          {/* Kolom Tengah (Sejajar di Belakang Hero Card) */}
          <div
            className="w-[18vw] max-[1025px]:w-[24vw] max-md:w-[28vw] h-fit flex flex-col gap-[3vw] marquee-3"
            style={{ willChange: 'transform', animation: '20s linear infinite marquee-scroll-y' }}
          >
            {(isMobile ? PORTFOLIO_MOBILE : PORTFOLIO_COL_CENTER).map((src, i) => (
              <div
                key={i}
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

          {/* Kolom Kanan */}
          <div className="w-[18vw] max-[1025px]:w-[24vw] max-md:w-[28vw] h-fit flex flex-col gap-[3vw] marquee-2">
            {(isMobile ? PORTFOLIO_MOBILE : PORTFOLIO_COL_2).map((src, i) => (
              <div
                key={i}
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
        </div>
      </div>
    </section>
  );
}

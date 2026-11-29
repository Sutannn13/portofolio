'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Copy from './Copy';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

export const PORTFOLIO_DWELL_START = 0.16;
export const PORTFOLIO_DWELL_END = 0.16;

export function getPortfolioSlideProgress(index: number, count: number): number {
  const segments = Math.max(1, count - 1);
  const clamped = Math.min(segments, Math.max(0, index));
  const totalDuration = PORTFOLIO_DWELL_START + segments + PORTFOLIO_DWELL_END;
  return (PORTFOLIO_DWELL_START + clamped) / totalDuration;
}

const PROJECTS = [
  {
    name: 'HMTI UBSI Margonda',
    tags: ['Organization Portal', 'Laravel Reverb'],
    imgSrc: '/projects/project-hmti-ubsi.png',
    link: 'https://hmtiubsimargo.amx.qzz.io/',
  },
  {
    name: 'KodeKiri Studio',
    tags: ['Dev & Motion Studio', 'Web Engineering'],
    imgSrc: '/projects/project-kode-kiri.png',
    link: 'https://www.kodekiri.tech/',
  },
  {
    name: "MAU'S Kitchen",
    tags: ['Culinary Platform', 'E-Commerce Experience'],
    imgSrc: '/projects/project-mau-kitchen.png',
    link: 'https://maukitchen.my.id/',
  },
  {
    name: 'laporangenerator.tech',
    tags: ['Academic Document Engine', 'Agent Skill & OpenXML'],
    imgSrc: '/projects/project-laporan-generator.png',
    link: 'https://laporangenerator.tech/',
  },
];

type LenisScrollLike = {
  scrollTo?: (
    target: number | HTMLElement,
    opts?: { duration?: number; easing?: (t: number) => number }
  ) => void;
};

const smoothOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

const DOME_MASK_URL =
  'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 1440 244\' preserveAspectRatio=\'none\'%3E%3Cpath d=\'M0 240 Q720 -220 1440 240 L1440 244 L0 244 Z\' fill=\'%23000\'/%3E%3C/svg%3E")';

const EXIT_MELT_MASK =
  'linear-gradient(180deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0.97) 8%, rgba(0,0,0,0.88) 18%, rgba(0,0,0,0.72) 30%, rgba(0,0,0,0.52) 44%, rgba(0,0,0,0.34) 58%, rgba(0,0,0,0.18) 72%, rgba(0,0,0,0.07) 85%, rgba(0,0,0,0.02) 94%, rgba(0,0,0,0) 100%)';

export default function AwardWinningWork() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const dotsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const cardsRef = useRef<(HTMLDivElement | null)[]>([]);
  const domeRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const activeIdxRef = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Dynamic progress line position between first and last dot
  const [lineStyle, setLineStyle] = useState<{
    left: string | number;
    top: string | number;
    height: string | number;
  }>({
    left: '5px',
    top: '12px',
    height: '14vw',
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
    };
  }, []);

  // Recalculate the vertical progress line connecting the first and last dot
  useEffect(() => {
    const updateLinePosition = () => {
      const firstDot = dotsRef.current[0];
      const lastDot = dotsRef.current[PROJECTS.length - 1];
      const container = listContainerRef.current;
      if (firstDot && lastDot && container) {
        const containerRect = container.getBoundingClientRect();
        const firstRect = firstDot.getBoundingClientRect();
        const lastRect = lastDot.getBoundingClientRect();

        const left = firstRect.left - containerRect.left + firstRect.width / 2;
        const top = firstRect.top - containerRect.top + firstRect.height / 2;
        const bottom = lastRect.top - containerRect.top + lastRect.height / 2;

        setLineStyle({
          left: `${left}px`,
          top: `${top}px`,
          height: `${Math.max(0, bottom - top)}px`,
        });
      }
    };

    const raf = requestAnimationFrame(updateLinePosition);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && listContainerRef.current
        ? new ResizeObserver(updateLinePosition)
        : null;
    if (listContainerRef.current) {
      resizeObserver?.observe(listContainerRef.current);
    }
    window.addEventListener('resize', updateLinePosition);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateLinePosition);
    };
  }, []);

  // Bidirectional fluid scrubbed choreography (zero snap tug-of-war with Lenis)
  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    const cardCount = PROJECTS.length - 1;
    const totalDuration = PORTFOLIO_DWELL_START + cardCount + PORTFOLIO_DWELL_END;

    const tl = gsap.timeline({
      scrollTrigger: {
        id: 'portfolio-scroll',
        trigger: sectionEl,
        start: 'top top',
        end: 'bottom bottom',
        scrub: reducedMotion ? true : 0.45,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const timelinePos = self.progress * totalDuration;
          const normalized = (timelinePos - PORTFOLIO_DWELL_START) / cardCount;
          const idx = Math.min(cardCount, Math.max(0, Math.round(normalized * cardCount)));
          if (activeIdxRef.current !== idx) {
            activeIdxRef.current = idx;
            setActiveIndex(idx);
          }
        },
      },
    });

    if (progressBarRef.current) {
      gsap.set(progressBarRef.current, { scaleY: 0, force3D: true });
    }
    if (dotsRef.current[0]) {
      gsap.set(dotsRef.current[0], {
        backgroundColor: '#ffffff',
        borderColor: '#ffffff',
        scale: 1,
      });
    }
    dotsRef.current.slice(1).forEach((dot) => {
      if (dot) {
        gsap.set(dot, {
          backgroundColor: '#F06A0E',
          borderColor: 'rgba(255,255,255,0.5)',
          scale: 1,
        });
      }
    });

    cardsRef.current.forEach((card, idx) => {
      if (!card) return;
      if (idx === 0) {
        gsap.set(card, {
          yPercent: 0,
          scale: 1,
          opacity: 1,
          pointerEvents: 'auto',
          force3D: true,
        });
      } else {
        gsap.set(card, {
          yPercent: reducedMotion ? 0 : 18,
          scale: reducedMotion ? 1 : 0.96,
          opacity: 0,
          pointerEvents: 'none',
          force3D: true,
        });
      }
    });

    if (progressBarRef.current) {
      tl.to(
        progressBarRef.current,
        { scaleY: 1, ease: 'none', duration: cardCount },
        PORTFOLIO_DWELL_START
      );
    }

    for (let i = 0; i < cardCount; i++) {
      const segStart = PORTFOLIO_DWELL_START + i;
      const curCard = cardsRef.current[i];
      const nextCard = cardsRef.current[i + 1];
      const nextDot = dotsRef.current[i + 1];

      if (reducedMotion) {
        if (curCard) {
          tl.to(curCard, { opacity: 0, ease: 'none', duration: 0.36 }, segStart + 0.24);
        }
        if (nextCard) {
          tl.to(nextCard, { opacity: 1, ease: 'none', duration: 0.36 }, segStart + 0.42);
        }
      } else {
        if (curCard) {
          tl.to(
            curCard,
            {
              yPercent: -12,
              scale: 0.95,
              opacity: 0,
              ease: 'sine.inOut',
              duration: 0.38,
              force3D: true,
            },
            segStart + 0.18
          );
        }
        if (nextCard) {
          tl.to(
            nextCard,
            {
              yPercent: 0,
              scale: 1,
              opacity: 1,
              ease: 'sine.inOut',
              duration: 0.4,
              force3D: true,
            },
            segStart + 0.42
          );
        }
      }

      // Synchronize click hit-target right at the visual crossfade midpoint
      if (curCard) {
        tl.set(curCard, { pointerEvents: 'none' }, segStart + 0.5);
      }
      if (nextCard) {
        tl.set(nextCard, { pointerEvents: 'auto' }, segStart + 0.5);
      }

      if (nextDot) {
        if (reducedMotion) {
          tl.set(
            nextDot,
            { backgroundColor: '#ffffff', borderColor: '#ffffff' },
            segStart + 0.9
          );
        } else {
          tl.to(
            nextDot,
            {
              backgroundColor: '#ffffff',
              borderColor: '#ffffff',
              scale: 1.18,
              duration: 0.2,
              ease: 'sine.out',
            },
            segStart + 0.76
          ).to(
            nextDot,
            {
              scale: 1,
              duration: 0.16,
              ease: 'sine.out',
            },
            segStart + 0.96
          );
        }
      }
    }

    // Reserve symmetric end dwell buffer so Project 4 settles firmly before unsticking (and re-engages cleanly scrolling UP)
    tl.to({}, { duration: PORTFOLIO_DWELL_END }, PORTFOLIO_DWELL_START + cardCount);

    // GPU-only curved ember dome rise (scaleY only so 0%->100% gradient stays bit-identical with zero seam)
    let domeTween: gsap.core.Tween | null = null;
    if (domeRef.current) {
      if (reducedMotion) {
        gsap.set(domeRef.current, { scaleY: 0.6, force3D: true });
      } else {
        domeTween = gsap.fromTo(
          domeRef.current,
          {
            scaleY: 0.22,
            force3D: true,
          },
          {
            scaleY: 1,
            ease: 'sine.out',
            force3D: true,
            scrollTrigger: {
              trigger: sectionEl,
              start: 'top bottom',
              end: 'top 15%',
              scrub: 0.45,
              invalidateOnRefresh: true,
            },
          }
        );
      }
    }

    return () => {
      domeTween?.scrollTrigger?.kill();
      domeTween?.kill();
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, [reducedMotion]);

  // Smooth scroll to specific project slide when clicked from list or prev/next buttons
  const scrollToProject = useCallback(
    (index: number) => {
      const trigger = ScrollTrigger.getById('portfolio-scroll');
      if (!trigger) return;
      const clamped = Math.min(PROJECTS.length - 1, Math.max(0, index));
      const progress = getPortfolioSlideProgress(clamped, PROJECTS.length);
      const targetScroll = trigger.start + progress * (trigger.end - trigger.start);
      const lenis = (window as unknown as { lenis?: LenisScrollLike }).lenis;
      if (lenis && typeof lenis.scrollTo === 'function') {
        lenis.scrollTo(targetScroll, {
          duration: reducedMotion ? 0 : 0.95,
          easing: smoothOutQuart,
        });
      } else {
        window.scrollTo({
          top: targetScroll,
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
      }
    },
    [reducedMotion]
  );

  return (
    <section
      ref={sectionRef}
      className="relative z-[3] w-full h-[380vh] text-white"
      id="portfolio"
    >
      {/* Seamless full-width curved ember dome — exact 0%->100% gradient match, zero clipping, GPU scaleY */}
      <div
        ref={domeRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[calc(100%-2px)] h-[clamp(100px,22vw,230px)] z-3 bg-linear-to-r from-[#F16B0D] to-[#E61416] origin-bottom will-change-transform"
        style={{
          WebkitMaskImage: DOME_MASK_URL,
          maskImage: DOME_MASK_URL,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
        }}
      />

      <div className="w-full h-screen h-[100dvh] sticky top-0 z-3 flex flex-col items-center justify-center px-4 sm:px-6 md:px-[4vw] py-3 sm:py-6 md:py-0 gap-3 sm:gap-5 lg:gap-[4vw] overflow-hidden bg-linear-to-r from-[#F16B0D] to-[#E61416]">
        <Copy stagger={0.015}>
          <h2 className="text-2xl sm:text-3xl md:text-5xl lg:text-[5.5vw] text-center font-normal tracking-tight">
            Selected Works
          </h2>
        </Copy>

        <div className="w-full flex items-center justify-between gap-4 sm:gap-6 lg:gap-[4vw] max-[1025px]:flex-col max-[1025px]:items-center">
          {/* Project List / Indicators */}
          <div
            ref={listContainerRef}
            className="w-full max-w-xl lg:w-[34%] relative shrink-0"
          >
            {/* Background Track Line */}
            <div
              className="absolute bg-white/25 w-px -translate-x-1/2 z-0"
              style={{
                left: lineStyle.left,
                top: lineStyle.top,
                height: lineStyle.height,
              }}
            />
            {/* Active Progress Line */}
            <div
              ref={progressBarRef}
              className="absolute bg-white origin-top w-px -translate-x-1/2 z-0 will-change-transform"
              style={{
                left: lineStyle.left,
                top: lineStyle.top,
                height: lineStyle.height,
              }}
            />

            <div className="flex flex-col gap-2 sm:gap-3 lg:gap-[1.5vw]">
              {PROJECTS.map((r, i) => {
                const isActive = activeIndex === i;
                return (
                  <div
                    key={r.name}
                    onClick={() => scrollToProject(i)}
                    className="relative flex items-start gap-3 sm:gap-4 lg:gap-[1.2vw] cursor-pointer group py-1 sm:py-1.5 lg:h-[7vw] lg:py-0 select-none focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-4 rounded-xl"
                    role="button"
                    tabIndex={0}
                    aria-current={isActive ? 'true' : undefined}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        scrollToProject(i);
                      }
                    }}
                    aria-label={`Scroll to ${r.name}`}
                  >
                    <div className="relative flex items-center justify-center pt-1 sm:pt-1.5 lg:pt-[2.2vw] shrink-0 z-10">
                      <span
                        ref={(t) => {
                          dotsRef.current[i] = t;
                        }}
                        className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border border-white/50 bg-[#F06A0E] shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-125"
                      />
                    </div>
                    <div className="flex flex-col lg:justify-center">
                      <div className="flex items-center gap-2">
                        <h3
                          className={`text-sm sm:text-base lg:text-[1.5vw] font-normal leading-snug transition-colors duration-300 ${
                            isActive
                              ? 'text-white font-medium'
                              : 'text-white/75 group-hover:text-white'
                          }`}
                        >
                          {r.name}
                        </h3>
                        <a
                          href={r.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          tabIndex={isActive ? 0 : -1}
                          aria-hidden={!isActive}
                          onClick={(e) => e.stopPropagation()}
                          className={`relative inline-flex items-center gap-1 text-[11px] after:absolute after:-inset-3 after:content-[''] sm:text-xs text-white/95 bg-white/15 hover:bg-white/25 px-2.5 py-0.5 rounded-full border border-white/25 transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                            isActive
                              ? 'opacity-100 translate-x-0 pointer-events-auto'
                              : 'opacity-0 -translate-x-1.5 pointer-events-none'
                          }`}
                          title={`Visit ${r.name} live site`}
                        >
                          <span>Live</span>
                          <svg
                            className="w-3 h-3 text-white"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                            />
                          </svg>
                        </a>
                      </div>
                      <p
                        className={`text-xs sm:text-sm lg:text-[1vw] transition-colors duration-300 ${
                          isActive ? 'text-white/90' : 'text-white/55'
                        }`}
                      >
                        {r.tags.join('  •  ')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Project Preview Mockups */}
          <div className="w-full h-[52vw] min-h-[220px] max-h-[350px] sm:h-[46vw] lg:h-[38vw] lg:max-h-none lg:w-[63%] relative overflow-hidden">
            {PROJECTS.map((e, r) => (
              <div
                key={e.name}
                ref={(card) => {
                  cardsRef.current[r] = card;
                }}
                className="absolute inset-0 bg-transparent flex items-center justify-center overflow-hidden will-change-[transform,opacity]"
                style={{ zIndex: r + 1 }}
              >
                <a
                  href={e.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={activeIndex === r ? 0 : -1}
                  className="relative w-full h-full flex items-center justify-center cursor-pointer group select-none"
                  aria-label={`Visit ${e.name} live website (opens in new tab)`}
                  title={`Click to open ${e.name} live website`}
                >
                  <Image
                    src={e.imgSrc}
                    alt={e.name}
                    width={1400}
                    height={800}
                    priority={r === 0}
                    className="w-full h-full object-contain p-2 sm:p-3 md:p-4 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-[1.03] group-active:scale-[0.98]"
                  />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Static seamless color blend melting Selected Works into obsidian WhyWorkWithMe */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[calc(100%-2px)] h-[clamp(170px,26vh,280px)] z-3 bg-linear-to-r from-[#F16B0D] to-[#E61416]"
        style={{
          WebkitMaskImage: EXIT_MELT_MASK,
          maskImage: EXIT_MELT_MASK,
        }}
      />
    </section>
  );
}

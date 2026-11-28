'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Copy from './Copy';
import { StackRevealCard } from '@/components/ui/stack-reveal-card';
import { getPortfolioSlideProgress } from './AwardWinningWork';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface ServicePillar {
  index: string;
  title: string;
  items: readonly string[];
  imageSrc: string;
  imageAlt: string;
  ctaLabel: string;
  /** Matches the slide index inside AwardWinningWork (PROJECTS). */
  projectIndex: number;
  projectCount: number;
}

const SERVICES: readonly ServicePillar[] = [
  {
    index: '01',
    title: 'Full-Stack Engineering',
    items: [
      'Next.js & React Ecosystem',
      'TypeScript Architecture',
      'Laravel & Modern PHP API',
      'RESTful & WebSocket Services',
    ],
    imageSrc: '/services/full-stack-engineering.webp',
    imageAlt: 'Layered dark obsidian architectural plates with warm orange edge light representing full-stack engineering',
    ctaLabel: "See MAU'S Kitchen",
    projectIndex: 2,
    projectCount: 4,
  },
  {
    index: '02',
    title: 'Agentic AI & LLMs',
    items: [
      'LLM Pipeline & Tool Calling',
      'Gemini & OpenAI Integration',
      'Model Context Protocol (MCP)',
      'Autonomous Workflow Automation',
    ],
    imageSrc: '/services/agentic-ai-llms.webp',
    imageAlt: 'Dark smoked quartz prisms with warm amber optical refractions representing agentic AI orchestration',
    ctaLabel: 'See laporangenerator',
    projectIndex: 3,
    projectCount: 4,
  },
  {
    index: '03',
    title: 'Creative Frontend & Motion',
    items: [
      'GSAP & ScrollTrigger Animation',
      'Micro-interactions & UX Craft',
      'Responsive Layouts & Design Tokens',
      'Tailwind CSS Architecture',
    ],
    imageSrc: '/services/creative-frontend-motion.webp',
    imageAlt: 'Sculpted dark metallic motion waves with a vermilion specular highlight representing frontend motion craft',
    ctaLabel: 'See KodeKiri',
    projectIndex: 1,
    projectCount: 4,
  },
  {
    index: '04',
    title: 'Backend & Data Systems',
    items: [
      'PostgreSQL & Supabase',
      'Realtime Event Streams',
      'Database Schema & Query Tuning',
      'Secure Authentication & RBAC',
    ],
    imageSrc: '/services/backend-data-systems.webp',
    imageAlt: 'Monolithic dark slate architectural columns with warm orange conduit light seams representing backend systems',
    ctaLabel: 'See HMTI UBSI',
    projectIndex: 0,
    projectCount: 4,
  },
];

type LenisLike = {
  scrollTo?: (
    target: number | HTMLElement,
    opts?: { duration?: number; easing?: (t: number) => number }
  ) => void;
};

const smoothOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

function getLenis(): LenisLike | undefined {
  return (window as unknown as { lenis?: LenisLike }).lenis;
}

export default function Services() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const mobileCardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const progressFillRef = useRef<HTMLDivElement | null>(null);

  const [isDesktop, setIsDesktop] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIdxRef = useRef(0);

  // Track prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Track desktop vs touch/tablet breakpoint (1026px+)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1026px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Refresh ScrollTrigger whenever layout mode changes
  useEffect(() => {
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(raf);
  }, [isDesktop, reducedMotion]);

  // Desktop sticky horizontal scroll choreography
  useEffect(() => {
    if (!isDesktop || reducedMotion) {
      if (rowRef.current) gsap.set(rowRef.current, { clearProps: 'transform' });
      if (progressFillRef.current) gsap.set(progressFillRef.current, { scaleX: 1 });
      return;
    }

    const rowEl = rowRef.current;
    const sectionEl = sectionRef.current;
    if (!rowEl || !sectionEl) return;

    const getStartX = () => {
      const sidePad = Math.round(window.innerWidth * 0.04);
      const needsScroll = rowEl.scrollWidth + sidePad > window.innerWidth;
      return needsScroll ? Math.round(Math.min(window.innerWidth * 0.09, 130)) : 0;
    };
    const getEndX = () => {
      const sidePad = Math.round(window.innerWidth * 0.04);
      const travel = rowEl.scrollWidth - window.innerWidth + sidePad;
      return -Math.max(0, travel);
    };

    const tween = gsap.fromTo(
      rowEl,
      { x: getStartX },
      {
        x: getEndX,
        ease: 'none',
        scrollTrigger: {
          id: 'services-scroll',
          trigger: sectionEl,
          start: 'top 10%',
          end: 'bottom bottom',
          scrub: 0.35,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressFillRef.current) {
              progressFillRef.current.style.transform = `scaleX(${Math.max(0.06, self.progress)})`;
            }
            const idx = Math.min(
              SERVICES.length - 1,
              Math.max(0, Math.round(self.progress * (SERVICES.length - 1)))
            );
            if (activeIdxRef.current !== idx) {
              activeIdxRef.current = idx;
              setActiveIndex(idx);
            }
          },
        },
      }
    );

    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [isDesktop, reducedMotion]);

  // Mobile/Tablet active-in-view auto-reveal observer on horizontal swipe rail
  useEffect(() => {
    if (isDesktop || reducedMotion) return;
    const rail = railRef.current;
    if (!rail) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = Number(entry.target.getAttribute('data-card-index'));
            if (!Number.isNaN(idxAttr)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idxAttr;
            }
          }
        }
        if (bestIdx !== -1 && bestIdx !== activeIdxRef.current) {
          activeIdxRef.current = bestIdx;
          setActiveIndex(bestIdx);
        }
      },
      {
        root: rail,
        threshold: [0.55, 0.72, 0.9],
      }
    );

    mobileCardRefs.current.forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [isDesktop, reducedMotion]);

  // Smooth jump from any service card straight to its matching Selected Works slide
  const jumpToPortfolioProject = useCallback((projectIndex: number, projectCount: number) => {
    const trigger = ScrollTrigger.getById('portfolio-scroll');
    const lenis = getLenis();

    if (trigger && projectCount > 1) {
      const progress = getPortfolioSlideProgress(projectIndex, projectCount);
      const targetY = trigger.start + progress * (trigger.end - trigger.start);
      if (lenis && typeof lenis.scrollTo === 'function') {
        lenis.scrollTo(targetY, { duration: 1.05, easing: smoothOutQuart });
      } else {
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
      return;
    }

    const portfolioEl = document.getElementById('portfolio');
    if (portfolioEl) {
      if (lenis && typeof lenis.scrollTo === 'function') {
        lenis.scrollTo(portfolioEl, { duration: 0.95, easing: smoothOutQuart });
      } else {
        portfolioEl.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, []);

  // Desktop prev/next card scrub helper
  const scrollToServiceCard = useCallback(
    (targetIdx: number) => {
      const clamped = Math.min(SERVICES.length - 1, Math.max(0, targetIdx));
      if (isDesktop && !reducedMotion) {
        const trigger = ScrollTrigger.getById('services-scroll');
        if (!trigger) return;
        const progress = clamped / (SERVICES.length - 1);
        const targetY = trigger.start + progress * (trigger.end - trigger.start);
        const lenis = getLenis();
        if (lenis && typeof lenis.scrollTo === 'function') {
          lenis.scrollTo(targetY, { duration: 0.85, easing: smoothOutQuart });
        } else {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        }
      } else {
        const rail = railRef.current;
        const cardNode = mobileCardRefs.current[clamped];
        if (rail && cardNode) {
          const isTabletSwipe = window.innerWidth >= 640;
          const targetLeft = isTabletSwipe
            ? cardNode.offsetLeft - parseFloat(getComputedStyle(rail).paddingLeft || '0')
            : cardNode.offsetLeft - (rail.clientWidth - cardNode.clientWidth) / 2;
          rail.scrollTo({
            left: Math.max(0, targetLeft),
            behavior: reducedMotion ? 'auto' : 'smooth',
          });
          activeIdxRef.current = clamped;
          setActiveIndex(clamped);
        }
      }
    },
    [isDesktop, reducedMotion]
  );

  const formattedIndex = String(activeIndex + 1).padStart(2, '0');
  const formattedTotal = String(SERVICES.length).padStart(2, '0');

  return (
    <section
      ref={sectionRef}
      id="services"
      className={`services-section relative w-full bg-[#070707] text-white ${
        isDesktop && !reducedMotion
          ? 'h-[230vh] overflow-x-clip'
          : 'overflow-x-clip py-16 sm:py-24 min-[1026px]:py-[7vw]'
      }`}
    >
      {/* Section Header */}
      <div className="relative pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] min-[1026px]:px-[4vw] pt-4 min-[1026px]:pt-[6vw] w-full min-[1026px]:w-[66%]">
        <Copy stagger={0.015}>
          <h2 className="text-[clamp(2.2rem,5.2vw,5.25rem)] leading-[1.12] tracking-[-0.025em]">
            End-to-End
            <br />
            Engineering Stack
          </h2>
        </Copy>
        <div className="mt-4 sm:mt-5 min-[1026px]:mt-[1.4vw] max-w-[58ch]">
          <Copy splitBy="lines">
            <p className="text-[clamp(0.95rem,1.2vw,1.22rem)] leading-[1.6] text-white/75">
              Building modern web applications from interactive interfaces and resilient
              data architectures to practical, production-ready AI systems.
            </p>
          </Copy>
        </div>
      </div>

      {/* Reduced-motion static grid fallback */}
      {reducedMotion ? (
        <div className="services-row grid grid-cols-1 gap-5 pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] pt-10 sm:grid-cols-2 min-[1026px]:grid-cols-4 min-[1026px]:px-[4vw] min-[1026px]:pt-12">
          {SERVICES.map((service) => (
            <StackRevealCard
              key={service.title}
              index={service.index}
              title={service.title}
              items={service.items}
              imageSrc={service.imageSrc}
              imageAlt={service.imageAlt}
              ctaLabel={service.ctaLabel}
              reducedMotion={true}
              onSelect={() => jumpToPortfolioProject(service.projectIndex, service.projectCount)}
              className="min-h-[380px] w-full"
            />
          ))}
        </div>
      ) : isDesktop ? (
        /* Desktop: Sticky Horizontal Scroll Stage + Persistent Progress Rail */
        <div className="services-sticky sticky top-0 flex h-[100svh] min-h-[600px] w-full flex-col justify-center overflow-hidden pt-24 pb-6">
          <div className="relative flex items-center">
            <div
              ref={rowRef}
              className="services-row flex gap-[clamp(16px,1.8vw,28px)] px-[4vw] will-change-transform"
            >
              {SERVICES.map((service) => (
                <StackRevealCard
                  key={service.title}
                  index={service.index}
                  title={service.title}
                  items={service.items}
                  imageSrc={service.imageSrc}
                  imageAlt={service.imageAlt}
                  ctaLabel={service.ctaLabel}
                  reducedMotion={false}
                  onSelect={() => jumpToPortfolioProject(service.projectIndex, service.projectCount)}
                  className="h-[clamp(355px,53svh,490px)] w-[clamp(310px,28vw,430px)]"
                />
              ))}
            </div>
          </div>

          {/* Quiet Desktop Progress Rail & Quick-Jump Controls */}
          <div className="mt-[clamp(16px,2.4vh,36px)] flex items-center justify-between gap-6 px-[4vw]">
            <div className="flex items-center gap-4">
              <span className="font-mono text-xs tracking-[0.18em] text-white/85 tabular-nums">
                {formattedIndex}
                <span className="mx-1.5 text-white/30">/</span>
                <span className="text-white/40">{formattedTotal}</span>
              </span>
              <div className="relative h-[2px] w-36 min-[1280px]:w-44 overflow-hidden rounded-full bg-white/12">
                <div
                  ref={progressFillRef}
                  className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#F16B0D] to-[#E61416] will-change-transform"
                  style={{ transform: 'scaleX(0.06)' }}
                />
              </div>
              <span className="hidden min-[1180px]:inline text-xs text-white/45">
                Hover to preview &middot; Click to jump to live project
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToServiceCard(activeIndex - 1)}
                disabled={activeIndex === 0}
                aria-label="Previous engineering pillar"
                className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white/80 transition-colors hover:border-white/35 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-2"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollToServiceCard(activeIndex + 1)}
                disabled={activeIndex === SERVICES.length - 1}
                aria-label="Next engineering pillar"
                className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white/80 transition-colors hover:border-white/35 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-2"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Mobile & Tablet: Native Horizontal Swipe with Active-in-View Auto-Reveal */
        <div className="mt-8 sm:mt-11">
          <div
            ref={railRef}
            data-lenis-prevent-horizontal
            className="services-swipe-rail flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-[5vw] pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] pb-4 sm:gap-5"
            role="region"
            aria-label="Engineering stack cards"
          >
            {SERVICES.map((service, idx) => (
              <div
                key={service.title}
                ref={(el) => {
                  mobileCardRefs.current[idx] = el;
                }}
                data-card-index={idx}
                className="w-[84vw] max-w-[370px] shrink-0 snap-center sm:w-[clamp(330px,46vw,410px)] sm:max-w-none sm:snap-start"
              >
                <StackRevealCard
                  index={service.index}
                  title={service.title}
                  items={service.items}
                  imageSrc={service.imageSrc}
                  imageAlt={service.imageAlt}
                  ctaLabel={service.ctaLabel}
                  isRevealed={idx === activeIndex}
                  reducedMotion={false}
                  onSelect={() => jumpToPortfolioProject(service.projectIndex, service.projectCount)}
                  className="min-h-[400px] w-full sm:min-h-[435px]"
                />
              </div>
            ))}
          </div>

          {/* Touch Pagination Dots (44px hit targets), Counter & Tablet Prev/Next */}
          <div className="mt-2 flex items-center justify-between gap-4 pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))]">
            <span className="font-mono text-xs tracking-[0.18em] text-white/75 tabular-nums">
              {formattedIndex}
              <span className="mx-1.5 text-white/30">/</span>
              <span className="text-white/40">{formattedTotal}</span>
            </span>

            <div className="flex items-center" role="tablist" aria-label="Select engineering pillar">
              {SERVICES.map((service, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={service.title}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Show ${service.title}`}
                    onClick={() => scrollToServiceCard(idx)}
                    className="flex min-h-[44px] min-w-[28px] cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-2"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-2 rounded-full transition-all duration-300 ${
                        isCurrent
                          ? 'w-7 bg-gradient-to-r from-[#F16B0D] to-[#E61416]'
                          : 'w-2 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollToServiceCard(activeIndex - 1)}
                disabled={activeIndex === 0}
                aria-label="Previous engineering pillar"
                className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white/80 transition-colors hover:border-white/35 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-2"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollToServiceCard(activeIndex + 1)}
                disabled={activeIndex === SERVICES.length - 1}
                aria-label="Next engineering pillar"
                className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white/80 transition-colors hover:border-white/35 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-2"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                  <path d="m12 5 7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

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
    imageAlt:
      'Layered dark obsidian architectural plates with warm orange edge light representing full-stack engineering',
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
    imageAlt:
      'Dark smoked quartz prisms with warm amber optical refractions representing agentic AI orchestration',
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
    imageAlt:
      'Sculpted dark metallic motion waves with a vermilion specular highlight representing frontend motion craft',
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
    imageAlt:
      'Monolithic dark slate architectural columns with warm orange conduit light seams representing backend systems',
    ctaLabel: 'See HMTI UBSI',
    projectIndex: 0,
    projectCount: 4,
  },
];

const SCROLL_DWELL = 0.06;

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
  const headerRef = useRef<HTMLDivElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [canHover, setCanHover] = useState(true);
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

  // Distinguish fine-pointer hover devices (desktop) from touch devices (auto-reveal active card on scroll)
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Refresh ScrollTrigger whenever reduced-motion mode changes
  useEffect(() => {
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  // Unified sticky vertical-to-horizontal scroll choreography across Desktop, Tablet, AND Mobile
  useEffect(() => {
    const sectionEl = sectionRef.current;
    const rowEl = rowRef.current;
    if (!sectionEl || !rowEl) return;

    if (reducedMotion) {
      gsap.set(rowEl, { clearProps: 'transform' });
      return;
    }

    const computeBounds = () => {
      const vw = window.innerWidth;
      const maxTravel = Math.max(0, rowEl.scrollWidth - vw);
      // Slight editorial lead-in on desktop when horizontal travel exists; flush start on mobile/tablet
      const startX = vw >= 1026 && maxTravel > 0 ? Math.round(Math.min(vw * 0.06, 84)) : 0;
      const endX = -maxTravel;
      return { startX, endX };
    };

    const totalDuration = SCROLL_DWELL + 1 + SCROLL_DWELL;

    const tl = gsap.timeline({
      scrollTrigger: {
        id: 'services-scroll',
        trigger: sectionEl,
        // Start scrubbing at the exact pixel where the sticky card stage locks to top: 0
        start: () => `top+=${headerRef.current?.offsetHeight ?? 0} top`,
        end: 'bottom bottom',
        scrub: 0.4,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const timelinePos = self.progress * totalDuration;
          const normalized = Math.min(1, Math.max(0, timelinePos - SCROLL_DWELL));
          const idx = Math.min(
            SERVICES.length - 1,
            Math.max(0, Math.round(normalized * (SERVICES.length - 1)))
          );
          if (activeIdxRef.current !== idx) {
            activeIdxRef.current = idx;
            setActiveIndex(idx);
          }
        },
      },
    });

    tl.fromTo(
      rowEl,
      { x: () => computeBounds().startX, force3D: true },
      {
        x: () => computeBounds().endX,
        ease: 'none',
        duration: 1,
        force3D: true,
      },
      SCROLL_DWELL
    );

    // Symmetric dwell tail so the last card settles cleanly before unsticking (and re-engages smoothly scrolling up)
    tl.to({}, { duration: SCROLL_DWELL }, SCROLL_DWELL + 1);

    return () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, [reducedMotion]);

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

  return (
    <section
      ref={sectionRef}
      id="services"
      className={`services-section relative w-full bg-[#070707] text-white ${
        reducedMotion
          ? 'overflow-x-clip py-16 sm:py-24 min-[1026px]:py-[7vw]'
          : 'h-[280vh] min-[1026px]:h-[240vh] overflow-x-clip'
      }`}
    >
      {/* Section Header */}
      <div
        ref={headerRef}
        className="relative pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] min-[1026px]:px-[4vw] pt-14 sm:pt-20 min-[1026px]:pt-[6vw] pb-2 w-full min-[1026px]:w-[66%]"
      >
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
      ) : (
        /* Unified Sticky Horizontal Scroll Stage across Desktop, Tablet, and Mobile */
        <div className="services-sticky sticky top-0 flex h-screen h-[100dvh] min-h-[520px] w-full flex-col justify-center overflow-hidden pt-16 pb-6 sm:pt-20 min-[1026px]:pt-24">
          <div className="relative flex items-center">
            <div
              ref={rowRef}
              className="services-row flex w-max gap-4 sm:gap-5 min-[1026px]:gap-[clamp(16px,1.8vw,28px)] pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] min-[1026px]:px-[4vw] will-change-transform"
            >
              {SERVICES.map((service, idx) => (
                <StackRevealCard
                  key={service.title}
                  index={service.index}
                  title={service.title}
                  items={service.items}
                  imageSrc={service.imageSrc}
                  imageAlt={service.imageAlt}
                  ctaLabel={service.ctaLabel}
                  isRevealed={!canHover && idx === activeIndex}
                  reducedMotion={false}
                  onSelect={() => jumpToPortfolioProject(service.projectIndex, service.projectCount)}
                  className="h-[clamp(370px,54dvh,455px)] w-[78vw] max-w-[345px] sm:w-[clamp(320px,46vw,410px)] sm:max-w-none min-[1026px]:h-[clamp(355px,53svh,490px)] min-[1026px]:w-[clamp(310px,28vw,430px)]"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

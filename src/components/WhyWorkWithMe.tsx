'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Copy from './Copy';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface PillarItem {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly description: string;
  readonly videoSrc: string;
  readonly posterSrc: string;
  readonly mediaAlt: string;
  readonly cadence?: readonly string[];
  readonly featured?: boolean;
}

const PILLARS: readonly PillarItem[] = [
  {
    id: 'rapid-delivery',
    index: '01',
    title: 'Rapid Project Delivery',
    description:
      'Launch faster without sacrificing quality. We streamline design-to-delivery pipelines so your vision hits the market at record speed.',
    videoSrc: '/why-work/rapid-delivery.mp4',
    posterSrc: '/why-work/rapid-delivery.webp',
    mediaAlt:
      'Looping motion reel showing a wireframe compiling into a live production interface across a four-stage delivery pipeline',
    cadence: ['Spec', 'System', 'Build', 'Ship'],
    featured: true,
  },
  {
    id: 'precision-aesthetics',
    index: '02',
    title: 'Precision & Aesthetics',
    description:
      'Every pixel and proportion matters. I create interfaces that communicate sophistication while strictly honoring brand guidelines and consistency.',
    videoSrc: '/why-work/precision-aesthetics.mp4',
    posterSrc: '/why-work/precision-aesthetics.webp',
    mediaAlt:
      'Looping motion reel illustrating typographic baseline guides, cubic bezier easing handles, and optical caliper alignment',
  },
  {
    id: 'future-proof',
    index: '03',
    title: 'Future-Proofed Designs',
    description:
      'Stay ahead of shifting trends with an approach that seamlessly integrates with the latest innovations in interactive design and user experience craft.',
    videoSrc: '/why-work/future-proof.mp4',
    posterSrc: '/why-work/future-proof.webp',
    mediaAlt:
      'Looping motion reel showing an isometric three-layer design system stack morphing smoothly across adaptive screen surfaces',
  },
];

export default function WhyWorkWithMe() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Pause looping reels when scrolled far offscreen to conserve GPU budget
  useEffect(() => {
    const target = sectionRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInViewport(Boolean(entry?.isIntersecting));
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const syncVideoElement = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return;
      const prefersReduced =
        reducedMotion ||
        (typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const shouldPlay = inViewport && !prefersReduced;

      if (shouldPlay) {
        if (video.paused) {
          const playPromise = video.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              // Autoplay may be deferred by browser power policies; poster remains visible
            });
          }
        }
      } else if (!video.paused) {
        video.pause();
      }
    },
    [inViewport, reducedMotion]
  );

  useEffect(() => {
    videoRefs.current.forEach((video) => {
      syncVideoElement(video);
    });
  }, [syncVideoElement]);

  // GSAP ScrollTrigger choreography (decoupled from inner hover focus-isolation)
  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    const prefersReduced =
      reducedMotion ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      gsap.set(root.querySelectorAll('.wwwm-rule, .work-card, .wwwm-intro-mask'), {
        clearProps: 'transform,opacity',
      });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.wwwm-intro-mask',
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.62,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: root,
            start: 'top 80%',
            once: true,
          },
        }
      );

      gsap.fromTo(
        '.wwwm-rule',
        { scaleX: 0, opacity: 0.35 },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.78,
          ease: 'power3.inOut',
          transformOrigin: 'left center',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: root,
            start: 'top 78%',
            once: true,
          },
        }
      );

      gsap.fromTo(
        '.work-card',
        { y: 24, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.74,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: '.wwwm-ledger',
            start: 'top 84%',
            once: true,
          },
        }
      );
    }, root);

    return () => ctx.revert();
  }, [reducedMotion]);

  const renderVideoStage = (
    pillar: PillarItem,
    idx: number,
    isHovered: boolean,
    heightClass: string
  ) => (
    <div
      className={`relative w-full overflow-hidden rounded-[14px] bg-[#09090C] ring-1 ring-white/[0.08] ${heightClass}`}
    >
      <video
        ref={(el) => {
          videoRefs.current[idx] = el;
        }}
        src={pillar.videoSrc}
        poster={pillar.posterSrc}
        loop
        muted
        playsInline
        preload="auto"
        onLoadedData={(e) => syncVideoElement(e.currentTarget)}
        onCanPlay={(e) => syncVideoElement(e.currentTarget)}
        aria-label={pillar.mediaAlt}
        className="h-full w-full object-contain"
        style={{
          transform: isHovered && !reducedMotion ? 'scale(1.028)' : 'scale(1)',
          transition: 'transform 700ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  );

  return (
    <section
      ref={sectionRef}
      id="work-with-me"
      aria-labelledby="why-work-heading"
      className="relative w-full overflow-x-clip bg-surface-obsidian px-[5vw] pt-[clamp(220px,24vw,340px)] pb-24 text-foreground max-[1025px]:pt-[clamp(210px,36vw,300px)] lg:px-[4vw] lg:pb-[10vw]"
    >
      <div className="mx-auto w-full max-w-[1440px]">
        {/* Asymmetric Editorial Header */}
        <div className="grid grid-cols-1 items-end gap-5 lg:grid-cols-12 lg:gap-10">
          <div className="max-w-5xl lg:col-span-8">
            <Copy stagger={0.015}>
              <h2
                id="why-work-heading"
                className="text-[clamp(2.35rem,5.4vw,5rem)] font-normal leading-[1.03] tracking-[-0.035em] text-foreground"
              >
                Why Work With <span className="text-accent">Me?</span>
              </h2>
            </Copy>
          </div>

          <div className="wwwm-intro-mask flex flex-col items-start lg:col-span-4 lg:items-end">
            <p className="text-base font-medium tracking-[-0.015em] text-foreground sm:text-lg lg:text-right">
              Fast-track your Digital Projects
            </p>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ink-muted lg:text-right">
              Design-to-delivery craft engineered for speed, optical clarity, and long-term scale.
            </p>
          </div>
        </div>

        {/* Open Architectural Ledger: pure obsidian canvas + 1px hairline structure */}
        <div
          aria-hidden="true"
          className="wwwm-rule mt-10 h-px w-full bg-white/[0.11] lg:mt-12"
        />

        <div
          onMouseLeave={() => setHoveredIdx(null)}
          className="wwwm-ledger grid grid-cols-1 border-b border-white/[0.11] md:grid-cols-2 lg:grid-cols-12 grid-flow-dense"
        >
          {PILLARS.map((pillar, idx) => {
            const isHovered = hoveredIdx === idx;
            const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

            const layoutClass =
              idx === 0
                ? 'md:col-span-2 lg:col-span-12 border-b border-white/[0.11] py-10 lg:py-14'
                : idx === 1
                ? 'md:col-span-1 lg:col-span-7 border-b border-white/[0.11] md:border-b-0 md:border-r md:border-white/[0.11] py-10 md:pr-8 lg:py-12 lg:pr-12'
                : 'md:col-span-1 lg:col-span-5 py-10 md:pl-8 lg:py-12 lg:pl-12';

            return (
              <article
                key={pillar.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() =>
                  setHoveredIdx((prev) => (prev === idx ? null : prev))
                }
                className={`work-card relative ${layoutClass}`}
              >
                {/* Clean hairline accent bar that glides in only on active hover */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-[-1px] z-10 h-[1.5px] bg-accent"
                  style={{
                    transformOrigin: 'left center',
                    transform: isHovered ? 'scaleX(1)' : 'scaleX(0)',
                    opacity: isHovered ? 1 : 0,
                    transition:
                      'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
                  }}
                />

                {/* Inner wrapper decoupled from GSAP scroll reveal */}
                <div
                  className="h-full"
                  style={{
                    opacity: isDimmed ? 0.68 : 1,
                    transition: 'opacity 280ms ease',
                  }}
                >
                  {pillar.featured ? (
                    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
                      <div className="flex flex-col justify-center lg:col-span-5">
                        <span
                          className="font-mono text-xs tabular-nums tracking-[0.08em]"
                          style={{
                            color: isHovered ? '#F16B0D' : '#A1A1AA',
                            transition: 'color 240ms ease',
                          }}
                        >
                          {pillar.index}
                        </span>

                        <h3 className="mt-4 text-2xl font-normal leading-[1.12] tracking-[-0.025em] text-foreground sm:text-3xl lg:text-[2.35rem]">
                          {pillar.title}
                        </h3>

                        <p className="mt-4 max-w-[44ch] text-sm leading-[1.7] text-[#D4D4D8] sm:text-[15px]">
                          {pillar.description}
                        </p>

                        {pillar.cadence && (
                          <ol className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/[0.09] pt-5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted">
                            {pillar.cadence.map((step, sIdx) => (
                              <li key={step} className="inline-flex items-center gap-3">
                                <span
                                  style={{
                                    color:
                                      sIdx === pillar.cadence!.length - 1
                                        ? '#FF9B54'
                                        : '#D4D4D8',
                                  }}
                                >
                                  {step}
                                </span>
                                {sIdx < pillar.cadence!.length - 1 && (
                                  <span aria-hidden="true" className="text-white/25">
                                    &rarr;
                                  </span>
                                )}
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>

                      <div className="lg:col-span-7">
                        {renderVideoStage(
                          pillar,
                          idx,
                          isHovered,
                          'aspect-[7/4] lg:h-[360px] lg:aspect-auto'
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full flex-col justify-between gap-7">
                      {renderVideoStage(
                        pillar,
                        idx,
                        isHovered,
                        'aspect-[16/10] lg:h-[330px] lg:aspect-auto'
                      )}

                      <div>
                        <span
                          className="font-mono text-xs tabular-nums tracking-[0.08em]"
                          style={{
                            color: isHovered ? '#F16B0D' : '#A1A1AA',
                            transition: 'color 240ms ease',
                          }}
                        >
                          {pillar.index}
                        </span>

                        <h3 className="mt-3 text-xl font-normal leading-[1.15] tracking-[-0.025em] text-foreground sm:text-2xl lg:text-[1.85rem]">
                          {pillar.title}
                        </h3>

                        <p className="mt-3 max-w-[52ch] text-sm leading-[1.7] text-[#D4D4D8] sm:text-[15px]">
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

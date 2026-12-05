'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import StringLine from './StringLine';
import Copy from './Copy';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

interface ExperienceItem {
  index: string;
  title: string;
  company: string;
  period: string;
  location: string;
  isRecent?: boolean;
  summary: string;
  tags: readonly string[];
  imgSrc: string;
  imgAlt: string;
  fit?: 'cover' | 'contain';
}

const EXPERIENCES: readonly ExperienceItem[] = [
  {
    index: '01',
    title: 'IT Web Developer Intern',
    company: 'PT Kamiko Cipta Solusi',
    period: '3 Dec 2026 - Recent',
    location: 'Bekasi · Hybrid',
    isRecent: true,
    summary:
      'Designing UI mockups and building web interfaces for new and active production projects. Implementing full CRUD features, running functional testing and debugging, maintaining internal web applications, and writing technical system documentation with the IT team.',
    tags: ['Web UI & Mockups', 'CRUD Applications', 'Testing & Debugging', 'System Documentation'],
    imgSrc: '/experiences/kamiko-cipta-solusi.png',
    imgAlt: 'PT Kamiko Cipta Solusi official brand emblem',
    fit: 'cover',
  },
  {
    index: '02',
    title: 'IT Support & Systems Intern',
    company: 'Kemenag Kota Depok (GDC)',
    period: 'Aug 2026 - Oct 2026',
    location: 'Depok · On-site',
    summary:
      'Maintained office network infrastructure, verified and processed public religious-service databases, and supported daily internal information system operations under the Administration Division.',
    tags: ['Network & Hardware', 'Database Operations', 'Internal IT Systems'],
    imgSrc: '/experiences/kemenag-depok-official.png',
    imgAlt: 'Kementerian Agama Kota Depok official emblem',
    fit: 'cover',
  },
  {
    index: '03',
    title: 'Full-Stack Engineer Intern',
    company: "Connextion Tech (Let's AFK)",
    period: 'Feb 2026 - Jul 2026',
    location: 'Jakarta · Remote',
    summary:
      "Built an internal participant management platform and admin dashboard for the Let's AFK community, designing relational PostgreSQL schemas on Supabase and RESTful data workflows.",
    tags: ['Next.js', 'Supabase · PostgreSQL', 'REST API', 'Admin Dashboard'],
    imgSrc: '/experiences/lets-afk.png',
    imgAlt: "Let's AFK by Connextion Tech brand card",
    fit: 'cover',
  },
  {
    index: '04',
    title: 'Researcher & Application Developer',
    company: 'UBSI (SALI: Sadar & Lindungi)',
    period: 'Aug 2025 - Sept 2025',
    location: 'Depok · Research',
    summary:
      'Co-developed an early-childhood educational mobile application, ran qualitative User Acceptance Testing (UEQ), co-authored a peer-reviewed SINTA 2 journal paper (JITK), and registered national copyright (HKI No. 000946578).',
    tags: ['App Development', 'UX Evaluation (UEQ)', 'SINTA 2 Publication', 'HKI Copyright'],
    imgSrc: '/experiences/sali-sadar-lindungi.png',
    imgAlt: 'SALI Sadar dan Lindungi application emblem',
    fit: 'cover',
  },
  {
    index: '05',
    title: 'Lead Developer & Project Manager',
    company: 'IT Bootcamp (Trash Point)',
    period: 'Jun 2025 - Jul 2025',
    location: 'Bogor · Bootcamp',
    summary:
      'Led full-stack development and team delivery for the Trash Point waste-management web platform, earning 2nd Place in Software Development at IT Bootcamp UBSI Jawa Barat.',
    tags: ['Project Leadership', 'Full-Stack Web', '2nd Place Software Dev'],
    imgSrc: '/experiences/it-bootcamp-trashpoint.jpg',
    imgAlt: 'Receiving 2nd Place Software Development trophy at IT Bootcamp UBSI',
    fit: 'cover',
  },
];

export default function Awards() {
  const imageContainerRef = useRef<HTMLDivElement | null>(null);
  const imagesRef = useRef<(HTMLDivElement | null)[]>([]);
  const rowsRef = useRef<(HTMLDivElement | null)[]>([]);
  const lineDividersRef = useRef<(HTMLDivElement | null)[]>([]);
  const zCounter = useRef(EXPERIENCES.length);
  const reducedMotion = useRef(false);
  const activeHoverIndex = useRef<number | null>(null);
  const lastMousePos = useRef<{ x: number; y: number } | null>(null);
  const isPointerInList = useRef(false);

  const [expandedIdx, setExpandedIdx] = useState<number | null>(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotion.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotion.current = e.matches;
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (imageContainerRef.current) gsap.set(imageContainerRef.current, { opacity: 0, y: 0 });
    imagesRef.current.forEach((img, idx) => {
      if (!img) return;
      gsap.set(img, { zIndex: idx + 1, opacity: idx === 0 ? 1 : 0 });
    });
  }, []);

  useEffect(() => {
    const validLines = lineDividersRef.current.filter(Boolean) as HTMLElement[];
    gsap.set(validLines, { scaleX: 1, transformOrigin: 'left center' });

    if (reducedMotion.current) return;

    const st = ScrollTrigger.create({
      trigger: '#awards',
      start: 'top 90%',
      once: true,
      onEnter: () => {
        gsap.fromTo(
          validLines,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.8, stagger: 0.08, ease: 'power2.out' }
        );
      },
    });

    return () => {
      st.kill();
      gsap.set(validLines, { scaleX: 1 });
    };
  }, []);

  const showFloatingPreview = useCallback(() => {
    if (!imageContainerRef.current) return;
    gsap.to(imageContainerRef.current, {
      opacity: 1,
      duration: reducedMotion.current ? 0 : 0.3,
      ease: 'power2.out',
    });
  }, []);

  const hideFloatingPreview = useCallback(() => {
    activeHoverIndex.current = null;
    if (!imageContainerRef.current) return;
    gsap.to(imageContainerRef.current, {
      opacity: 0,
      duration: reducedMotion.current ? 0 : 0.3,
      ease: 'power2.out',
    });
  }, []);

  const activateRow = useCallback((idx: number) => {
    activeHoverIndex.current = idx;
    const rowEl = rowsRef.current[idx];
    const containerEl = imageContainerRef.current;
    if (rowEl && containerEl) {
      const rowRect = rowEl.getBoundingClientRect();
      const targetY = rowRect.top + rowRect.height / 2 - window.innerHeight / 2;

      if (reducedMotion.current) {
        gsap.set(containerEl, { y: targetY });
      } else {
        gsap.to(containerEl, {
          y: targetY,
          duration: 0.45,
          ease: 'power3.out',
        });
      }
    }

    imagesRef.current.forEach((imgEl, i) => {
      if (!imgEl) return;
      if (i === idx) {
        zCounter.current += 1;
        gsap.set(imgEl, { zIndex: zCounter.current });
        gsap.killTweensOf(imgEl);
        if (reducedMotion.current) {
          gsap.set(imgEl, { opacity: 1, scale: 1 });
        } else {
          gsap.fromTo(
            imgEl,
            { opacity: 0, scale: 0.96 },
            {
              opacity: 1,
              scale: 1,
              duration: 0.35,
              ease: 'power2.out',
            }
          );
        }
      } else {
        gsap.killTweensOf(imgEl);
        gsap.to(imgEl, {
          opacity: 0,
          duration: 0.2,
          ease: 'power1.out',
        });
      }
    });
  }, []);

  const checkHoverRow = useCallback(
    (clientX: number, clientY: number) => {
      const rows = rowsRef.current;
      let hoveredIdx: number | null = null;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]?.getBoundingClientRect();
        if (r && clientY >= r.top && clientY < r.bottom && clientX >= r.left && clientX < r.right) {
          hoveredIdx = i;
          break;
        }
      }
      if (hoveredIdx !== null && hoveredIdx !== activeHoverIndex.current) {
        activeHoverIndex.current = hoveredIdx;
        activateRow(hoveredIdx);
      }
    },
    [activateRow]
  );

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      if (isPointerInList.current) {
        checkHoverRow(e.clientX, e.clientY);
      }
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, [checkHoverRow]);

  useEffect(() => {
    const onScroll = () => {
      if (isPointerInList.current && lastMousePos.current) {
        checkHoverRow(lastMousePos.current.x, lastMousePos.current.y);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [checkHoverRow]);

  const toggleExpanded = useCallback((idx: number) => {
    setExpandedIdx((prev) => (prev === idx ? null : idx));
    requestAnimationFrame(() => {
      window.setTimeout(() => ScrollTrigger.refresh(), 320);
    });
  }, []);

  return (
    <section
      className="relative w-full overflow-x-clip bg-[#070707] py-16 text-white sm:py-20 min-[1025px]:py-[7vw]"
      id="awards"
    >
      <div className="flex w-full items-center gap-[4vw] px-[5vw] min-[1025px]:px-[4vw]">
        <div className="w-full">
          <Copy stagger={0.015}>
            <h2 className="mb-8 text-[clamp(2.15rem,5.5vw,5.5rem)] leading-[1.16] tracking-[-0.02em] sm:mb-10 min-[1025px]:mb-[4vw]">
              Work Experience &amp;
              <br />
              Professional Journey
            </h2>
          </Copy>

          <div
            onMouseEnter={() => {
              isPointerInList.current = true;
              showFloatingPreview();
            }}
            onMouseLeave={() => {
              isPointerInList.current = false;
              hideFloatingPreview();
            }}
          >
            {/* Top string line above first experience row */}
            <div
              ref={(el) => {
                lineDividersRef.current[0] = el;
              }}
              className="relative z-10 h-px w-full origin-left"
            >
              <StringLine strokeColor="rgba(255, 255, 255, 0.45)" strokeWidth={1} />
            </div>

            {EXPERIENCES.map((item, i) => {
              const isOpen = expandedIdx === i;
              const panelId = `experience-panel-${item.index}`;
              const triggerId = `experience-trigger-${item.index}`;

              return (
                <React.Fragment key={`${item.company}-${item.title}`}>
                  <div
                    ref={(el) => {
                      rowsRef.current[i] = el;
                    }}
                    onMouseEnter={() => activateRow(i)}
                    className="min-[1025px]:pr-[33vw]"
                  >
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleExpanded(i)}
                      onFocus={() => {
                        showFloatingPreview();
                        activateRow(i);
                      }}
                      onBlur={(e) => {
                        if (!e.currentTarget.parentElement?.parentElement?.contains(e.relatedTarget as Node)) {
                          hideFloatingPreview();
                        }
                      }}
                      className="group flex w-full cursor-pointer flex-col justify-between gap-3 py-5 text-left transition-transform duration-150 active:scale-[0.995] focus-visible:rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-4 focus-visible:ring-offset-[#070707] sm:py-6 min-[1025px]:flex-row min-[1025px]:items-center min-[1025px]:gap-6 min-[1025px]:py-[2vw]"
                    >
                      {/* Left zone: index + role title + Recent status pill */}
                      <div className="flex items-start gap-3.5 sm:items-center sm:gap-4">
                        <span className="pt-1 font-mono text-xs tabular-nums tracking-[0.08em] text-[#8E8E98] transition-colors group-hover:text-[#D4D4D8] sm:pt-0 sm:text-sm">
                          {item.index}
                        </span>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <span
                            className={`text-[clamp(1.18rem,2.05vw,2.15rem)] leading-[1.22] font-normal transition-colors duration-200 ${
                              isOpen
                                ? 'text-[#F16B0D]'
                                : 'text-white group-hover:text-[#F16B0D]'
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.isRecent && (
                            <span className="inline-flex items-center rounded-md border border-[#F16B0D]/55 bg-[#231208] px-2.5 py-0.5 text-[11px] font-medium tracking-[0.04em] text-[#FF9B54]">
                              Recent
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right zone: company + period/location + expand affordance */}
                      <div className="flex items-center justify-between gap-4 pl-7 sm:pl-8 min-[1025px]:shrink-0 min-[1025px]:justify-end min-[1025px]:pl-0">
                        <div className="flex flex-col text-left min-[1025px]:items-end min-[1025px]:text-right">
                          <span className="text-sm font-medium text-[#E4E4E7] transition-colors group-hover:text-white sm:text-[15px] min-[1025px]:text-[1.02vw]">
                            {item.company}
                          </span>
                          <span className="mt-0.5 font-mono text-xs tracking-[0.03em] text-[#A1A1AA] transition-colors group-hover:text-[#D4D4D8] min-[1025px]:text-[0.84vw]">
                            {item.period} · {item.location}
                          </span>
                        </div>

                        <span
                          aria-hidden="true"
                          className={`relative flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200 sm:size-9 ${
                            isOpen
                              ? 'border-[#F16B0D] bg-[#F16B0D]/15 text-[#FF9B54]'
                              : 'border-white/30 bg-white/[0.03] text-[#D4D4D8] group-hover:border-white/60 group-hover:text-white'
                          }`}
                        >
                          <span className="h-[1.5px] w-3 rounded-full bg-current" />
                          <span
                            className={`absolute h-[1.5px] w-3 rounded-full bg-current transition-transform duration-250 ease-out ${
                              isOpen ? 'rotate-0' : 'rotate-90'
                            }`}
                          />
                        </span>
                      </div>
                    </button>

                    {/* Expandable role scope & mobile/tablet preview drawer */}
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="min-h-0">
                        <div className="flex flex-col gap-4 pb-6 pl-7 sm:pl-8 min-[1025px]:pb-[1.8vw]">
                          <p className="max-w-[64ch] text-sm leading-[1.65] text-[#D4D4D8] sm:text-[15px] min-[1025px]:text-[1.02vw]">
                            {item.summary}
                          </p>

                          <ul className="flex flex-wrap gap-2" aria-label={`${item.company} key areas`}>
                            {item.tags.map((tag) => (
                              <li
                                key={tag}
                                className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-[#E4E4E7]"
                              >
                                {tag}
                              </li>
                            ))}
                          </ul>

                          {/* Inline visual card on tablet & mobile where the floating desktop preview is hidden */}
                          <div className="mt-1 w-full max-w-[340px] overflow-hidden rounded-xl border border-white/15 bg-[#0e0e12] min-[1025px]:hidden">
                            <div className="relative aspect-[3/2] w-full">
                              <Image
                                src={item.imgSrc}
                                width={1200}
                                height={800}
                                alt={item.imgAlt}
                                loading="lazy"
                                className={`h-full w-full ${
                                  item.fit === 'contain' ? 'object-contain p-3' : 'object-cover'
                                }`}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Interactive guitar-string divider below each experience row */}
                  <div
                    ref={(el) => {
                      lineDividersRef.current[i + 1] = el;
                    }}
                    className="relative z-10 h-px w-full origin-left"
                  >
                    <StringLine strokeColor="rgba(255, 255, 255, 0.45)" strokeWidth={1} />
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Desktop floating hover/focus preview frame */}
        <div
          ref={imageContainerRef}
          className="image-container pointer-events-none fixed top-1/2 right-[3.5vw] z-20 h-[20vw] w-[30vw] -translate-y-1/2 overflow-hidden rounded-2xl border border-white/15 bg-[#08080c] opacity-0 shadow-2xl max-[1025px]:hidden"
        >
          <div className="relative h-full w-full">
            {EXPERIENCES.map((item, idx) => (
              <div
                key={`${item.company}-preview`}
                ref={(el) => {
                  imagesRef.current[idx] = el;
                }}
                className="absolute inset-0 flex h-full w-full origin-center items-center justify-center overflow-hidden bg-[#08080c]"
              >
                <Image
                  src={item.imgSrc}
                  width={1200}
                  height={800}
                  alt={item.imgAlt}
                  loading="lazy"
                  className={`h-full w-full ${
                    item.fit === 'contain' ? 'object-contain p-3.5' : 'object-cover'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

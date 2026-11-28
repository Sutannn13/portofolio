'use client';

import React, { useCallback, useRef, useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

export interface StackRevealCardProps {
  /** Monospace index label shown in the top-left corner, e.g. "01". */
  index: string;
  /** Primary engineering pillar title. */
  title: string;
  /** Capability bullet points shown at the bottom of the card. */
  items: readonly string[];
  /** Editorial backdrop image revealed on hover, focus, or active-in-view. */
  imageSrc: string;
  /** Descriptive alt text for the revealed editorial artwork. */
  imageAlt: string;
  /** Honest contextual destination label shown in the trailing action pill. */
  ctaLabel: string;
  /** Fallback href for progressive enhancement and link semantics. */
  href?: string;
  /** External reveal trigger (used for mobile/tablet active-in-view auto-reveal). */
  isRevealed?: boolean;
  /** Respects user prefers-reduced-motion setting. */
  reducedMotion?: boolean;
  /** Invoked when the user clicks the card to jump to the matching work slide. */
  onSelect?: () => void;
  className?: string;
}

/**
 * StackRevealCard — Machined dark-surface card with a cursor-tracked warm
 * orange border spotlight (#F16B0D → #E61416) and a feathered radial editorial
 * image reveal that keeps foreground typography legible at every state.
 */
export function StackRevealCard({
  index,
  title,
  items,
  imageSrc,
  imageAlt,
  ctaLabel,
  href = '#portfolio',
  isRevealed = false,
  reducedMotion = false,
  onSelect,
  className,
}: StackRevealCardProps) {
  const cardRef = useRef<HTMLAnchorElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const active = isHovered || isFocused || isRevealed;

  const updatePointerVars = useCallback(
    (e: React.PointerEvent<HTMLAnchorElement>) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      el.style.setProperty('--spot-x', `${x.toFixed(1)}px`);
      el.style.setProperty('--spot-y', `${y.toFixed(1)}px`);
    },
    [reducedMotion]
  );

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLAnchorElement>) => {
      if (e.pointerType === 'touch') return;
      updatePointerVars(e);
      setIsHovered(true);
    },
    [updatePointerVars]
  );

  const handlePointerLeave = useCallback(
    (e: React.PointerEvent<HTMLAnchorElement>) => {
      if (e.pointerType === 'touch') return;
      setIsHovered(false);
    },
    []
  );

  const handleFocus = useCallback(() => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--spot-x', '50%');
      el.style.setProperty('--spot-y', '28%');
    }
    setIsFocused(true);
  }, []);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (!onSelect) return;
      // Preserve native modifier-click behavior (open in new tab, etc.)
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      onSelect();
    },
    [onSelect]
  );

  return (
    <a
      ref={cardRef}
      href={href}
      data-active={active ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      onPointerEnter={handlePointerEnter}
      onPointerMove={updatePointerVars}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
      aria-label={`${title} — ${ctaLabel}`}
      className={cn(
        'stack-reveal-card group relative flex flex-col shrink-0 rounded-2xl p-px select-none',
        'bg-white/[0.11] text-white no-underline',
        'focus-visible:outline-2 focus-visible:outline-[#F16B0D] focus-visible:outline-offset-4',
        className
      )}
    >
      {/* Cursor-tracked 1px machined orange rim highlight */}
      <span
        aria-hidden="true"
        className="stack-reveal-card__rim pointer-events-none absolute inset-0 rounded-2xl"
      />

      {/* Inner surface shell */}
      <div className="stack-reveal-card__inner relative flex flex-1 w-full flex-col justify-between overflow-hidden rounded-[15px] bg-[#111111] p-5 sm:p-6 min-[1026px]:p-7">
        {/* Idle ambient top bevel sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(255,255,255,0.045)_0%,rgba(255,255,255,0.008)_38%,transparent_72%)]"
        />

        {/* Feathered radial-masked editorial image backdrop */}
        <div
          aria-hidden="true"
          className="stack-reveal-card__media pointer-events-none absolute inset-0 overflow-hidden"
        >
          <Image
            src={imageSrc}
            alt={imageAlt}
            fill
            sizes="(max-width: 639px) 86vw, (max-width: 1025px) 48vw, 30vw"
            className="stack-reveal-card__img object-cover object-center"
          />
          {/* Multi-stop readability scrim guarantees high text contrast */}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,7,7,0.34)_0%,rgba(7,7,7,0.16)_30%,rgba(7,7,7,0.78)_64%,rgba(7,7,7,0.97)_92%,#090909_100%)]" />
          {/* Subtle cursor-coupled warm specular glaze */}
          <div className="stack-reveal-card__glaze absolute inset-0" />
        </div>

        {/* Top Bar: index + trailing contextual action island */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <span
            className={cn(
              'font-mono text-xs tracking-[0.2em] tabular-nums transition-colors duration-300',
              active ? 'text-[#F16B0D]' : 'text-white/45'
            )}
          >
            {index}
          </span>

          <div className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'hidden sm:inline-block max-w-[175px] truncate rounded-full border px-3 py-1 text-[11px] font-medium tracking-wide whitespace-nowrap transition-all duration-300',
                active
                  ? 'translate-x-0 border-white/20 bg-black/65 text-white/95 opacity-100 backdrop-blur-md'
                  : 'translate-x-2 border-transparent bg-transparent text-white/0 opacity-0'
              )}
            >
              {ctaLabel}
            </span>

            <span
              className={cn(
                'flex size-10 min-[1026px]:size-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300',
                active
                  ? 'border-white bg-white text-[#070707] shadow-[0_8px_24px_-6px_rgba(241,107,13,0.45)]'
                  : 'border-white/20 bg-white/[0.03] text-white/80'
              )}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={cn(
                  'transition-transform duration-300 ease-out',
                  active ? 'translate-x-[1.5px] -translate-y-[1.5px]' : ''
                )}
              >
                <path d="M7 17 17 7" />
                <path d="M8 7h9v9" />
              </svg>
            </span>
          </div>
        </div>

        {/* Bottom Content Block */}
        <div className="relative z-10 mt-auto pt-8">
          <h3 className="flex min-h-[2.3em] items-end text-[clamp(1.25rem,2vw,1.875rem)] leading-[1.16] font-normal tracking-[-0.02em] text-white">
            {title}
          </h3>

          <div
            aria-hidden="true"
            className={cn(
              'my-3.5 h-px w-full transition-colors duration-300 min-[1026px]:my-4',
              active ? 'bg-gradient-to-r from-[#F16B0D]/70 via-white/20 to-transparent' : 'bg-white/12'
            )}
          />

          <ul className="space-y-1.5 sm:space-y-2">
            {items.map((item) => (
              <li
                key={item}
                className={cn(
                  'flex items-start gap-2.5 text-[clamp(0.84rem,0.98vw,0.97rem)] leading-snug transition-colors duration-300',
                  active ? 'text-white/92' : 'text-white/68'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-[0.42em] size-1.5 shrink-0 rounded-full transition-colors duration-300',
                    active ? 'bg-[#F16B0D]' : 'bg-white/35'
                  )}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Compact mobile CTA line visible below sm breakpoint */}
          <div
            className={cn(
              'mt-4 flex items-center gap-1.5 text-xs font-medium tracking-wide sm:hidden transition-opacity duration-300',
              active ? 'text-[#F16B0D] opacity-100' : 'text-white/45 opacity-70'
            )}
          >
            <span>{ctaLabel}</span>
            <span aria-hidden="true">&rarr;</span>
          </div>
        </div>
      </div>
    </a>
  );
}

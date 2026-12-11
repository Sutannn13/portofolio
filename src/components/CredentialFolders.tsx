'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { IconFolder } from '@/components/ui/icon-folder';
import { CERTS, TECH_GROUPS, TECH_TOOL_META, type Certification } from '@/content/credentials';
import {
  CERTIFICATE_FOLDER_ICONS,
  CERTIFICATE_TAGS,
  TECH_STACK_FOLDER_ICONS,
  TECH_STACK_TAGS,
} from '@/content/folder-data';

type FolderKey = 'certs' | 'stack';
type DrawerPhase = 'closed' | 'loading' | 'open' | 'closing';

interface DrawerState {
  activeFolder: FolderKey | null;
  phase: DrawerPhase;
  hasRevealed: boolean;
}

interface UnpackPlate {
  id: string;
  src: string;
  label: string;
  fit: 'cover' | 'contain';
  bgClass: string;
}

const UNPACK_DURATION_MS = 1500;
const RETRACT_DURATION_MS = 420;
const SWITCH_RETRACT_MS = 260;
const REDUCED_UNPACK_MS = 120;
const REDUCED_RETRACT_MS = 140;

const TOTAL_TOOLS = TECH_GROUPS.reduce((sum, group) => sum + group.items.length, 0);

function preloadFolderAssets(folder: FolderKey) {
  if (typeof window === 'undefined') return;
  const urls =
    folder === 'certs'
      ? CERTS.map((cert) => cert.imgSrc)
      : TECH_GROUPS.flatMap((group) =>
          group.items.map((name) => TECH_TOOL_META[name]?.iconSrc).filter(Boolean) as string[]
        );

  urls.forEach((src) => {
    const img = new window.Image();
    img.decoding = 'async';
    img.src = src;
  });
}

export default function CredentialFolders() {
  const [drawer, setDrawer] = useState<DrawerState>({
    activeFolder: null,
    phase: 'closed',
    hasRevealed: false,
  });
  const [unpackStep, setUnpackStep] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const phaseTimerRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<number | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const pendingFolderRef = useRef<FolderKey | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const certsBtnRef = useRef<HTMLButtonElement | null>(null);
  const stackBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const clearMotionTimers = useCallback(() => {
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
    if (tickIntervalRef.current !== null) {
      window.clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  const scheduleScrollRefresh = useCallback((delayMs: number) => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, delayMs);
  }, []);

  useEffect(() => {
    return () => {
      clearMotionTimers();
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, [clearMotionTimers]);

  const startUnpack = useCallback(
    (folder: FolderKey) => {
      clearMotionTimers();
      pendingFolderRef.current = null;
      preloadFolderAssets(folder);

      const itemCount = folder === 'certs' ? CERTS.length : TOTAL_TOOLS;
      const duration = reducedMotion ? REDUCED_UNPACK_MS : UNPACK_DURATION_MS;

      setUnpackStep(0);
      setDrawer({ activeFolder: folder, phase: 'loading', hasRevealed: false });
      scheduleScrollRefresh(380);

      if (!reducedMotion && itemCount > 1) {
        // Step through every real archive entry inside the 1.5s unpack window
        const stepMs = Math.max(95, Math.floor((duration - 180) / itemCount));
        let current = 0;
        tickIntervalRef.current = window.setInterval(() => {
          current += 1;
          if (current >= itemCount - 1) {
            setUnpackStep(itemCount - 1);
            if (tickIntervalRef.current !== null) {
              window.clearInterval(tickIntervalRef.current);
              tickIntervalRef.current = null;
            }
          } else {
            setUnpackStep(current);
          }
        }, stepMs);
      } else {
        setUnpackStep(Math.max(0, itemCount - 1));
      }

      phaseTimerRef.current = window.setTimeout(() => {
        clearMotionTimers();
        setDrawer({ activeFolder: folder, phase: 'open', hasRevealed: true });
        scheduleScrollRefresh(460);
      }, duration);
    },
    [clearMotionTimers, reducedMotion, scheduleScrollRefresh]
  );

  const startRetract = useCallback(
    (nextFolder: FolderKey | null = null) => {
      clearMotionTimers();
      setLightboxIdx(null);
      pendingFolderRef.current = nextFolder;

      const duration = reducedMotion
        ? REDUCED_RETRACT_MS
        : nextFolder
          ? SWITCH_RETRACT_MS
          : RETRACT_DURATION_MS;

      setDrawer((prev) =>
        prev.activeFolder ? { ...prev, phase: 'closing' } : prev
      );

      phaseTimerRef.current = window.setTimeout(() => {
        clearMotionTimers();
        const queued = pendingFolderRef.current;
        pendingFolderRef.current = null;

        if (queued) {
          startUnpack(queued);
        } else {
          setDrawer({ activeFolder: null, phase: 'closed', hasRevealed: false });
          scheduleScrollRefresh(120);
        }
      }, duration);
    },
    [clearMotionTimers, reducedMotion, scheduleScrollRefresh, startUnpack]
  );

  const handleSelectFolder = useCallback(
    (key: FolderKey) => {
      if (drawer.phase === 'closed') {
        startUnpack(key);
        return;
      }

      if (drawer.activeFolder === key) {
        if (drawer.phase === 'closing') {
          startUnpack(key);
        } else {
          startRetract(null);
        }
        return;
      }

      // Switching directly between folders retracts briefly unless still mid-unpack
      if (drawer.phase === 'loading') {
        startUnpack(key);
      } else {
        startRetract(key);
      }
    },
    [drawer.activeFolder, drawer.phase, startRetract, startUnpack]
  );

  const handleCloseDrawer = useCallback(() => {
    const returnFocusTo = drawer.activeFolder === 'certs' ? certsBtnRef.current : stackBtnRef.current;
    startRetract(null);
    returnFocusTo?.focus();
  }, [drawer.activeFolder, startRetract]);

  useEffect(() => {
    if (drawer.phase === 'closed' && lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxIdx !== null) {
        if (e.key === 'Escape') {
          setLightboxIdx(null);
          lastTriggerRef.current?.focus();
        } else if (e.key === 'ArrowRight') {
          setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % CERTS.length));
        } else if (e.key === 'ArrowLeft') {
          setLightboxIdx((prev) =>
            prev === null ? null : (prev - 1 + CERTS.length) % CERTS.length
          );
        }
        return;
      }

      if (e.key === 'Escape' && drawer.phase !== 'closing') {
        handleCloseDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawer.phase, handleCloseDrawer, lightboxIdx]);

  const isDrawerMounted = drawer.phase !== 'closed' && drawer.activeFolder !== null;
  const isDrawerExpanded = drawer.phase === 'loading' || drawer.phase === 'open';
  const isClosing = drawer.phase === 'closing';

  // On stacked mobile layouts (< 860px), bring the archive tray into view when opening the top folder
  useEffect(() => {
    if (drawer.phase !== 'loading' || typeof window === 'undefined' || window.innerWidth >= 860) {
      return;
    }
    const timer = window.setTimeout(() => {
      const tray = document.getElementById('credentials-archive-tray');
      if (!tray) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      tray.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [drawer.phase, drawer.activeFolder]);

  const isCertsActive = drawer.activeFolder === 'certs' && isDrawerExpanded;
  const isStackActive = drawer.activeFolder === 'stack' && isDrawerExpanded;

  const unpackLabels = useMemo(
    () =>
      drawer.activeFolder === 'certs'
        ? CERTS.map((cert) => cert.title)
        : TECH_GROUPS.flatMap((group) => group.items),
    [drawer.activeFolder]
  );

  const unpackPlates = useMemo<UnpackPlate[]>(() => {
    if (drawer.activeFolder === 'certs') {
      return CERTS.slice(0, 5).map((cert) => ({
        id: cert.title,
        src: cert.imgSrc,
        label: cert.title.split(' - ')[0],
        fit: cert.fit === 'cover' ? 'cover' : 'contain',
        bgClass: 'bg-surface-well',
      }));
    }

    return TECH_STACK_FOLDER_ICONS.map((icon) => ({
      id: icon.label ?? icon.src ?? 'tool',
      src: icon.src ?? '',
      label: icon.label ?? '',
      fit: 'contain',
      bgClass: 'bg-surface-well',
    }));
  }, [drawer.activeFolder]);

  const activeCert = lightboxIdx !== null ? CERTS[lightboxIdx] : null;

  return (
    <section
      id="credentials"
      aria-labelledby="credentials-heading"
      className="relative w-full scroll-mt-24 overflow-x-clip bg-surface-obsidian pt-14 pb-20 text-foreground sm:pt-16 sm:pb-24 min-[1025px]:pt-[5vw] min-[1025px]:pb-[8vw]"
    >
      <div className="w-full pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] min-[1025px]:px-[4vw]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 sm:pb-8 min-[900px]:flex-row min-[900px]:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">
              Interactive Showcase
            </p>
            <h2
              id="credentials-heading"
              className="mt-2 text-balance text-[clamp(1.85rem,3.3vw,3.1rem)] font-normal leading-[1.12] tracking-[-0.025em] text-foreground"
            >
              Artifacts &amp; Tech Folders
            </h2>
          </div>

          <div className="flex flex-col gap-1 min-[900px]:items-end">
            <p className="font-mono text-xs tabular-nums tracking-[0.05em] text-ink-muted">
              02 Folders · {String(CERTS.length).padStart(2, '0')} Certificates ·{' '}
              {String(TOTAL_TOOLS).padStart(2, '0')} Tools
            </p>
            <p className="text-sm text-ink-secondary">
              Select a folder to unpack files or click again to retract.
            </p>
          </div>
        </div>

        {/* Two physical interactive folders */}
        <div className="grid grid-cols-1 justify-items-center gap-10 pt-10 min-[860px]:grid-cols-2 min-[860px]:gap-10 lg:gap-20 min-[1025px]:pt-[3vw]">
          <div
            className={`flex w-full max-w-[420px] flex-col items-center transition-opacity duration-300 ${
              isStackActive ? 'opacity-65 hover:opacity-100' : 'opacity-100'
            }`}
          >
            <IconFolder
              title="Certificates"
              tags={CERTIFICATE_TAGS}
              icons={CERTIFICATE_FOLDER_ICONS}
              theme="dark"
              spread={38}
              showPill={true}
              open={isCertsActive}
              onOpenChange={() => handleSelectFolder('certs')}
            />
            <button
              ref={certsBtnRef}
              type="button"
              onClick={() => handleSelectFolder('certs')}
              aria-expanded={isCertsActive}
              aria-controls="credentials-archive-tray"
              className={`mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-medium transition-[border-color,background-color,color,transform] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-obsidian ${
                isCertsActive
                  ? 'border-accent/70 bg-surface-accent-tint text-accent-soft'
                  : 'border-white/15 bg-surface-tile text-ink-secondary hover:border-white/35 hover:text-foreground'
              }`}
            >
              <span>
                {drawer.activeFolder === 'certs' && drawer.phase === 'loading'
                  ? 'Unpacking certificates'
                  : isCertsActive
                    ? 'Retract certificate files'
                    : 'Open certificate files'}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isCertsActive ? 'text-accent-soft' : 'text-ink-muted'
                }`}
              >
                {String(CERTS.length).padStart(2, '0')}
              </span>
              <ChevronStateIcon rotated={isCertsActive} />
            </button>

            <span
              aria-hidden="true"
              className={`mt-3 hidden h-7 w-px origin-top bg-gradient-to-b from-accent/80 to-white/15 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none min-[860px]:block ${
                isCertsActive ? 'scale-y-100' : 'scale-y-0'
              }`}
            />
          </div>

          <div
            className={`flex w-full max-w-[420px] flex-col items-center transition-opacity duration-300 ${
              isCertsActive ? 'opacity-65 hover:opacity-100' : 'opacity-100'
            }`}
          >
            <IconFolder
              title="Tech Stack & AI"
              tags={TECH_STACK_TAGS}
              icons={TECH_STACK_FOLDER_ICONS}
              theme="dark"
              spread={38}
              showPill={true}
              open={isStackActive}
              onOpenChange={() => handleSelectFolder('stack')}
            />
            <button
              ref={stackBtnRef}
              type="button"
              onClick={() => handleSelectFolder('stack')}
              aria-expanded={isStackActive}
              aria-controls="credentials-archive-tray"
              className={`mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-medium transition-[border-color,background-color,color,transform] duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-obsidian ${
                isStackActive
                  ? 'border-accent/70 bg-surface-accent-tint text-accent-soft'
                  : 'border-white/15 bg-surface-tile text-ink-secondary hover:border-white/35 hover:text-foreground'
              }`}
            >
              <span>
                {drawer.activeFolder === 'stack' && drawer.phase === 'loading'
                  ? 'Indexing tech stack'
                  : isStackActive
                    ? 'Retract tech breakdown'
                    : 'Open tech breakdown'}
              </span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isStackActive ? 'text-accent-soft' : 'text-ink-muted'
                }`}
              >
                {String(TOTAL_TOOLS).padStart(2, '0')}
              </span>
              <ChevronStateIcon rotated={isStackActive} />
            </button>

            <span
              aria-hidden="true"
              className={`mt-3 hidden h-7 w-px origin-top bg-gradient-to-b from-accent/80 to-white/15 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none min-[860px]:block ${
                isStackActive ? 'scale-y-100' : 'scale-y-0'
              }`}
            />
          </div>
        </div>

        {/* Collapsible archive tray with smooth unfold and reverse retract */}
        <div
          id="credentials-archive-tray"
          className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isDrawerExpanded
              ? 'mt-5 grid-rows-[1fr] opacity-100 min-[860px]:mt-0'
              : 'mt-0 grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="min-h-0">
            {isDrawerMounted && drawer.activeFolder && (
              <div
                role="region"
                aria-live="polite"
                aria-label={
                  drawer.activeFolder === 'certs' ? 'Certificates and awards' : 'Tech stack and AI'
                }
                className="relative overflow-hidden rounded-2xl bg-surface-tray p-5 ring-1 ring-inset ring-white/[0.08] sm:p-7 min-[1025px]:p-8"
              >
                {/* Top optical sweep hairline timed to 1.5s during unpack */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-white/[0.06]"
                >
                  {drawer.phase === 'loading' && (
                    <span
                      key={`sweep-${drawer.activeFolder}`}
                      className="folder-sweep-bar block h-full w-full bg-accent"
                    />
                  )}
                  {drawer.phase === 'open' && (
                    <span
                      className={`block h-full w-full bg-accent/65 transition-transform duration-300 min-[860px]:w-1/2 ${
                        drawer.activeFolder === 'stack'
                          ? 'min-[860px]:translate-x-full'
                          : 'translate-x-0'
                      }`}
                    />
                  )}
                </div>

                <DrawerHeader
                  title={
                    drawer.activeFolder === 'certs'
                      ? 'Certificates & Awards'
                      : 'Tech Stack & AI Tooling'
                  }
                  countLabel={
                    drawer.activeFolder === 'certs'
                      ? `${String(CERTS.length).padStart(2, '0')} verified files`
                      : `${String(TOTAL_TOOLS).padStart(2, '0')} production tools`
                  }
                  statusLabel={drawer.phase === 'loading' ? 'Unpacking' : null}
                  onClose={handleCloseDrawer}
                />

                {!drawer.hasRevealed ? (
                  <FolioUnpackStage
                    folder={drawer.activeFolder}
                    plates={unpackPlates}
                    labels={unpackLabels}
                    step={unpackStep}
                    closing={isClosing}
                  />
                ) : drawer.activeFolder === 'certs' ? (
                  <CertificatesGrid
                    items={CERTS}
                    closing={isClosing}
                    onInspect={(index, btnEl) => {
                      lastTriggerRef.current = btnEl;
                      setLightboxIdx(index);
                    }}
                  />
                ) : (
                  <TechStackMatrix closing={isClosing} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Accessible certificate lightbox */}
      {activeCert && lightboxIdx !== null && (
        <CertificateLightbox
          cert={activeCert}
          index={lightboxIdx}
          total={CERTS.length}
          onClose={() => {
            setLightboxIdx(null);
            lastTriggerRef.current?.focus();
          }}
          onPrev={() => setLightboxIdx((lightboxIdx - 1 + CERTS.length) % CERTS.length)}
          onNext={() => setLightboxIdx((lightboxIdx + 1) % CERTS.length)}
        />
      )}
    </section>
  );
}

function ChevronStateIcon({ rotated }: { rotated: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        rotated ? 'rotate-180' : 'rotate-0'
      }`}
    >
      <path
        d="M2.5 4.5L6 8L9.5 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M2 2l10 10M12 2L2 12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DrawerHeader({
  title,
  countLabel,
  statusLabel,
  onClose,
}: {
  title: string;
  countLabel: string;
  statusLabel: string | null;
  onClose: () => void;
}) {
  return (
    <div className="mb-6 flex items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-medium tracking-[-0.015em] text-foreground sm:text-xl">
            {title}
          </h3>
          {statusLabel ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-accent-soft">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              {statusLabel}
            </span>
          ) : (
            <span className="font-mono text-xs tabular-nums text-ink-muted">{countLabel}</span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Retract and close folder"
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-surface-tile text-ink-secondary transition-[border-color,background-color,color,transform] duration-200 hover:border-accent/65 hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-tray"
      >
        <CloseIcon />
      </button>
    </div>
  );
}

function FolioUnpackStage({
  folder,
  plates,
  labels,
  step,
  closing,
}: {
  folder: FolderKey;
  plates: UnpackPlate[];
  labels: string[];
  step: number;
  closing: boolean;
}) {
  const total = labels.length;
  const clampedStep = Math.min(Math.max(step, 0), Math.max(0, total - 1));
  const currentLabel = labels[clampedStep] ?? '';
  const centerIndex = (plates.length - 1) / 2;

  return (
    <div
      className={`flex min-h-[250px] flex-col items-center justify-center gap-8 py-6 sm:min-h-[270px] md:flex-row md:gap-14 ${
        closing ? 'folder-item-retract' : 'folio-deck-stage'
      }`}
    >
      {/* Kinetic physical folio deck riffling real plates from the selected folder */}
      <div
        className="relative h-[132px] w-[230px] shrink-0 sm:w-[256px]"
        aria-hidden="true"
      >
        {plates.map((plate, idx) => {
          const offset = idx - centerIndex;
          const x = Math.round(offset * 34);
          const y = Math.round(Math.abs(offset) * 5);
          const rot = Math.round(offset * 6);
          const styleVars = {
            '--plate-idx': idx,
            '--plate-x': `${x}px`,
            '--plate-y': `${y}px`,
            '--plate-rot': `${rot}deg`,
          } as React.CSSProperties;

          return (
            <div
              key={plate.id}
              style={styleVars}
              className={`folio-plate absolute top-6 left-1/2 -ml-[42px] overflow-hidden rounded-xl ring-1 ring-white/20 shadow-[0_14px_28px_rgba(0,0,0,0.6)] ${
                folder === 'certs' ? 'h-[98px] w-[84px]' : 'h-[84px] w-[84px]'
              } ${plate.bgClass}`}
            >
              <Image
                src={plate.src}
                alt=""
                width={84}
                height={folder === 'certs' ? 98 : 84}
                className={
                  plate.fit === 'cover'
                    ? 'h-full w-full object-cover'
                    : folder === 'certs'
                      ? 'h-full w-full object-contain p-1.5'
                      : 'h-full w-full object-contain p-4'
                }
              />
            </div>
          );
        })}
      </div>

      {/* Live factual index readout ticking across the real items */}
      <div className="flex w-full max-w-[360px] flex-col items-center text-center md:items-start md:text-left">
        <div className="flex items-baseline gap-2 font-mono tabular-nums">
          <span className="text-3xl font-normal tracking-[-0.03em] text-foreground sm:text-4xl">
            {String(clampedStep + 1).padStart(2, '0')}
          </span>
          <span className="text-base text-ink-muted">
            / {String(total).padStart(2, '0')}
          </span>
        </div>

        <p
          key={`${folder}-${clampedStep}`}
          className="folder-readout-tick mt-2 min-h-[24px] max-w-full truncate text-sm font-medium text-ink-strong sm:text-[15px]"
        >
          {currentLabel}
        </p>

        {/* Per-item factual tick rail */}
        <div className="mt-4 flex w-full max-w-[260px] items-center gap-1.5" aria-hidden="true">
          {labels.map((label, idx) => (
            <span
              key={label}
              className={`h-[3px] flex-1 rounded-full transition-colors duration-200 ${
                idx <= clampedStep ? 'bg-accent' : 'bg-white/15'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function CertificatesGrid({
  items,
  closing,
  onInspect,
}: {
  items: Certification[];
  closing: boolean;
  onInspect: (index: number, triggerEl: HTMLButtonElement) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((cert, idx) => {
        const animVars = {
          '--item-idx': idx,
          '--item-rev': Math.max(0, items.length - 1 - idx),
        } as React.CSSProperties;

        return (
          <button
            key={cert.title}
            type="button"
            style={animVars}
            onClick={(e) => onInspect(idx, e.currentTarget)}
            className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl bg-surface-tile text-left ring-1 ring-inset ring-white/[0.08] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:ring-white/25 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface-tray ${
              closing ? 'folder-item-retract' : 'folder-item-deal'
            }`}
          >
            <div
              className={`relative aspect-[4/3] w-full overflow-hidden ${
                cert.fit === 'cover' ? 'bg-surface-well' : 'bg-surface-obsidian'
              }`}
            >
              <Image
                src={cert.imgSrc}
                alt={cert.title}
                fill
                sizes="(max-width: 640px) 90vw, (max-width: 1024px) 44vw, 28vw"
                className={
                  cert.fit === 'cover'
                    ? 'object-cover object-[50%_26%] transition-transform duration-300 ease-out group-hover:scale-[1.03]'
                    : 'object-contain p-3 transition-transform duration-300 ease-out group-hover:scale-[1.02]'
                }
              />
            </div>

            <div className="flex flex-1 flex-col justify-between gap-2 border-t border-white/[0.07] p-4">
              <p className="text-sm font-medium leading-snug text-foreground transition-colors duration-200 group-hover:text-accent-soft">
                {cert.title}
              </p>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] leading-relaxed text-ink-muted">{cert.meta}</p>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function TechStackMatrix({ closing }: { closing: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
      {TECH_GROUPS.map((group, groupIdx) => {
        const groupOffset = TECH_GROUPS.slice(0, groupIdx).reduce(
          (sum, g) => sum + g.items.length,
          0
        );

        return (
          <div key={group.label}>
            <div className="mb-4 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <h4 className="font-mono text-xs uppercase tracking-[0.12em] text-ink-muted">
                {group.label}
              </h4>
              <span className="font-mono text-xs tabular-nums text-ink-muted">
                {String(group.items.length).padStart(2, '0')}
              </span>
            </div>

            <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
              {group.items.map((name, itemIdx) => {
                const currentIdx = groupOffset + itemIdx;
                const meta = TECH_TOOL_META[name];
                const animVars = {
                  '--item-idx': currentIdx,
                  '--item-rev': Math.max(0, TOTAL_TOOLS - 1 - currentIdx),
                } as React.CSSProperties;

                return (
                  <li
                    key={name}
                    style={animVars}
                    className={`flex items-center gap-3.5 rounded-xl bg-surface-tile px-3.5 py-3 ring-1 ring-inset ring-white/[0.08] ${
                      closing ? 'folder-item-retract' : 'folder-item-deal'
                    }`}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-well p-2 ring-1 ring-inset ring-white/[0.08]">
                      {meta?.iconSrc ? (
                        <Image
                          src={meta.iconSrc}
                          alt=""
                          width={24}
                          height={24}
                          className={`h-6 w-6 object-contain ${meta.iconClassName ?? ''}`}
                        />
                      ) : (
                        <span className="font-mono text-xs text-ink-secondary">
                          {name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </span>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{name}</p>
                      {meta?.role && (
                        <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                          {meta.role}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function CertificateLightbox({
  cert,
  index,
  total,
  onClose,
  onPrev,
  onNext,
}: {
  cert: Certification;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cert.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm sm:p-6"
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-surface-tray ring-1 ring-white/15">
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-3.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground sm:text-base">
              {cert.title}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">{cert.meta}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="mr-1 font-mono text-xs tabular-nums text-ink-muted">
              {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous certificate"
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-surface-tile text-ink-strong transition-colors hover:border-white/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M10 3.5L5.5 8L10 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next certificate"
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-surface-tile text-ink-strong transition-colors hover:border-white/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M6 3.5L10.5 8L6 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close certificate preview"
              className="flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-surface-tile text-ink-strong transition-colors hover:border-accent/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="relative aspect-[16/10] w-full bg-surface-obsidian">
          <Image
            src={cert.imgSrc}
            alt={cert.title}
            fill
            sizes="(max-width: 1024px) 95vw, 880px"
            className="object-contain p-4"
          />
        </div>
      </div>
    </div>
  );
}

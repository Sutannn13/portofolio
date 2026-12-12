'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Copy from './Copy';
import HoldChargeButton from './HoldChargeButton';
import { usePagePullTransition } from './PagePullTransition';
import {
  fetchGitHubDashboardData,
  formatRelativeTime,
  LANGUAGE_COLORS,
  normalizeProgrammingLanguage,
  VERIFIED_GITHUB_FALLBACK,
  type ContributionDay,
  type GitHubDashboardData,
  type GitHubRepository,
} from '@/content/github-activity';
import SegmentedControl, { type TabOption } from './SegmentedControl';
import LanguageIcon, { hasLanguageIcon } from './LanguageIcon';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

export type RepoTab = 'all' | 'code' | 'commits';

const REPO_TABS: readonly TabOption<RepoTab>[] = [
  { id: 'all', label: 'All' },
  { id: 'code', label: 'Code & Forks' },
  { id: 'commits', label: 'Commits' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DEFAULT_VISIBLE_EVENTS = 5;
const DEFAULT_VISIBLE_REPOS = 8;

type TransitionWindow = Window & { __pptInFlight?: boolean };

function formatCompanyLabel(company: string | null): string | null {
  if (!company) return null;
  const trimmed = company.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/^@/, '').toLowerCase();
  if (normalized === 'universitasbinasaranainformatika') {
    return 'Universitas Bina Sarana Informatika';
  }
  return trimmed.replace(/^@/, '');
}

function getLanguageColor(language: string | null): string {
  if (!language) return '#71717A';
  return LANGUAGE_COLORS[language] ?? '#F16B0D';
}

const HEATMAP_CELL = 11;
const HEATMAP_GAP = 3;
const HEATMAP_STEP = HEATMAP_CELL + HEATMAP_GAP;
const HEATMAP_R = 2.5;
const HEATMAP_LABEL_H = 18;
const HEATMAP_LEVEL_FILLS = [
  'rgba(255, 255, 255, 0.05)',
  'rgba(241, 107, 13, 0.30)',
  'rgba(241, 107, 13, 0.55)',
  'rgba(241, 107, 13, 0.80)',
  '#F16B0D',
] as const;

const ContributionHeatmap = memo(function ContributionHeatmap({
  contributions,
  totalContributions,
}: {
  contributions: readonly ContributionDay[];
  totalContributions: number;
}) {
  const { width, height, monthMarkers, paths } = useMemo(() => {
    const weeks: ContributionDay[][] = [];
    for (let i = 0; i < contributions.length; i += 7) {
      weeks.push(contributions.slice(i, i + 7));
    }

    const rawMarkers: Array<{ label: string; colIndex: number }> = [];
    let lastMonth = -1;
    weeks.forEach((week, idx) => {
      const firstDay = week[0];
      if (!firstDay) return;
      const m = Number(firstDay.date.slice(5, 7)) - 1;
      if (m !== lastMonth) {
        rawMarkers.push({ label: MONTHS[m] || '', colIndex: idx });
        lastMonth = m;
      }
    });

    // Drop the leading partial-month label when the next month arrives within 3 columns (prevents "NovDec" collisions)
    const filteredMarkers = [...rawMarkers];
    if (
      filteredMarkers.length >= 2 &&
      filteredMarkers[1].colIndex - filteredMarkers[0].colIndex < 3
    ) {
      filteredMarkers.shift();
    }

    const markers: Array<{ label: string; colIndex: number }> = [];
    let lastKeptCol = -10;
    for (const marker of filteredMarkers) {
      if (marker.colIndex - lastKeptCol >= 3) {
        markers.push(marker);
        lastKeptCol = marker.colIndex;
      }
    }

    const levelPaths = ['', '', '', '', ''];
    const inner = HEATMAP_CELL - 2 * HEATMAP_R;

    weeks.forEach((week, wIdx) => {
      const x = wIdx * HEATMAP_STEP;
      week.forEach((day, dIdx) => {
        const y = HEATMAP_LABEL_H + dIdx * HEATMAP_STEP;
        const lvl = Math.min(4, Math.max(0, day.level));
        levelPaths[lvl] +=
          `M${x + HEATMAP_R},${y}h${inner}a${HEATMAP_R},${HEATMAP_R} 0 0 1 ${HEATMAP_R},${HEATMAP_R}v${inner}a${HEATMAP_R},${HEATMAP_R} 0 0 1 ${-HEATMAP_R},${HEATMAP_R}h${-inner}a${HEATMAP_R},${HEATMAP_R} 0 0 1 ${-HEATMAP_R},${-HEATMAP_R}v${-inner}a${HEATMAP_R},${HEATMAP_R} 0 0 1 ${HEATMAP_R},${-HEATMAP_R}z`;
      });
    });

    const svgWidth = Math.max(1, weeks.length) * HEATMAP_STEP - HEATMAP_GAP;
    const svgHeight = HEATMAP_LABEL_H + 7 * HEATMAP_STEP - HEATMAP_GAP;

    return {
      width: svgWidth,
      height: svgHeight,
      monthMarkers: markers,
      paths: levelPaths,
    };
  }, [contributions]);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Contribution graph showing ${totalContributions} contributions over the past 52 weeks`}
      className="block h-auto w-full min-w-[600px] sm:min-w-0"
    >
      <g>
        {monthMarkers.map((m) => (
          <text
            key={`${m.label}-${m.colIndex}`}
            x={m.colIndex * HEATMAP_STEP}
            y={11}
            fill="rgba(255,255,255,0.42)"
            fontSize="10"
          >
            {m.label}
          </text>
        ))}
      </g>
      {paths.map((d, idx) =>
        d ? <path key={idx} d={d} fill={HEATMAP_LEVEL_FILLS[idx]} /> : null
      )}
    </svg>
  );
});

function GitHubIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
    </svg>
  );
}

function LockIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3.25" y="7.25" width="9.5" height="6.5" rx="1.75" />
      <path d="M5.25 7.25V5.25a2.75 2.75 0 0 1 5.5 0v2" />
    </svg>
  );
}

function ForkIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="4.5" cy="3.5" r="1.75" />
      <circle cx="11.5" cy="3.5" r="1.75" />
      <circle cx="8" cy="12.5" r="1.75" />
      <path d="M4.5 5.25v1.25c0 1.4 3.5 1.6 3.5 4.25" />
      <path d="M11.5 5.25v1.25c0 1.4-3.5 1.6-3.5 4.25" />
    </svg>
  );
}

function RepoIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 2.75A1.5 1.5 0 0 1 4.5 1.25h8a.5.5 0 0 1 .5.5v11.75a.5.5 0 0 1-.5.5h-8A1.5 1.5 0 0 1 3 12.5V2.75Z" />
      <path d="M3 12.25A1.5 1.5 0 0 1 4.5 10.75H13" />
      <path d="M6.5 1.5v3.75l1.25-.9 1.25.9V1.5" />
    </svg>
  );
}

function PeopleIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="6" cy="5.25" r="2.25" />
      <path d="M1.75 13.5c.35-2.25 2.05-3.5 4.25-3.5s3.9 1.25 4.25 3.5" />
      <circle cx="11.25" cy="6" r="1.75" />
      <path d="M11.25 10.25c1.55 0 2.75.95 3 2.75" />
    </svg>
  );
}

function StarIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 1.5l1.94 3.93 4.34.63-3.14 3.06.74 4.32L8 11.4l-3.88 2.04.74-4.32L1.72 6.06l4.34-.63L8 1.5Z" />
    </svg>
  );
}

function ArrowUpRightIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4.5 11.5L11.5 4.5" />
      <path d="M5.5 4.5h6v6" />
    </svg>
  );
}

function SearchIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="7.25" cy="7.25" r="4.75" />
      <path d="M10.75 10.75L14 14" />
    </svg>
  );
}

const DIGIT_REEL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const LIVE_WAVE_PHASES: readonly (readonly [number, number, number])[] = [
  [0.42, 0.96, 0.58],
  [0.86, 0.44, 0.92],
  [0.52, 0.88, 0.42],
  [0.94, 0.62, 0.78],
];

interface LiveClockParts {
  hours: string;
  minutes: string;
  seconds: string;
  secondNum: number;
  nowMs: number;
  tz: string;
}

function readLocalClockParts(now: Date): LiveClockParts {
  const pad = (n: number) => String(n).padStart(2, '0');
  let tz = '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(now);
    const rawTz = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    tz = rawTz.replace(/^GMT([+-]\d+)$/, 'UTC$1');
  } catch {
    tz = '';
  }
  const sec = now.getSeconds();
  return {
    hours: pad(now.getHours()),
    minutes: pad(now.getMinutes()),
    seconds: pad(sec),
    secondNum: sec,
    nowMs: now.getTime(),
    tz,
  };
}

function formatSyncAge(syncedAtIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - Date.parse(syncedAtIso)) / 1000));
  if (Number.isNaN(diffSec) || diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ago`;
}

// Mechanical 0-9 vertical drum digit (GPU transform only, zero layout shift, HMR-proof)
const ChronoDigit = memo(function ChronoDigit({
  value,
  accent = false,
}: {
  value: number;
  accent?: boolean;
}) {
  const safeDigit = Math.min(9, Math.max(0, value));
  return (
    <span
      aria-hidden="true"
      className="relative inline-block h-[1.25em] w-[1ch] overflow-hidden align-top"
    >
      <span
        className={`flex flex-col items-center leading-[1.25em] will-change-transform motion-reduce:transition-none ${
          accent ? 'text-[#FF9B54]' : 'text-[#F4F4F5]'
        }`}
        style={{
          transform: `translate3d(0, -${safeDigit * 10}%, 0)`,
          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {DIGIT_REEL.map((n) => (
          <span key={n} className="block h-[1.25em]">
            {n}
          </span>
        ))}
      </span>
    </span>
  );
});

// Frameless editorial Swiss horology bar: 1-second wall-clock ticks stay isolated from parent dashboard
const LiveTelemetryConsole = memo(function LiveTelemetryConsole({
  isLive,
  isSyncing,
  includesPrivate,
  syncedAt,
}: {
  isLive: boolean;
  isSyncing: boolean;
  includesPrivate: boolean;
  syncedAt: string;
}) {
  const [clock, setClock] = useState<LiveClockParts | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let timerId: number | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      if (document.visibilityState === 'visible') {
        setClock(readLocalClockParts(new Date()));
      }
      const delay = 1000 - (Date.now() % 1000) + 12;
      timerId = window.setTimeout(tick, delay);
    };

    tick();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setClock(readLocalClockParts(new Date()));
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const statusLabel = isSyncing ? 'Syncing' : isLive ? 'Live' : 'Snapshot';
  const scopeLabel = isSyncing
    ? 'GitHub API'
    : includesPrivate
    ? 'Public & private'
    : isLive
    ? 'Auto-sync'
    : 'Cached';

  const waveBars =
    !isLive && !isSyncing
      ? ([0.38, 0.56, 0.38] as const)
      : LIVE_WAVE_PHASES[(clock?.secondNum ?? 0) % LIVE_WAVE_PHASES.length];

  const syncAgeText = clock ? formatSyncAge(syncedAt, clock.nowMs) : scopeLabel;
  const colonBeat = clock ? clock.secondNum % 2 === 0 : true;

  const h0 = clock ? Number(clock.hours[0]) : 0;
  const h1 = clock ? Number(clock.hours[1]) : 0;
  const m0 = clock ? Number(clock.minutes[0]) : 0;
  const m1 = clock ? Number(clock.minutes[1]) : 0;
  const s0 = clock ? Number(clock.seconds[0]) : 0;
  const s1 = clock ? Number(clock.seconds[1]) : 0;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="hidden shrink-0 items-center gap-5 select-none md:inline-flex"
    >
      {/* Editorial live signal register (single brand accent #F16B0D, zero boxy wrapper or green dot) */}
      <div className="inline-flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="inline-flex h-[11px] -translate-y-[0.5px] items-end gap-[2px]"
        >
          {waveBars.map((ratio, barIdx) => (
            <span
              key={barIdx}
              className="block h-full w-[1.75px] rounded-full motion-reduce:transition-none"
              style={{
                backgroundColor: hovered || isSyncing ? '#FF9B54' : '#F16B0D',
                opacity: !isLive && !isSyncing ? 0.45 : hovered ? 1 : 0.9,
                transformOrigin: 'bottom center',
                transform: `scaleY(${ratio})`,
                transition: `transform ${isSyncing ? 260 : 540}ms cubic-bezier(0.22, 1, 0.36, 1) ${barIdx * 45}ms, background-color 220ms ease, opacity 220ms ease`,
              }}
            />
          ))}
        </span>

        <span
          role="status"
          aria-live="polite"
          className="text-[13px] font-medium tracking-[-0.015em] transition-colors duration-200"
          style={{ color: isSyncing ? '#FF9B54' : '#FFFFFF' }}
        >
          {statusLabel}
        </span>

        <span aria-hidden="true" className="h-[3px] w-[3px] rounded-full bg-white/25" />

        {/* Hover kinetic swap: reveals exact last-synced age cleanly with zero layout jump */}
        <span className="grid overflow-hidden text-[13px] leading-[1.35] tracking-[-0.01em]">
          <span
            className="[grid-area:1/1] inline-flex items-center gap-1.5 text-[#A1A1AA] motion-reduce:transition-none"
            style={{
              transform: hovered ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 0, 0)',
              opacity: hovered ? 0 : 1,
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
            }}
          >
            {includesPrivate && <LockIcon className="h-3 w-3 shrink-0 text-[#FF9B54]" />}
            <span>{scopeLabel}</span>
          </span>
          <span
            aria-hidden={!hovered}
            className="[grid-area:1/1] inline-flex items-center whitespace-nowrap text-[#D4D4D8] motion-reduce:transition-none"
            style={{
              transform: hovered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
              opacity: hovered ? 1 : 0,
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
            }}
          >
            {syncAgeText}
          </span>
        </span>
      </div>

      {/* Hairline studio rule */}
      <span aria-hidden="true" className="h-3.5 w-px bg-white/[0.12]" />

      {/* Mechanical rolling-drum live chronometer */}
      <time
        aria-label="Current local live time"
        className="inline-flex items-baseline font-mono text-[13px] font-medium tabular-nums"
      >
        {clock ? (
          <>
            <span className="sr-only">
              {clock.hours}:{clock.minutes}:{clock.seconds}
              {clock.tz ? ` ${clock.tz}` : ''}
            </span>
            <span className="inline-flex items-center tracking-[0.02em]">
              <ChronoDigit value={h0} />
              <ChronoDigit value={h1} />
              <span
                aria-hidden="true"
                className="mx-[1.5px] leading-[1.25em] text-white transition-opacity duration-300 motion-reduce:transition-none"
                style={{ opacity: colonBeat ? 0.52 : 0.2 }}
              >
                :
              </span>
              <ChronoDigit value={m0} />
              <ChronoDigit value={m1} />
              <span
                aria-hidden="true"
                className="mx-[1.5px] leading-[1.25em] text-white transition-opacity duration-300 motion-reduce:transition-none"
                style={{ opacity: colonBeat ? 0.52 : 0.2 }}
              >
                :
              </span>
              <ChronoDigit value={s0} accent />
              <ChronoDigit value={s1} accent />
            </span>
            {clock.tz && (
              <span
                aria-hidden="true"
                className="ml-2 hidden text-[11px] font-normal tracking-[0.06em] text-[#A1A1AA] xl:inline"
              >
                {clock.tz}
              </span>
            )}
          </>
        ) : (
          <span className="tracking-[0.04em] text-[#A1A1AA]">--:--:--</span>
        )}
      </time>
    </div>
  );
});

export default function GitHubActivityView() {
  const { triggerPagePull, isPulling } = usePagePullTransition();

  const [data, setData] = useState<GitHubDashboardData>(VERIFIED_GITHUB_FALLBACK);
  const [isSyncing, setIsSyncing] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<RepoTab>('all');
  const [langFilter, setLangFilter] = useState<string>('All');
  const [repoQuery, setRepoQuery] = useState<string>('');
  const [chargedRepoId, setChargedRepoId] = useState<number | null>(null);
  const [hoveredStatIndex, setHoveredStatIndex] = useState<number | null>(null);
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [hoveredRepoRowId, setHoveredRepoRowId] = useState<number | null>(null);
  const [ctaHovered, setCtaHovered] = useState<boolean>(false);
  const [bentoSpotlightOn, setBentoSpotlightOn] = useState<boolean>(false);
  const [latestPushHovered, setLatestPushHovered] = useState<boolean>(false);
  const [showAllEvents, setShowAllEvents] = useState<boolean>(false);
  const [showAllRepos, setShowAllRepos] = useState<boolean>(false);
  const [heroReady, setHeroReady] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : !(window as TransitionWindow).__pptInFlight
  );

  const mainRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const heroBentoRef = useRef<HTMLDivElement | null>(null);
  const lastSyncAtRef = useRef<number>(0);
  const statValueRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const latestStatValuesRef = useRef<number[]>([
    VERIFIED_GITHUB_FALLBACK.totalContributionsLastYear,
    VERIFIED_GITHUB_FALLBACK.profile.publicRepos,
    VERIFIED_GITHUB_FALLBACK.totalStars,
    VERIFIED_GITHUB_FALLBACK.profile.followers,
  ]);
  const heroIntroDoneRef = useRef<boolean>(false);

  // Automatic realtime GitHub sync: fresh fetch on mount, tab focus/visibility, and rate-safe background poll
  useEffect(() => {
    let cancelled = false;
    let pollMs = 30_000;
    let timerId: number | null = null;

    const syncNow = async (force: boolean) => {
      const now = Date.now();
      const minGapMs = pollMs <= 20_000 ? 8_000 : 15_000;
      if (!force && now - lastSyncAtRef.current < minGapMs) return;
      lastSyncAtRef.current = now;
      if (!cancelled) setIsSyncing(true);
      try {
        const liveData = await fetchGitHubDashboardData(force);
        if (!cancelled) {
          setData(liveData);
          // Authenticated GraphQL has 5,000 pts/hr (20s poll); public ETag mode polls cleanly every 45s
          pollMs = liveData.includesPrivate ? 20_000 : 45_000;
        }
      } catch {
        // Keep last verified live/fallback state silently during transient offline blips
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    };

    const scheduleNext = () => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        if (document.visibilityState === 'visible') {
          void syncNow(true).finally(scheduleNext);
        } else {
          scheduleNext();
        }
      }, pollMs);
    };

    // Reuse parallel prefetch warmed during the 3D transition (cold direct loads still fetch fresh immediately)
    void syncNow(false).finally(scheduleNext);

    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        void syncNow(false);
      }
    };

    window.addEventListener('focus', handleWakeSync);
    document.addEventListener('visibilitychange', handleWakeSync);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('focus', handleWakeSync);
      document.removeEventListener('visibilitychange', handleWakeSync);
    };
  }, []);

  // Synchronize hero reveal with the 4.15s 3D transition handoff when arriving from /
  useEffect(() => {
    if (heroReady) return;
    const reveal = () => setHeroReady(true);
    window.addEventListener('ppt:arrive', reveal, { once: true });
    const safetyTimer = window.setTimeout(reveal, 7000);
    return () => {
      window.removeEventListener('ppt:arrive', reveal);
      window.clearTimeout(safetyTimer);
    };
  }, [heroReady]);

  // Pre-stage Activity Hero elements hidden behind the 3D transition so they glide in cleanly on handoff
  // without ever flashing opacity 1 -> 0 -> 1 inside the opening optical iris.
  useEffect(() => {
    if (heroReady || !mainRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    if (headerRef.current) {
      gsap.set(headerRef.current, { y: -8, opacity: 0, force3D: true });
    }
    const q = gsap.utils.selector(mainRef);
    gsap.set(q('.gh-hero-eyebrow'), { y: 10, opacity: 0, force3D: true });
    gsap.set(q('.gh-hero-mask'), { y: 14, opacity: 0, force3D: true });
    gsap.set(q('.gh-hero-rule'), {
      scaleX: 0,
      opacity: 0.35,
      transformOrigin: 'left center',
      force3D: true,
    });
    gsap.set(q('.gh-hero-bento'), { y: 18, scale: 0.985, opacity: 0, force3D: true });
    gsap.set(q('.gh-profile-item'), { y: 12, opacity: 0, force3D: true });
    gsap.set(q('.gh-kpi-tile'), { y: 14, opacity: 0, force3D: true });
    gsap.set(q('.gh-spark-bar'), {
      scaleY: 0,
      opacity: 0.3,
      transformOrigin: 'bottom center',
      force3D: true,
    });
    gsap.set(q('.gh-kpi-glyph'), { scale: 0.88, opacity: 0, force3D: true });
  }, [heroReady]);

  const heroTelemetry = useMemo(() => {
    let activeDays = 0;
    let peakCount = 0;
    for (const day of data.contributions) {
      if (day.count > 0) {
        activeDays += 1;
        if (day.count > peakCount) peakCount = day.count;
      }
    }

    // Derive a real 12-week cadence sparkline from the trailing 84 days of contributions
    const recentDays = data.contributions.slice(-84);
    const weeklyTotals: number[] = [];
    for (let i = 0; i < recentDays.length; i += 7) {
      let sum = 0;
      const end = Math.min(i + 7, recentDays.length);
      for (let j = i; j < end; j += 1) {
        sum += recentDays[j]?.count ?? 0;
      }
      weeklyTotals.push(sum);
    }
    const maxWeek = Math.max(1, ...weeklyTotals);
    const weeklyBars = weeklyTotals.map((total) => ({
      total,
      ratio: total === 0 ? 0.16 : Math.max(0.24, total / maxWeek),
    }));

    // Real top programming language brand icons across owned repositories
    const topRepoLanguages = data.languages
      .map((item) => item.language)
      .filter((lang) => hasLanguageIcon(lang))
      .slice(0, 3);

    // Real star intensity across the top 5 starred repositories
    const topStarCounts = [...data.repositories]
      .map((repo) => repo.stars)
      .filter((count) => count > 0)
      .sort((a, b) => b - a)
      .slice(0, 5);
    const maxStars = Math.max(1, ...topStarCounts);
    const starSlots = Array.from({ length: 5 }, (_, slotIdx) => {
      const count = topStarCounts[slotIdx] ?? 0;
      return {
        count,
        ratio: count > 0 ? Math.max(0.45, count / maxStars) : 0,
      };
    });

    // Real follower-to-network balance across 6 precision nodes
    const networkTotal = Math.max(1, data.profile.followers + data.profile.following);
    const activeNetworkNodes = Math.max(
      1,
      Math.min(6, Math.round((data.profile.followers / networkTotal) * 6))
    );

    return {
      activeDays,
      peakCount,
      weeklyBars,
      topRepoLanguages,
      starSlots,
      activeNetworkNodes,
    };
  }, [
    data.contributions,
    data.languages,
    data.repositories,
    data.profile.followers,
    data.profile.following,
  ]);

  const statTiles = useMemo(
    () =>
      [
        {
          index: '01',
          kind: 'contributions' as const,
          label: 'Contributions',
          value: data.totalContributionsLastYear,
          note: 'Past 12 months',
          accent: true,
        },
        {
          index: '02',
          kind: 'repositories' as const,
          label: 'Repositories',
          value: data.includesPrivate
            ? Math.max(data.profile.publicRepos, data.repositories.length)
            : data.profile.publicRepos,
          note: data.includesPrivate ? 'Public & private' : 'Public repositories',
          accent: false,
        },
        {
          index: '03',
          kind: 'stars' as const,
          label: 'Total stars',
          value: data.totalStars,
          note: 'Stars across repos',
          accent: false,
        },
        {
          index: '04',
          kind: 'followers' as const,
          label: 'Followers',
          value: data.profile.followers,
          note: `${data.totalForks} ${data.totalForks === 1 ? 'fork' : 'forks'} across repos`,
          accent: false,
        },
      ] as const,
    [
      data.totalContributionsLastYear,
      data.includesPrivate,
      data.profile.publicRepos,
      data.repositories.length,
      data.totalStars,
      data.profile.followers,
      data.totalForks,
    ]
  );

  // Keep live target values synced in ref so GSAP intro never closes over stale numbers
  useEffect(() => {
    const nextValues = statTiles.map((tile) => tile.value);
    latestStatValuesRef.current = nextValues;

    if (!heroIntroDoneRef.current) return;
    nextValues.forEach((val, i) => {
      const el = statValueRefs.current[i];
      if (el) {
        el.textContent = val.toLocaleString('en-US');
      }
    });
  }, [statTiles]);

  const handleHeroBentoPointerMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const el = heroBentoRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--hx', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--hy', `${Math.round(e.clientY - rect.top)}px`);
  }, []);

  // GSAP Bespoke Architectural Hero Sequence + Deferred Below-the-Fold ScrollTrigger Choreography
  useEffect(() => {
    if (!heroReady || !mainRef.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      heroIntroDoneRef.current = true;
      return;
    }

    let scrollCtx: gsap.Context | null = null;
    let deferTimer: number | null = null;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'power3.out' },
        onComplete: () => {
          heroIntroDoneRef.current = true;
        },
      });

      if (headerRef.current) {
        tl.fromTo(
          headerRef.current,
          { y: -8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.78, force3D: true, clearProps: 'transform,opacity' },
          0
        );
      }

      tl.fromTo(
        '.gh-hero-eyebrow',
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.64, force3D: true, clearProps: 'transform,opacity' },
        0.04
      );

      tl.fromTo(
        '.gh-hero-mask',
        { y: 14, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.78,
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.1
      );

      tl.fromTo(
        '.gh-hero-rule',
        { scaleX: 0, opacity: 0.35 },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.9,
          ease: 'power3.inOut',
          transformOrigin: 'left center',
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.14
      );

      tl.fromTo(
        '.gh-hero-bento',
        { y: 18, scale: 0.985, opacity: 0 },
        {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: 0.92,
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.14
      );

      tl.fromTo(
        '.gh-profile-item',
        { y: 12, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.68,
          stagger: 0.06,
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.3
      );

      tl.fromTo(
        '.gh-kpi-tile',
        { y: 14, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.72,
          stagger: 0.075,
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.32
      );

      tl.fromTo(
        '.gh-spark-bar',
        { scaleY: 0, opacity: 0.3 },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.62,
          stagger: 0.028,
          transformOrigin: 'bottom center',
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.5
      );

      tl.fromTo(
        '.gh-kpi-glyph',
        { scale: 0.88, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.54,
          stagger: 0.06,
          force3D: true,
          clearProps: 'transform,opacity',
        },
        0.52
      );

      // 60fps direct-DOM tabular counter roll-up (zero React re-renders per frame)
      latestStatValuesRef.current.forEach((initialTarget, idx) => {
        const el = statValueRefs.current[idx];
        if (!el || initialTarget <= 0) return;
        const proxy = { value: 0 };
        el.textContent = '0';
        tl.to(
          proxy,
          {
            value: initialTarget,
            duration: 1.08 + idx * 0.07,
            ease: 'power3.out',
            onUpdate: () => {
              el.textContent = Math.round(proxy.value).toLocaleString('en-US');
            },
            onComplete: () => {
              const settled = latestStatValuesRef.current[idx] ?? initialTarget;
              el.textContent = settled.toLocaleString('en-US');
            },
          },
          0.38 + idx * 0.065
        );
      });
    }, mainRef);

    // Defer below-the-fold ScrollTrigger measurements until after the 1.02s 3D optical dissolve finishes
    // so DOM layout reads never steal GPU frames during arrival.
    deferTimer = window.setTimeout(() => {
      if (!mainRef.current) return;
      scrollCtx = gsap.context(() => {
        const revealSections = mainRef.current?.querySelectorAll('.gh-scroll-reveal');
        revealSections?.forEach((section) => {
          gsap.fromTo(
            section,
            { y: 22, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.78,
              ease: 'power3.out',
              force3D: true,
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: section,
                start: 'top 88%',
                once: true,
              },
            }
          );
        });
      }, mainRef);
    }, 980);

    return () => {
      if (deferTimer !== null) window.clearTimeout(deferTimer);
      scrollCtx?.revert();
      ctx.revert();
    };
  }, [heroReady]);

  const contributionSummary = useMemo(() => {
    if (heroTelemetry.activeDays === 0) {
      return `${data.totalContributionsLastYear} contributions`;
    }
    return `${heroTelemetry.activeDays} active days · Peak ${heroTelemetry.peakCount}/day`;
  }, [heroTelemetry.activeDays, heroTelemetry.peakCount, data.totalContributionsLastYear]);

  const filteredEvents = useMemo(() => {
    return data.events.filter((ev) => {
      if (ev.type === 'WatchEvent') return false;
      if (activeTab === 'commits') {
        return ev.type === 'PushEvent' || ev.type === 'CommitEvent';
      }
      if (activeTab === 'code') {
        return ev.type === 'ForkEvent' || ev.type === 'CreateEvent';
      }
      return true;
    });
  }, [data.events, activeTab]);

  const availableLanguages = useMemo(() => {
    const counts = new Map<string, number>();
    data.repositories.forEach((r) => {
      const progLang = normalizeProgrammingLanguage(r.language, r.fullName);
      if (progLang) {
        counts.set(progLang, (counts.get(progLang) || 0) + 1);
      }
    });
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([lang]) => lang);
    return ['All', ...sorted];
  }, [data.repositories]);

  const effectiveLangFilter = availableLanguages.includes(langFilter) ? langFilter : 'All';

  const filteredRepositories = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();

    let baseList: GitHubRepository[] = [];
    if (activeTab === 'commits') {
      const activeCommitRepos = new Set([
        'sutannn13/templatebsi-fork',
        'templatebsi-fork',
        'sutannn13/mau-s-kitchen',
        'mau-s-kitchen',
        'sutannn13/press-release-auto-generate',
        'press-release-auto-generate',
        'sutannn13/bot-discord-2',
        'bot-discord-2',
        'sutannn13/skillmatch.ai',
        'skillmatch.ai',
      ]);
      baseList = data.repositories.filter(
        (r) =>
          activeCommitRepos.has(r.fullName.toLowerCase()) ||
          activeCommitRepos.has(r.name.toLowerCase()) ||
          !r.isFork
      );
    } else {
      baseList = data.repositories;
    }

    return baseList.filter((r) => {
      const repoLang = normalizeProgrammingLanguage(r.language, r.fullName);
      const matchesLang = effectiveLangFilter === 'All' || repoLang === effectiveLangFilter;
      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        (repoLang && repoLang.toLowerCase().includes(q)) ||
        r.fullName.toLowerCase().includes(q);
      return matchesLang && matchesQuery;
    });
  }, [activeTab, data.repositories, effectiveLangFilter, repoQuery]);

  const recentlyActive = useMemo(() => data.repositories.slice(0, 3), [data.repositories]);
  const visibleEvents = showAllEvents
    ? filteredEvents
    : filteredEvents.slice(0, DEFAULT_VISIBLE_EVENTS);
  const visibleRepositories = showAllRepos
    ? filteredRepositories
    : filteredRepositories.slice(0, DEFAULT_VISIBLE_REPOS);

  const formattedCompany = useMemo(
    () => formatCompanyLabel(data.profile.company),
    [data.profile.company]
  );

  const handleTabChange = (tabId: RepoTab) => {
    setActiveTab(tabId);
    setShowAllEvents(false);
    setShowAllRepos(false);
  };

  const handleBackToPortfolio = (e: React.MouseEvent) => {
    e.preventDefault();
    triggerPagePull('/', 'back', 'Portfolio');
  };

  const latestRepo = recentlyActive[0] ?? null;
  const latestRepoLang = latestRepo
    ? normalizeProgrammingLanguage(latestRepo.language, latestRepo.fullName)
    : null;

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip bg-[#070707] text-white">
      {/* Subtle architectural top-edge rim sheen (no muddy AI radial orb) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[320px]"
        style={{
          background:
            'linear-gradient(180deg, rgba(241,107,13,0.06) 0%, rgba(241,107,13,0.015) 42%, rgba(7,7,7,0) 100%)',
        }}
      />

      {/* Minimal Sticky Top Navigation */}
      <header
        ref={headerRef}
        className="sticky top-0 z-50 flex w-full items-center justify-between gap-3 border-b border-white/[0.08] bg-[#070707]/85 px-[5vw] py-3.5 backdrop-blur-xl lg:px-[4vw] lg:py-4"
      >
        <Link
          href="/"
          onClick={handleBackToPortfolio}
          aria-label="Back to Johann Portfolio"
          className="group flex min-h-11 shrink-0 items-center rounded-lg text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
        >
          <Image
            src="/johann.svg"
            width={338}
            height={172}
            alt="Johann Logo"
            className="h-auto w-[92px] sm:w-[112px] lg:w-[132px]"
          />
        </Link>

        <LiveTelemetryConsole
          isLive={data.isLive}
          isSyncing={isSyncing}
          includesPrivate={Boolean(data.includesPrivate)}
          syncedAt={data.syncedAt}
        />

        <div className="flex shrink-0 items-center">
          <HoldChargeButton
            size="compact"
            label="Back to Portfolio"
            holdMs={2000}
            disabled={isPulling}
            allowQuickClick
            ariaLabel="Return to portfolio"
            onComplete={() => triggerPagePull('/', 'back', 'Portfolio')}
          />
        </div>
      </header>

      <main
        ref={mainRef}
        className="relative z-10 w-full px-[5vw] pt-10 sm:pt-14 lg:px-[4vw] lg:pt-[4.5vw]"
      >
        {/* Hero + Gapless Architectural Profile & Metrics Bento */}
        <section aria-labelledby="activity-page-heading" className="pb-12 lg:pb-[4.5vw]">
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-8">
              <div className="gh-hero-eyebrow mb-3 flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#A1A1AA]">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: data.isLive ? '#34D399' : '#F16B0D' }}
                />
                <span>GitHub Telemetry</span>
                <span aria-hidden="true" className="text-white/25">
                  &middot;
                </span>
                <span className="text-[#D4D4D8]">52-Week Ledger</span>
              </div>
              <Copy start={heroReady} animateOnScroll={false} stagger={0.022} duration={0.78}>
                <h1
                  id="activity-page-heading"
                  className="text-[clamp(2.3rem,6.2vw,5.75rem)] font-normal leading-[1.02] tracking-[-0.035em] text-white"
                >
                  My GitHub <span className="text-[#F16B0D]">Activity</span>
                </h1>
              </Copy>
            </div>

            <div className="gh-hero-mask flex flex-col items-start gap-5 lg:col-span-4 lg:items-end">
              <p className="max-w-sm text-sm leading-relaxed text-[#A1A1AA] sm:text-[15px] lg:text-right">
                {data.includesPrivate
                  ? 'Live repositories, commit cadence, and 52-week contribution history across public and private projects.'
                  : 'Live repositories, commit cadence, and 52-week contribution history across public projects.'}
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={data.profile.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onMouseEnter={() => setCtaHovered(true)}
                  onMouseLeave={() => setCtaHovered(false)}
                  onFocus={() => setCtaHovered(true)}
                  onBlur={() => setCtaHovered(false)}
                  className="
                    relative inline-flex h-11 cursor-pointer items-center gap-2.5 overflow-hidden rounded-full
                    px-5 text-sm font-medium no-underline active:scale-[0.98]
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707]
                  "
                  style={{
                    backgroundColor: '#F7F5F2',
                    color: '#09090B',
                    transition: 'transform 160ms ease',
                  }}
                >
                  {/* Bottom-to-top vermilion mechanical curtain keeping 6.57:1 contrast with #09090B */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor: '#F16B0D',
                      transformOrigin: 'bottom center',
                      transform: ctaHovered ? 'scaleY(1)' : 'scaleY(0)',
                      transition: 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                  <span className="relative z-10 inline-flex items-center gap-2.5">
                    <GitHubIcon className="h-4 w-4 shrink-0" />
                    <span>Open on GitHub</span>
                    <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center overflow-hidden">
                      <span
                        className="absolute inset-0 inline-flex items-center justify-center"
                        style={{
                          transform: ctaHovered ? 'translate(120%, -120%)' : 'translate(0%, 0%)',
                          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        <ArrowUpRightIcon className="h-3.5 w-3.5" />
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 inline-flex items-center justify-center"
                        style={{
                          transform: ctaHovered ? 'translate(0%, 0%)' : 'translate(-120%, 120%)',
                          transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      >
                        <ArrowUpRightIcon className="h-3.5 w-3.5" />
                      </span>
                    </span>
                  </span>
                </a>
              </div>
            </div>
          </div>

          {/* Architectural hairline horizon draw */}
          <div
            aria-hidden="true"
            className="gh-hero-rule relative mt-8 h-px w-full bg-white/[0.09] lg:mt-10"
          >
            <span className="absolute left-0 top-0 h-px w-16 bg-[#F16B0D]" />
          </div>

          {/* Gapless 1px Hairline Machined Bento: Profile + 2x2 Telemetry Matrix */}
          <div
            ref={heroBentoRef}
            onMouseMove={handleHeroBentoPointerMove}
            onMouseEnter={() => setBentoSpotlightOn(true)}
            onMouseLeave={() => {
              setBentoSpotlightOn(false);
              setHoveredStatIndex(null);
            }}
            className="gh-hero-bento relative mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-[24px] border border-white/[0.11] bg-white/[0.09] lg:mt-8 lg:grid-cols-12"
          >
            {/* Top specular rim highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px"
              style={{
                background:
                  'linear-gradient(90deg, rgba(241,107,13,0.65) 0%, rgba(255,255,255,0.22) 34%, rgba(255,255,255,0.04) 100%)',
              }}
            />

            {/* Zero-rerender pointer-tracked optical sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                opacity: bentoSpotlightOn ? 1 : 0,
                background:
                  'radial-gradient(420px circle at var(--hx, 50%) var(--hy, 0%), rgba(241, 107, 13, 0.10), rgba(255, 255, 255, 0.025) 42%, transparent 72%)',
                transition: 'opacity 320ms ease',
              }}
            />

            {/* Profile Cell */}
            <div className="relative z-10 flex flex-col justify-between gap-6 bg-[#0B0B0E] p-5 sm:p-7 lg:col-span-5 lg:p-8">
              <div className="space-y-5">
                <div className="gh-profile-item flex items-center gap-4">
                  <div className="relative shrink-0 rounded-[18px] border border-white/[0.12] bg-[#131318] p-[3px]">
                    <div className="overflow-hidden rounded-[14px]">
                      <Image
                        src={data.profile.avatarUrl}
                        alt={data.profile.name}
                        width={64}
                        height={64}
                        unoptimized
                        className="h-14 w-14 object-cover transition-transform duration-500 ease-out hover:scale-[1.06] sm:h-16 sm:w-16"
                      />
                    </div>
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[#0B0B0E]"
                      style={{
                        backgroundColor: data.isLive ? '#34D399' : '#F16B0D',
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-medium tracking-[-0.025em] text-white sm:text-2xl">
                      {data.profile.name}
                    </h2>
                    <div className="mt-1 flex flex-col gap-0.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2 sm:text-[13px]">
                      <a
                        href={data.profile.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 -my-2.5 w-fit cursor-pointer items-center font-medium text-[#FF9B54] underline-offset-4 transition-colors duration-200 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                      >
                        @{data.profile.login}
                      </a>
                      {formattedCompany && (
                        <>
                          <span aria-hidden="true" className="hidden text-white/25 sm:inline">
                            &middot;
                          </span>
                          <span className="break-words text-[#A1A1AA]">{formattedCompany}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <p className="gh-profile-item text-sm leading-[1.65] text-[#D4D4D8] sm:text-[15px]">
                  {data.profile.bio}
                </p>
              </div>

              <div className="space-y-4">
                {/* Real Activity Cadence Metadata Strip */}
                <div className="gh-profile-item grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-4">
                  <div>
                    <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A1A1AA]">
                      Active days
                    </span>
                    <span className="mt-1 block text-sm font-medium tabular-nums text-white sm:text-[15px]">
                      {heroTelemetry.activeDays}
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A1A1AA]">
                      Peak day
                    </span>
                    <span className="mt-1 block text-sm font-medium tabular-nums text-[#FF9B54] sm:text-[15px]">
                      {heroTelemetry.peakCount}/d
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#A1A1AA]">
                      Following
                    </span>
                    <span className="mt-1 block text-sm font-medium tabular-nums text-white sm:text-[15px]">
                      {data.profile.following}
                    </span>
                  </div>
                </div>

                {/* Interactive Latest Push Bar */}
                <div className="gh-profile-item border-t border-white/[0.08] pt-3">
                  {latestRepo ? (
                    <a
                      href={latestRepo.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onMouseEnter={() => setLatestPushHovered(true)}
                      onMouseLeave={() => setLatestPushHovered(false)}
                      onFocus={() => setLatestPushHovered(true)}
                      onBlur={() => setLatestPushHovered(false)}
                      className="-mx-2.5 flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-xs no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] sm:text-[13px]"
                      style={{
                        backgroundColor: latestPushHovered
                          ? 'rgba(255, 255, 255, 0.045)'
                          : 'transparent',
                        transition: 'background-color 240ms ease',
                      }}
                    >
                      <span className="shrink-0 font-mono text-[11px] uppercase tracking-[0.11em] text-[#A1A1AA]">
                        Latest push
                      </span>
                      <span className="flex min-w-0 items-center gap-2">
                        {latestRepoLang && hasLanguageIcon(latestRepoLang) && (
                          <LanguageIcon
                            language={latestRepoLang}
                            className="h-3.5 w-3.5 shrink-0"
                          />
                        )}
                        <span
                          className="truncate font-medium"
                          style={{
                            color: latestPushHovered ? '#FF9B54' : '#FFFFFF',
                            transition: 'color 220ms ease',
                          }}
                        >
                          {latestRepo.name}
                        </span>
                        <span className="shrink-0 tabular-nums text-[#A1A1AA]">
                          &middot; {formatRelativeTime(latestRepo.pushedAt, data.syncedAt)}
                        </span>
                        <span
                          aria-hidden="true"
                          className="inline-flex shrink-0 text-[#A1A1AA]"
                          style={{
                            color: latestPushHovered ? '#FF9B54' : '#A1A1AA',
                            transform: latestPushHovered
                              ? 'translate(2px, -2px)'
                              : 'translate(0, 0)',
                            transition:
                              'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), color 220ms ease',
                          }}
                        >
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </span>
                      </span>
                    </a>
                  ) : (
                    <div className="flex min-h-[44px] items-center justify-between text-xs text-[#A1A1AA]">
                      <span className="font-mono text-[11px] uppercase tracking-[0.11em]">
                        Latest push
                      </span>
                      <span className="text-[#D4D4D8]">Active</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 2x2 Architectural Telemetry Matrix */}
            <div className="relative z-10 grid grid-cols-2 gap-px bg-white/[0.09] lg:col-span-7">
              {statTiles.map((tile, idx) => {
                const isHovered = hoveredStatIndex === idx;
                const isDimmed = hoveredStatIndex !== null && hoveredStatIndex !== idx;

                return (
                  <div
                    key={tile.label}
                    onMouseEnter={() => setHoveredStatIndex(idx)}
                    onMouseLeave={() =>
                      setHoveredStatIndex((prev) => (prev === idx ? null : prev))
                    }
                    className="gh-kpi-tile relative overflow-hidden p-4 sm:p-7 lg:p-8"
                    style={{
                      backgroundColor: isHovered ? '#111116' : '#0B0B0E',
                      transition: 'background-color 300ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    {/* Caliper top accent rail: draws crisp left-to-right on hover */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                      style={{
                        backgroundColor: tile.accent ? '#F16B0D' : '#FF9B54',
                        transformOrigin: 'left center',
                        transform: isHovered
                          ? 'scaleX(1)'
                          : tile.accent
                          ? 'scaleX(0.26)'
                          : 'scaleX(0)',
                        opacity: isHovered ? 1 : tile.accent ? 0.85 : 0,
                        transition:
                          'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease',
                      }}
                    />

                    {/* Subtle warm micro-sheen on active cell */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        opacity: isHovered ? 1 : 0,
                        background: tile.accent
                          ? 'radial-gradient(240px circle at 18% 0%, rgba(241,107,13,0.14), transparent 72%)'
                          : 'radial-gradient(240px circle at 18% 0%, rgba(255,255,255,0.06), transparent 72%)',
                        transition: 'opacity 320ms ease',
                      }}
                    />

                    {/* Inner content wrapper separated from GSAP outer tile opacity */}
                    <div
                      className="relative z-10 flex h-full flex-col justify-between gap-6"
                      style={{
                        opacity: isDimmed ? 0.66 : 1,
                        transition: 'opacity 280ms ease',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span
                            className="font-mono text-[11px] tabular-nums"
                            style={{
                              color: isHovered ? '#FF9B54' : '#A1A1AA',
                              transition: 'color 240ms ease',
                            }}
                          >
                            {tile.index}
                          </span>
                          <span
                            className="text-xs font-medium sm:text-sm"
                            style={{
                              color: isHovered ? '#FFFFFF' : '#D4D4D8',
                              transition: 'color 240ms ease',
                            }}
                          >
                            {tile.label}
                          </span>
                        </div>

                        {tile.kind === 'contributions' && heroTelemetry.weeklyBars.length > 0 && (
                          <div
                            aria-hidden="true"
                            className="hidden h-5 items-end gap-[2.5px] sm:flex"
                          >
                            {heroTelemetry.weeklyBars.map((bar, barIdx) => (
                              <span
                                key={barIdx}
                                className="gh-spark-bar block w-[3px] rounded-full"
                                style={{
                                  height: `${Math.round(bar.ratio * 100)}%`,
                                  backgroundColor:
                                    bar.total === 0
                                      ? 'rgba(255,255,255,0.16)'
                                      : isHovered
                                      ? '#FF9B54'
                                      : '#F16B0D',
                                  opacity: bar.total === 0 ? 0.55 : isHovered ? 1 : 0.78,
                                  transition: `background-color 260ms ease ${barIdx * 16}ms, opacity 260ms ease ${barIdx * 16}ms`,
                                }}
                              />
                            ))}
                          </div>
                        )}

                        {tile.kind === 'repositories' && (
                          <div
                            aria-hidden="true"
                            className="gh-kpi-glyph hidden h-5 items-center gap-2 sm:flex"
                          >
                            <span
                              className="inline-flex items-center"
                              style={{
                                color: isHovered ? '#FF9B54' : '#A1A1AA',
                                transition: 'color 240ms ease',
                              }}
                            >
                              <RepoIcon className="h-[15px] w-[15px]" />
                            </span>
                            {heroTelemetry.topRepoLanguages.length > 0 && (
                              <>
                                <span className="h-3 w-px bg-white/[0.12]" />
                                <span className="inline-flex items-center gap-1.5">
                                  {heroTelemetry.topRepoLanguages.map((lang, langIdx) => (
                                    <span
                                      key={lang}
                                      className="inline-flex items-center"
                                      style={{
                                        opacity: isHovered ? 1 : 0.84,
                                        transform: isHovered ? 'translateY(-1.5px)' : 'translateY(0px)',
                                        transition: `transform 260ms cubic-bezier(0.22, 1, 0.36, 1) ${langIdx * 28}ms, opacity 220ms ease ${langIdx * 28}ms`,
                                      }}
                                    >
                                      <LanguageIcon language={lang} className="h-3.5 w-3.5" />
                                    </span>
                                  ))}
                                </span>
                              </>
                            )}
                          </div>
                        )}

                        {tile.kind === 'stars' && (
                          <div
                            aria-hidden="true"
                            className="gh-kpi-glyph hidden h-5 items-center gap-1 sm:flex"
                          >
                            {heroTelemetry.starSlots.map((slot, slotIdx) => {
                              const isLit = slot.count > 0;
                              return (
                                <span
                                  key={slotIdx}
                                  className="inline-flex items-center"
                                  style={{
                                    color: !isLit
                                      ? 'rgba(255,255,255,0.16)'
                                      : isHovered
                                      ? '#FF9B54'
                                      : '#F16B0D',
                                    opacity: !isLit ? 0.6 : isHovered ? 1 : slot.ratio,
                                    transform: isHovered && isLit ? 'scale(1.12)' : 'scale(1)',
                                    transition: `color 240ms ease ${slotIdx * 24}ms, opacity 240ms ease ${slotIdx * 24}ms, transform 260ms cubic-bezier(0.22, 1, 0.36, 1) ${slotIdx * 24}ms`,
                                  }}
                                >
                                  <StarIcon className="h-3 w-3" />
                                </span>
                              );
                            })}
                          </div>
                        )}

                        {tile.kind === 'followers' && (
                          <div
                            aria-hidden="true"
                            className="gh-kpi-glyph hidden h-5 items-center gap-2 sm:flex"
                          >
                            <span
                              className="inline-flex items-center"
                              style={{
                                color: isHovered ? '#FF9B54' : '#A1A1AA',
                                transition: 'color 240ms ease',
                              }}
                            >
                              <PeopleIcon className="h-[15px] w-[15px]" />
                            </span>
                            <span className="inline-flex items-center gap-1">
                              {Array.from({ length: 6 }, (_, nodeIdx) => {
                                const isActive = nodeIdx < heroTelemetry.activeNetworkNodes;
                                return (
                                  <span
                                    key={nodeIdx}
                                    className="block h-[5px] w-[5px] rounded-full"
                                    style={{
                                      backgroundColor: !isActive
                                        ? 'rgba(255,255,255,0.16)'
                                        : isHovered
                                        ? '#FF9B54'
                                        : '#F16B0D',
                                      opacity: !isActive ? 0.55 : isHovered ? 1 : 0.82,
                                      transform: isHovered && isActive ? 'scale(1.2)' : 'scale(1)',
                                      transition: `background-color 240ms ease ${nodeIdx * 20}ms, opacity 240ms ease ${nodeIdx * 20}ms, transform 240ms cubic-bezier(0.22, 1, 0.36, 1) ${nodeIdx * 20}ms`,
                                    }}
                                  />
                                );
                              })}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <p
                          className={`text-[clamp(1.95rem,3.6vw,3.5rem)] font-normal leading-none tracking-[-0.035em] tabular-nums ${
                            tile.accent ? 'text-[#F16B0D]' : 'text-white'
                          }`}
                          style={{
                            transform: isHovered ? 'translateY(-4px)' : 'translateY(0px)',
                            transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        >
                          <span
                            ref={(el) => {
                              statValueRefs.current[idx] = el;
                            }}
                          >
                            {tile.value.toLocaleString('en-US')}
                          </span>
                        </p>
                        <p
                          className="mt-2.5 text-xs"
                          style={{
                            color: isHovered ? '#D4D4D8' : '#A1A1AA',
                            transition: 'color 240ms ease',
                          }}
                        >
                          {tile.note}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 52-Week Contribution Graph */}
        <section
          aria-labelledby="contribution-graph-heading"
          className="gh-scroll-reveal py-10 lg:py-[4vw]"
        >
          <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h2
                id="contribution-graph-heading"
                className="text-2xl font-normal tracking-[-0.025em] text-white sm:text-3xl lg:text-[2.25vw]"
              >
                Contribution Graph
              </h2>
              <p className="mt-1.5 text-sm text-white/50">
                {data.totalContributionsLastYear} contributions recorded over the past 52 weeks
              </p>
            </div>

            <div className="w-fit rounded-full border border-white/[0.08] bg-[#0a0a0c] px-4 py-2 text-xs text-white/80 tabular-nums sm:text-[13px]">
              {contributionSummary}
            </div>
          </div>

          <div className="rounded-[24px] border border-white/[0.08] bg-[#0a0a0c] p-4 sm:p-6 lg:p-8">
            <div className="overflow-x-auto pb-1.5 sm:pb-0" data-lenis-prevent-horizontal>
              <ContributionHeatmap
                contributions={data.contributions}
                totalContributions={data.totalContributionsLastYear}
              />
            </div>
            <p className="mt-2.5 text-xs text-[#A1A1AA] sm:hidden">
              Swipe horizontally to view full 52 weeks
            </p>

            <div className="mt-6 flex flex-col justify-between gap-6 border-t border-white/[0.08] pt-6 lg:flex-row lg:items-center">
              <div className="flex items-center gap-2 text-xs text-white/45">
                <span>Less</span>
                <span className="h-3 w-3 rounded-[3px] bg-white/[0.05]" />
                <span className="h-3 w-3 rounded-[3px] bg-[#F16B0D]/30" />
                <span className="h-3 w-3 rounded-[3px] bg-[#F16B0D]/55" />
                <span className="h-3 w-3 rounded-[3px] bg-[#F16B0D]/80" />
                <span className="h-3 w-3 rounded-[3px] bg-[#F16B0D]" />
                <span>More</span>
              </div>

              <div className="flex flex-1 flex-col gap-2.5 lg:max-w-xl">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  {data.languages.map((lang) => (
                    <div
                      key={lang.language}
                      style={{
                        width: `${lang.percentage}%`,
                        backgroundColor: lang.color,
                      }}
                      title={`${lang.language}: ${lang.percentage}%`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-white/65">
                  {data.languages.map((lang) => (
                    <span key={lang.language} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: lang.color }}
                      />
                      <span className="text-white/90">{lang.language}</span>
                      <span className="tabular-nums text-white/40">{lang.percentage}%</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Recently Active: gapless asymmetric bento strip with bottom-to-top hover charge */}
        <section
          aria-labelledby="recently-active-heading"
          className="gh-scroll-reveal py-10 lg:py-[4vw]"
        >
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2
                id="recently-active-heading"
                className="text-2xl font-normal tracking-[-0.025em] text-foreground sm:text-3xl lg:text-[2.25vw]"
              >
                Recently Active
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Latest pushed repositories
                <span className="hidden [@media(hover:hover)]:inline"> · hover any card to charge</span>
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums tracking-[0.06em] text-ink-muted">
              {String(recentlyActive.length).padStart(2, '0')} ACTIVE REPOS
            </span>
          </div>

          <div className="grid grid-flow-dense grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/[0.1] bg-white/[0.09] md:grid-cols-2 lg:grid-cols-[1.22fr_1fr_1fr]">
            {recentlyActive.map((repo, idx) => {
              const repoLang = normalizeProgrammingLanguage(repo.language, repo.fullName);
              const langLabel = repoLang || 'Repository';
              const showLangIcon = repoLang ? hasLanguageIcon(repoLang) : false;
              const isLead = idx === 0;
              const isCharged = chargedRepoId === repo.id;

              return (
                <a
                  key={repo.id}
                  href={repo.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onMouseEnter={() => setChargedRepoId(repo.id)}
                  onMouseLeave={() => setChargedRepoId((id) => (id === repo.id ? null : id))}
                  onFocus={() => setChargedRepoId(repo.id)}
                  onBlur={() => setChargedRepoId((id) => (id === repo.id ? null : id))}
                  style={{ backgroundColor: '#0c0c0f', isolation: 'isolate' }}
                  className={`
                    gh-charge-card group relative flex min-h-[248px] min-w-0 cursor-pointer flex-col justify-between overflow-hidden p-6 text-white no-underline
                    transition-transform duration-150 active:scale-[0.992] sm:p-7
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F16B0D]
                    ${isLead ? 'md:col-span-2 lg:col-span-1' : ''}
                  `}
                >
                  {/* Two-stage GPU rising charge: vermilion crest followed by warm alabaster surface */}
                  <span
                    aria-hidden="true"
                    className="gh-charge-card__surge pointer-events-none absolute inset-0 z-0"
                    style={{
                      background: 'linear-gradient(180deg, #ff7f24 0%, #f16b0d 65%, #c94c06 100%)',
                      transformOrigin: 'bottom center',
                      transform: isCharged ? 'scaleY(1)' : 'scaleY(0)',
                      transition: isCharged
                        ? 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1) 0ms'
                        : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1) 70ms',
                      willChange: 'transform',
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="gh-charge-card__fill pointer-events-none absolute inset-0 z-[1]"
                    style={{
                      backgroundColor: '#f7f5f2',
                      transformOrigin: 'bottom center',
                      transform: isCharged ? 'scaleY(1)' : 'scaleY(0)',
                      transition: isCharged
                        ? 'transform 580ms cubic-bezier(0.22, 1, 0.36, 1) 65ms'
                        : 'transform 340ms cubic-bezier(0.32, 0, 0.2, 1) 0ms',
                      willChange: 'transform',
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="gh-charge-card__rail pointer-events-none absolute top-0 right-0 bottom-0 z-[2] w-[2px]"
                    style={{
                      backgroundColor: '#f16b0d',
                      transformOrigin: 'bottom center',
                      transform: isCharged ? 'scaleY(1)' : 'scaleY(0)',
                      transition: isCharged
                        ? 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1) 20ms'
                        : 'transform 360ms cubic-bezier(0.32, 0, 0.2, 1) 0ms',
                    }}
                  />

                  <div className="relative z-10">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex min-w-0 items-center gap-2.5">
                        <span
                          className="font-mono text-xs tabular-nums transition-colors duration-300"
                          style={{ color: isCharged ? '#52525B' : '#A1A1AA' }}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-3 w-px transition-colors duration-300"
                          style={{
                            backgroundColor: isCharged
                              ? 'rgba(0, 0, 0, 0.16)'
                              : 'rgba(255, 255, 255, 0.16)',
                          }}
                        />
                        {showLangIcon && repoLang ? (
                          <LanguageIcon language={repoLang} className="h-4 w-4 shrink-0" />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: getLanguageColor(repoLang) }}
                          />
                        )}
                        <span
                          className="truncate font-mono text-xs transition-colors duration-300"
                          style={{ color: isCharged ? '#3F3F46' : '#D4D4D8' }}
                        >
                          {langLabel}
                        </span>
                      </span>

                      <span
                        className="shrink-0 font-mono text-xs tabular-nums transition-colors duration-300"
                        style={{ color: isCharged ? '#52525B' : '#A1A1AA' }}
                      >
                        {formatRelativeTime(repo.pushedAt, data.syncedAt)}
                      </span>
                    </div>

                    <div className="mt-6 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3
                          className={`break-words font-medium leading-[1.18] tracking-[-0.025em] transition-colors duration-300 ${
                            isLead ? 'text-xl sm:text-[1.45rem]' : 'text-lg sm:text-xl'
                          }`}
                          style={{ color: isCharged ? '#09090B' : '#FFFFFF' }}
                        >
                          {repo.name}
                        </h3>
                        {repo.isPrivate && (
                          <span
                            className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors duration-300"
                            style={{ color: isCharged ? '#52525B' : '#A1A1AA' }}
                          >
                            <LockIcon className="h-2.5 w-2.5" />
                            <span>Private</span>
                          </span>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-[border-color,background-color,color,transform] duration-300"
                        style={{
                          borderColor: isCharged
                            ? 'rgba(0, 0, 0, 0.15)'
                            : 'rgba(255, 255, 255, 0.16)',
                          backgroundColor: isCharged ? '#09090B' : 'rgba(255, 255, 255, 0.03)',
                          color: isCharged ? '#F7F5F2' : '#D4D4D8',
                        }}
                      >
                        <ArrowUpRightIcon
                          className={`h-3.5 w-3.5 transition-transform duration-300 ${
                            isCharged ? 'translate-x-0.5 -translate-y-0.5' : ''
                          }`}
                        />
                      </span>
                    </div>

                    <p
                      className="mt-3 line-clamp-2 max-w-[44ch] text-sm leading-[1.6] transition-colors duration-300"
                      style={{ color: isCharged ? '#3F3F46' : '#D4D4D8' }}
                    >
                      {repo.description ||
                        (repo.isPrivate
                          ? 'Active private codebase on GitHub.'
                          : 'Active public codebase on GitHub.')}
                    </p>
                  </div>

                  <div
                    className="relative z-10 mt-8 flex items-center justify-between border-t pt-4 text-xs transition-colors duration-300"
                    style={{
                      borderColor: isCharged
                        ? 'rgba(0, 0, 0, 0.12)'
                        : 'rgba(255, 255, 255, 0.08)',
                    }}
                  >
                    <div className="flex items-center gap-3.5 font-mono tabular-nums">
                      {repo.stars > 0 && (
                        <span
                          className="inline-flex items-center gap-1 transition-colors duration-300"
                          style={{ color: isCharged ? '#B84700' : '#FF9B54' }}
                        >
                          <StarIcon className="h-3.5 w-3.5" />
                          {repo.stars}
                        </span>
                      )}
                      {repo.forks > 0 && (
                        <span
                          className="inline-flex items-center gap-1 transition-colors duration-300"
                          style={{ color: isCharged ? '#3F3F46' : '#D4D4D8' }}
                        >
                          <ForkIcon className="h-3.5 w-3.5" />
                          {repo.forks}
                        </span>
                      )}
                      {repo.stars === 0 && repo.forks === 0 && (
                        <span
                          className="transition-colors duration-300"
                          style={{ color: isCharged ? '#52525B' : '#A1A1AA' }}
                        >
                          {repo.isFork ? 'Forked' : 'Source'}
                        </span>
                      )}
                    </div>

                    <span
                      className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors duration-300"
                      style={{ color: isCharged ? '#09090B' : '#A1A1AA' }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full transition-colors duration-300"
                        style={{
                          backgroundColor: isCharged ? '#F16B0D' : 'rgba(255, 255, 255, 0.25)',
                        }}
                      />
                      Open repo
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>

        {/* Unified Two-Column Architectural Activity & Repositories Ledger */}
        <section
          aria-labelledby="workspace-heading"
          className="gh-scroll-reveal scroll-mt-24 py-10 pb-[max(4rem,env(safe-area-inset-bottom))] sm:pb-20 lg:py-[4vw] lg:pb-[6vw]"
        >
          <div className="flex flex-col justify-between gap-5 border-b border-white/[0.11] pb-6 sm:flex-row sm:items-end">
            <div>
              <h2
                id="workspace-heading"
                className="text-2xl font-normal tracking-[-0.025em] text-white sm:text-3xl lg:text-[2.25vw]"
              >
                Activity &amp; Repositories
              </h2>
              <p className="mt-1.5 text-sm text-[#A1A1AA]">
                {data.includesPrivate
                  ? 'Commits, branches, and repositories across public and private work, synced automatically.'
                  : 'Commits, branches, and repositories synced automatically from GitHub.'}
              </p>
            </div>

            <SegmentedControl
              tabs={REPO_TABS}
              activeTab={activeTab}
              onChange={handleTabChange}
              ariaLabel="Filter GitHub activity and repositories"
              className="max-w-full"
            />
          </div>

          <div className="grid grid-cols-1 border-b border-white/[0.11] lg:grid-cols-12">
            {/* Left 5 Columns: Chronological Commit & Event Rail (open obsidian plane, zero boxed card mismatch) */}
            <div className="border-b border-white/[0.10] py-8 lg:col-span-5 lg:border-b-0 lg:border-r lg:border-white/[0.10] lg:pr-10">
              <div className="mb-6 flex items-baseline justify-between gap-4">
                <h3 className="text-base font-medium tracking-[-0.015em] text-white">
                  Recent activity
                </h3>
                <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                  {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
                </span>
              </div>

              <div key={activeTab} className="tab-content-enter">
                {filteredEvents.length === 0 ? (
                  <div className="border-t border-white/[0.08] py-12 text-left">
                    <p className="text-sm text-[#A1A1AA]">
                      {activeTab === 'commits'
                        ? 'No commit records found in this view.'
                        : 'No recent events in this filter category.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleTabChange('all')}
                      className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 border-b border-[#F16B0D] pb-1 font-mono text-xs uppercase tracking-[0.11em] text-[#FF9B54] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                    >
                      <span>Show all activity</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <ol className="relative m-0 list-none space-y-1 pl-6 before:absolute before:bottom-3 before:left-[5px] before:top-3 before:w-px before:bg-white/[0.11]">
                      {visibleEvents.map((ev) => {
                        const isHovered = hoveredEventId === ev.id;
                        const isCommit = ev.type === 'PushEvent' || ev.type === 'CommitEvent';
                        const slashIdx = ev.repoName.indexOf('/');
                        const shortRepo =
                          slashIdx >= 0 ? ev.repoName.slice(slashIdx + 1) : ev.repoName;
                        const ownerPrefix =
                          slashIdx >= 0 ? ev.repoName.slice(0, slashIdx + 1) : '';

                        return (
                          <li key={ev.id} className="relative">
                            {/* Architectural node centered directly on the 1px vertical commit rail */}
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -left-[23.5px] top-[18px] h-2.5 w-2.5 rounded-full ring-[4px] ring-[#070707]"
                              style={{
                                backgroundColor: isHovered
                                  ? '#FF9B54'
                                  : isCommit
                                  ? '#F16B0D'
                                  : '#71717A',
                                transform: isHovered ? 'scale(1.2)' : 'scale(1)',
                                transition:
                                  'background-color 220ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                            />

                            <a
                              href={ev.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onMouseEnter={() => setHoveredEventId(ev.id)}
                              onMouseLeave={() =>
                                setHoveredEventId((prev) => (prev === ev.id ? null : prev))
                              }
                              onFocus={() => setHoveredEventId(ev.id)}
                              onBlur={() =>
                                setHoveredEventId((prev) => (prev === ev.id ? null : prev))
                              }
                              className="-mx-3 flex min-h-11 cursor-pointer flex-col gap-1.5 rounded-xl px-3 py-3 text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                              style={{
                                backgroundColor: isHovered
                                  ? 'rgba(255, 255, 255, 0.035)'
                                  : 'transparent',
                                transition: 'background-color 220ms ease',
                              }}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <p className="min-w-0 flex-1 break-words text-sm leading-snug">
                                  <span className="text-[#A1A1AA]">{ev.action}</span>{' '}
                                  <span className="text-[#A1A1AA]">{ownerPrefix}</span>
                                  <span
                                    className="font-medium"
                                    style={{
                                      color: isHovered ? '#FF9B54' : '#FFFFFF',
                                      transition: 'color 200ms ease',
                                    }}
                                  >
                                    {shortRepo}
                                  </span>
                                  {ev.isPrivate && (
                                    <span className="ml-2 inline-flex items-center gap-1 align-middle font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                                      <LockIcon className="h-2.5 w-2.5" />
                                      <span>Private</span>
                                    </span>
                                  )}
                                </p>
                                <span className="shrink-0 pt-0.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
                                  {formatRelativeTime(ev.createdAt, data.syncedAt)}
                                </span>
                              </div>

                              {(ev.sha || ev.detail) && (
                                <p
                                  title={ev.detail || undefined}
                                  className="flex min-w-0 items-baseline gap-2 text-xs leading-relaxed"
                                  style={{
                                    transform: isHovered ? 'translateX(3px)' : 'translateX(0px)',
                                    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                                  }}
                                >
                                  {ev.sha && (
                                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#FF9B54]">
                                      {ev.sha}
                                    </span>
                                  )}
                                  {ev.detail && (
                                    <span className="min-w-0 truncate text-[#D4D4D8]">
                                      {ev.detail}
                                    </span>
                                  )}
                                </p>
                              )}
                            </a>
                          </li>
                        );
                      })}
                    </ol>

                    {filteredEvents.length > DEFAULT_VISIBLE_EVENTS && (
                      <div className="mt-4 border-t border-white/[0.09] pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAllEvents((prev) => !prev)}
                          className="flex min-h-11 w-full cursor-pointer items-center justify-between font-mono text-xs uppercase tracking-[0.11em] text-[#A1A1AA] transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                        >
                          <span>
                            {showAllEvents
                              ? 'Show fewer events'
                              : `Show all ${filteredEvents.length} events`}
                          </span>
                          <span aria-hidden="true" className="text-[#FF9B54]">
                            {showAllEvents ? '−' : '+'}
                          </span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Right 7 Columns: Machined Searchable Repository Directory */}
            <div className="py-8 lg:col-span-7 lg:pl-10">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="text-base font-medium tracking-[-0.015em] text-white">
                    {activeTab === 'commits'
                      ? 'Active commit repositories'
                      : activeTab === 'code'
                      ? 'Code & fork repositories'
                      : 'Repositories'}
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-[#A1A1AA]">
                    {filteredRepositories.length}
                  </span>
                </div>

                <div className="relative w-full sm:w-64">
                  <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A1A1AA]" />
                  <input
                    type="search"
                    value={repoQuery}
                    onChange={(e) => setRepoQuery(e.target.value)}
                    placeholder="Filter repositories..."
                    aria-label="Filter repositories by name or description"
                    className="h-11 w-full rounded-xl border border-white/[0.11] bg-[#0B0B0E] pl-9 pr-10 text-base text-white placeholder-[#A1A1AA] transition-colors focus:border-[#F16B0D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-1 focus-visible:ring-offset-[#070707] xl:h-10 xl:text-[13px]"
                  />
                  {repoQuery && (
                    <button
                      type="button"
                      onClick={() => setRepoQuery('')}
                      aria-label="Clear repository search"
                      className="absolute right-0 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center text-xs text-[#A1A1AA] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>

              {/* Restrained language filter strip (flat dark cells + 2px active hairline, zero loud white pill) */}
              <div
                role="group"
                aria-label="Filter repositories by programming language"
                className="mt-5 flex flex-wrap items-center gap-1.5 border-b border-white/[0.09] pb-4"
              >
                {availableLanguages.map((lang) => {
                  const isSelected = effectiveLangFilter === lang;
                  const isIconTile = lang !== 'All' && hasLanguageIcon(lang);

                  if (isIconTile) {
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLangFilter((prev) => (prev === lang ? 'All' : lang))}
                        aria-label={`Filter repositories by ${lang}`}
                        aria-pressed={isSelected}
                        title={lang}
                        className="group/lang relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707] xl:h-10 xl:w-10"
                        style={{
                          borderColor: isSelected
                            ? 'rgba(241, 107, 13, 0.55)'
                            : 'rgba(255, 255, 255, 0.08)',
                          backgroundColor: isSelected ? '#141418' : 'rgba(255, 255, 255, 0.025)',
                        }}
                      >
                        <LanguageIcon
                          language={lang}
                          className={`${
                            lang.toLowerCase() === 'php' ? 'h-5 w-6' : 'h-[18px] w-[18px]'
                          } transition-opacity motion-reduce:transition-none ${
                            isSelected
                              ? 'opacity-100'
                              : 'opacity-80 group-hover/lang:opacity-100 group-focus-visible/lang:opacity-100'
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#F16B0D]"
                          style={{
                            transform: isSelected ? 'scaleX(1)' : 'scaleX(0)',
                            transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/15 bg-[#141418] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity duration-150 [@media(hover:hover)]:group-hover/lang:opacity-100 group-focus-visible/lang:opacity-100 motion-reduce:transition-none"
                        >
                          {lang}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLangFilter(lang)}
                      aria-pressed={isSelected}
                      className="relative inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border px-3.5 font-mono text-xs transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707] xl:h-10 xl:min-w-10"
                      style={{
                        borderColor: isSelected
                          ? 'rgba(241, 107, 13, 0.55)'
                          : 'rgba(255, 255, 255, 0.08)',
                        backgroundColor: isSelected ? '#141418' : 'rgba(255, 255, 255, 0.025)',
                        color: isSelected ? '#FFFFFF' : '#A1A1AA',
                      }}
                    >
                      <span>{lang}</span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#F16B0D]"
                        style={{
                          transform: isSelected ? 'scaleX(1)' : 'scaleX(0)',
                          transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div key={activeTab} className="tab-content-enter">
                {filteredRepositories.length === 0 ? (
                  <div className="py-14 text-left">
                    <p className="text-sm text-[#A1A1AA]">
                      No repositories match &ldquo;{repoQuery}&rdquo; in {effectiveLangFilter}.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRepoQuery('');
                        setLangFilter('All');
                        handleTabChange('all');
                      }}
                      className="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 border-b border-[#F16B0D] pb-1 font-mono text-xs uppercase tracking-[0.11em] text-[#FF9B54] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                    >
                      <span>Reset filters</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-white/[0.08]">
                      {visibleRepositories.map((repo) => {
                        const isHovered = hoveredRepoRowId === repo.id;
                        const repoLang = normalizeProgrammingLanguage(repo.language, repo.fullName);
                        const showLangIcon = repoLang ? hasLanguageIcon(repoLang) : false;

                        return (
                          <a
                            key={repo.id}
                            href={repo.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onMouseEnter={() => setHoveredRepoRowId(repo.id)}
                            onMouseLeave={() =>
                              setHoveredRepoRowId((prev) => (prev === repo.id ? null : prev))
                            }
                            onFocus={() => setHoveredRepoRowId(repo.id)}
                            onBlur={() =>
                              setHoveredRepoRowId((prev) => (prev === repo.id ? null : prev))
                            }
                            className="relative flex min-h-14 cursor-pointer flex-col justify-between gap-2.5 py-4 pl-4 pr-2 text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F16B0D] sm:flex-row sm:items-center sm:py-4.5"
                            style={{
                              backgroundColor: isHovered
                                ? 'rgba(255, 255, 255, 0.028)'
                                : 'transparent',
                              transition: 'background-color 220ms ease',
                            }}
                          >
                            {/* Left caliper hover rail */}
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-[#F16B0D]"
                              style={{
                                transformOrigin: 'center center',
                                transform: isHovered ? 'scaleY(1)' : 'scaleY(0)',
                                opacity: isHovered ? 1 : 0,
                                transition:
                                  'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
                              }}
                            />

                            <div className="min-w-0 max-w-xl">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <h4
                                  className="break-words text-base font-medium tracking-[-0.015em] sm:text-[17px]"
                                  style={{
                                    color: isHovered ? '#FF9B54' : '#FFFFFF',
                                    transition: 'color 200ms ease',
                                  }}
                                >
                                  {repo.name}
                                </h4>
                                {repo.isPrivate && (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                                    <LockIcon className="h-2.5 w-2.5" />
                                    <span>Private</span>
                                  </span>
                                )}
                                {repo.isFork && (
                                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                                    Fork
                                  </span>
                                )}
                              </div>
                              {repo.description && (
                                <p className="mt-1 line-clamp-1 text-sm text-[#A1A1AA]">
                                  {repo.description}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-4 font-mono text-xs tabular-nums text-[#A1A1AA]">
                              {repoLang && (
                                <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
                                  {showLangIcon ? (
                                    <LanguageIcon
                                      language={repoLang}
                                      className="h-3.5 w-3.5 shrink-0"
                                    />
                                  ) : (
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: getLanguageColor(repoLang) }}
                                    />
                                  )}
                                  <span>{repoLang}</span>
                                </span>
                              )}
                              {repo.stars > 0 && (
                                <span className="inline-flex items-center gap-1 text-[#FF9B54]">
                                  <StarIcon className="h-3 w-3" />
                                  <span>{repo.stars}</span>
                                </span>
                              )}
                              {repo.forks > 0 && (
                                <span className="inline-flex items-center gap-1 text-[#A1A1AA]">
                                  <ForkIcon className="h-3 w-3" />
                                  <span>{repo.forks}</span>
                                </span>
                              )}
                              <span>{formatRelativeTime(repo.pushedAt, data.syncedAt)}</span>
                              <span
                                aria-hidden="true"
                                className="inline-flex shrink-0"
                                style={{
                                  color: isHovered ? '#FF9B54' : '#71717A',
                                  transform: isHovered
                                    ? 'translate(2px, -2px)'
                                    : 'translate(0px, 0px)',
                                  transition:
                                    'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), color 200ms ease',
                                }}
                              >
                                <ArrowUpRightIcon className="h-3.5 w-3.5" />
                              </span>
                            </div>
                          </a>
                        );
                      })}
                    </div>

                    {filteredRepositories.length > DEFAULT_VISIBLE_REPOS && (
                      <div className="mt-2 border-t border-white/[0.09] pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAllRepos((prev) => !prev)}
                          className="flex min-h-11 w-full cursor-pointer items-center justify-between font-mono text-xs uppercase tracking-[0.11em] text-[#A1A1AA] transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                        >
                          <span>
                            {showAllRepos
                              ? 'Show fewer repositories'
                              : `Show all ${filteredRepositories.length} repositories`}
                          </span>
                          <span aria-hidden="true" className="text-[#FF9B54]">
                            {showAllRepos ? '−' : '+'}
                          </span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Restrained Closing Return Bar */}
          <div className="mt-14 flex flex-col items-start justify-between gap-6 border-t border-white/[0.08] pt-10 sm:flex-row sm:items-center lg:mt-20">
            <div>
              <p className="text-xl font-normal tracking-[-0.02em] text-white sm:text-2xl">
                Ready to head back to the portfolio?
              </p>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                Return to selected works, experience, and contact details.
              </p>
            </div>

            <HoldChargeButton
              size="compact"
              label="Back to Portfolio"
              holdMs={2000}
              disabled={isPulling}
              allowQuickClick
              ariaLabel="Return to main portfolio"
              onComplete={() => triggerPagePull('/', 'back', 'Portfolio')}
            />
          </div>
        </section>
      </main>
    </div>
  );
}

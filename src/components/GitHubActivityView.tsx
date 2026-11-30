'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Copy from './Copy';
import StringLine from './StringLine';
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

function CommitIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="2.75" />
      <line x1="8" y1="1.5" x2="8" y2="5.25" />
      <line x1="8" y1="10.75" x2="8" y2="14.5" />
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

function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`}
    >
      <path d="M13.5 8a5.5 5.5 0 1 1-1.38-3.65" />
      <path d="M13.5 2.75v2.75h-2.75" />
    </svg>
  );
}

export default function GitHubActivityView() {
  const { triggerPagePull, isPulling } = usePagePullTransition();

  const [data, setData] = useState<GitHubDashboardData>(VERIFIED_GITHUB_FALLBACK);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(true);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RepoTab>('all');
  const [langFilter, setLangFilter] = useState<string>('All');
  const [repoQuery, setRepoQuery] = useState<string>('');
  const [showAllEvents, setShowAllEvents] = useState<boolean>(false);
  const [showAllRepos, setShowAllRepos] = useState<boolean>(false);
  const [heroReady, setHeroReady] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : !(window as TransitionWindow).__pptInFlight
  );

  const mainRef = useRef<HTMLElement | null>(null);

  const loadLiveActivity = useCallback(async (forceRefresh = false) => {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const liveData = await fetchGitHubDashboardData(forceRefresh);
      setData(liveData);
    } catch {
      setRefreshError('Showing verified repository snapshot.');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchGitHubDashboardData(false)
      .then((liveData) => {
        if (!cancelled) {
          setData(liveData);
          setRefreshError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRefreshError('Showing verified repository snapshot.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronize hero reveal with the 4-second 3D transition handoff when arriving from /
  useEffect(() => {
    if (heroReady) return;
    const reveal = () => setHeroReady(true);
    window.addEventListener('ppt:arrive', reveal, { once: true });
    const safetyTimer = window.setTimeout(reveal, 5200);
    return () => {
      window.removeEventListener('ppt:arrive', reveal);
      window.clearTimeout(safetyTimer);
    };
  }, [heroReady]);

  // GSAP Hero Stagger + Below-the-Fold ScrollTrigger Choreography
  useEffect(() => {
    if (!heroReady || !mainRef.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      const heroItems = mainRef.current?.querySelectorAll('.gh-hero-stagger');
      if (heroItems && heroItems.length > 0) {
        gsap.fromTo(
          heroItems,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            stagger: 0.07,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
      }

      const revealSections = mainRef.current?.querySelectorAll('.gh-scroll-reveal');
      revealSections?.forEach((section) => {
        gsap.fromTo(
          section,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.68,
            ease: 'power3.out',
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

    return () => ctx.revert();
  }, [heroReady]);

  const contributionSummary = useMemo(() => {
    let activeDays = 0;
    let peakCount = 0;
    for (const day of data.contributions) {
      if (day.count > 0) {
        activeDays += 1;
        if (day.count > peakCount) peakCount = day.count;
      }
    }
    if (activeDays === 0) {
      return `${data.totalContributionsLastYear} contributions`;
    }
    return `${activeDays} active days · Peak ${peakCount}/day`;
  }, [data.contributions, data.totalContributionsLastYear]);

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

  const statTiles = [
    {
      label: 'Contributions',
      value: data.totalContributionsLastYear,
      note: 'Past 12 months',
      accent: true,
    },
    {
      label: 'Repositories',
      value: data.profile.publicRepos,
      note: 'Public owned',
      accent: false,
    },
    {
      label: 'Total stars',
      value: data.totalStars,
      note: 'Community stars',
      accent: false,
    },
    {
      label: 'Followers',
      value: data.profile.followers,
      note: `${data.totalForks} forks across repos`,
      accent: false,
    },
  ];

  return (
    <div className="relative min-h-screen w-full overflow-x-clip bg-[#070707] text-white">
      {/* Subtle architectural ember horizon glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[-14vw] h-[40vw] w-[72vw] -translate-x-1/2 rounded-full opacity-30 blur-[130px]"
        style={{
          background:
            'radial-gradient(circle, rgba(241,107,13,0.4) 0%, rgba(230,20,22,0.12) 48%, rgba(7,7,7,0) 76%)',
        }}
      />

      {/* Minimal Sticky Top Navigation */}
      <header className="sticky top-0 z-50 flex w-full items-center justify-between gap-3 border-b border-white/[0.08] bg-[#070707]/85 px-[5vw] py-3.5 backdrop-blur-xl lg:px-[4vw] lg:py-4">
        <Link
          href="/"
          onClick={handleBackToPortfolio}
          className="group flex shrink-0 items-center text-white no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
        >
          <Image
            src="/johann.svg"
            width={338}
            height={172}
            alt="Johann Logo"
            className="h-auto w-[92px] sm:w-[112px] lg:w-[132px]"
          />
        </Link>

        <div className="hidden shrink-0 items-center gap-2.5 rounded-full border border-white/[0.08] bg-white/[0.025] px-3.5 py-1.5 text-xs md:flex">
          <span
            className={`h-2 w-2 rounded-full ${
              isRefreshing
                ? 'animate-ping bg-[#F16B0D]'
                : data.isLive
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                : 'bg-[#F16B0D]'
            }`}
          />
          <span className="text-white/75">
            {isRefreshing
              ? 'Syncing with GitHub'
              : data.isLive
              ? 'Live from GitHub'
              : 'Verified snapshot'}
          </span>
          <span aria-hidden="true" className="hidden text-white/25 lg:inline">
            &middot;
          </span>
          <span className="hidden text-white/50 lg:inline">@{data.profile.login}</span>
          <button
            type="button"
            onClick={() => loadLiveActivity(true)}
            disabled={isRefreshing}
            className="ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#F16B0D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] disabled:opacity-50"
          >
            <RefreshIcon spinning={isRefreshing} />
            <span>Refresh</span>
          </button>
        </div>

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
              <Copy start={heroReady} animateOnScroll={false} stagger={0.015}>
                <h1
                  id="activity-page-heading"
                  className="text-[clamp(2.25rem,6.2vw,5.8rem)] font-normal leading-[1.03] tracking-[-0.035em] text-white"
                >
                  My GitHub <span className="text-[#F16B0D]">Activity</span>
                </h1>
              </Copy>
            </div>

            <div className="gh-hero-stagger flex flex-col items-start gap-5 lg:col-span-4 lg:items-end">
              <p className="max-w-sm text-sm leading-relaxed text-white/60 sm:text-[15px] lg:text-right">
                Live repositories, commit cadence, and 52-week contribution history from{' '}
                <span className="text-white/90">@{data.profile.login}</span>.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={data.profile.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="
                    group inline-flex h-11 items-center gap-2.5 rounded-full
                    bg-white px-5 text-sm font-medium text-[#070707] no-underline
                    transition-colors hover:bg-[#F16B0D] hover:text-white
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]
                  "
                >
                  <GitHubIcon className="h-4 w-4" />
                  <span>Open on GitHub</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>

                <button
                  type="button"
                  onClick={() => loadLiveActivity(true)}
                  disabled={isRefreshing}
                  className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-white/15 bg-white/[0.03] px-4 text-xs font-medium text-white/80 transition-colors hover:border-white/35 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] disabled:opacity-50 md:hidden"
                >
                  <RefreshIcon spinning={isRefreshing} />
                  <span>{isRefreshing ? 'Syncing' : 'Refresh'}</span>
                </button>
              </div>
            </div>
          </div>

          {refreshError && (
            <p role="status" className="mt-4 text-xs text-[#ff9852]">
              {refreshError}
            </p>
          )}

          {/* Gapless 1px Hairline Bento: Profile + 2x2 Metrics */}
          <div className="gh-hero-stagger mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-[24px] border border-white/[0.08] bg-white/[0.08] lg:mt-12 lg:grid-cols-12">
            {/* Profile Cell */}
            <div className="flex flex-col justify-between gap-6 bg-[#0a0a0c] p-5 sm:p-7 lg:col-span-5 lg:p-8">
              <div className="flex items-start gap-4">
                <Image
                  src={data.profile.avatarUrl}
                  alt={data.profile.name}
                  width={64}
                  height={64}
                  unoptimized
                  className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-white/15 sm:h-16 sm:w-16"
                />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-medium tracking-[-0.02em] text-white sm:text-2xl">
                    {data.profile.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-white/55 sm:text-[13px]">
                    <a
                      href={data.profile.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#F16B0D] underline-offset-4 hover:underline"
                    >
                      @{data.profile.login}
                    </a>
                    {formattedCompany && (
                      <>
                        <span aria-hidden="true" className="text-white/25">
                          &middot;
                        </span>
                        <span className="break-words text-white/60">{formattedCompany}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-white/65 sm:text-[15px]">
                {data.profile.bio}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-white/[0.08] pt-4 text-xs sm:text-[13px]">
                <span className="text-white/45">Latest push</span>
                {recentlyActive[0] ? (
                  <a
                    href={recentlyActive[0].htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 max-w-full truncate font-medium text-white/90 transition-colors hover:text-[#F16B0D]"
                  >
                    {recentlyActive[0].name}{' '}
                    <span className="font-normal text-white/45">
                      &middot; {formatRelativeTime(recentlyActive[0].pushedAt, data.syncedAt)}
                    </span>
                  </a>
                ) : (
                  <span className="text-white/60">Active</span>
                )}
              </div>
            </div>

            {/* 2x2 Architectural Metrics Matrix */}
            <div className="grid grid-cols-2 gap-px bg-white/[0.08] lg:col-span-7">
              {statTiles.map((tile) => (
                <div
                  key={tile.label}
                  className="flex flex-col justify-between gap-4 bg-[#0a0a0c] p-4 transition-colors duration-200 hover:bg-[#0f0f13] sm:p-7 lg:p-8"
                >
                  <span className="text-xs text-white/50 sm:text-sm">{tile.label}</span>
                  <div>
                    <p
                      className={`text-[clamp(1.85rem,3.6vw,3.5rem)] font-normal leading-none tracking-[-0.03em] tabular-nums ${
                        tile.accent ? 'text-[#F16B0D]' : 'text-white'
                      }`}
                    >
                      {tile.value}
                    </p>
                    <p className="mt-2.5 text-xs text-white/40">{tile.note}</p>
                  </div>
                </div>
              ))}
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
            <p className="mt-2 text-[11px] text-white/35 sm:hidden">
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

        {/* Recently Active — Gapless 3-Column Bento Strip */}
        <section
          aria-labelledby="recently-active-heading"
          className="gh-scroll-reveal py-10 lg:py-[4vw]"
        >
          <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <h2
              id="recently-active-heading"
              className="text-2xl font-normal tracking-[-0.025em] text-white sm:text-3xl lg:text-[2.25vw]"
            >
              Recently Active
            </h2>
            <p className="text-sm text-white/45">Most recently updated repositories</p>
          </div>

          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-[24px] border border-white/[0.08] bg-white/[0.08] md:grid-cols-2 lg:grid-cols-3">
            {recentlyActive.map((repo, idx) => (
              <a
                key={repo.id}
                href={repo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`
                  group flex min-w-0 flex-col justify-between bg-[#0a0a0c] p-5 text-white no-underline
                  transition-colors duration-200 hover:bg-[#101014] sm:p-7
                  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F16B0D]
                  ${idx === 2 ? 'md:col-span-2 lg:col-span-1' : ''}
                `}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    {(() => {
                      const repoLang = normalizeProgrammingLanguage(repo.language, repo.fullName);
                      return (
                        <span className="inline-flex items-center gap-2 text-white/65">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: getLanguageColor(repoLang) }}
                          />
                          <span>{repoLang || 'Repository'}</span>
                        </span>
                      );
                    })()}
                    <span className="tabular-nums text-white/40">
                      {formatRelativeTime(repo.pushedAt, data.syncedAt)}
                    </span>
                  </div>

                  <div className="mt-5 flex items-start justify-between gap-3">
                    <h3 className="break-words text-lg font-medium tracking-[-0.02em] text-white transition-colors group-hover:text-[#F16B0D] sm:text-xl">
                      {repo.name}
                    </h3>
                    <ArrowUpRightIcon className="mt-1 h-4 w-4 shrink-0 text-white/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F16B0D]" />
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-white/55">
                    {repo.description || 'Public repository maintained on GitHub.'}
                  </p>
                </div>

                <div className="mt-8 flex items-center justify-between border-t border-white/[0.06] pt-4 text-xs text-white/45">
                  <div className="flex items-center gap-3.5 tabular-nums">
                    {repo.stars > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#F16B0D]">
                        <StarIcon className="h-3.5 w-3.5" />
                        {repo.stars}
                      </span>
                    )}
                    {repo.forks > 0 && (
                      <span className="inline-flex items-center gap-1 text-white/60">
                        <ForkIcon className="h-3.5 w-3.5" />
                        {repo.forks}
                      </span>
                    )}
                    {repo.stars === 0 && repo.forks === 0 && (
                      <span>{repo.isFork ? 'Forked repository' : 'Source repository'}</span>
                    )}
                  </div>
                  <span className="text-white/40 transition-colors group-hover:text-white/80">
                    View repo
                  </span>
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* Balanced Two-Column Activity & Repositories Workspace */}
        <section
          aria-labelledby="workspace-heading"
          className="gh-scroll-reveal py-10 pb-[max(4rem,env(safe-area-inset-bottom))] sm:pb-20 lg:py-[4vw] lg:pb-[6vw]"
        >
          <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2
                id="workspace-heading"
                className="text-2xl font-normal tracking-[-0.025em] text-white sm:text-3xl lg:text-[2.25vw]"
              >
                Activity &amp; Repositories
              </h2>
              <p className="mt-1.5 text-sm text-white/50">
                Browse recent commits, forks, and public codebases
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

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left 5 Columns: Recent Activity Stream */}
            <div className="lg:col-span-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h3 className="text-base font-medium tracking-[-0.01em] text-white">
                  Recent activity
                </h3>
                <span className="text-xs tabular-nums text-white/40">
                  {filteredEvents.length} {filteredEvents.length === 1 ? 'event' : 'events'}
                </span>
              </div>

              <div className="rounded-[24px] border border-white/[0.08] bg-[#0a0a0c] p-4 sm:p-6">
                <div key={activeTab} className="tab-content-enter">
                  {filteredEvents.length === 0 ? (
                    <div className="py-12 text-center">
                      <p className="text-sm text-white/60">
                        {activeTab === 'commits'
                          ? 'No commit records found in this view.'
                          : 'No recent events in this filter category.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleTabChange('all')}
                        className="mt-3 cursor-pointer rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#F16B0D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                      >
                        Show all activity
                      </button>
                    </div>
                  ) : (
                    <>
                      <ul className="divide-y divide-white/[0.07]">
                        {visibleEvents.map((ev) => (
                          <li key={ev.id} className="py-3.5 first:pt-0.5 last:pb-0.5">
                            <a
                              href={ev.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="gh-row group flex min-h-11 items-start justify-between gap-3.5 no-underline focus-visible:outline-none"
                            >
                              <div className="flex min-w-0 flex-1 items-start gap-3">
                                <span
                                  aria-hidden="true"
                                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-[#F16B0D] transition-colors group-hover:bg-[#F16B0D] group-hover:text-white"
                                >
                                  {ev.type === 'ForkEvent' ? (
                                    <ForkIcon className="h-3.5 w-3.5" />
                                  ) : ev.type === 'PushEvent' || ev.type === 'CommitEvent' ? (
                                    <CommitIcon />
                                  ) : (
                                    <ArrowUpRightIcon className="h-3.5 w-3.5" />
                                  )}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="line-clamp-2 break-words text-sm text-white/90 transition-colors group-hover:text-[#F16B0D]">
                                    <span className="text-white/55">{ev.action}</span>{' '}
                                    <span className="font-medium text-white group-hover:text-[#F16B0D]">
                                      {ev.repoName}
                                    </span>
                                  </p>
                                  {ev.detail && (
                                    <p
                                      title={ev.detail}
                                      className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-white/50"
                                    >
                                      {ev.sha && (
                                        <span className="shrink-0 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-[#F16B0D]">
                                          {ev.sha}
                                        </span>
                                      )}
                                      <span className="min-w-0 truncate">{ev.detail}</span>
                                    </p>
                                  )}
                                </div>
                              </div>

                              <span className="shrink-0 pt-0.5 text-xs tabular-nums text-white/40">
                                {formatRelativeTime(ev.createdAt, data.syncedAt)}
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>

                      {filteredEvents.length > DEFAULT_VISIBLE_EVENTS && (
                        <div className="mt-4 border-t border-white/[0.07] pt-4">
                          <button
                            type="button"
                            onClick={() => setShowAllEvents((prev) => !prev)}
                            className="min-h-11 w-full cursor-pointer rounded-full border border-white/[0.1] bg-white/[0.03] py-2.5 text-xs font-medium text-white/75 transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D]"
                          >
                            {showAllEvents
                              ? 'Show fewer events'
                              : `Show all ${filteredEvents.length} events`}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Right 7 Columns: Searchable Repositories Directory */}
            <div className="lg:col-span-7">
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="text-base font-medium tracking-[-0.01em] text-white">
                    {activeTab === 'commits'
                      ? 'Active commit repositories'
                      : activeTab === 'code'
                      ? 'Code & fork repositories'
                      : 'Repositories'}
                  </h3>
                  <span className="text-xs tabular-nums text-white/40">
                    {filteredRepositories.length}
                  </span>
                </div>

                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    type="search"
                    value={repoQuery}
                    onChange={(e) => setRepoQuery(e.target.value)}
                    placeholder="Filter repositories..."
                    aria-label="Filter repositories by name or description"
                    className="h-11 w-full rounded-full border border-white/[0.12] bg-[#0a0a0c] pl-9 pr-4 text-base text-white placeholder-white/35 transition-colors focus:border-[#F16B0D] focus:outline-none sm:h-10 sm:w-56 sm:text-xs"
                  />
                </div>
              </div>

              <div
                role="group"
                aria-label="Filter repositories by programming language"
                className="mb-5 flex flex-wrap items-center gap-2"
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
                        className={`group/lang relative inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707] sm:h-10 sm:w-10 ${
                          isSelected
                            ? 'border-[#F16B0D] bg-[#16161A] shadow-[0_0_0_1px_rgba(241,107,13,0.4)]'
                            : 'border-white/[0.09] bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.09]'
                        }`}
                      >
                        <LanguageIcon
                          language={lang}
                          className={`${
                            lang.toLowerCase() === 'php' ? 'h-6 w-7' : 'h-5 w-5'
                          } transition-opacity motion-reduce:transition-none ${
                            isSelected
                              ? 'opacity-100'
                              : 'opacity-85 group-hover/lang:opacity-100 group-focus-visible/lang:opacity-100'
                          }`}
                        />
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1 left-1/2 h-[2px] w-4 -translate-x-1/2 rounded-full bg-[#F16B0D]"
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/15 bg-[#16161A] px-2.5 py-1 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 [@media(hover:hover)]:group-hover/lang:opacity-100 group-focus-visible/lang:opacity-100 motion-reduce:transition-none"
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
                      className={`inline-flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border px-3.5 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707] sm:h-10 sm:min-w-10 ${
                        isSelected
                          ? 'border-white bg-white font-medium text-[#070707]'
                          : 'border-white/[0.09] bg-white/[0.04] text-[#D4D4D8] hover:border-white/25 hover:bg-white/[0.09] hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>

              <div className="relative h-px w-full">
                <StringLine strokeColor="rgba(255, 255, 255, 0.25)" strokeWidth={1} />
              </div>

              <div key={activeTab} className="tab-content-enter">
                {filteredRepositories.length === 0 ? (
                  <div className="py-14 text-center">
                    <p className="text-sm text-white/65">
                      No repositories match &ldquo;{repoQuery}&rdquo; in {effectiveLangFilter}.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setRepoQuery('');
                        setLangFilter('All');
                        handleTabChange('all');
                      }}
                      className="mt-4 cursor-pointer rounded-full bg-[#F16B0D] px-5 py-2 text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] focus-visible:ring-offset-2 focus-visible:ring-offset-[#070707]"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <>
                    <div>
                      {visibleRepositories.map((repo) => (
                        <a
                          key={repo.id}
                          href={repo.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="gh-row group flex flex-col justify-between gap-3 border-b border-white/[0.07] py-4 text-white no-underline transition-colors focus-visible:outline-none sm:flex-row sm:items-center sm:py-5"
                        >
                          <div className="min-w-0 max-w-xl">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h4 className="break-words text-lg font-medium tracking-[-0.015em] text-white transition-colors group-hover:text-[#F16B0D] sm:text-xl">
                                {repo.name}
                              </h4>
                              {repo.stars > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-xs tabular-nums text-[#F16B0D]">
                                  <StarIcon className="h-3 w-3" />
                                  {repo.stars}
                                </span>
                              )}
                              {repo.forks > 0 && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-xs tabular-nums text-white/60">
                                  <ForkIcon className="h-3 w-3" />
                                  {repo.forks}
                                </span>
                              )}
                              {repo.isFork && (
                                <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] text-white/50">
                                  Fork
                                </span>
                              )}
                            </div>
                            {repo.description && (
                              <p className="mt-1 line-clamp-1 text-sm text-white/55">
                                {repo.description}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-4 text-xs text-white/50">
                            {(() => {
                              const repoLang = normalizeProgrammingLanguage(repo.language, repo.fullName);
                              return repoLang ? (
                                <span className="inline-flex items-center gap-1.5 text-white/75">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: getLanguageColor(repoLang) }}
                                  />
                                  {repoLang}
                                </span>
                              ) : null;
                            })()}
                            <span className="tabular-nums">
                              {formatRelativeTime(repo.pushedAt, data.syncedAt)}
                            </span>
                            <ArrowUpRightIcon className="h-3.5 w-3.5 text-white/30 transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F16B0D]" />
                          </div>
                        </a>
                      ))}
                    </div>

                    {filteredRepositories.length > DEFAULT_VISIBLE_REPOS && (
                      <div className="mt-5">
                        <button
                          type="button"
                          onClick={() => setShowAllRepos((prev) => !prev)}
                          className="min-h-11 cursor-pointer rounded-full border border-white/[0.1] bg-white/[0.03] px-5 py-2.5 text-xs font-medium text-white/75 transition-colors hover:border-white/25 hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F16B0D] sm:min-h-0 sm:py-2"
                        >
                          {showAllRepos
                            ? 'Show fewer repositories'
                            : `Show all ${filteredRepositories.length} repositories`}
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
              <p className="mt-1 text-sm text-white/50">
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

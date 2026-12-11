'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Copy from './Copy';
import StringLine from './StringLine';
import HoldChargeButton from './HoldChargeButton';
import LanguageIcon, { hasLanguageIcon } from './LanguageIcon';
import { usePagePullTransition } from './PagePullTransition';
import {
  fetchGitHubDashboardData,
  formatRelativeTime,
  normalizeProgrammingLanguage,
  VERIFIED_GITHUB_FALLBACK,
  type ContributionDay,
  type GitHubDashboardData,
} from '@/content/github-activity';

const BTN_LABEL = 'Hold to Open Activity';
const DESKTOP_WEEKS = 24;
const MOBILE_WEEKS = 16;
const HIDDEN_MOBILE_WEEKS = DESKTOP_WEEKS - MOBILE_WEEKS;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(monthIdx) || Number.isNaN(day) || monthIdx < 0 || monthIdx > 11) {
    return isoDate;
  }
  return `${MONTH_SHORT[monthIdx]} ${day}`;
}

function getLevelBackground(level: ContributionDay['level']): string {
  switch (level) {
    case 0:
      return 'rgba(255, 255, 255, 0.055)';
    case 1:
      return 'rgba(241, 107, 13, 0.30)';
    case 2:
      return 'rgba(241, 107, 13, 0.54)';
    case 3:
      return 'rgba(241, 107, 13, 0.78)';
    default:
      return '#F16B0D';
  }
}

export default function GitHubActivityTrigger() {
  const { triggerPagePull, isPulling } = usePagePullTransition();
  const [data, setData] = useState<GitHubDashboardData>(VERIFIED_GITHUB_FALLBACK);
  const [progress, setProgress] = useState(0);
  const [hoveredDay, setHoveredDay] = useState<ContributionDay | null>(null);

  useEffect(() => {
    let mounted = true;
    const sync = (force: boolean) => {
      void fetchGitHubDashboardData(force).then((live) => {
        if (mounted) setData(live);
      });
    };
    sync(true);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') sync(false);
    }, 45_000);
    const handleWake = () => {
      if (document.visibilityState === 'visible') sync(false);
    };
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);
    return () => {
      mounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, []);

  useEffect(() => {
    const resetTriggerCard = () => {
      setProgress(0);
      setHoveredDay(null);
    };
    if (!isPulling) {
      resetTriggerCard();
    }
    window.addEventListener('ppt:arrive', resetTriggerCard);
    return () => window.removeEventListener('ppt:arrive', resetTriggerCard);
  }, [isPulling]);

  const recentWeeks = useMemo(() => {
    const totalDays = DESKTOP_WEEKS * 7;
    const slice = data.contributions.slice(-totalDays);
    const cols: ContributionDay[][] = [];
    for (let i = 0; i < DESKTOP_WEEKS; i += 1) {
      cols.push(slice.slice(i * 7, i * 7 + 7));
    }
    return cols;
  }, [data.contributions]);

  const monthColumnMap = useMemo(() => {
    const map = new Map<number, string>();
    let prevMonth = '';
    recentWeeks.forEach((week, colIdx) => {
      const firstDate = week[0]?.date;
      if (!firstDate) return;
      const monthIdx = Number(firstDate.split('-')[1]) - 1;
      const label = MONTH_SHORT[monthIdx];
      if (label && label !== prevMonth) {
        // Skip crowding the final column if a new month starts on the very last week
        if (colIdx <= DESKTOP_WEEKS - 2) {
          map.set(colIdx, label);
        }
        prevMonth = label;
      }
    });
    return map;
  }, [recentWeeks]);

  const recentContributionTotal = useMemo(
    () => recentWeeks.reduce((sum, week) => sum + week.reduce((w, d) => w + d.count, 0), 0),
    [recentWeeks]
  );

  const mobileContributionTotal = useMemo(
    () =>
      recentWeeks
        .slice(HIDDEN_MOBILE_WEEKS)
        .reduce((sum, week) => sum + week.reduce((w, d) => w + d.count, 0), 0),
    [recentWeeks]
  );

  const topThreeRepos = data.repositories.slice(0, 3);
  const elapsedSeconds = (progress * 2).toFixed(1);
  const isCharging = progress > 0.01;

  return (
    <section
      id="github-portal"
      className="relative w-full overflow-x-clip bg-surface-obsidian py-[7vw] text-foreground max-md:py-[14vw]"
    >
      <div className="w-full pl-[max(5vw,env(safe-area-inset-left))] pr-[max(5vw,env(safe-area-inset-right))] min-[1025px]:px-[4vw]">
        <div className="relative h-px w-full">
          <StringLine strokeColor="rgba(255, 255, 255, 0.35)" strokeWidth={1} />
        </div>

        <div className="grid grid-cols-1 items-center gap-[5vw] py-[5.5vw] lg:grid-cols-12 max-md:gap-10 max-md:py-[10vw]">
          {/* Left Column: Editorial Context & Real-Time Metrics */}
          <div className="flex flex-col items-start lg:col-span-6">
            <div className="mb-4 inline-flex items-center gap-2.5 text-sm text-white/60">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
              </span>
              <span>GitHub Activity</span>
              <span className="text-white/30">&middot;</span>
              <span className="text-white/80">@{data.profile.login}</span>
            </div>

            <Copy stagger={0.015}>
              <h2 className="text-[4.8vw] leading-[1.18] pb-1 tracking-tight text-foreground max-[1025px]:text-[6.2vw] max-md:text-[8.2vw]">
                See What I&apos;m
                <br />
                Currently Building
              </h2>
            </Copy>

            <p className="mt-[1.6vw] max-w-[38rem] text-[1.15vw] leading-[1.6] text-white/65 max-[1025px]:mt-4 max-[1025px]:text-base max-md:text-sm">
              Live commits, active repositories, and contribution frequency pulled from{' '}
              <span className="text-foreground">@{data.profile.login}</span> on GitHub. Hold the
              charge trigger for two full seconds to pull the dedicated activity workspace into
              view.
            </p>

            {/* Verified Live Metrics */}
            <div className="mt-[2.8vw] grid w-full grid-cols-3 gap-2 sm:gap-6 border-t border-white/10 pt-[2vw] max-[1025px]:mt-8 max-[1025px]:pt-6 max-md:pt-5">
              <div className="flex flex-col justify-between rounded-2xl bg-white/[0.03] p-2.5 min-[360px]:p-3 border border-white/5 sm:rounded-none sm:bg-transparent sm:p-0 sm:border-0 min-w-0">
                <span className="text-[11px] min-[360px]:text-xs sm:text-[13px] leading-tight text-white/60">
                  <span className="min-[360px]:hidden">Commits (1Y)</span>
                  <span className="hidden min-[360px]:inline">Contributions (1Y)</span>
                </span>
                <p className="mt-2 sm:mt-1.5 text-2xl sm:text-3xl lg:text-[2.4vw] font-medium leading-none tracking-tight tabular-nums text-foreground">
                  {data.totalContributionsLastYear}
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl bg-white/[0.03] p-2.5 min-[360px]:p-3 border border-white/5 sm:rounded-none sm:bg-transparent sm:p-0 sm:border-0 min-w-0">
                <span className="text-[11px] min-[360px]:text-xs sm:text-[13px] leading-tight text-white/60">Public repos</span>
                <p className="mt-2 sm:mt-1.5 text-2xl sm:text-3xl lg:text-[2.4vw] font-medium leading-none tracking-tight tabular-nums text-foreground">
                  {data.profile.publicRepos}
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-2xl bg-white/[0.03] p-2.5 min-[360px]:p-3 border border-white/5 sm:rounded-none sm:bg-transparent sm:p-0 sm:border-0 min-w-0">
                <span className="text-[11px] min-[360px]:text-xs sm:text-[13px] leading-tight text-white/60">Stars earned</span>
                <p className="mt-2 sm:mt-1.5 text-2xl sm:text-3xl lg:text-[2.4vw] font-medium leading-none tracking-tight tabular-nums text-accent">
                  {data.totalStars}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Machined Single-Chassis GitHub Telemetry Instrument */}
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.11] bg-surface-tray">
              {/* Top flush 2px charge progress edge */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] bg-white/[0.06]"
              >
                <span
                  className="block h-full w-full origin-left bg-accent will-change-transform"
                  style={{ transform: `scaleX(${progress.toFixed(4)})` }}
                />
              </div>

              {/* Zone 1: Identity & Contextual Readout */}
              <div className="relative z-10 flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="currentColor"
                    className="shrink-0 text-ink-strong"
                    aria-hidden="true"
                  >
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                  </svg>
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[13px] tracking-[-0.01em] text-ink-muted">
                      github.com/
                      <span className="font-medium text-foreground">{data.profile.login}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {data.isLive ? 'Live sync' : 'Verified snapshot'} &middot; Updated{' '}
                      {topThreeRepos[0]
                        ? formatRelativeTime(topThreeRepos[0].pushedAt, data.syncedAt)
                        : 'recently'}
                    </p>
                  </div>
                </div>

                {/* Single contextual readout: live timer when holding, day detail on hover, 24w total at rest */}
                <div className="shrink-0 text-right font-mono tabular-nums">
                  {isCharging ? (
                    <>
                      <p className="text-xs font-medium text-accent-soft">
                        {elapsedSeconds}s / 2.0s
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">Charging</p>
                    </>
                  ) : hoveredDay ? (
                    <>
                      <p className="text-xs font-medium text-foreground">
                        {hoveredDay.count}{' '}
                        {hoveredDay.count === 1 ? 'commit' : 'commits'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {formatShortDate(hoveredDay.date)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-medium text-foreground">
                        <span className="sm:hidden">{mobileContributionTotal} commits</span>
                        <span className="hidden sm:inline">{recentContributionTotal} commits</span>
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        <span className="sm:hidden">Last 16 weeks</span>
                        <span className="hidden sm:inline">Last 24 weeks</span>
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Zone 2: Square Contribution Matrix Band (no nested card box) */}
              <div
                className="relative z-10 border-b border-white/[0.08] bg-black/35 px-4 py-4 sm:px-6 sm:py-5"
                onMouseLeave={() => setHoveredDay(null)}
              >
                {/* Month labels locked directly over each month's real starting week column */}
                <div
                  aria-hidden="true"
                  className="mb-2 grid grid-cols-[repeat(16,minmax(0,1fr))] gap-[3px] font-mono text-[10.5px] text-ink-muted sm:grid-cols-[repeat(24,minmax(0,1fr))] sm:gap-1"
                >
                  {recentWeeks.map((week, colIdx) => {
                    const hideOnMobile = colIdx < HIDDEN_MOBILE_WEEKS;
                    const monthLabel = monthColumnMap.get(colIdx);
                    return (
                      <span
                        key={week[0]?.date ?? colIdx}
                        className={`${hideOnMobile ? 'hidden sm:block' : 'block'} h-4 overflow-visible whitespace-nowrap leading-4`}
                      >
                        {monthLabel ?? ''}
                      </span>
                    );
                  })}
                </div>

                <div
                  role="img"
                  aria-label={`GitHub contribution graph across the last ${DESKTOP_WEEKS} weeks with ${recentContributionTotal} commits`}
                  className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-[3px] sm:grid-cols-[repeat(24,minmax(0,1fr))] sm:gap-1"
                >
                  {recentWeeks.map((week, colIdx) => {
                    const colThreshold = (colIdx + 1) / DESKTOP_WEEKS;
                    const isWaveLead =
                      isCharging &&
                      progress >= colThreshold - 0.08 &&
                      progress < colThreshold + 0.05;
                    const isChargedCol = isCharging && progress >= colThreshold;
                    const hideOnMobile = colIdx < HIDDEN_MOBILE_WEEKS;

                    return (
                      <div
                        key={week[0]?.date ?? colIdx}
                        className={`${hideOnMobile ? 'hidden sm:flex' : 'flex'} flex-col gap-[3px] sm:gap-1`}
                      >
                        {week.map((day, dIdx) => {
                          const isHovered = hoveredDay?.date === day.date;
                          const cellBg = isWaveLead
                            ? '#ffffff'
                            : isChargedCol
                              ? day.level > 0
                                ? '#FF9B54'
                                : 'rgba(241, 107, 13, 0.22)'
                              : getLevelBackground(day.level);

                          return (
                            <span
                              key={day.date || dIdx}
                              onMouseEnter={() => setHoveredDay(day)}
                              className={`aspect-square w-full rounded-[3px] transition-[background-color,transform] duration-150 ${
                                isHovered ? 'scale-110 ring-1 ring-white/85' : ''
                              }`}
                              style={{ backgroundColor: cellBg }}
                            />
                          );
                        })}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 font-mono text-[10.5px] text-ink-muted">
                  <span className="hidden sm:inline">Hover any day to inspect count</span>
                  <span className="sm:hidden">Last 16 weeks</span>
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span>Less</span>
                    {([0, 1, 2, 3, 4] as const).map((lvl) => (
                      <span
                        key={lvl}
                        className="h-2.5 w-2.5 rounded-[2px]"
                        style={{ backgroundColor: getLevelBackground(lvl) }}
                      />
                    ))}
                    <span>More</span>
                  </div>
                </div>
              </div>

              {/* Zone 3: Hairline Active Repository Ledger (replaces 3-column mini cards) */}
              <div className="relative z-10 border-b border-white/[0.08]">
                <div className="flex items-center justify-between px-5 pt-3.5 pb-2 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-muted sm:px-6">
                  <span>Active repositories</span>
                  <span>Latest push</span>
                </div>

                {topThreeRepos.length > 0 ? (
                  <ul className="m-0 list-none divide-y divide-white/[0.07] p-0">
                    {topThreeRepos.map((repo) => {
                      const lang =
                        normalizeProgrammingLanguage(repo.language, repo.fullName) ??
                        repo.language ??
                        'Code';
                      const showIcon = hasLanguageIcon(lang);

                      return (
                        <li key={repo.id}>
                          <a
                            href={repo.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex min-h-11 cursor-pointer items-center justify-between gap-4 px-5 py-2.5 transition-colors duration-150 hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:px-6"
                          >
                            <span className="flex min-w-0 items-center gap-3">
                              {showIcon ? (
                                <LanguageIcon
                                  language={lang}
                                  className="h-4 w-4 shrink-0"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 shrink-0 rounded-full bg-accent/80"
                                />
                              )}
                              <span className="truncate text-sm font-medium text-foreground transition-colors duration-150 group-hover:text-accent-soft">
                                {repo.name}
                              </span>
                              {repo.isPrivate && (
                                <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                                  Private
                                </span>
                              )}
                              <span className="hidden shrink-0 font-mono text-xs text-ink-muted sm:inline">
                                {lang}
                              </span>
                            </span>

                            <span className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-ink-secondary">
                              {repo.stars > 0 && (
                                <span className="inline-flex items-center gap-1 text-ink-muted">
                                  <svg
                                    viewBox="0 0 16 16"
                                    width="11"
                                    height="11"
                                    fill="currentColor"
                                    aria-hidden="true"
                                    className="text-accent-soft"
                                  >
                                    <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.75.75 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z" />
                                  </svg>
                                  {repo.stars}
                                </span>
                              )}
                              <span>{formatRelativeTime(repo.pushedAt, data.syncedAt)}</span>
                              <svg
                                viewBox="0 0 12 12"
                                width="11"
                                height="11"
                                fill="none"
                                aria-hidden="true"
                                className="text-ink-muted transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground"
                              >
                                <path
                                  d="M3.25 8.75L8.75 3.25M4.25 3.25H8.75V7.75"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-5 py-4 text-xs text-ink-muted sm:px-6">
                    No recent repositories available.
                  </p>
                )}
              </div>

              {/* Zone 4: Integrated Hold-to-Engage Launch Dock */}
              <div className="relative z-10 bg-black/25 px-5 py-4 sm:px-6">
                <HoldChargeButton
                  variant="deck"
                  label={BTN_LABEL}
                  holdMs={2000}
                  disabled={isPulling}
                  onProgress={setProgress}
                  onComplete={() =>
                    triggerPagePull('/activity', 'forward', 'My GitHub Activity')
                  }
                  ariaLabel="Hold for 2 seconds to open My GitHub Activity page"
                  hintIdle="Press and hold for 2.0s to open workspace"
                  hintActive="Charging... keep holding"
                  hintReleased="Released early, hold the full 2.0s to open"
                  hintDone="Opening My GitHub Activity..."
                />
              </div>
            </div>
          </div>
        </div>

        <div className="relative h-px w-full">
          <StringLine strokeColor="rgba(255, 255, 255, 0.35)" strokeWidth={1} />
        </div>
      </div>
    </section>
  );
}

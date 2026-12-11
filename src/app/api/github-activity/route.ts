import { connection } from 'next/server';
import {
  GITHUB_USERNAME,
  LANGUAGE_COLORS,
  normalizeProgrammingLanguage,
  VERIFIED_GITHUB_FALLBACK,
  type ContributionDay,
  type GitHubActivityEvent,
  type GitHubDashboardData,
  type GitHubRepository,
  type GitHubUserProfile,
  type LanguageShare,
} from '@/content/github-activity';

const AUTH_CACHE_TTL_MS = 12 * 1000; // 12s micro-cache for authenticated GraphQL (5,000 pts/hr)
const PUBLIC_CACHE_TTL_MS = 30 * 1000; // 30s micro-cache for public REST (ETag 304 costs 0 quota)
const GITHUB_API_TIMEOUT_MS = 8000;
const MAX_ETAG_ENTRIES = 64;

let serverCache: { data: GitHubDashboardData; timestamp: number; isAuthed: boolean } | null = null;
let lastLiveDashboard: GitHubDashboardData | null = null;
let serverInFlight: Promise<GitHubDashboardData> | null = null;
let publicRateLimitedUntil = 0;

interface EtagEntry {
  etag: string;
  data: unknown;
}

const etagStore = new Map<string, EtagEntry>();
const repoCommitsCache = new Map<
  string,
  { pushedAt: string; events: GitHubActivityEvent[]; subjects: Array<[string, string]> }
>();

interface GraphQLCommitNode {
  oid: string;
  messageHeadline: string;
  committedDate: string;
  url: string;
}

interface GraphQLRepoNode {
  databaseId: number;
  name: string;
  nameWithOwner: string;
  description: string | null;
  url: string;
  homepageUrl: string | null;
  stargazerCount: number;
  forkCount: number;
  pushedAt: string;
  updatedAt: string;
  isFork: boolean;
  isPrivate: boolean;
  primaryLanguage: { name: string } | null;
  repositoryTopics: { nodes: Array<{ topic: { name: string } }> };
  defaultBranchRef: {
    name: string;
    target: {
      history?: {
        nodes?: GraphQLCommitNode[];
      };
    } | null;
  } | null;
}

interface GraphQLViewerPayload {
  data?: {
    viewer?: {
      login: string;
      name: string | null;
      avatarUrl: string;
      url: string;
      bio: string | null;
      company: string | null;
      websiteUrl: string | null;
      followers: { totalCount: number };
      following: { totalCount: number };
      publicRepos: { totalCount: number };
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number;
          weeks: Array<{
            contributionDays: Array<{
              date: string;
              contributionCount: number;
              contributionLevel:
                | 'NONE'
                | 'FIRST_QUARTILE'
                | 'SECOND_QUARTILE'
                | 'THIRD_QUARTILE'
                | 'FOURTH_QUARTILE';
            }>;
          }>;
        };
      };
      repositories: {
        nodes: GraphQLRepoNode[];
      };
    };
  };
}

interface RawRestUser {
  login?: string;
  name?: string;
  avatar_url?: string;
  html_url?: string;
  bio?: string;
  company?: string | null;
  blog?: string | null;
  public_repos?: number;
  followers?: number;
  following?: number;
}

interface RawRestRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  pushed_at: string;
  updated_at: string;
  html_url: string;
  homepage: string | null;
  topics?: string[];
  fork: boolean;
  private?: boolean;
}

interface RawRestEvent {
  id: string;
  type: string;
  public?: boolean;
  repo?: { name?: string };
  payload?: {
    commits?: Array<{ sha?: string; message?: string }>;
    head?: string;
    size?: number;
    ref?: string;
    ref_type?: string;
    action?: string;
    forkee?: { full_name?: string };
    pull_request?: { title?: string; html_url?: string };
  };
  created_at: string;
}

interface RawRestCommit {
  sha?: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: { date?: string };
    committer?: { date?: string };
  };
}

interface RawContribPayload {
  total?: { lastYear?: number };
  contributions?: Array<{ date: string; count: number; level: number }>;
}

const VIEWER_GRAPHQL_QUERY = `
query ViewerRealtimeActivity {
  viewer {
    login
    name
    avatarUrl
    url
    bio
    company
    websiteUrl
    followers { totalCount }
    following { totalCount }
    publicRepos: repositories(privacy: PUBLIC, ownerAffiliations: [OWNER]) { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(first: 50, ownerAffiliations: [OWNER], orderBy: { field: PUSHED_AT, direction: DESC }) {
      nodes {
        databaseId
        name
        nameWithOwner
        description
        url
        homepageUrl
        stargazerCount
        forkCount
        pushedAt
        updatedAt
        isFork
        isPrivate
        primaryLanguage { name }
        repositoryTopics(first: 6) {
          nodes {
            topic { name }
          }
        }
        defaultBranchRef {
          name
          target {
            ... on Commit {
              history(first: 5) {
                nodes {
                  oid
                  messageHeadline
                  committedDate
                  url
                }
              }
            }
          }
        }
      }
    }
  }
}
`;

function mapGraphQLLevel(level: string): 0 | 1 | 2 | 3 | 4 {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

function computeLanguageShares(
  repos: ReadonlyArray<{ language: string | null; fullName: string }>
): LanguageShare[] {
  const counts = new Map<string, number>();
  for (const r of repos) {
    const lang = normalizeProgrammingLanguage(r.language, r.fullName);
    if (!lang) continue;
    counts.set(lang, (counts.get(lang) || 0) + 1);
  }
  const total = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  if (total === 0) return VERIFIED_GITHUB_FALLBACK.languages;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([language, count]) => ({
      language,
      count,
      percentage: Math.round((count / total) * 100),
      color: LANGUAGE_COLORS[language] || '#F16B0D',
    }));
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GITHUB_API_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function storeEtagEntry(key: string, etag: string, data: unknown) {
  if (etagStore.size >= MAX_ETAG_ENTRIES && !etagStore.has(key)) {
    const oldestKey = etagStore.keys().next().value;
    if (oldestKey) etagStore.delete(oldestKey);
  }
  etagStore.set(key, { etag, data });
}

// Conditional GitHub REST fetch using If-None-Match ETag so 304 responses consume zero rate-limit quota
async function fetchConditionalGitHubJson<T>(
  url: string,
  baseHeaders: Record<string, string>,
  cacheKeyPrefix = 'pub'
): Promise<{ data: T | null; live: boolean; rateLimited: boolean }> {
  const key = `${cacheKeyPrefix}:${url}`;
  const cached = etagStore.get(key);
  const headers: Record<string, string> = { ...baseHeaders };
  if (cached?.etag) {
    headers['If-None-Match'] = cached.etag;
  }

  try {
    const res = await fetchWithTimeout(url, { headers });

    if (res.status === 304 && cached) {
      return { data: cached.data as T, live: true, rateLimited: false };
    }

    if (res.ok) {
      const json = (await res.json()) as T;
      const etag = res.headers.get('etag');
      if (etag) {
        storeEtagEntry(key, etag, json);
      }
      return { data: json, live: true, rateLimited: false };
    }

    if (res.status === 403 || res.status === 429) {
      const remaining = res.headers.get('x-ratelimit-remaining');
      const resetEpochSec = Number(res.headers.get('x-ratelimit-reset') || '0');
      if (remaining === '0' && cacheKeyPrefix === 'pub') {
        const resetMs = resetEpochSec > 0 ? resetEpochSec * 1000 : Date.now() + 90_000;
        publicRateLimitedUntil = Math.min(resetMs, Date.now() + 3 * 60 * 1000);
      }
      return {
        data: cached ? (cached.data as T) : null,
        live: Boolean(cached),
        rateLimited: true,
      };
    }

    return {
      data: cached ? (cached.data as T) : null,
      live: Boolean(cached),
      rateLimited: false,
    };
  } catch {
    return {
      data: cached ? (cached.data as T) : null,
      live: Boolean(cached),
      rateLimited: false,
    };
  }
}

function mapRestEvents(
  rawEvents: RawRestEvent[],
  commitMap: Map<string, string>,
  privateRepoNames: Set<string>
): GitHubActivityEvent[] {
  return rawEvents
    .filter((ev) => ev.type !== 'WatchEvent')
    .slice(0, 20)
    .map((ev) => {
      let action = 'Activity on';
      let detail: string | null = null;
      let sha: string | null = null;
      const repoName = ev.repo?.name || GITHUB_USERNAME;
      const isPrivate = ev.public === false || privateRepoNames.has(repoName.toLowerCase());
      let repoUrl = `https://github.com/${repoName}`;

      if (ev.type === 'ForkEvent') {
        action = 'Forked repository';
        detail = ev.payload?.forkee?.full_name || null;
      } else if (ev.type === 'PushEvent') {
        const count = ev.payload?.commits?.length || ev.payload?.size || 1;
        action = count > 1 ? `Pushed ${count} commits to` : 'Committed to';
        const fullSha = ev.payload?.commits?.[0]?.sha || ev.payload?.head || null;
        const shortSha = fullSha ? fullSha.substring(0, 7) : null;
        const subject =
          ev.payload?.commits?.[0]?.message?.split('\n')[0]?.trim() ||
          (fullSha ? commitMap.get(fullSha) : undefined) ||
          (shortSha ? commitMap.get(shortSha) : undefined) ||
          null;
        detail =
          subject ||
          (ev.payload?.ref ? ev.payload.ref.replace('refs/heads/', 'branch: ') : null);
        sha = shortSha;
        if (fullSha) {
          repoUrl = `https://github.com/${repoName}/commit/${fullSha}`;
        }
      } else if (ev.type === 'CreateEvent') {
        action = `Created ${ev.payload?.ref_type || 'resource'} in`;
        detail = ev.payload?.ref || null;
      } else if (ev.type === 'PullRequestEvent') {
        action = `${ev.payload?.action === 'opened' ? 'Opened' : 'Updated'} pull request in`;
        detail = ev.payload?.pull_request?.title || null;
        if (ev.payload?.pull_request?.html_url) {
          repoUrl = ev.payload.pull_request.html_url;
        }
      }

      return {
        id: String(ev.id),
        type: ev.type,
        action,
        repoName,
        repoUrl,
        detail,
        sha,
        createdAt: ev.created_at,
        isPrivate,
      };
    });
}

function mergeAndSortEvents(
  directCommitEvents: GitHubActivityEvent[],
  restEvents: GitHubActivityEvent[],
  fallbackEvents: GitHubActivityEvent[]
): GitHubActivityEvent[] {
  const seenShas = new Set<string>();
  const seenIds = new Set<string>();
  const merged: GitHubActivityEvent[] = [];

  const pushUnique = (ev: GitHubActivityEvent) => {
    if (seenIds.has(ev.id)) return;
    if (ev.sha && seenShas.has(`${ev.repoName.toLowerCase()}:${ev.sha}`)) return;
    seenIds.add(ev.id);
    if (ev.sha) seenShas.add(`${ev.repoName.toLowerCase()}:${ev.sha}`);
    merged.push(ev);
  };

  // Prefer direct git commit history first (instant post-push accuracy, zero /events lag)
  for (const ev of directCommitEvents) pushUnique(ev);
  for (const ev of restEvents) pushUnique(ev);
  for (const ev of fallbackEvents) pushUnique(ev);

  return merged
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 30);
}

async function fetchAuthenticatedDashboard(token: string): Promise<GitHubDashboardData | null> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'johann-portfolio-telemetry',
  };

  const gqlRes = await fetchWithTimeout('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: VIEWER_GRAPHQL_QUERY }),
  }).catch(() => null);

  if (!gqlRes || !gqlRes.ok) {
    return null;
  }

  const gqlJson = (await gqlRes.json()) as GraphQLViewerPayload;
  const viewer = gqlJson?.data?.viewer;
  if (!viewer) return null;

  const login = viewer.login || GITHUB_USERNAME;

  const profile: GitHubUserProfile = {
    login,
    name: viewer.name || VERIFIED_GITHUB_FALLBACK.profile.name,
    avatarUrl: viewer.avatarUrl || VERIFIED_GITHUB_FALLBACK.profile.avatarUrl,
    htmlUrl: viewer.url || VERIFIED_GITHUB_FALLBACK.profile.htmlUrl,
    bio: (viewer.bio || VERIFIED_GITHUB_FALLBACK.profile.bio).trim(),
    company: viewer.company || VERIFIED_GITHUB_FALLBACK.profile.company,
    blog: viewer.websiteUrl || VERIFIED_GITHUB_FALLBACK.profile.blog,
    publicRepos: viewer.publicRepos?.totalCount ?? VERIFIED_GITHUB_FALLBACK.profile.publicRepos,
    followers: viewer.followers?.totalCount ?? VERIFIED_GITHUB_FALLBACK.profile.followers,
    following: viewer.following?.totalCount ?? VERIFIED_GITHUB_FALLBACK.profile.following,
  };

  const repoNodes = viewer.repositories?.nodes || [];
  const privateRepoNames = new Set<string>();

  const repositories: GitHubRepository[] = repoNodes.map((r) => {
    if (r.isPrivate) privateRepoNames.add(r.nameWithOwner.toLowerCase());
    return {
      id: r.databaseId,
      name: r.name,
      fullName: r.nameWithOwner,
      description: r.description || null,
      language: normalizeProgrammingLanguage(r.primaryLanguage?.name || null, r.nameWithOwner),
      stars: r.stargazerCount || 0,
      forks: r.forkCount || 0,
      pushedAt: r.pushedAt,
      updatedAt: r.updatedAt,
      htmlUrl: r.url,
      homepage: r.homepageUrl || null,
      topics: (r.repositoryTopics?.nodes || []).map((n) => n.topic.name),
      isFork: Boolean(r.isFork),
      isPrivate: Boolean(r.isPrivate),
    };
  });

  const totalStars = repositories.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = repositories.reduce((sum, r) => sum + r.forks, 0);
  const languages = computeLanguageShares(repositories);

  // Instant live commits directly from the top 10 most-recently-pushed repos (public + private)
  const directCommitEvents: GitHubActivityEvent[] = [];
  const commitMap = new Map<string, string>();
  for (const r of repoNodes.slice(0, 10)) {
    const commits = r.defaultBranchRef?.target?.history?.nodes || [];
    for (const c of commits) {
      if (!c.oid || !c.committedDate) continue;
      const shortSha = c.oid.substring(0, 7);
      commitMap.set(c.oid, c.messageHeadline);
      commitMap.set(shortSha, c.messageHeadline);
      directCommitEvents.push({
        id: `commit-${r.databaseId}-${shortSha}`,
        type: 'CommitEvent',
        action: 'Committed to',
        repoName: r.nameWithOwner,
        repoUrl: c.url,
        detail: c.messageHeadline || null,
        sha: shortSha,
        createdAt: c.committedDate,
        isPrivate: Boolean(r.isPrivate),
      });
    }
  }

  // Also pull authenticated user events (with ETag) to capture non-default branches, forks, and PRs
  const eventsResult = await fetchConditionalGitHubJson<RawRestEvent[]>(
    `https://api.github.com/users/${encodeURIComponent(login)}/events?per_page=30`,
    headers,
    'auth'
  );
  const restEvents = Array.isArray(eventsResult.data)
    ? mapRestEvents(eventsResult.data, commitMap, privateRepoNames)
    : [];

  const events = mergeAndSortEvents(directCommitEvents, restEvents, []);

  const calendar = viewer.contributionsCollection?.contributionCalendar;
  const contributions: ContributionDay[] = calendar?.weeks
    ? calendar.weeks.flatMap((w) =>
        w.contributionDays.map((d) => ({
          date: d.date,
          count: d.contributionCount || 0,
          level: mapGraphQLLevel(d.contributionLevel),
        }))
      )
    : VERIFIED_GITHUB_FALLBACK.contributions;

  const totalContributionsLastYear =
    typeof calendar?.totalContributions === 'number'
      ? calendar.totalContributions
      : contributions.reduce((sum, d) => sum + d.count, 0);

  return {
    profile,
    totalStars,
    totalForks,
    totalContributionsLastYear,
    repositories: repositories.length > 0 ? repositories : VERIFIED_GITHUB_FALLBACK.repositories,
    events: events.length > 0 ? events : VERIFIED_GITHUB_FALLBACK.events,
    contributions,
    languages,
    syncedAt: new Date().toISOString(),
    isLive: true,
    includesPrivate: true,
  };
}

async function fetchPublicRealtimeDashboard(): Promise<GitHubDashboardData> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'johann-portfolio-telemetry',
  };

  // Always allow contribution calendar proxy (independent of GitHub 60/hr IP quota)
  const contribPromise = fetchWithTimeout(
    `https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}?y=last`
  )
    .then((r) => (r.ok ? (r.json() as Promise<RawContribPayload>) : null))
    .catch(() => null);

  // Skip hammering GitHub REST while within an active 403 rate-limit backoff window
  const skipCoreRest = Date.now() < publicRateLimitedUntil;

  const [userOut, reposOut, eventsOut, contribJson] = await Promise.all([
    skipCoreRest
      ? Promise.resolve({ data: null as RawRestUser | null, live: false, rateLimited: true })
      : fetchConditionalGitHubJson<RawRestUser>(
          `https://api.github.com/users/${GITHUB_USERNAME}`,
          headers
        ),
    skipCoreRest
      ? Promise.resolve({ data: null as RawRestRepo[] | null, live: false, rateLimited: true })
      : fetchConditionalGitHubJson<RawRestRepo[]>(
          `https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=pushed&per_page=100&type=owner`,
          headers
        ),
    skipCoreRest
      ? Promise.resolve({ data: null as RawRestEvent[] | null, live: false, rateLimited: true })
      : fetchConditionalGitHubJson<RawRestEvent[]>(
          `https://api.github.com/users/${GITHUB_USERNAME}/events/public?per_page=30`,
          headers
        ),
    contribPromise,
  ]);

  const hasLiveGitHubCore = Boolean(userOut.live || reposOut.live);

  let contributions = lastLiveDashboard?.contributions ?? VERIFIED_GITHUB_FALLBACK.contributions;
  let totalContributionsLastYear =
    lastLiveDashboard?.totalContributionsLastYear ??
    VERIFIED_GITHUB_FALLBACK.totalContributionsLastYear;

  if (
    contribJson &&
    Array.isArray(contribJson.contributions) &&
    contribJson.contributions.length > 0
  ) {
    contributions = contribJson.contributions.map((c) => ({
      date: c.date,
      count: c.count || 0,
      level: Math.min(4, Math.max(0, c.level || 0)) as 0 | 1 | 2 | 3 | 4,
    }));
    totalContributionsLastYear =
      typeof contribJson.total?.lastYear === 'number'
        ? contribJson.total.lastYear
        : contributions.reduce((acc, d) => acc + d.count, 0);
  }

  // If GitHub core REST is temporarily rate-limited, keep the last verified live dashboard rather than regressing
  if (!hasLiveGitHubCore) {
    if (lastLiveDashboard) {
      return {
        ...lastLiveDashboard,
        contributions,
        totalContributionsLastYear,
      };
    }
    return {
      ...VERIFIED_GITHUB_FALLBACK,
      contributions,
      totalContributionsLastYear,
      syncedAt: new Date().toISOString(),
      isLive: false,
      includesPrivate: false,
    };
  }

  const userJson = userOut.data;
  const reposJson = reposOut.data;
  const eventsJson = eventsOut.data;

  const profile: GitHubUserProfile = userJson
    ? {
        login: userJson.login || VERIFIED_GITHUB_FALLBACK.profile.login,
        name: userJson.name || VERIFIED_GITHUB_FALLBACK.profile.name,
        avatarUrl: userJson.avatar_url || VERIFIED_GITHUB_FALLBACK.profile.avatarUrl,
        htmlUrl: userJson.html_url || VERIFIED_GITHUB_FALLBACK.profile.htmlUrl,
        bio: (userJson.bio || VERIFIED_GITHUB_FALLBACK.profile.bio).trim(),
        company: userJson.company || VERIFIED_GITHUB_FALLBACK.profile.company,
        blog: userJson.blog || VERIFIED_GITHUB_FALLBACK.profile.blog,
        publicRepos:
          typeof userJson.public_repos === 'number'
            ? userJson.public_repos
            : VERIFIED_GITHUB_FALLBACK.profile.publicRepos,
        followers:
          typeof userJson.followers === 'number'
            ? userJson.followers
            : VERIFIED_GITHUB_FALLBACK.profile.followers,
        following:
          typeof userJson.following === 'number'
            ? userJson.following
            : VERIFIED_GITHUB_FALLBACK.profile.following,
      }
    : lastLiveDashboard?.profile ?? VERIFIED_GITHUB_FALLBACK.profile;

  let repositories = lastLiveDashboard?.repositories ?? VERIFIED_GITHUB_FALLBACK.repositories;
  let totalStars = lastLiveDashboard?.totalStars ?? VERIFIED_GITHUB_FALLBACK.totalStars;
  let totalForks = lastLiveDashboard?.totalForks ?? VERIFIED_GITHUB_FALLBACK.totalForks;
  let languages = lastLiveDashboard?.languages ?? VERIFIED_GITHUB_FALLBACK.languages;

  if (Array.isArray(reposJson) && reposJson.length > 0) {
    totalStars = reposJson.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);
    totalForks = reposJson.reduce((acc, r) => acc + (r.forks_count || 0), 0);
    repositories = reposJson.slice(0, 50).map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      description: r.description || null,
      language: normalizeProgrammingLanguage(r.language, r.full_name),
      stars: r.stargazers_count || 0,
      forks: r.forks_count || 0,
      pushedAt: r.pushed_at,
      updatedAt: r.updated_at,
      htmlUrl: r.html_url,
      homepage: r.homepage || null,
      topics: r.topics || [],
      isFork: Boolean(r.fork),
      isPrivate: Boolean(r.private),
    }));
    languages = computeLanguageShares(repositories);
  }

  // Inspect direct commits from top 3 recently pushed repos ONLY when pushedAt changed (0 quota when idle)
  const directCommitEvents: GitHubActivityEvent[] = [];
  const commitMap = new Map<string, string>();
  const topRecentRepos = repositories.slice(0, 3);

  if (topRecentRepos.length > 0 && !reposOut.rateLimited) {
    const commitResults = await Promise.all(
      topRecentRepos.map(async (repo) => {
        const cached = repoCommitsCache.get(repo.fullName);
        if (cached && cached.pushedAt === repo.pushedAt) {
          return cached;
        }
        const commitOut = await fetchConditionalGitHubJson<RawRestCommit[]>(
          `https://api.github.com/repos/${repo.fullName}/commits?per_page=5`,
          headers
        );
        if (!Array.isArray(commitOut.data)) {
          return cached ?? null;
        }
        const events: GitHubActivityEvent[] = [];
        const subjects: Array<[string, string]> = [];
        for (const c of commitOut.data) {
          const subject = (c.commit?.message || '').split('\n')[0]?.trim() || null;
          const createdAt = c.commit?.committer?.date || c.commit?.author?.date;
          if (!c.sha || !createdAt) continue;
          const shortSha = c.sha.substring(0, 7);
          if (subject) {
            subjects.push([c.sha, subject], [shortSha, subject]);
          }
          events.push({
            id: `commit-${repo.id}-${shortSha}`,
            type: 'CommitEvent',
            action: 'Committed to',
            repoName: repo.fullName,
            repoUrl: c.html_url || `https://github.com/${repo.fullName}/commit/${c.sha}`,
            detail: subject,
            sha: shortSha,
            createdAt,
            isPrivate: Boolean(repo.isPrivate),
          });
        }
        const entry = { pushedAt: repo.pushedAt, events, subjects };
        repoCommitsCache.set(repo.fullName, entry);
        return entry;
      })
    );

    for (const entry of commitResults) {
      if (!entry) continue;
      for (const [k, v] of entry.subjects) commitMap.set(k, v);
      directCommitEvents.push(...entry.events);
    }
  }

  const restEvents =
    Array.isArray(eventsJson) && eventsJson.length > 0
      ? mapRestEvents(eventsJson, commitMap, new Set())
      : [];

  const events = mergeAndSortEvents(
    directCommitEvents,
    restEvents,
    directCommitEvents.length === 0 && restEvents.length === 0
      ? lastLiveDashboard?.events ?? VERIFIED_GITHUB_FALLBACK.events
      : []
  );

  return {
    profile,
    totalStars,
    totalForks,
    totalContributionsLastYear,
    repositories,
    events,
    contributions,
    languages,
    syncedAt: new Date().toISOString(),
    isLive: true,
    includesPrivate: false,
  };
}

async function resolveRealtimeDashboard(forceFresh: boolean): Promise<GitHubDashboardData> {
  const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || '';
  const isAuthed = Boolean(token);
  const ttl = isAuthed ? AUTH_CACHE_TTL_MS : PUBLIC_CACHE_TTL_MS;
  const now = Date.now();

  if (!forceFresh && serverCache && serverCache.isAuthed === isAuthed && now - serverCache.timestamp < ttl) {
    return serverCache.data;
  }
  if (serverInFlight) return serverInFlight;

  serverInFlight = (async () => {
    try {
      if (token) {
        const authed = await fetchAuthenticatedDashboard(token);
        if (authed) {
          serverCache = { data: authed, timestamp: Date.now(), isAuthed: true };
          lastLiveDashboard = authed;
          return authed;
        }
      }

      const pub = await fetchPublicRealtimeDashboard();
      if (pub.isLive) {
        lastLiveDashboard = pub;
      }
      serverCache = { data: pub, timestamp: Date.now(), isAuthed: false };
      return pub;
    } catch {
      return lastLiveDashboard || serverCache?.data || VERIFIED_GITHUB_FALLBACK;
    } finally {
      serverInFlight = null;
    }
  })();

  return serverInFlight;
}

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const forceFresh = url.searchParams.get('fresh') === '1';
  const payload = await resolveRealtimeDashboard(forceFresh);

  return Response.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    },
  });
}

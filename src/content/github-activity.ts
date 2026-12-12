export interface GitHubUserProfile {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  bio: string;
  company: string | null;
  blog: string | null;
  publicRepos: number;
  followers: number;
  following: number;
}

export interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  pushedAt: string;
  updatedAt: string;
  htmlUrl: string;
  homepage: string | null;
  topics: string[];
  isFork: boolean;
  isPrivate?: boolean;
}

export interface GitHubActivityEvent {
  id: string;
  type: string;
  action: string;
  repoName: string;
  repoUrl: string;
  detail: string | null;
  sha?: string | null;
  createdAt: string;
  isPrivate?: boolean;
}

export interface ContributionDay {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface LanguageShare {
  language: string;
  count: number;
  percentage: number;
  color: string;
}

export interface GitHubDashboardData {
  profile: GitHubUserProfile;
  totalStars: number;
  totalForks: number;
  totalContributionsLastYear: number;
  repositories: GitHubRepository[];
  events: GitHubActivityEvent[];
  contributions: ContributionDay[];
  languages: LanguageShare[];
  syncedAt: string;
  isLive: boolean;
  includesPrivate?: boolean;
}

export const GITHUB_USERNAME = 'Sutannn13';

export const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#F16B0D',
  JavaScript: '#F59E0B',
  PHP: '#D97706',
  Python: '#FBBF24',
  Go: '#FB923C',
  Rust: '#EA580C',
  Java: '#E61416',
  Shell: '#A1A1AA',
  SQL: '#D97706',
  Other: '#71717A',
};

/**
 * Known repository-level overrides where GitHub Linguist byte counts are skewed by
 * scraped HTML/CSS verification fixtures rather than application source code.
 */
const REPO_PROGRAMMING_LANGUAGE_OVERRIDES: Readonly<Record<string, string>> = {
  'sutannn13/portofolio': 'TypeScript',
};

/**
 * Authoritative mapping from GitHub Linguist language strings to canonical programming languages.
 * Markup, stylesheet, config, and document formats (HTML, CSS, SCSS, Markdown, JSON, TeX, Typst, etc.)
 * are intentionally omitted so `normalizeProgrammingLanguage` returns `null` for non-programming labels.
 */
const CANONICAL_PROGRAMMING_LANGUAGES: Readonly<Record<string, string>> = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  php: 'PHP',
  blade: 'PHP',
  python: 'Python',
  'jupyter notebook': 'Python',
  go: 'Go',
  rust: 'Rust',
  java: 'Java',
  kotlin: 'Kotlin',
  swift: 'Swift',
  dart: 'Dart',
  c: 'C',
  'c++': 'C++',
  'c#': 'C#',
  ruby: 'Ruby',
  lua: 'Lua',
  luau: 'Luau',
  shell: 'Shell',
  powershell: 'PowerShell',
  sql: 'SQL',
  r: 'R',
  scala: 'Scala',
  elixir: 'Elixir',
  zig: 'Zig',
  solidity: 'Solidity',
};

export function normalizeProgrammingLanguage(
  rawLanguage: string | null | undefined,
  repoFullName?: string | null
): string | null {
  if (repoFullName) {
    const override = REPO_PROGRAMMING_LANGUAGE_OVERRIDES[repoFullName.trim().toLowerCase()];
    if (override) return override;
  }
  if (!rawLanguage) return null;
  const key = rawLanguage.trim().toLowerCase();
  if (!key) return null;
  return CANONICAL_PROGRAMMING_LANGUAGES[key] ?? null;
}

export function computeProgrammingLanguageShares(
  repos: ReadonlyArray<{ language: string | null | undefined; fullName?: string | null }>
): LanguageShare[] {
  const counts = new Map<string, number>();
  for (const repo of repos) {
    const lang = normalizeProgrammingLanguage(repo.language, repo.fullName);
    if (!lang) continue;
    counts.set(lang, (counts.get(lang) || 0) + 1);
  }

  const topEntries = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);

  const total = topEntries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0) return [];

  // Largest-remainder rounding guarantees percentages are >= 1 and sum to exactly 100.
  const exact = topEntries.map(([language, count], idx) => {
    const rawPct = (count / total) * 100;
    const floored = Math.max(1, Math.floor(rawPct));
    return {
      language,
      count,
      floored,
      remainder: rawPct - Math.floor(rawPct),
      idx,
    };
  });

  const diff = 100 - exact.reduce((sum, item) => sum + item.floored, 0);
  if (diff > 0) {
    const byRemainderDesc = [...exact].sort((a, b) => b.remainder - a.remainder || a.idx - b.idx);
    for (let i = 0; i < diff; i++) {
      byRemainderDesc[i % byRemainderDesc.length].floored += 1;
    }
  } else if (diff < 0) {
    const adjustable = [...exact]
      .filter((item) => item.floored > 1)
      .sort((a, b) => a.remainder - b.remainder || b.floored - a.floored);
    for (let i = 0; i < -diff && adjustable.length > 0; i++) {
      const target = adjustable[i % adjustable.length];
      if (target.floored > 1) target.floored -= 1;
    }
  }

  return exact.map((item) => ({
    language: item.language,
    count: item.count,
    percentage: item.floored,
    color: LANGUAGE_COLORS[item.language] || LANGUAGE_COLORS.Other,
  }));
}

const VERIFIED_NON_ZERO_CONTRIBUTIONS: Record<string, [number, number]> = {
  "2026-01-07": [
    3,
    1
  ],
  "2026-02-13": [
    1,
    1
  ],
  "2026-02-14": [
    2,
    1
  ],
  "2026-02-15": [
    1,
    1
  ],
  "2026-02-16": [
    2,
    1
  ],
  "2026-02-17": [
    3,
    1
  ],
  "2026-02-19": [
    1,
    1
  ],
  "2026-02-20": [
    1,
    1
  ],
  "2026-02-23": [
    4,
    1
  ],
  "2026-02-24": [
    7,
    2
  ],
  "2026-02-26": [
    4,
    1
  ],
  "2026-02-27": [
    4,
    1
  ],
  "2026-03-01": [
    1,
    1
  ],
  "2026-03-02": [
    1,
    1
  ],
  "2026-03-03": [
    18,
    4
  ],
  "2026-03-04": [
    16,
    3
  ],
  "2026-03-07": [
    10,
    2
  ],
  "2026-03-08": [
    3,
    1
  ],
  "2026-03-09": [
    6,
    2
  ],
  "2026-03-10": [
    1,
    1
  ],
  "2026-03-11": [
    5,
    1
  ],
  "2026-03-12": [
    6,
    2
  ],
  "2026-03-14": [
    6,
    2
  ],
  "2026-03-15": [
    9,
    2
  ],
  "2026-03-17": [
    1,
    1
  ],
  "2026-03-27": [
    2,
    1
  ],
  "2026-03-28": [
    1,
    1
  ],
  "2026-03-30": [
    1,
    1
  ],
  "2026-03-31": [
    3,
    1
  ],
  "2026-04-01": [
    2,
    1
  ],
  "2026-04-03": [
    3,
    1
  ],
  "2026-04-05": [
    1,
    1
  ],
  "2026-04-06": [
    6,
    2
  ],
  "2026-04-07": [
    1,
    1
  ],
  "2026-04-09": [
    2,
    1
  ],
  "2026-04-10": [
    4,
    1
  ],
  "2026-04-11": [
    3,
    1
  ],
  "2026-04-12": [
    2,
    1
  ],
  "2026-04-13": [
    5,
    1
  ],
  "2026-04-14": [
    2,
    1
  ],
  "2026-04-16": [
    1,
    1
  ],
  "2026-04-17": [
    1,
    1
  ],
  "2026-04-18": [
    1,
    1
  ],
  "2026-04-19": [
    1,
    1
  ],
  "2026-04-20": [
    1,
    1
  ],
  "2026-04-23": [
    2,
    1
  ],
  "2026-04-25": [
    1,
    1
  ],
  "2026-04-26": [
    1,
    1
  ],
  "2026-04-27": [
    4,
    1
  ],
  "2026-04-28": [
    11,
    2
  ],
  "2026-04-29": [
    6,
    2
  ],
  "2026-05-01": [
    10,
    2
  ],
  "2026-05-02": [
    3,
    1
  ],
  "2026-05-03": [
    6,
    2
  ],
  "2026-05-04": [
    11,
    2
  ],
  "2026-05-05": [
    17,
    3
  ],
  "2026-05-06": [
    2,
    1
  ],
  "2026-05-07": [
    7,
    2
  ],
  "2026-05-08": [
    13,
    3
  ],
  "2026-05-10": [
    9,
    2
  ],
  "2026-05-11": [
    11,
    2
  ],
  "2026-05-12": [
    23,
    4
  ],
  "2026-05-13": [
    2,
    1
  ],
  "2026-05-14": [
    15,
    3
  ],
  "2026-05-15": [
    1,
    1
  ],
  "2026-05-16": [
    1,
    1
  ],
  "2026-05-17": [
    1,
    1
  ],
  "2026-05-22": [
    3,
    1
  ],
  "2026-05-27": [
    6,
    2
  ],
  "2026-05-28": [
    4,
    1
  ],
  "2026-05-29": [
    8,
    2
  ],
  "2026-05-30": [
    1,
    1
  ],
  "2026-05-31": [
    3,
    1
  ],
  "2026-06-01": [
    4,
    1
  ],
  "2026-06-02": [
    3,
    1
  ],
  "2026-06-04": [
    2,
    1
  ],
  "2026-06-06": [
    1,
    1
  ],
  "2026-06-09": [
    1,
    1
  ],
  "2026-06-10": [
    3,
    1
  ],
  "2026-06-11": [
    14,
    3
  ],
  "2026-06-12": [
    2,
    1
  ],
  "2026-06-13": [
    1,
    1
  ],
  "2026-06-15": [
    1,
    1
  ],
  "2026-06-19": [
    12,
    3
  ],
  "2026-06-20": [
    1,
    1
  ],
  "2026-06-21": [
    2,
    1
  ],
  "2026-06-24": [
    2,
    1
  ],
  "2026-06-25": [
    3,
    1
  ],
  "2026-06-26": [
    10,
    2
  ],
  "2026-06-28": [
    5,
    1
  ],
  "2026-06-29": [
    6,
    2
  ],
  "2026-06-30": [
    1,
    1
  ],
  "2026-07-03": [
    2,
    1
  ],
  "2026-07-05": [
    3,
    1
  ],
  "2026-07-07": [
    1,
    1
  ],
  "2026-07-11": [
    1,
    1
  ],
  "2026-07-16": [
    10,
    2
  ],
  "2026-08-01": [
    1,
    1
  ],
  "2026-08-02": [
    1,
    1
  ],
  "2026-08-16": [
    2,
    1
  ],
  "2026-08-18": [
    2,
    1
  ],
  "2026-08-19": [
    4,
    1
  ],
  "2026-08-29": [
    1,
    1
  ],
  "2026-08-30": [
    3,
    1
  ],
  "2026-08-31": [
    10,
    2
  ],
  "2026-09-01": [
    5,
    1
  ],
  "2026-09-02": [
    5,
    1
  ],
  "2026-09-03": [
    3,
    1
  ],
  "2026-09-04": [
    3,
    1
  ],
  "2026-09-05": [
    7,
    2
  ],
  "2026-09-07": [
    6,
    2
  ],
  "2026-09-08": [
    8,
    2
  ],
  "2026-09-12": [
    1,
    1
  ],
  "2026-09-18": [
    1,
    1
  ],
  "2026-09-19": [
    4,
    1
  ],
  "2026-09-21": [
    3,
    1
  ],
  "2026-10-08": [
    1,
    1
  ],
  "2026-10-11": [
    1,
    1
  ],
  "2026-10-12": [
    4,
    1
  ],
  "2026-10-14": [
    1,
    1
  ],
  "2026-10-16": [
    1,
    1
  ],
  "2026-10-20": [
    4,
    1
  ],
  "2026-10-21": [
    1,
    1
  ]
};

function buildFallbackContributions(): ContributionDay[] {
  const start = new Date('2025-11-02T00:00:00Z');
  const days: ContributionDay[] = [];
  for (let i = 0; i < 365; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const entry = VERIFIED_NON_ZERO_CONTRIBUTIONS[iso];
    days.push({
      date: iso,
      count: entry ? entry[0] : 0,
      level: (entry ? entry[1] : 0) as 0 | 1 | 2 | 3 | 4,
    });
  }
  return days;
}

export const VERIFIED_GITHUB_FALLBACK: GitHubDashboardData = {
  profile: {
    login: "Sutannn13",
    name: "Sutan Arlie Johan",
    avatarUrl: "https://avatars.githubusercontent.com/u/201787510?v=4",
    htmlUrl: "https://github.com/Sutannn13",
    bio: "yarobun~Full-Stack dev @ Kamiko. I write Laravel by day, debug my own code by night.",
    company: "Kamiko Cipta Solusi",
    blog: "https://portofolio-johan-puce.vercel.app/",
    publicRepos: 22,
    followers: 18,
    following: 16,
  },
  totalStars: 17,
  totalForks: 1,
  totalContributionsLastYear: 490,
  repositories: [
  {
    "id": 1441938425,
    "name": "portofolio",
    "fullName": "Sutannn13/portofolio",
    "description": null,
    "language": "TypeScript",
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-11-29T15:48:40Z",
    "updatedAt": "2026-11-11T14:32:31Z",
    "htmlUrl": "https://github.com/Sutannn13/portofolio",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1464499902,
    "name": "laporan-generator",
    "fullName": "Sutannn13/laporan-generator",
    "description": null,
    "language": "Python",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-11-27T09:10:31Z",
    "updatedAt": "2026-11-19T19:21:16Z",
    "htmlUrl": "https://github.com/Sutannn13/laporan-generator",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1428263597,
    "name": "templatebsi-fork",
    "fullName": "Sutannn13/templatebsi-fork",
    "description": "Template penulisan naskah Proposal dan Laporan Praktik Kerja Lapangan (PKL) berbasis Typst untuk Program Studi Teknologi Informasi (S1), Fakultas Teknik & Informatika, Universitas Bina Sarana Informatika.",
    "language": null,
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-10-20T12:54:29Z",
    "updatedAt": "2026-10-21T11:07:33Z",
    "htmlUrl": "https://github.com/Sutannn13/templatebsi-fork",
    "homepage": null,
    "topics": [],
    "isFork": true
  },
  {
    "id": 1171783610,
    "name": "Sutannn13",
    "fullName": "Sutannn13/Sutannn13",
    "description": null,
    "language": "Python",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-10-13T09:26:31Z",
    "updatedAt": "2026-10-13T09:26:34Z",
    "htmlUrl": "https://github.com/Sutannn13/Sutannn13",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1335679339,
    "name": "mau-s-kitchen",
    "fullName": "Sutannn13/mau-s-kitchen",
    "description": null,
    "language": "TypeScript",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-09-11T19:17:52Z",
    "updatedAt": "2026-09-08T15:54:12Z",
    "htmlUrl": "https://github.com/Sutannn13/mau-s-kitchen",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1358353441,
    "name": "webproof",
    "fullName": "Sutannn13/webproof",
    "description": null,
    "language": null,
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-09-05T16:12:25Z",
    "updatedAt": "2026-09-05T16:12:25Z",
    "htmlUrl": "https://github.com/Sutannn13/webproof",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1352765762,
    "name": "jakarta-tech-expo",
    "fullName": "Sutannn13/jakarta-tech-expo",
    "description": null,
    "language": null,
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-08-31T19:47:55Z",
    "updatedAt": "2026-08-31T19:49:12Z",
    "htmlUrl": "https://github.com/Sutannn13/jakarta-tech-expo",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1338111026,
    "name": "press-release-auto-generate",
    "fullName": "Sutannn13/press-release-auto-generate",
    "description": "this project for pres release auto generate",
    "language": "TypeScript",
    "stars": 1,
    "forks": 1,
    "pushedAt": "2026-08-19T07:46:23Z",
    "updatedAt": "2026-09-08T15:54:15Z",
    "htmlUrl": "https://github.com/Sutannn13/press-release-auto-generate",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1289943560,
    "name": "bot-discord-2",
    "fullName": "Sutannn13/bot-discord-2",
    "description": "bot buat server dc gw",
    "language": "JavaScript",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-07-16T06:17:06Z",
    "updatedAt": "2026-07-16T06:17:11Z",
    "htmlUrl": "https://github.com/Sutannn13/bot-discord-2",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1251042858,
    "name": "Skill-Path-AI",
    "fullName": "Sutannn13/Skill-Path-AI",
    "description": "website for generate ur skill and make a profesional portofolio, also u can finf a job/intern. ",
    "language": "TypeScript",
    "stars": 3,
    "forks": 0,
    "pushedAt": "2026-07-16T04:31:30Z",
    "updatedAt": "2026-07-16T04:31:34Z",
    "htmlUrl": "https://github.com/Sutannn13/Skill-Path-AI",
    "homepage": "https://skill-path-ai-kappa.vercel.app",
    "topics": [],
    "isFork": false
  },
  {
    "id": 1265282277,
    "name": "PortofolioJohan",
    "fullName": "Sutannn13/PortofolioJohan",
    "description": "Personal portofolio Sutan Arlie Johan",
    "language": "TypeScript",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-07-03T14:11:27Z",
    "updatedAt": "2026-07-03T14:11:31Z",
    "htmlUrl": "https://github.com/Sutannn13/PortofolioJohan",
    "homepage": "https://portofolio-johan-puce.vercel.app",
    "topics": [],
    "isFork": false
  },
  {
    "id": 1281040078,
    "name": "Let-s-AFK-Project",
    "fullName": "Sutannn13/Let-s-AFK-Project",
    "description": "let's afk project ",
    "language": "JavaScript",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-06-26T13:41:47Z",
    "updatedAt": "2026-07-15T18:03:33Z",
    "htmlUrl": "https://github.com/Sutannn13/Let-s-AFK-Project",
    "homepage": "https://let-s-afk-project.vercel.app",
    "topics": [],
    "isFork": false
  },
  {
    "id": 1234824476,
    "name": "solar-system-ar",
    "fullName": "Sutannn13/solar-system-ar",
    "description": "Aplikasi Web Augmented Reality Tata Surya sebagai media pembelajaran interaktif menggunakan A-Frame dan AR.js.",
    "language": "TypeScript",
    "stars": 0,
    "forks": 1,
    "pushedAt": "2026-06-19T15:02:39Z",
    "updatedAt": "2026-06-19T15:02:49Z",
    "htmlUrl": "https://github.com/Sutannn13/solar-system-ar",
    "homepage": "https://solar-system-ar-sigma.vercel.app",
    "topics": [],
    "isFork": false
  },
  {
    "id": 1196386337,
    "name": "Clone-Porto-V2",
    "fullName": "Sutannn13/Clone-Porto-V2",
    "description": "porto clone v2",
    "language": "TypeScript",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-06-10T16:24:45Z",
    "updatedAt": "2026-06-10T16:30:59Z",
    "htmlUrl": "https://github.com/Sutannn13/Clone-Porto-V2",
    "homepage": "https://sutan-portov2.vercel.app",
    "topics": [],
    "isFork": false
  },
  {
    "id": 1254526434,
    "name": "HMTI-MARGONDA",
    "fullName": "Sutannn13/HMTI-MARGONDA",
    "description": "Website Himpunan Mahasiswa Teknologi informasi UBSI Margonda",
    "language": "TypeScript",
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-06-01T12:22:56Z",
    "updatedAt": "2026-06-01T12:23:00Z",
    "htmlUrl": "https://github.com/Sutannn13/HMTI-MARGONDA",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1246494407,
    "name": "SKILLMATCH.AI",
    "fullName": "Sutannn13/SKILLMATCH.AI",
    "description": "Aplikasi  mencari lowongna magang dengan menyesuaikan skill pribadi, masukan repo&link Linkedin kamu agar AI bisa generate lowongan yang sesuai dengan kemampuan anda",
    "language": "TypeScript",
    "stars": 0,
    "forks": 0,
    "pushedAt": "2026-05-22T09:57:54Z",
    "updatedAt": "2026-05-22T09:58:04Z",
    "htmlUrl": "https://github.com/Sutannn13/SKILLMATCH.AI",
    "homepage": null,
    "topics": [],
    "isFork": false
  },
  {
    "id": 1202243872,
    "name": "toko-listrik-arip",
    "fullName": "Sutannn13/toko-listrik-arip",
    "description": "toko peralatan warung arip",
    "language": "PHP",
    "stars": 1,
    "forks": 0,
    "pushedAt": "2026-05-16T12:29:05Z",
    "updatedAt": "2026-05-16T12:29:09Z",
    "htmlUrl": "https://github.com/Sutannn13/toko-listrik-arip",
    "homepage": null,
    "topics": [],
    "isFork": false
  }
],
  events: [
    {
      id: 'evt-fork-templatebsi',
      type: 'ForkEvent',
      action: 'Forked repository',
      repoName: 'fatidaprilian/templatebsi',
      repoUrl: 'https://github.com/Sutannn13/templatebsi-fork',
      detail: 'Sutannn13/templatebsi-fork',
      sha: null,
      createdAt: '2026-10-21T11:07:33Z',
    },
    {
      id: 'cmt-a55492e',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/templatebsi-fork',
      repoUrl: 'https://github.com/Sutannn13/templatebsi-fork/commit/a55492e',
      detail: 'feat: adjust page number header-ascent and footer-descent per section 2.4',
      sha: 'a55492e',
      createdAt: '2026-10-20T12:54:10Z',
    },
    {
      id: 'cmt-ef34564',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/templatebsi-fork',
      repoUrl: 'https://github.com/Sutannn13/templatebsi-fork/commit/ef34564',
      detail: 'feat: update list markers and indentation rules for lists and enums',
      sha: 'ef34564',
      createdAt: '2026-10-20T12:32:51Z',
    },
    {
      id: 'cmt-82136a1',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/templatebsi-fork',
      repoUrl: 'https://github.com/Sutannn13/templatebsi-fork/commit/82136a1',
      detail: 'fix(cli): resolve line endings, executable mode, and conflict handling',
      sha: '82136a1',
      createdAt: '2026-10-20T09:53:19Z',
    },
    {
      id: 'cmt-2ca8e50',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/templatebsi-fork',
      repoUrl: 'https://github.com/Sutannn13/templatebsi-fork/commit/2ca8e50',
      detail: 'fix: align template with Buku Pedoman PKL UBSI 2026 specifications',
      sha: '2ca8e50',
      createdAt: '2026-10-15T04:04:25Z',
    },
    {
      id: 'cmt-0810e8d',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/mau-s-kitchen',
      repoUrl: 'https://github.com/Sutannn13/mau-s-kitchen/commit/0810e8d',
      detail: 'chore(repo): keep internal files local and fix copy feedback',
      sha: '0810e8d',
      createdAt: '2026-09-08T15:20:27Z',
    },
    {
      id: 'cmt-8e19ee5',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/mau-s-kitchen',
      repoUrl: 'https://github.com/Sutannn13/mau-s-kitchen/commit/8e19ee5',
      detail: 'merge(main): align staging after repository cleanup',
      sha: '8e19ee5',
      createdAt: '2026-09-08T14:44:59Z',
    },
    {
      id: 'cmt-067a08e',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/mau-s-kitchen',
      repoUrl: 'https://github.com/Sutannn13/mau-s-kitchen/commit/067a08e',
      detail: 'fix(ui): show one copy success check',
      sha: '067a08e',
      createdAt: '2026-09-08T14:33:47Z',
    },
    {
      id: 'cmt-6baf44c',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/mau-s-kitchen',
      repoUrl: 'https://github.com/Sutannn13/mau-s-kitchen/commit/6baf44c',
      detail: 'fix(staging): verify deployments behind Cloudflare Access (#1)',
      sha: '6baf44c',
      createdAt: '2026-09-08T11:43:47Z',
    },
    {
      id: 'cmt-4a1e612',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/press-release-auto-generate',
      repoUrl: 'https://github.com/Sutannn13/press-release-auto-generate/commit/4a1e612',
      detail: 'Remove login requirement for seamless generation flow',
      sha: '4a1e612',
      createdAt: '2026-08-19T07:45:55Z',
    },
    {
      id: 'cmt-777965d',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/press-release-auto-generate',
      repoUrl: 'https://github.com/Sutannn13/press-release-auto-generate/commit/777965d',
      detail: 'Fix Render free tier blueprint & web service routing',
      sha: '777965d',
      createdAt: '2026-08-18T20:19:32Z',
    },
    {
      id: 'cmt-ee6e659',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/press-release-auto-generate',
      repoUrl: 'https://github.com/Sutannn13/press-release-auto-generate/commit/ee6e659',
      detail: 'Update Gemini configuration for latest model integrations',
      sha: 'ee6e659',
      createdAt: '2026-08-18T19:49:56Z',
    },
    {
      id: 'cmt-773112a',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/bot-discord-2',
      repoUrl: 'https://github.com/Sutannn13/bot-discord-2/commit/773112a',
      detail: 'feat: tier tampilan (owner/admin/mod/member) + badge & gelar level',
      sha: '773112a',
      createdAt: '2026-07-16T06:17:03Z',
    },
    {
      id: 'cmt-2927cb5',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/bot-discord-2',
      repoUrl: 'https://github.com/Sutannn13/bot-discord-2/commit/2927cb5',
      detail: 'feat: upgrade roles security, sp system, and add timeout commands',
      sha: '2927cb5',
      createdAt: '2026-07-11T13:26:01Z',
    },
    {
      id: 'cmt-2fd20ac',
      type: 'CommitEvent',
      action: 'Committed to',
      repoName: 'Sutannn13/bot-discord-2',
      repoUrl: 'https://github.com/Sutannn13/bot-discord-2/commit/2fd20ac',
      detail: 'Pin Node 22 di Railway (fix: native WebSocket not found)',
      sha: '2fd20ac',
      createdAt: '2026-07-07T09:58:58Z',
    },
  ],
  contributions: buildFallbackContributions(),
  languages: [
    { language: 'TypeScript', count: 10, percentage: 53, color: LANGUAGE_COLORS.TypeScript },
    { language: 'JavaScript', count: 5, percentage: 26, color: LANGUAGE_COLORS.JavaScript },
    { language: 'PHP', count: 2, percentage: 11, color: LANGUAGE_COLORS.PHP },
    { language: 'Python', count: 2, percentage: 10, color: LANGUAGE_COLORS.Python },
  ],
  syncedAt: '2026-11-01T10:00:00.000Z',
  isLive: false,
};

export function formatRelativeTime(
  isoDate: string,
  referenceIso: string = '2026-11-01T10:00:00.000Z'
): string {
  const time = Date.parse(isoDate);
  const refTime = Date.parse(referenceIso);
  if (Number.isNaN(time) || Number.isNaN(refTime)) return 'recently';
  const diffSec = Math.max(1, Math.floor((refTime - time) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  const diffWk = Math.floor(diffDay / 7);
  if (diffWk < 5) return `${diffWk}w ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  const diffYr = Math.floor(diffDay / 365);
  return `${diffYr}y ago`;
}

interface RawGitHubRepo {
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
  fork?: boolean;
}

interface RawGitHubEvent {
  id: string;
  type: string;
  repo?: { name?: string };
  created_at: string;
  payload?: {
    action?: string;
    ref?: string;
    ref_type?: string;
    size?: number;
    head?: string;
    before?: string;
    commits?: Array<{ message?: string; sha?: string }>;
    forkee?: { full_name?: string };
    pull_request?: { title?: string };
  };
}

interface RawRepoCommit {
  sha?: string;
  commit?: {
    message?: string;
  };
}

const CACHE_STORAGE_KEY = 'johann_gh_telemetry_cache_v6';
const CACHE_TTL_MS = 15 * 1000; // 15s micro-cache for near-realtime sync without flicker

let memoryCachedData: { data: GitHubDashboardData; timestamp: number } | null = null;
let inFlightPromise: Promise<GitHubDashboardData> | null = null;

function sanitizeDashboardData(data: GitHubDashboardData): GitHubDashboardData {
  const repositories = data.repositories.map((r) => ({
    ...r,
    language: normalizeProgrammingLanguage(r.language, r.fullName),
  }));
  const computedShares = computeProgrammingLanguageShares(repositories);
  return {
    ...data,
    repositories,
    languages: computedShares.length > 0 ? computedShares : VERIFIED_GITHUB_FALLBACK.languages,
  };
}

function readCachedTelemetry(ignoreTtl = false): GitHubDashboardData | null {
  const now = Date.now();
  if (memoryCachedData && (ignoreTtl || now - memoryCachedData.timestamp < CACHE_TTL_MS)) {
    return memoryCachedData.data;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: GitHubDashboardData; timestamp?: number };
    if (
      parsed?.data &&
      typeof parsed.timestamp === 'number' &&
      (ignoreTtl || now - parsed.timestamp < CACHE_TTL_MS)
    ) {
      const sanitized = sanitizeDashboardData(parsed.data);
      memoryCachedData = { data: sanitized, timestamp: parsed.timestamp };
      return sanitized;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

// Extracts a 55-day window of real contribution intensity levels (0..4) for the 5x11 3D transition monolith grid,
// anchored to the user's most recent active day so quiet trailing calendar gaps never leave the sculpture barren.
export function getLatest55ContributionTiers(): number[] {
  const source = readCachedTelemetry(true) ?? VERIFIED_GITHUB_FALLBACK;
  const days = source.contributions;
  if (!days.length) return new Array<number>(55).fill(0);

  let lastActiveIdx = days.length - 1;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if ((days[i]?.level ?? 0) > 0 || (days[i]?.count ?? 0) > 0) {
      lastActiveIdx = i;
      break;
    }
  }

  const endIdx = Math.min(days.length, Math.max(55, lastActiveIdx + 1));
  const startIdx = Math.max(0, endIdx - 55);
  const windowDays = days.slice(startIdx, endIdx);

  const tiers = new Array<number>(55).fill(0);
  const offset = 55 - windowDays.length;
  for (let i = 0; i < windowDays.length; i += 1) {
    const day = windowDays[i];
    tiers[offset + i] = Math.min(4, Math.max(0, day?.level ?? 0));
  }
  return tiers;
}

function writeCachedTelemetry(data: GitHubDashboardData) {
  if (!data.isLive) return;
  const now = Date.now();
  memoryCachedData = { data, timestamp: now };
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ data, timestamp: now }));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchGitHubDashboardData(forceRefresh = false): Promise<GitHubDashboardData> {
  if (!forceRefresh) {
    const cached = readCachedTelemetry(false);
    if (cached) return cached;
  }

  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = (async (): Promise<GitHubDashboardData> => {
    try {
      // Primary path: Server Route Handler (/api/github-activity)
      // Pulls authenticated public+private repos/commits when GITHUB_TOKEN is configured,
      // and uses ETag conditional requests + direct commit inspection on public repos.
      if (typeof window !== 'undefined') {
        try {
          const apiUrl = forceRefresh ? '/api/github-activity?fresh=1' : '/api/github-activity';
          const apiRes = await fetch(apiUrl, { cache: 'no-store' });
          if (apiRes.ok) {
            const payload = (await apiRes.json()) as GitHubDashboardData;
            if (payload && payload.profile && Array.isArray(payload.repositories)) {
              const sanitized = sanitizeDashboardData(payload);
              if (sanitized.isLive) {
                writeCachedTelemetry(sanitized);
                return sanitized;
              }
              // Preserve the most recent verified live snapshot if the server hit GitHub's unauthenticated rate limit
              const staleLive = readCachedTelemetry(true);
              if (staleLive?.isLive) {
                return {
                  ...staleLive,
                  contributions: sanitized.contributions,
                  totalContributionsLastYear: sanitized.totalContributionsLastYear,
                };
              }
              return sanitized;
            }
          }
        } catch {
          // Fall through to direct browser GitHub REST fallback if API route is unavailable
        }
      }

      // Direct browser fallback (public data only)
      const [rateRes, contribRes] = await Promise.allSettled([
        fetch('https://api.github.com/rate_limit', { cache: 'no-store' }),
        fetch(`https://github-contributions-api.jogruber.de/v4/${GITHUB_USERNAME}?y=last`, {
          cache: 'no-store',
        }),
      ]);

      const rateJson =
        rateRes.status === 'fulfilled' && rateRes.value.ok ? await rateRes.value.json() : null;
      const remainingQuota: number =
        rateJson?.resources?.core?.remaining ?? rateJson?.rate?.remaining ?? 0;

      const contribJson =
        contribRes.status === 'fulfilled' && contribRes.value.ok
          ? await contribRes.value.json()
          : null;

      let userJson = null;
      let reposJson: RawGitHubRepo[] | null = null;
      let eventsJson: RawGitHubEvent[] | null = null;

      // Only query core GitHub REST endpoints when quota is available (>= 4 remaining)
      // so the browser never receives a 403 Forbidden response in DevTools Console.
      if (remainingQuota >= 4) {
        const [userRes, reposRes, eventsRes] = await Promise.allSettled([
          fetch(`https://api.github.com/users/${GITHUB_USERNAME}`, { cache: 'no-store' }),
          fetch(
            `https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=pushed&per_page=100&type=owner`,
            { cache: 'no-store' }
          ),
          fetch(`https://api.github.com/users/${GITHUB_USERNAME}/events/public?per_page=30`, {
            cache: 'no-store',
          }),
        ]);

        userJson =
          userRes.status === 'fulfilled' && userRes.value.ok ? await userRes.value.json() : null;
        reposJson =
          reposRes.status === 'fulfilled' && reposRes.value.ok ? await reposRes.value.json() : null;
        eventsJson =
          eventsRes.status === 'fulfilled' && eventsRes.value.ok
            ? await eventsRes.value.json()
            : null;
      }

      if (!userJson && !reposJson && !contribJson) {
        return VERIFIED_GITHUB_FALLBACK;
      }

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
        : VERIFIED_GITHUB_FALLBACK.profile;

      let repositories = VERIFIED_GITHUB_FALLBACK.repositories;
      let totalStars = VERIFIED_GITHUB_FALLBACK.totalStars;
      let totalForks = VERIFIED_GITHUB_FALLBACK.totalForks;
      let languages = VERIFIED_GITHUB_FALLBACK.languages;

      if (Array.isArray(reposJson) && reposJson.length > 0) {
        totalStars = reposJson.reduce((acc, r) => acc + (r.stargazers_count || 0), 0);
        totalForks = reposJson.reduce((acc, r) => acc + (r.forks_count || 0), 0);

        const computedLanguages = computeProgrammingLanguageShares(
          reposJson.map((r) => ({ language: r.language, fullName: r.full_name }))
        );
        if (computedLanguages.length > 0) {
          languages = computedLanguages;
        }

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
        }));
      }

      let events = VERIFIED_GITHUB_FALLBACK.events;
      if (Array.isArray(eventsJson) && eventsJson.length > 0) {
        const rawLiveEvents = eventsJson
          .filter((ev) => ev.type !== 'WatchEvent')
          .slice(0, 12);

        const reposNeedingCommits = Array.from(
          new Set(
            rawLiveEvents
              .filter(
                (ev) =>
                  ev.type === 'PushEvent' &&
                  !ev.payload?.commits?.[0]?.message &&
                  Boolean(ev.payload?.head) &&
                  Boolean(ev.repo?.name)
              )
              .map((ev) => ev.repo!.name!)
          )
        ).slice(0, Math.min(4, Math.max(0, remainingQuota - 4)));

        const commitMap = new Map<string, string>();
        if (reposNeedingCommits.length > 0) {
          const commitResponses = await Promise.allSettled(
            reposNeedingCommits.map((repoFullName) =>
              fetch(`https://api.github.com/repos/${repoFullName}/commits?per_page=15`, {
                cache: 'no-store',
              })
            )
          );

          for (const res of commitResponses) {
            if (res.status !== 'fulfilled' || !res.value.ok) continue;
            const commitsPayload = (await res.value.json()) as RawRepoCommit[];
            if (!Array.isArray(commitsPayload)) continue;
            for (const c of commitsPayload) {
              const subject = (c.commit?.message || '').split('\n')[0]?.trim();
              if (!c.sha || !subject) continue;
              commitMap.set(c.sha, subject);
              commitMap.set(c.sha.substring(0, 7), subject);
            }
          }
        }

        const liveNonWatch = rawLiveEvents
          .map((ev) => {
            let action = 'Activity on';
            let detail: string | null = null;
            let sha: string | null = null;
            const repoName = ev.repo?.name || GITHUB_USERNAME;
            let repoUrl = `https://github.com/${repoName}`;

            if (ev.type === 'ForkEvent') {
              action = 'Forked repository';
              detail = ev.payload?.forkee?.full_name || null;
            } else if (ev.type === 'PushEvent') {
              const count = ev.payload?.commits?.length || ev.payload?.size || 1;
              action = count > 1 ? `Pushed ${count} commits to` : 'Committed to';
              const fullSha = ev.payload?.commits?.[0]?.sha || ev.payload?.head || null;
              const shortSha = fullSha ? fullSha.substring(0, 7) : null;
              const commitSubject =
                ev.payload?.commits?.[0]?.message?.split('\n')[0]?.trim() ||
                (fullSha ? commitMap.get(fullSha) : undefined) ||
                (shortSha ? commitMap.get(shortSha) : undefined) ||
                null;
              detail =
                commitSubject ||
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
            };
          })
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
          .slice(0, 10);

        if (liveNonWatch.length > 0) {
          const liveIds = new Set(liveNonWatch.map((e) => e.id));
          const liveShas = new Set(liveNonWatch.map((e) => e.sha).filter(Boolean));
          events = [
            ...liveNonWatch,
            ...VERIFIED_GITHUB_FALLBACK.events.filter(
              (e) => !liveIds.has(e.id) && (!e.sha || !liveShas.has(e.sha))
            ),
          ];
        }
      }

      let contributions = VERIFIED_GITHUB_FALLBACK.contributions;
      let totalContributionsLastYear = VERIFIED_GITHUB_FALLBACK.totalContributionsLastYear;
      if (
        contribJson &&
        Array.isArray(contribJson.contributions) &&
        contribJson.contributions.length > 0
      ) {
        contributions = contribJson.contributions.map(
          (c: { date: string; count: number; level: number }) => ({
            date: c.date,
            count: c.count || 0,
            level: Math.min(4, Math.max(0, c.level || 0)) as 0 | 1 | 2 | 3 | 4,
          })
        );
        if (typeof contribJson.total?.lastYear === 'number') {
          totalContributionsLastYear = contribJson.total.lastYear;
        } else {
          totalContributionsLastYear = contributions.reduce((acc, d) => acc + d.count, 0);
        }
      }

      const result: GitHubDashboardData = {
        profile,
        totalStars,
        totalForks,
        totalContributionsLastYear,
        repositories,
        events,
        contributions,
        languages,
        syncedAt: new Date().toISOString(),
        isLive: Boolean(userJson || reposJson || contribJson),
      };

      writeCachedTelemetry(result);
      return result;
    } catch {
      return VERIFIED_GITHUB_FALLBACK;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

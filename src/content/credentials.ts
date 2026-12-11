export interface Certification {
  title: string;
  meta: string;
  imgSrc: string;
  fit?: 'cover' | 'contain';
}

export const CERTS: Certification[] = [
  {
    title: 'Dicoding - Spec-Driven Development dengan Kiro',
    meta: '2026 - DICODING INDONESIA (2VX3VK1J4PYQ)',
    imgSrc: '/certificates/dicoding-spec-driven-kiro.jpg',
    fit: 'contain',
  },
  {
    title: 'Juara 2 - IT Bootcamp UBSI Jabar',
    meta: '2025 - SOFTWARE DEVELOPMENT (TRASH POINT)',
    imgSrc: '/certificates/juara-2-it-bootcamp.jpg',
    fit: 'cover',
  },
  {
    title: 'HKI - Surat Pencatatan Ciptaan',
    meta: '2025 - KEMENKUMHAM RI (NO. 000946578)',
    imgSrc: '/certificates/hki-surat-pencatatan-ciptaan.jpg',
    fit: 'contain',
  },
  {
    title: 'MTCNA - MikroTik Certified Associate',
    meta: '2026 - MIKROTIK ACADEMY (2601NA9594)',
    imgSrc: '/certificates/mtcna-mikrotik.jpg',
    fit: 'contain',
  },
  {
    title: 'Cisco - Introduction to Cybersecurity',
    meta: '2025 - CISCO NETWORKING ACADEMY',
    imgSrc: '/certificates/cisco-cybersecurity.jpg',
    fit: 'contain',
  },
  {
    title: 'Dealls - IT Project & Mentoring',
    meta: '2025 - DEALLS JOBS & MENTORING',
    imgSrc: '/certificates/dealls-mentoring.jpg',
    fit: 'contain',
  },
  {
    title: 'PCAP - Programming Essentials in Python',
    meta: '2024 - CISCO NETACAD & UBSI',
    imgSrc: '/certificates/pcap-python-ubsi.jpg',
    fit: 'contain',
  },
];

export interface TechToolMeta {
  iconSrc: string;
  role: string;
  iconClassName?: string;
}

export const TECH_TOOL_META: Record<string, TechToolMeta> = {
  PHP: { iconSrc: '/tech-icons/php.svg', role: 'Server Language' },
  Laravel: { iconSrc: '/tech-icons/laravel.svg', role: 'PHP Framework' },
  'Next.js': { iconSrc: '/tech-icons/nextjs.svg', role: 'React Framework' },
  'Vue.js': { iconSrc: '/tech-icons/vuejs.svg', role: 'UI Framework' },
  Cloudflare: { iconSrc: '/tech-icons/cloudflare.png', role: 'Edge & Cloud' },
  PostgreSQL: { iconSrc: '/tech-icons/postgresql.svg', role: 'Relational DB' },
  MySQL: {
    iconSrc: '/tech-icons/mysql.svg',
    role: 'SQL Database',
    iconClassName: 'brightness-150 saturate-125',
  },
  Antigravity: { iconSrc: '/tech-icons/antigravity.png', role: 'Agentic IDE' },
  OpenCode: { iconSrc: '/tech-icons/opencode.png', role: 'AI Coding CLI' },
  '9Router': { iconSrc: '/tech-icons/9router.png', role: 'LLM Router' },
};

export const TECH_GROUPS = [
  {
    label: 'Full-Stack & Cloud',
    items: ['PHP', 'Laravel', 'Next.js', 'Vue.js', 'Cloudflare'],
  },
  {
    label: 'Database & AI Tooling',
    items: ['PostgreSQL', 'MySQL', 'Antigravity', 'OpenCode', '9Router'],
  },
];


export const TECH_FAN = ['PHP', 'LAR', 'NXT', 'VUE', 'JS', 'TS', 'CF', 'AI'];

export const CERT_FAN = ['MTC', 'HKI', 'CIS'];

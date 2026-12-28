import React, { useId } from 'react';
import { SEED_SKINS } from '../config/seedSkins';
import type { HeroVisualProfile } from '../utils/heroVisualProfile';

export type HeroGender = 'male' | 'female';
export type CoreHeroClassKey = 'researcher' | 'warrior' | 'mage' | 'guardian';
export type HeroClassKey = CoreHeroClassKey | (string & {});

export interface HeroAvatarProps {
  gender: HeroGender;
  heroClass: HeroClassKey;
  raceColor: string;
  accentColor?: string;
  visualProfile?: HeroVisualProfile;
  className?: string;
  title?: string;
  heroName?: string;
}

interface HeroPortraitEntry {
  readonly src: string;
  readonly available: boolean;
}

// Inline map avoids pulling Iran-Shahr asset engines into the entry chunk.
const NAMED_MYTHIC_PORTRAITS: ReadonlyArray<{
  readonly tokens: readonly string[];
  readonly entry: HeroPortraitEntry;
}> = [
  { tokens: ['سیاوش'], entry: { src: '/assets/iran_shahr/portraits/siavash.png', available: false } },
  { tokens: ['زال'], entry: { src: '/assets/iran_shahr/portraits/zal.png', available: false } },
  { tokens: ['رستم'], entry: { src: '/assets/iran_shahr/portraits/rostam.png', available: true } },
  { tokens: ['کوروش'], entry: { src: '/assets/iran_shahr/portraits/cyrus.png', available: true } },
  { tokens: ['سیمرغ'], entry: { src: '/assets/iran_shahr/portraits/simurgh.png', available: true } },
  { tokens: ['خواجه نصیر'], entry: { src: '/assets/iran_shahr/portraits/khajeh_nasir.png', available: true } },
  { tokens: ['دیو سفید', 'دیو سپید'], entry: { src: '/assets/iran_shahr/portraits/white_demon.png', available: true } },
  { tokens: ['فردوسی'], entry: { src: '/assets/iran_shahr/portraits/ferdowsi.png', available: true } },
  { tokens: ['سعدی'], entry: { src: '/assets/iran_shahr/portraits/saadi.png', available: true } },
  { tokens: ['مولانا'], entry: { src: '/assets/iran_shahr/portraits/rumi.png', available: true } },
  { tokens: ['حافظ'], entry: { src: '/assets/iran_shahr/portraits/hafez.png', available: true } },
];

function resolveNamedHeroPortrait(nameOrTitle?: string): string | null {
  if (!nameOrTitle) return null;
  const trimmed = nameOrTitle.trim();
  if (!trimmed) return null;
  const head = trimmed.split(/\s+[-–]\s+/)[0]?.trim() ?? trimmed;
  for (let i = 0; i < NAMED_MYTHIC_PORTRAITS.length; i += 1) {
    const item = NAMED_MYTHIC_PORTRAITS[i];
    if (item.tokens.some((tok) => head === tok || head.startsWith(`${tok} `))) {
      return item.entry.available ? item.entry.src : null;
    }
  }
  return null;
}

export interface AvatarRenderContext {
  gender: HeroGender;
  heroClass: string;
  raceColor: string;
  raceLight: string;
  raceDark: string;
  raceDeep: string;
  accentColor: string;
  uid: string;
  visualProfile?: HeroVisualProfile;
}

export interface HeroClassAvatarDefinition {
  key: string;
  labelFa: string;
  renderBackLayer?: (ctx: AvatarRenderContext) => React.ReactNode;
  renderOutfitLayer: (ctx: AvatarRenderContext) => React.ReactNode;
  renderHeadgearLayer?: (ctx: AvatarRenderContext) => React.ReactNode;
  renderPropLayer: (ctx: AvatarRenderContext) => React.ReactNode;
}

const FEMALE_HERO_NAMES = new Set<string>([
  'سِلِنا',
  'لیریا',
  'اِلِنا ونس',
  'نوا-۷',
  'زِتا',
  'آناهیتا',
  'مهتاب',
  'داریا',
  'آرتمیس',
  'آتِنا',
  'والکریا',
  'آملیا گییر',
  'کلارا والو',
  'ریوِن',
  'فرییا',
  'سیگرید',
  'آسترید',
  'نِفِرتاری',
  'ایزیس',
  'میرابل',
  'کاساندرا',
  'اورسولا',
  'تالاسا',
  'مرجانا',
  'کورال',
  'فیوری',
  'اسکارلت',
  'کایرا',
  'لونا',
  'رویا',
  'نیلوفر',
  'آورورا',
  'ستاره',
  'سلستیا',
  'ومبرا',
  'لیلیت',
]);

export function inferHeroGender(name: string, seed = ''): HeroGender {
  const normalized = name.trim();
  if (FEMALE_HERO_NAMES.has(normalized)) {
    return 'female';
  }
  const source = `${normalized}:${seed}`;
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  return hash % 2 === 0 ? 'male' : 'female';
}

interface ClassMatcherRule {
  key: CoreHeroClassKey;
  keywords: readonly string[];
}

const CLASS_MATCHER_RULES: readonly ClassMatcherRule[] = [
  {
    key: 'researcher',
    keywords: [
      'researcher',
      'محقق',
      'پژوهشگر',
      'تحلیلگر',
      'فیزیکدان',
      'کاتب',
      'تعبیرگر',
      'کیمیاگر',
      'تکنو-پزشک',
      'حکیم',
      'مخترع',
      'معمار',
    ],
  },
  {
    key: 'guardian',
    keywords: [
      'guardian',
      'محافظ',
      'نگهبان',
      'سپر',
      'پالادین',
      'داور',
      'ناظر',
      'ناخدا',
      'مهندس',
      'تعمیرکار',
      'آینه‌دار',
    ],
  },
  {
    key: 'warrior',
    keywords: [
      'warrior',
      'جنگجو',
      'شمشیر',
      'پهلوان',
      'قهرمان',
      'نیزه',
      'برسرکر',
      'شکارچی',
      'آدمکش',
      'سامورایی',
      'غارتگر',
      'تفنگدار',
      'کمان',
      'تیر',
      'خلبان',
      'موج‌سوار',
      'پیشاهنگ',
    ],
  },
  {
    key: 'mage',
    keywords: [
      'mage',
      'جادوگر',
      'آرک‌میج',
      'احضارگر',
      'طلسم',
      'ساحر',
      'کاهن',
      'مراقبه',
      'تلفیق',
      'راهب',
      'آیین',
      'رویاساز',
      'شفابخش',
      'اسکالد',
      'نت‌رانر',
      'بلورکار',
      'نفوذگر',
    ],
  },
];

function normalizeHex(hex: string, fallback = '#8B5CF6'): string {
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
  if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return fallback;
}

function mixHexColors(hexA: string, hexB: string, ratio: number): string {
  const a = normalizeHex(hexA);
  const b = normalizeHex(hexB);
  const t = Math.max(0, Math.min(1, ratio));

  const rA = parseInt(a.slice(1, 3), 16);
  const gA = parseInt(a.slice(3, 5), 16);
  const bA = parseInt(a.slice(5, 7), 16);

  const rB = parseInt(b.slice(1, 3), 16);
  const gB = parseInt(b.slice(3, 5), 16);
  const bB = parseInt(b.slice(5, 7), 16);

  const r = Math.round(rA * (1 - t) + rB * t);
  const g = Math.round(gA * (1 - t) + gB * t);
  const bl = Math.round(bA * (1 - t) + bB * t);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl
    .toString(16)
    .padStart(2, '0')}`;
}

export function getSeedRaceColor(seedId: keyof typeof SEED_SKINS): string {
  return SEED_SKINS[seedId]?.primaryColor ?? '#8B5CF6';
}

export function resolveHeroClassKey(heroClass: string): string {
  const normalized = heroClass.trim().toLowerCase();
  if (HERO_CLASS_RENDERERS[normalized]) {
    return normalized;
  }

  for (const rule of CLASS_MATCHER_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw.toLowerCase()))) {
      return rule.key;
    }
  }

  return 'mage';
}

const INK = '#040207';
const GOLD = '#fbbf24';
const GOLD_DEEP = '#b45309';
const BURNT_UMBER = '#29150c';
const DEEP_VIOLET = '#1a092b';
const EMISSIVE_ORANGE = '#ff6b00';
const EMISSIVE_CYAN = '#00f0ff';

const researcherDefinition: HeroClassAvatarDefinition = {
  key: 'researcher',
  labelFa: 'محقق',
  renderBackLayer: () => (
    <g>
      {/* هاله اسرارآمیز و دایره‌های رونی پشت شنل */}
      <circle
        cx="60"
        cy="54"
        r="46"
        fill="none"
        stroke={GOLD}
        strokeOpacity="0.4"
        strokeWidth="1.4"
        strokeDasharray="6 3 2 3"
      />
      <circle
        cx="60"
        cy="54"
        r="40"
        fill="none"
        stroke={EMISSIVE_CYAN}
        strokeOpacity="0.35"
        strokeWidth="1"
        strokeDasharray="3 5"
      />
      {/* شنل بیرونی بلند با سایه کمیک */}
      <path
        d="M 22 48 Q 16 82 14 114 L 106 114 Q 104 82 98 48 Q 82 12 60 11 Q 38 12 22 48 Z"
        fill="#0d0617"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* هاشورهای جوهری کمیک روی شنل */}
      <path
        d="M 26 62 L 21 96 M 30 68 L 26 102 M 94 62 L 99 96 M 90 68 L 94 102"
        stroke="#2a143d"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </g>
  ),
  renderOutfitLayer: ({ gender }) => {
    const isFemale = gender === 'female';
    const shoulderLeft = isFemale ? 25 : 20;
    const shoulderRight = isFemale ? 95 : 100;

    return (
      <g>
        {/* ردای قهوه‌ای سوخته و بنفش تیره محقق */}
        <path
          d={`M ${shoulderLeft} 114 Q ${shoulderLeft + 3} 78 44 74 L 60 88 L 76 74 Q ${shoulderRight - 3} 78 ${shoulderRight} 114 Z`}
          fill={BURNT_UMBER}
          stroke={INK}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* لایه سایه جوهری داخل ردا */}
        <path
          d="M 38 78 L 60 112 L 82 78 L 74 74 L 60 92 L 46 74 Z"
          fill={DEEP_VIOLET}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* یقه طلایی کهنه با طلسم نوری */}
        <path
          d="M 43 76 L 60 96 L 77 76"
          fill="none"
          stroke={GOLD}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <polygon
          points="60,84 65,91 60,99 55,91"
          fill={EMISSIVE_CYAN}
          stroke={INK}
          strokeWidth="1.6"
        />
      </g>
    );
  },
  renderHeadgearLayer: ({ uid }) => (
    <g>
      {/* کلاه شنل عمیق و تیره (Deep Dark Fantasy Hood) */}
      <path
        d="M 29 60 Q 26 18 60 12 Q 94 18 91 60 Q 84 72 74 75 L 60 80 L 46 75 Q 36 72 29 60 Z"
        fill="#160b24"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* چین و شکنج‌های تیره روی شنل */}
      <path
        d="M 34 45 Q 46 22 60 19 Q 74 22 86 45"
        fill="none"
        stroke={GOLD_DEEP}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* چهره کاملاً در سایه سیاه مطلق (Shadowed Void Face) */}
      <path
        d="M 38 56 Q 39 27 60 25 Q 81 27 82 56 L 75 69 L 60 75 L 45 69 Z"
        fill="#030106"
        stroke={INK}
        strokeWidth="2.4"
      />
      {/* هاشور سایه زیر شنل */}
      <path
        d="M 43 33 L 47 41 M 50 30 L 53 38 M 70 30 L 67 38 M 77 33 L 73 41"
        stroke="#1f1033"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* چشم‌های درخشان فسفری و نارنجی (Emissive Glowing Eyes) */}
      <g filter={`url(#emissiveGlow-${uid})`}>
        <path
          d="M 45 48 Q 50 44 56 48 Q 51 52 45 48 Z"
          fill={EMISSIVE_CYAN}
        />
        <path
          d="M 64 48 Q 70 44 75 48 Q 69 52 64 48 Z"
          fill={EMISSIVE_ORANGE}
        />
      </g>
      <path
        d="M 45.5 48 Q 50.5 45 55.5 48 Q 50.5 51 45.5 48 Z"
        fill="#e0f2fe"
      />
      <path
        d="M 64.5 48 Q 69.5 45 74.5 48 Q 69.5 51 64.5 48 Z"
        fill="#ffedd5"
      />
      {/* حلقه طلایی تک‌چشمی/عدسی محقق روی چشم راست */}
      <circle
        cx="70"
        cy="48"
        r="7.5"
        fill="none"
        stroke={GOLD}
        strokeWidth="1.8"
        strokeDasharray="10 3"
      />
    </g>
  ),
  renderPropLayer: ({ uid }) => (
    <g>
      {/* دست چپ: کتاب جادویی درخشان (Glowing Grimoire Tome) */}
      <g transform="translate(72, 74) rotate(-10)">
        <rect
          x="0"
          y="4"
          width="30"
          height="23"
          rx="3"
          fill="#241008"
          stroke={INK}
          strokeWidth="2.6"
        />
        <path
          d="M 3 7 Q 9 4 15 7 L 15 24 Q 9 21 3 24 Z"
          fill="#fef3c7"
          stroke={INK}
          strokeWidth="1.2"
        />
        <path
          d="M 15 7 Q 21 4 27 7 L 27 24 Q 21 21 15 24 Z"
          fill="#fde68a"
          stroke={INK}
          strokeWidth="1.2"
        />
        {/* رون‌های درخشان نارنجی و آبی روی صفحات کتاب جادویی */}
        <path
          d="M 5 11 H 12 M 5 15 H 11 M 18 11 H 24 M 18 15 H 23"
          stroke={EMISSIVE_ORANGE}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle
          cx="21"
          cy="19"
          r="2.6"
          fill={EMISSIVE_CYAN}
          filter={`url(#emissiveGlow-${uid})`}
        />
        {/* دستکش تیره نگه‌دارنده کتاب */}
        <circle cx="15" cy="26" r="4.2" fill="#090412" stroke={GOLD} strokeWidth="1.5" />
      </g>

      {/* دست راست: ذره‌بین جادویی درخشان (Glowing Arcane Magnifying Glass) */}
      <g transform="translate(10, 58) rotate(-16)">
        <rect
          x="12"
          y="25"
          width="5"
          height="18"
          rx="2"
          fill="#3b1d0e"
          stroke={INK}
          strokeWidth="2.2"
        />
        <circle
          cx="14.5"
          cy="14.5"
          r="12.5"
          fill={`url(#lens-${uid})`}
          stroke={INK}
          strokeWidth="3.5"
        />
        <circle
          cx="14.5"
          cy="14.5"
          r="12.5"
          fill="none"
          stroke={GOLD}
          strokeWidth="2"
        />
        {/* پرتو درخشان داخل عدسی ذره‌بین */}
        <circle
          cx="14.5"
          cy="14.5"
          r="6.5"
          fill="none"
          stroke={EMISSIVE_CYAN}
          strokeWidth="1.6"
          strokeDasharray="4 2"
          filter={`url(#emissiveGlow-${uid})`}
        />
        <path
          d="M 9 9.5 Q 13.5 6 19 8.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="14.5" cy="14.5" r="2.8" fill={EMISSIVE_ORANGE} />
        <circle cx="14.5" cy="29" r="4" fill="#090412" stroke={GOLD} strokeWidth="1.5" />
      </g>
    </g>
  ),
};

const warriorDefinition: HeroClassAvatarDefinition = {
  key: 'warrior',
  labelFa: 'جنگجو',
  renderBackLayer: () => (
    <g>
      <path
        d="M 20 52 Q 14 84 12 114 L 108 114 Q 106 84 100 52 Q 82 16 60 16 Q 38 16 20 52 Z"
        fill="#120709"
        stroke={INK}
        strokeWidth="3"
      />
      <path
        d="M 26 68 L 20 108 M 94 68 L 100 108"
        stroke={EMISSIVE_ORANGE}
        strokeOpacity="0.45"
        strokeWidth="1.8"
      />
    </g>
  ),
  renderOutfitLayer: ({ gender }) => {
    const isFemale = gender === 'female';
    const shoulderLeft = isFemale ? 22 : 16;
    const shoulderRight = isFemale ? 98 : 104;

    return (
      <g>
        <path
          d={`M ${shoulderLeft} 114 Q ${shoulderLeft + 2} 78 43 74 L 60 86 L 77 74 Q ${shoulderRight - 2} 78 ${shoulderRight} 114 Z`}
          fill="#24110b"
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* شانه‌پوش‌های زرهی تیره با لبه‌های طلایی و خراش کمیک */}
        <path
          d={`M ${shoulderLeft - 4} 92 Q 28 63 48 75 L 42 96 Z`}
          fill="#1a0926"
          stroke={INK}
          strokeWidth="2.6"
        />
        <path
          d={`M ${shoulderRight + 4} 92 Q 92 63 72 75 L 78 96 Z`}
          fill="#1a0926"
          stroke={INK}
          strokeWidth="2.6"
        />
        <path
          d={`M ${shoulderLeft} 82 L 45 77 M ${shoulderRight} 82 L 75 77`}
          stroke={GOLD}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <polygon
          points="60,84 67,93 60,104 53,93"
          fill={EMISSIVE_ORANGE}
          stroke={INK}
          strokeWidth="2"
        />
      </g>
    );
  },
  renderHeadgearLayer: ({ uid }) => (
    <g>
      {/* شاخ‌های تیره و طلایی کمیک */}
      <path
        d="M 38 34 Q 20 22 23 7 Q 33 20 45 25 Z"
        fill={GOLD}
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M 82 34 Q 100 22 97 7 Q 87 20 75 25 Z"
        fill={GOLD}
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* شنل و کلاه‌خود سایه‌پوش جنگجو */}
      <path
        d="M 30 58 Q 29 17 60 13 Q 91 17 90 58 L 78 72 L 60 78 L 42 72 Z"
        fill="#1c0d18"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* چهره در سایه سیاه */}
      <path
        d="M 39 56 Q 40 27 60 25 Q 80 27 81 56 L 74 68 L 60 74 L 46 68 Z"
        fill="#040207"
        stroke={INK}
        strokeWidth="2.4"
      />
      {/* چشم‌های درخشان نارنجی آتشین (Emissive Fiery Orange Eyes) */}
      <g filter={`url(#emissiveGlow-${uid})`}>
        <polygon points="44,46 56,49 54,53 43,49" fill={EMISSIVE_ORANGE} />
        <polygon points="76,46 64,49 66,53 77,49" fill={EMISSIVE_ORANGE} />
      </g>
      <polygon points="45,47 55,49.5 53.5,51.8 44.5,49" fill="#fef08a" />
      <polygon points="75,47 65,49.5 66.5,51.8 75.5,49" fill="#fef08a" />
      {/* نقاب زرهی پایین صورت */}
      <path
        d="M 48 60 L 52 70 M 56 61 L 58 72 M 64 61 L 62 72 M 72 60 L 68 70"
        stroke={GOLD}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </g>
  ),
  renderPropLayer: ({ uid }) => (
    <g>
      {/* شمشیر کمیک شعله‌ور در دست راست */}
      <g transform="translate(13, 18) rotate(-14)">
        <path
          d="M 10 0 L 16 14 L 15 56 L 5 56 L 4 14 Z"
          fill="#1e1b2e"
          stroke={INK}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M 10 4 L 10 54"
          stroke={EMISSIVE_ORANGE}
          strokeWidth="2.2"
          filter={`url(#emissiveGlow-${uid})`}
        />
        <path
          d="M 0 54 Q 10 61 20 54 L 19 60 Q 10 65 1 60 Z"
          fill={GOLD}
          stroke={INK}
          strokeWidth="2.2"
        />
        <circle cx="10" cy="64" r="4" fill="#090412" stroke={GOLD} strokeWidth="1.5" />
      </g>
    </g>
  ),
};

const mageDefinition: HeroClassAvatarDefinition = {
  key: 'mage',
  labelFa: 'جادوگر',
  renderBackLayer: () => (
    <g>
      <path
        d="M 24 44 Q 16 82 12 114 L 108 114 Q 104 82 96 44 Q 80 12 60 11 Q 40 12 24 44 Z"
        fill="#0c0417"
        stroke={INK}
        strokeWidth="3"
      />
      <circle
        cx="60"
        cy="52"
        r="45"
        fill="none"
        stroke={EMISSIVE_CYAN}
        strokeWidth="1.3"
        strokeOpacity="0.45"
        strokeDasharray="4 4"
      />
    </g>
  ),
  renderOutfitLayer: ({ gender }) => {
    const isFemale = gender === 'female';
    const shoulderLeft = isFemale ? 25 : 21;
    const shoulderRight = isFemale ? 95 : 99;

    return (
      <g>
        <path
          d={`M ${shoulderLeft} 114 Q 29 79 45 75 L 60 88 L 75 75 Q 91 79 ${shoulderRight} 114 Z`}
          fill="#18082c"
          stroke={INK}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M 34 85 Q 48 96 60 92 Q 72 96 86 85 L 76 74 Q 60 82 44 74 Z"
          fill={BURNT_UMBER}
          stroke={INK}
          strokeWidth="2.4"
        />
        <path d="M 36 85 Q 60 95 84 85" fill="none" stroke={GOLD} strokeWidth="1.8" />
        <polygon
          points="60,88 66,96 60,105 54,96"
          fill={EMISSIVE_CYAN}
          stroke={INK}
          strokeWidth="1.8"
        />
      </g>
    );
  },
  renderHeadgearLayer: ({ uid }) => (
    <g>
      {/* شنل عمیق جادوگر با سایه کامل روی صورت */}
      <path
        d="M 28 60 Q 26 15 60 10 Q 94 15 92 60 Q 84 71 74 75 L 60 80 L 46 75 Q 36 71 28 60 Z"
        fill="#1b0933"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M 36 32 Q 60 18 84 32"
        fill="none"
        stroke={GOLD}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M 38 57 Q 39 26 60 24 Q 81 26 82 57 L 74 69 L 60 75 L 46 69 Z"
        fill="#030106"
        stroke={INK}
        strokeWidth="2.5"
      />
      {/* چشم‌های درخشان آبی فسفری (Emissive Phosphor Blue Eyes) */}
      <g filter={`url(#emissiveGlow-${uid})`}>
        <path d="M 44 47 Q 50 42 56 48 Q 50 52 44 47 Z" fill={EMISSIVE_CYAN} />
        <path d="M 76 47 Q 70 42 64 48 Q 70 52 76 47 Z" fill={EMISSIVE_CYAN} />
      </g>
      <path d="M 45.5 47 Q 50 44 54.5 48 Q 50 50.5 45.5 47 Z" fill="#ffffff" />
      <path d="M 74.5 47 Q 70 44 65.5 48 Q 70 50.5 74.5 47 Z" fill="#ffffff" />
      {/* نشان ستاره پیشانی در دل سایه */}
      <polygon points="60,32 63,38 60,44 57,38" fill={GOLD} stroke={INK} strokeWidth="1" />
    </g>
  ),
  renderPropLayer: ({ uid }) => (
    <g>
      <g transform="translate(14, 16)">
        <path d="M 13 28 L 11 96" stroke={INK} strokeWidth="6.5" strokeLinecap="round" />
        <path d="M 13 28 L 11 96" stroke="#3b1a0e" strokeWidth="3.8" strokeLinecap="round" />
        <path
          d="M 5 29 Q 13 19 21 29 Q 17 36 13 34 Q 9 36 5 29 Z"
          fill={GOLD}
          stroke={INK}
          strokeWidth="2"
        />
        <circle cx="13" cy="17" r="15" fill={`url(#magicGlow-${uid})`} />
        <circle
          cx="13"
          cy="17"
          r="6.5"
          fill={EMISSIVE_CYAN}
          stroke={INK}
          strokeWidth="1.8"
          filter={`url(#emissiveGlow-${uid})`}
        />
        <circle cx="11.5" cy="15" r="2.2" fill="#ffffff" />
      </g>
    </g>
  ),
};

const guardianDefinition: HeroClassAvatarDefinition = {
  key: 'guardian',
  labelFa: 'محافظ',
  renderBackLayer: () => (
    <g>
      <path
        d="M 16 54 Q 12 84 10 114 L 110 114 Q 108 84 104 54 Q 86 18 60 18 Q 34 18 16 54 Z"
        fill="#140906"
        stroke={INK}
        strokeWidth="3"
      />
    </g>
  ),
  renderOutfitLayer: ({ gender }) => {
    const isFemale = gender === 'female';
    const shoulderLeft = isFemale ? 19 : 14;
    const shoulderRight = isFemale ? 101 : 106;

    return (
      <g>
        <path
          d={`M ${shoulderLeft} 114 Q ${shoulderLeft + 1} 74 42 72 L 60 84 L 78 72 Q ${shoulderRight - 1} 74 ${shoulderRight} 114 Z`}
          fill="#26130a"
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d={`M ${shoulderLeft - 3} 92 Q 22 60 45 72 L 40 96 Z`}
          fill="#1b092b"
          stroke={INK}
          strokeWidth="2.6"
        />
        <path
          d={`M ${shoulderRight + 3} 92 Q 98 60 75 72 L 80 96 Z`}
          fill="#1b092b"
          stroke={INK}
          strokeWidth="2.6"
        />
        <rect
          x="44"
          y="82"
          width="32"
          height="25"
          rx="4"
          fill="#08030f"
          stroke={GOLD}
          strokeWidth="2.2"
        />
        <path d="M 52 91 H 68 M 60 85 V 104" stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />
      </g>
    );
  },
  renderHeadgearLayer: ({ uid }) => (
    <g>
      {/* شنل و کلاه‌خود سنگین محافظ */}
      <path
        d="M 28 56 Q 28 16 60 12 Q 92 16 92 56 L 80 72 L 60 79 L 40 72 Z"
        fill="#211009"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M 51 18 L 55 9 L 60 14 L 65 9 L 69 18 Z"
        fill={GOLD}
        stroke={INK}
        strokeWidth="2"
      />
      {/* شکاف تاریک کلاه‌خود و چهره در سایه */}
      <path
        d="M 38 54 Q 40 26 60 24 Q 80 26 82 54 L 76 68 L 60 75 L 44 68 Z"
        fill="#040207"
        stroke={INK}
        strokeWidth="2.5"
      />
      {/* چشم‌های درخشان طلایی-نارنجی و آبی فسفری */}
      <g filter={`url(#emissiveGlow-${uid})`}>
        <rect x="44" y="45" width="11" height="4.2" rx="1.5" fill={EMISSIVE_ORANGE} />
        <rect x="65" y="45" width="11" height="4.2" rx="1.5" fill={EMISSIVE_ORANGE} />
      </g>
      <rect x="45.5" y="46" width="8" height="2" rx="1" fill="#fef08a" />
      <rect x="66.5" y="46" width="8" height="2" rx="1" fill="#fef08a" />
      <path d="M 60 38 V 73" stroke={GOLD} strokeWidth="2.2" />
    </g>
  ),
  renderPropLayer: ({ uid }) => (
    <g>
      <g transform="translate(69, 54)">
        <path
          d="M 20 0 L 40 7 L 38 34 Q 34 49 20 56 Q 6 49 2 34 L 0 7 Z"
          fill="#090412"
          stroke={INK}
          strokeWidth="3"
        />
        <path
          d="M 20 4 L 35 10 L 33 32 Q 29.5 44 20 50 Q 10.5 44 7 32 L 5 10 Z"
          fill="#261209"
          stroke={GOLD}
          strokeWidth="2"
        />
        <polygon
          points="20,12 29,25 20,40 11,25"
          fill={EMISSIVE_ORANGE}
          stroke={INK}
          strokeWidth="1.8"
          filter={`url(#emissiveGlow-${uid})`}
        />
        <circle cx="20" cy="25" r="4" fill="#fef08a" stroke={INK} strokeWidth="1.4" />
      </g>
    </g>
  ),
};

export const HERO_CLASS_RENDERERS: Record<string, HeroClassAvatarDefinition> = {
  researcher: researcherDefinition,
  warrior: warriorDefinition,
  mage: mageDefinition,
  guardian: guardianDefinition,
};

export function registerHeroAvatarClass(definition: HeroClassAvatarDefinition): void {
  HERO_CLASS_RENDERERS[definition.key.toLowerCase()] = definition;
}

const MaskedShadowNeckAndHair: React.FC<{
  gender: HeroGender;
  classKey: string;
}> = ({ gender, classKey }) => {
  const isFemale = gender === 'female';
  const isGuardian = classKey === 'guardian';
  const neckWidth = isGuardian ? 16 : isFemale ? 12 : 14;
  const neckX = 60 - neckWidth / 2;

  return (
    <g>
      <rect
        x={neckX}
        y="64"
        width={neckWidth}
        height="18"
        rx="4"
        fill="#05020a"
        stroke={INK}
        strokeWidth="2.2"
      />
      <path
        d={`M ${neckX + 2} 71 Q 60 76 ${neckX + neckWidth - 2} 71`}
        fill="none"
        stroke={GOLD_DEEP}
        strokeWidth="1.4"
      />
    </g>
  );
};

export const HeroAvatar: React.FC<HeroAvatarProps> = ({
  gender,
  heroClass,
  raceColor,
  accentColor,
  visualProfile,
  className = 'w-24 h-24 sm:w-28 sm:h-28',
  title,
  heroName,
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');
  const [portraitFailed, setPortraitFailed] = React.useState(false);

  const portraitSrc = resolveNamedHeroPortrait(heroName ?? title);
  React.useEffect(() => {
    setPortraitFailed(false);
  }, [portraitSrc]);

  if (portraitSrc && !portraitFailed) {
    return (
      <div
        className={`relative rounded-full overflow-hidden border-2 border-amber-400/85 bg-[#05030a] shrink-0 ${className}`}
      >
        <img
          src={portraitSrc}
          alt={heroName ?? title ?? 'پرتره قهرمان'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setPortraitFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      </div>
    );
  }

  const normalizedRaceColor = normalizeHex(raceColor, '#f97316');
  const raceLight = mixHexColors(normalizedRaceColor, '#fef3c7', 0.44);
  const raceDark = mixHexColors(normalizedRaceColor, '#1c0d08', 0.65);
  const raceDeep = mixHexColors(normalizedRaceColor, '#05030a', 0.82);
  const resolvedAccent = normalizeHex(accentColor ?? '#fbbf24');

  const classKey = resolveHeroClassKey(heroClass);
  const definition = HERO_CLASS_RENDERERS[classKey] ?? HERO_CLASS_RENDERERS.mage;

  const ctx: AvatarRenderContext = {
    gender,
    heroClass,
    raceColor: normalizedRaceColor,
    raceLight,
    raceDark,
    raceDeep,
    accentColor: resolvedAccent,
    uid,
    visualProfile,
  };

  return (
    <svg
      viewBox="0 0 120 120"
      data-hero-visual-profile={visualProfile?.identityKey}
      data-head-model={visualProfile?.headModel}
      data-headgear={visualProfile?.headgear}
      data-weapon={visualProfile?.weapon}
      data-skin-color={visualProfile?.skinColor}
      data-armor-color={visualProfile?.armorColor}
      data-cloak-color={visualProfile?.cloakColor}
      data-accent-color={visualProfile?.accentColor}
      data-headgear-color={visualProfile?.headgearColor}
      data-weapon-color={visualProfile?.weaponColor}
      data-rarity={visualProfile?.rarity}
      data-role={visualProfile?.role}
      data-concept={visualProfile?.concept}
      data-armor-style={visualProfile?.armorStyle}
      data-cloak-style={visualProfile?.cloakStyle}
      data-aura-style={visualProfile?.auraStyle}
      data-shield-color={visualProfile?.shieldColor}
      data-armor-trim-color={visualProfile?.armorTrimColor}
      data-aura-color={visualProfile?.auraColor}
      className={className}
      role="img"
      aria-label={title ?? `آواتار ${definition.labelFa} (${gender === 'female' ? 'زن' : 'مرد'})`}
    >
      <defs>
        <radialGradient id={`bg-${uid}`} cx="50%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#3b170c" stopOpacity="0.95" />
          <stop offset="52%" stopColor="#1b0929" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#050308" stopOpacity="1" />
        </radialGradient>

        <pattern id={`comicDots-${uid}`} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.9" fill={GOLD} fillOpacity="0.18" />
          <path d="M 0 5 L 5 0" stroke="#000000" strokeOpacity="0.35" strokeWidth="0.6" />
        </pattern>

        <filter id={`emissiveGlow-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <radialGradient id={`magicGlow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="38%" stopColor={EMISSIVE_CYAN} stopOpacity="0.8" />
          <stop offset="75%" stopColor={EMISSIVE_ORANGE} stopOpacity="0.35" />
          <stop offset="100%" stopColor="#1a092b" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={`lens-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#180828" stopOpacity="0.75" />
        </linearGradient>

        <clipPath id={`frameClip-${uid}`}>
          <circle cx="60" cy="60" r="53" />
        </clipPath>
      </defs>

      <circle cx="60" cy="60" r="56" fill={`url(#bg-${uid})`} stroke={INK} strokeWidth="4" />
      <circle cx="60" cy="60" r="53" fill={`url(#comicDots-${uid})`} />
      <circle
        cx="60"
        cy="60"
        r="53"
        fill="none"
        stroke={GOLD}
        strokeOpacity="0.88"
        strokeWidth="2.4"
      />

      <g clipPath={`url(#frameClip-${uid})`}>
        {visualProfile && (
          <g
            data-visual-part="profile"
            data-concept={visualProfile.concept}
            data-armor-style={visualProfile.armorStyle}
            data-cloak-style={visualProfile.cloakStyle}
            data-aura-style={visualProfile.auraStyle}
          >
            {visualProfile.auraStyle !== 'none' && (
              <g data-visual-part="aura" fill="none" stroke={visualProfile.auraColor}>
                <circle cx="60" cy="53" r={visualProfile.auraStyle === 'celestial_halo' ? 45 : 40} strokeWidth={visualProfile.rarity === 'mythic' ? 3 : 1.8} strokeDasharray={visualProfile.auraStyle === 'rune_ring' ? '4 3' : undefined} />
                {visualProfile.auraStyle === 'arcane_orbit' && <ellipse cx="60" cy="53" rx="47" ry="18" strokeWidth="2" transform="rotate(-28 60 53)" />}
                {visualProfile.auraStyle === 'legendary_flare' && <path d="M 60 6 L 64 18 L 76 11 L 72 24 L 88 23 L 78 33" strokeWidth="2.5" />}
                {visualProfile.auraStyle === 'celestial_halo' && <path d="M 60 3 L 66 16 L 81 10 L 78 25 L 96 27 L 83 37" strokeWidth="2.2" />}
              </g>
            )}
            <path
              data-visual-part="cloak"
              d={visualProfile.cloakStyle === 'split_cape'
                ? 'M 22 47 Q 14 81 16 114 L 52 114 L 49 72 Q 34 60 22 47 Z M 98 47 Q 106 81 104 114 L 68 114 L 71 72 Q 86 60 98 47 Z'
                : visualProfile.cloakStyle === 'starfall_cape'
                  ? 'M 22 46 Q 14 76 10 114 L 32 106 L 45 116 L 60 106 L 75 116 L 88 106 L 110 114 Q 106 76 98 46 Q 80 12 60 11 Q 40 12 22 46 Z'
                  : visualProfile.cloakStyle === 'arcane_cloak'
                    ? 'M 22 48 Q 18 78 13 114 L 43 108 L 60 117 L 77 108 L 107 114 Q 102 78 98 48 Q 80 15 60 14 Q 40 15 22 48 Z'
                    : visualProfile.cloakStyle === 'royal_mantle'
                      ? 'M 18 46 Q 12 76 12 114 L 34 110 L 60 118 L 86 110 L 108 114 Q 108 76 102 46 Q 82 12 60 12 Q 38 12 18 46 Z'
                      : 'M 22 48 Q 15 83 14 114 L 106 114 Q 105 82 98 48 Q 82 15 60 14 Q 38 15 22 48 Z'}
              fill={visualProfile.cloakColor}
              stroke={INK}
              strokeWidth="3"
            />
            {visualProfile.cloakStyle !== 'knight_mantle' && <path d="M 31 69 L 24 104 M 89 69 L 96 104" stroke={visualProfile.accentColor} strokeWidth="2" />}
            <path d="M 39 114 Q 39 76 48 72 L 60 82 L 72 72 Q 81 76 81 114 Z" fill={visualProfile.skinColor} stroke={INK} strokeWidth="2" />
            <path
              data-visual-part="armor"
              d={visualProfile.armorStyle === 'arcane_robes'
                ? 'M 39 76 L 60 86 L 81 76 L 88 114 L 32 114 Z'
                : visualProfile.armorStyle === 'celestial_armor'
                  ? 'M 35 76 L 48 70 L 60 84 L 72 70 L 85 76 L 91 114 L 29 114 Z'
                  : 'M 35 76 L 48 70 L 60 83 L 72 70 L 85 76 L 91 114 L 29 114 Z'}
              fill={visualProfile.armorColor}
              stroke={INK}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path d="M 43 83 L 60 94 L 77 83" fill="none" stroke={visualProfile.armorTrimColor} strokeWidth={visualProfile.armorStyle === 'knight_plate' ? 2 : 3.2} />
            <path d="M 60 92 L 67 101 L 60 109 L 53 101 Z" fill={visualProfile.shieldColor} stroke={visualProfile.armorTrimColor} strokeWidth="2" />
            {visualProfile.armorStyle === 'rune_plate' && <path d="M 44 104 L 48 96 L 52 104 M 68 104 L 72 96 L 76 104" fill="none" stroke={visualProfile.auraColor} strokeWidth="1.8" />}
            {visualProfile.armorStyle === 'relic_armor' && <path d="M 35 80 L 23 74 L 18 88 L 31 98 M 85 80 L 97 74 L 102 88 L 89 98" fill={visualProfile.armorColor} stroke={visualProfile.armorTrimColor} strokeWidth="3" />}
            {visualProfile.armorStyle === 'celestial_armor' && <path d="M 36 78 L 25 68 L 20 83 L 31 96 M 84 78 L 95 68 L 100 83 L 89 96" fill={visualProfile.armorColor} stroke={visualProfile.auraColor} strokeWidth="2.4" />}
            <ellipse cx="60" cy="49" rx={visualProfile.headModel === 'reptilian' ? 17 : 14} ry="18" fill={visualProfile.skinColor} stroke={INK} strokeWidth="2" />
            <g data-visual-part="headgear" data-headgear={visualProfile.headgear} fill={visualProfile.headgearColor} stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
              {visualProfile.headgear === 'knight_helm' && <path d="M 42 47 Q 41 25 60 20 Q 79 25 78 47 L 72 54 L 60 50 L 48 54 Z" />}
              {visualProfile.headgear === 'rune_helm' && <path d="M 39 48 Q 39 21 60 16 Q 81 21 81 48 L 74 55 L 60 49 L 46 55 Z" />}
              {visualProfile.headgear === 'arcane_circlet' && <path d="M 42 38 Q 60 17 78 38 L 70 36 L 60 22 L 50 36 Z" />}
              {visualProfile.headgear === 'legendary_crest' && <path d="M 38 47 Q 39 20 60 16 Q 81 20 82 47 L 74 55 L 60 49 L 46 55 Z M 50 22 L 60 5 L 70 22 Z" />}
              {visualProfile.headgear === 'mythic_crown' && <path d="M 37 45 L 39 22 L 50 34 L 60 7 L 70 34 L 81 22 L 83 45 L 73 53 L 60 48 L 47 53 Z" />}
            </g>
            {visualProfile.rarity === 'common' && (
              <path data-visual-part="common-shield" d="M 19 75 L 32 79 L 32 96 Q 26 104 19 107 Q 12 104 6 96 L 6 79 Z" fill={visualProfile.shieldColor} stroke={visualProfile.armorTrimColor} strokeWidth="2.5" />
            )}
            <g data-visual-part="weapon" data-weapon={visualProfile.weapon}>
              {visualProfile.weapon === 'staff' && <g stroke={visualProfile.weaponColor} strokeWidth="3.5" strokeLinecap="round"><path d="M 101 30 L 94 105" /><circle cx="101" cy="26" r="5" fill={visualProfile.auraColor} stroke={INK} strokeWidth="1.5" /></g>}
              {visualProfile.weapon === 'blade' && <path d="M 17 26 L 24 17 L 22 66 L 16 73 L 13 66 Z" fill={visualProfile.weaponColor} stroke={INK} strokeWidth="2" />}
              {visualProfile.weapon === 'bow' && <path d="M 15 28 Q 34 58 15 88 M 15 28 L 15 88" fill="none" stroke={visualProfile.weaponColor} strokeWidth="3" />}
              {visualProfile.weapon === 'plasma' && <rect x="12" y="46" width="25" height="9" rx="3" fill={visualProfile.weaponColor} stroke={INK} strokeWidth="2" />}
              {visualProfile.weapon === 'hammer' && <g fill={visualProfile.weaponColor} stroke={INK} strokeWidth="2"><path d="M 23 54 L 18 98" strokeWidth="4" /><rect x="10" y="40" width="25" height="15" rx="3" /></g>}
              {visualProfile.weapon === 'scythe' && <path d="M 20 97 L 22 40 Q 24 24 38 23 Q 31 34 24 37" fill="none" stroke={visualProfile.weaponColor} strokeWidth="4" strokeLinecap="round" />}
            </g>
          </g>
        )}
        {!visualProfile && (
          <>
            {definition.renderBackLayer?.(ctx)}
            {definition.renderOutfitLayer(ctx)}
            <MaskedShadowNeckAndHair gender={gender} classKey={definition.key} />
            {definition.renderHeadgearLayer?.(ctx)}
            {definition.renderPropLayer(ctx)}
          </>
        )}
      </g>

      {/* حلقه جوهری نامنظم کمیک دور قاب آواتار */}
      <circle
        cx="60"
        cy="60"
        r="57.5"
        fill="none"
        stroke={EMISSIVE_ORANGE}
        strokeOpacity="0.6"
        strokeWidth="1.5"
        strokeDasharray="9 4 2 4"
      />
    </svg>
  );
};

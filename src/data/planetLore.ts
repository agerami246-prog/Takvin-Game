import { getSeedSkin, toArchetypeSeedId } from '../config/seedSkins';
import type { LegacySeedId, SeedId } from '../types/game';

export type LandmarkShapeType =
  | 'mountain'
  | 'spire'
  | 'volcano'
  | 'pyramid'
  | 'tree'
  | 'crystal'
  | 'citadel'
  | 'monolith'
  | 'cathedral'
  | 'abyss';

export interface PlanetLandmarkSpec {
  /** نام بنای عظیم و نمادین مرکزی سیاره */
  name: string;
  /** زیرعنوان یا لقب افسانه‌ای بنا */
  subtitle: string;
  /** شرح نقش داستانی و معماری بنا */
  description: string;
  /** نوع ساختار هندسی برای رندر سه‌بعدی آینده */
  shape: LandmarkShapeType;
  /** ارتفاع بنا در مختصات جهان سه‌بعدی */
  height: number;
  /** شعاع پایه بنا */
  baseRadius: number;
  /** رنگ اصلی بدنه بنا */
  primaryColor: string;
  /** رنگ ثانویه یا جزئیات معماری */
  secondaryColor: string;
  /** رنگ هاله انرژی پیرامون بنا */
  auraColor: string;
  /** شدت درخشش هاله (0 تا 2) */
  glowIntensity: number;
  /** آیکون نمایشی بنا */
  icon: string;
}

export interface NativeCityPosition {
  x: number;
  z: number;
}

export interface NativeCityTreatyCost {
  gold: number;
  wisdom: number;
}

export interface NativeCitySpec {
  id: string;
  /** نام شهر یا قبیله بومی */
  name: string;
  /** نام نژاد یا قوم ساکن در آن شهر */
  raceName: string;
  /** حداقل سطح بازیکن برای گشودن و تعامل با این شهر */
  unlockLevel: number;
  /** تخصص اصلی این شهر/قبیله */
  specialty: string;
  /** توضیح کوتاه درباره فرهنگ و توانایی بومیان */
  description: string;
  /** آیکون قبیله/شهر */
  icon: string;
  /** رنگ شاخص پرچم و نور شهر */
  accentColor: string;
  /** مختصات استقرار روی سطح سیاره */
  position: NativeCityPosition;
  /** هزینه عقد پیمان صلح / اتحاد */
  treatyCost: NativeCityTreatyCost;
  /** قدرت نظامی و دفاعی در صورت حمله به شهر */
  militaryPower: number;
}

export interface PlanetEcosystem {
  seedId: string;
  themeTitle: string;
  category: string;
  landmark: PlanetLandmarkSpec;
  nativeCities: NativeCitySpec[];
}

const CITY_QUADRANT_COORDS: readonly NativeCityPosition[] = [
  { x: 10.5, z: -9.5 },
  { x: -11.0, z: -8.5 },
  { x: -9.5, z: 11.0 },
  { x: 11.5, z: 9.5 },
] as const;

const OLYMPUS_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'المپ و اساطیر یونان',
  category: 'اساطیری',
  landmark: {
    name: 'کوه باشکوه المپ',
    subtitle: 'تختگاه آذرخش و خدایان باستان',
    description: 'قله‌ای سر به فلک کشیده با معابد مرمرین در میان ابرها و هاله‌ای طلایی از شکوه ایزدی.',
    shape: 'mountain',
    height: 9.8,
    baseRadius: 3.4,
    primaryColor: '#E2E8F0',
    secondaryColor: '#FACC15',
    auraColor: '#FDE047',
    glowIntensity: 1.45,
    icon: '🏛️',
  },
  nativeCities: [
    {
      id: 'olympus_cyclops',
      name: 'قبیله سیکلوپ‌ها',
      raceName: 'سیکلوپ‌ها',
      unlockLevel: 2,
      specialty: 'معدن و تولید انرژی',
      description: 'آهنگران یک‌چشم کوهستان که آذرخش‌ها و فلزات مقدس را در کوره‌های گدازان می‌سازند.',
      icon: '⚒️',
      accentColor: '#F97316',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 180, wisdom: 60 },
      militaryPower: 150,
    },
    {
      id: 'olympus_centaurs',
      name: 'دشت سانتورها',
      raceName: 'سانتورها',
      unlockLevel: 3,
      specialty: 'سواره‌نظام سریع',
      description: 'جنگجویان تیزتک و کمانداران دشت‌های سبز که پاسدار مرزهای دامنه المپ هستند.',
      icon: '🏹',
      accentColor: '#22C55E',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 110 },
      militaryPower: 270,
    },
    {
      id: 'olympus_titans',
      name: 'معبد تایتان‌ها',
      raceName: 'تایتان‌ها',
      unlockLevel: 5,
      specialty: 'قدرت دفاعی بالا',
      description: 'دژ ستبر غول‌های کهن با ستون‌های سنگی نفوذناپذیر و سپرهای گرانیتی.',
      icon: '🗿',
      accentColor: '#A855F7',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 460, wisdom: 210 },
      militaryPower: 480,
    },
    {
      id: 'olympus_gods',
      name: 'قله خدایان المپ',
      raceName: 'المپ‌نشینان',
      unlockLevel: 7,
      specialty: 'دانش و جادوی مطلق',
      description: 'تالار مرمرین زئوس و آتنا؛ مرکز حکمت آسمانی، طوفان‌های آذرخش و فرمانروایی کیهانی.',
      icon: '⚡',
      accentColor: '#FACC15',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 380 },
      militaryPower: 790,
    },
  ],
};

const SCIENCE_CITADEL_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'تمدن علمی و سیتادل مداری',
  category: 'علمی-تخیلی',
  landmark: {
    name: 'برج مداری سیتادل',
    subtitle: 'آسانسور فضایی و راکتور هسته کوانتومی',
    description: 'ابرستون تیتانیومی با حلقه‌های ضدگرانش که جو سیاره را به ایستگاه‌های مداری متصل می‌کند.',
    shape: 'citadel',
    height: 10.6,
    baseRadius: 2.9,
    primaryColor: '#0EA5E9',
    secondaryColor: '#38BDF8',
    auraColor: '#22D3EE',
    glowIntensity: 1.5,
    icon: '🛰️',
  },
  nativeCities: [
    {
      id: 'science_plasma_miners',
      name: 'ایستگاه استخراج پلاسما',
      raceName: 'مهندسان پلاسما',
      unlockLevel: 2,
      specialty: 'تولید انرژی همجوشی',
      description: 'تأسیسات خودکار استخراج دوتریوم و پلاسمای پاک برای تغذیه شبکه سیاره.',
      icon: '⚡',
      accentColor: '#06B6D4',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 170, wisdom: 75 },
      militaryPower: 140,
    },
    {
      id: 'science_android_vanguard',
      name: 'پایگاه سنتینل‌های خودکار',
      raceName: 'آندروئیدهای نگهبان',
      unlockLevel: 3,
      specialty: 'پهپادهای واکنش سریع',
      description: 'لژیون ماشین‌های هوشمند که با حسگرهای لیزری از حریم هوایی محافظت می‌کنند.',
      icon: '🤖',
      accentColor: '#3B82F6',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 270, wisdom: 130 },
      militaryPower: 280,
    },
    {
      id: 'science_bio_domes',
      name: 'گنبدهای زیستی ترابشر',
      raceName: 'ترابشرها',
      unlockLevel: 5,
      specialty: 'پزشکی و استحکام زیستی',
      description: 'آزمایشگاه‌های ژنتیک و کشاورزی هیدروپونیک که عمر و توان شهروندان را دوچندان می‌کنند.',
      icon: '🧬',
      accentColor: '#10B981',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 440, wisdom: 230 },
      militaryPower: 450,
    },
    {
      id: 'science_quantum_core',
      name: 'آکادمی هسته کوانتومی',
      raceName: 'معماران تکینگی',
      unlockLevel: 7,
      specialty: 'فناوری برتر و سپر فضایی',
      description: 'مغز متفکر سیاره با ابررایانه‌های کوانتومی که خطوط دفاعی گرانشی را هدایت می‌کنند.',
      icon: '🌌',
      accentColor: '#8B5CF6',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 740, wisdom: 420 },
      militaryPower: 770,
    },
  ],
};

const MAGIC_DRAGON_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'قلمرو جادو و آتشفشان اژدها',
  category: 'فانتزی',
  landmark: {
    name: 'قله آتشفشانی اژدها',
    subtitle: 'کانون مانا و آشیانه اژدهایان ازلی',
    description: 'کوهی از ابسیدین سیاه و رگه‌های گدازان مانا که ستون آتش جادویی از دهانه‌اش برمی‌خیزد.',
    shape: 'volcano',
    height: 9.2,
    baseRadius: 3.5,
    primaryColor: '#4C1D95',
    secondaryColor: '#F97316',
    auraColor: '#EC4899',
    glowIntensity: 1.5,
    icon: '🐉',
  },
  nativeCities: [
    {
      id: 'magic_fire_gnomes',
      name: 'کوره کیمیاگران خاکستر',
      raceName: 'کیمیاگران آتش',
      unlockLevel: 2,
      specialty: 'تقطیر مانا و اکسیر',
      description: 'ساحران صنعتگر که بلورهای گدازه را به سوخت جادویی و سکه زرین تبدیل می‌کنند.',
      icon: '⚗️',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 175, wisdom: 70 },
      militaryPower: 145,
    },
    {
      id: 'magic_high_elves',
      name: 'بیشه الف‌های طلسم‌خوان',
      raceName: 'الف‌های آرکین',
      unlockLevel: 3,
      specialty: 'کمانداران جادویی و سرعت',
      description: 'ساکنان درختان نقره‌ای در مه سحرآمیز که تیرهای آغشته به مانا پرتاب می‌کنند.',
      icon: '🧝',
      accentColor: '#10B981',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 125 },
      militaryPower: 265,
    },
    {
      id: 'magic_crystal_golems',
      name: 'دژ گولم‌های بلورین',
      raceName: 'نگهبانان گولم',
      unlockLevel: 5,
      specialty: 'دیوار دفاعی آرکین',
      description: 'تندیس‌های عظیم سنگی جان‌یافته با رون‌های محافظ که شکستن صفوفشان ناممکن است.',
      icon: '💎',
      accentColor: '#8B5CF6',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 455, wisdom: 225 },
      militaryPower: 490,
    },
    {
      id: 'magic_dragon_riders',
      name: 'آشیانه اژدهاسواران',
      raceName: 'فرمانروایان اژدها',
      unlockLevel: 7,
      specialty: 'آتش اژدها و جادوی مطلق',
      description: 'پیمانداران اژدهایان باستانی که آسمان سیاره را با نفس آتشین و وردهای کهن می‌گشایند.',
      icon: '🔥',
      accentColor: '#EF4444',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 780, wisdom: 390 },
      militaryPower: 820,
    },
  ],
};

const NORSE_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'آزگارد و نه قلمرو یخ و آذرخش',
  category: 'اساطیری',
  landmark: {
    name: 'درخت جهانی ایگدراسیل',
    subtitle: 'تکیه‌گاه آسمان‌ها و پل بیفروست',
    description: 'درخت عظیم کیهانی با ریشه‌های درخشنده رونی و تاجی که به تالار والهالا می‌رسد.',
    shape: 'tree',
    height: 10.0,
    baseRadius: 3.2,
    primaryColor: '#0F766E',
    secondaryColor: '#FACC15',
    auraColor: '#38BDF8',
    glowIntensity: 1.4,
    icon: '🌳',
  },
  nativeCities: [
    {
      id: 'norse_dwarves',
      name: 'آهنگری نیدولیر',
      raceName: 'کوتوله‌های رونی',
      unlockLevel: 2,
      specialty: 'ساخت جنگ‌افزار و استخراج',
      description: 'استادان زیرزمینی که چکش‌های آذرخش و زره‌های نفوذناپذیر می‌تراشند.',
      icon: '⚒️',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 185, wisdom: 65 },
      militaryPower: 160,
    },
    {
      id: 'norse_frost_giants',
      name: 'یخبندان یوتون‌هایم',
      raceName: 'غول‌های یخی',
      unlockLevel: 3,
      specialty: 'مقاومت در برابر سرما و دفاع',
      description: 'جنگجویان عظیم‌الجثه کوه‌های برفی که با سپرهای یخ‌زده دشمن را درهم می‌کوبند.',
      icon: '❄️',
      accentColor: '#38BDF8',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 290, wisdom: 110 },
      militaryPower: 295,
    },
    {
      id: 'norse_valkyries',
      name: 'تختگاه والکیری‌ها',
      raceName: 'والکیری‌ها',
      unlockLevel: 5,
      specialty: 'هجوم هوایی و شجاعت',
      description: 'سواران بال‌دار آسمان طوفانی که ارواح قهرمانان را به پیروزی هدایت می‌کنند.',
      icon: '⚔️',
      accentColor: '#E11D48',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 465, wisdom: 200 },
      militaryPower: 485,
    },
    {
      id: 'norse_aesir',
      name: 'تالار زرین والهالا',
      raceName: 'خدایان آسیر',
      unlockLevel: 7,
      specialty: 'جادوی رون و نیروی تندر',
      description: 'دژ اودین و ثور؛ جایی که حکمت نه دنیا و خشم آذرخش با هم پیوند می‌خورند.',
      icon: '🌩️',
      accentColor: '#FACC15',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 370 },
      militaryPower: 800,
    },
  ],
};

const EGYPTIAN_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'امپراتوری خورشید و اهرام نیل',
  category: 'اساطیری',
  landmark: {
    name: 'هرم زرین خورشید رع',
    subtitle: 'هرم اعظم و نوک طلایی ابدیت',
    description: 'هرم عظیم سنگ آهک سفید با تاجی از طلای خالص که پرتو خورشید را به انرژی حیاتی بدل می‌کند.',
    shape: 'pyramid',
    height: 8.8,
    baseRadius: 3.8,
    primaryColor: '#D97706',
    secondaryColor: '#FDE047',
    auraColor: '#F59E0B',
    glowIntensity: 1.4,
    icon: '🔺',
  },
  nativeCities: [
    {
      id: 'egypt_oasis',
      name: 'واحه نیل سبز',
      raceName: 'کشتگران نیل',
      unlockLevel: 2,
      specialty: 'تولید غذا و رونق جمعیت',
      description: 'نگهبانان نهرهای بارور بیابان که غله و پاپیروس سراسر امپراتوری را تأمین می‌کنند.',
      icon: '🌴',
      accentColor: '#10B981',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 165, wisdom: 65 },
      militaryPower: 135,
    },
    {
      id: 'egypt_medjay',
      name: 'دژ جنگجویان مدجای',
      raceName: 'محافظان مدجای',
      unlockLevel: 3,
      specialty: 'گشت‌های صحرا و نیزه‌داران',
      description: 'تیراندازان ارابه‌سوار که کاروان‌های زر و معابد صحرا را از یورش حفظ می‌کنند.',
      icon: '🛡️',
      accentColor: '#EA580C',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 270, wisdom: 115 },
      militaryPower: 275,
    },
    {
      id: 'egypt_anubis',
      name: 'نکروپولیس آنوبیس',
      raceName: 'نگهبانان شغال‌سر',
      unlockLevel: 5,
      specialty: 'ارتش جاودان و دفاع سنگی',
      description: 'سربازان مومیایی‌شده و تندیس‌های جادویی اسفنکس که در برابر هیچ سلاحی عقب نمی‌نشینند.',
      icon: '🏺',
      accentColor: '#7C3AED',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 450, wisdom: 215 },
      militaryPower: 475,
    },
    {
      id: 'egypt_thoth',
      name: 'کتابخانه کاهنان تحوت',
      raceName: 'کاهنان خورشید',
      unlockLevel: 7,
      specialty: 'دانش کیهانی و کیمیاگری نور',
      description: 'حکیمان اختربین و نگارندگان لوح‌های مقدس که رازهای ستاره‌شناسی را در اختیار دارند.',
      icon: '☀️',
      accentColor: '#FACC15',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 730, wisdom: 390 },
      militaryPower: 760,
    },
  ],
};

const CYBERPUNK_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'ابرکلان‌شهر نئون و کروم',
  category: 'سایبرنتیک و صنعتی',
  landmark: {
    name: 'ابرآرکولوژی اومگا کورپ',
    subtitle: 'هرم شیشه‌ای سرورهای عصبی و نئون',
    description: 'آسمان‌خراش کیلومتری پوشیده از نمایشگرهای هولوگرافیک، آنتن‌های لیزری و جریان داده بنفش.',
    shape: 'spire',
    height: 11.0,
    baseRadius: 2.7,
    primaryColor: '#1E1B4B',
    secondaryColor: '#EC4899',
    auraColor: '#22D3EE',
    glowIntensity: 1.6,
    icon: '🌃',
  },
  nativeCities: [
    {
      id: 'cyber_scavengers',
      name: 'بازار سیاه بخش ۹',
      raceName: 'مهندسان زیرزمینی',
      unlockLevel: 2,
      specialty: 'تجارت قطعات و انرژی شبکه',
      description: 'تکنسین‌های مستقل که از ضایعات رباتیک، ژنراتورهای برق و ایمپلنت‌های ارزان می‌سازند.',
      icon: '🔌',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 180, wisdom: 70 },
      militaryPower: 145,
    },
    {
      id: 'cyber_netrunners',
      name: 'پناهگاه نت‌رانرها',
      raceName: 'هکرهای سایبری',
      unlockLevel: 3,
      specialty: 'جنگ الکترونیک و نفوذ داده',
      description: 'شبکه‌نوردان متبحر که سیستم‌های دفاعی دشمن را در چند ثانیه از کار می‌اندازند.',
      icon: '🕶️',
      accentColor: '#06B6D4',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 135 },
      militaryPower: 265,
    },
    {
      id: 'cyber_ronin',
      name: 'محفل رونین‌های کروم',
      raceName: 'سایبورگ‌های رزمی',
      unlockLevel: 5,
      specialty: 'نیروهای ضربت تمام‌کروم',
      description: 'جنگجویان مجهز به تیغه‌های حرارتی و بازوهای تیتانیومی با سرعت واکنش مافوق بشر.',
      icon: '🦾',
      accentColor: '#E11D48',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 470, wisdom: 210 },
      militaryPower: 500,
    },
    {
      id: 'cyber_ai_syndicate',
      name: 'هسته هوش مصنوعی سینگولار',
      raceName: 'سندیکای نئو-آی‌ای',
      unlockLevel: 7,
      specialty: 'هماهنگی خودکار و حکمرانی دیجیتال',
      description: 'مجموعه سرورهای کوانتومی که اقتصاد، دفاع موشکی و شبکه‌های عصبی کل شهر را مدیریت می‌کنند.',
      icon: '🧠',
      accentColor: '#A855F7',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 410 },
      militaryPower: 790,
    },
  ],
};

const STEAMPUNK_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'امپراتوری چرخ‌دنده، بخار و برنج',
  category: 'سایبرنتیک و صنعتی',
  landmark: {
    name: 'برج ساعت اعظم آتریا',
    subtitle: 'چرخ‌دنده‌های طلایی و دیگ بخار مرکزی',
    description: 'برجی از مس صیقلی و دودکش‌های برنجی با چرخ‌دنده‌های گردان عظیم در هاله‌ای از بخار گرم.',
    shape: 'spire',
    height: 9.6,
    baseRadius: 2.8,
    primaryColor: '#B45309',
    secondaryColor: '#FBBF24',
    auraColor: '#2DD4BF',
    glowIntensity: 1.25,
    icon: '⚙️',
  },
  nativeCities: [
    {
      id: 'steam_coal_guild',
      name: 'کوره‌های زغال و بخار',
      raceName: 'صنعتگران بخار',
      unlockLevel: 2,
      specialty: 'فشار بخار و تولید صنعتی',
      description: 'کارخانه‌داران سخت‌کوش که انرژی تمام چرخ‌دنده‌ها و کشتی‌های هوایی را تأمین می‌کنند.',
      icon: '🚂',
      accentColor: '#D97706',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 175, wisdom: 65 },
      militaryPower: 150,
    },
    {
      id: 'steam_sky_corsairs',
      name: 'اسکله کشتی‌های هوایی',
      raceName: 'ناخدایان بالن',
      unlockLevel: 3,
      specialty: 'حمل‌ونقل سریع و بمباران هوایی',
      description: 'ملوانان شجاع بالن‌های برنجی که بر فراز ابرها گشت‌زنی و تجارت می‌کنند.',
      icon: '🎈',
      accentColor: '#0D9488',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 120 },
      militaryPower: 270,
    },
    {
      id: 'steam_automatons',
      name: 'کارخانه اتوماتون‌های زرهی',
      raceName: 'شوالیه‌های کوکی',
      unlockLevel: 5,
      specialty: 'پادگان مکانیکی مقاوم',
      description: 'ربات‌های برنجی و فولادی که با فشار بخار و فنرهای غول‌پیکر از مرزها دفاع می‌کنند.',
      icon: '🕰️',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 455, wisdom: 205 },
      militaryPower: 485,
    },
    {
      id: 'steam_royal_inventors',
      name: 'انجمن مخترعان سلطنتی',
      raceName: 'مخترعان اعظم',
      unlockLevel: 7,
      specialty: 'مهندسی تسلا و دانش مکانیک',
      description: 'نوابغی که برج‌های آذرخش تسلا و سلاح‌های دقیق ساعت‌سازان را طراحی می‌کنند.',
      icon: '🔧',
      accentColor: '#38BDF8',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 740, wisdom: 380 },
      militaryPower: 770,
    },
  ],
};

const ATLANTIS_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'آتلانتیس کهن و اقیانوس بلورین',
  category: 'طبیعت و کیهانی',
  landmark: {
    name: 'معبد سه‌شاخه اوریکالکوم',
    subtitle: 'گنبد کریستالی قلب اقیانوس',
    description: 'معبد مرمر سفید و فلز درخشان اوریکالکوم با آبشارهای نورانی در مرکز حوضچه مقدس.',
    shape: 'crystal',
    height: 9.0,
    baseRadius: 3.1,
    primaryColor: '#0284C7',
    secondaryColor: '#2DD4BF',
    auraColor: '#38BDF8',
    glowIntensity: 1.45,
    icon: '🔱',
  },
  nativeCities: [
    {
      id: 'atlantis_coral',
      name: 'شهرک مرجان‌های آوازخوان',
      raceName: 'باغبانان مرجان',
      unlockLevel: 2,
      specialty: 'برداشت انرژی زیستی دریا',
      description: 'قوم صلح‌جوی اعماق که با زیست‌تابی مرجان‌ها نور و انرژی پایدار می‌سازند.',
      icon: '🪸',
      accentColor: '#2DD4BF',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 170, wisdom: 70 },
      militaryPower: 140,
    },
    {
      id: 'atlantis_sirens',
      name: 'خلیج سایرن‌های نگهبان',
      raceName: 'سایرن‌های اقیانوس',
      unlockLevel: 3,
      specialty: 'موج صوتی و دیده‌بانی دریا',
      description: 'نگهبانان امواج که با نغمه‌های تشدیدکننده، ناوگان متجاوز را گمراه و زمین‌گیر می‌کنند.',
      icon: '🧜',
      accentColor: '#38BDF8',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 275, wisdom: 125 },
      militaryPower: 265,
    },
    {
      id: 'atlantis_tritons',
      name: 'دژ نیزه‌داران تریتونی',
      raceName: 'سربازان تریتون',
      unlockLevel: 5,
      specialty: 'سواران لویاتان و دفاع آبی',
      description: 'لژیون زرهی زیرآبی با نیزه‌های اوریکالکوم و سپرهای صدف فولادی.',
      icon: '🐋',
      accentColor: '#0EA5E9',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 450, wisdom: 215 },
      militaryPower: 470,
    },
    {
      id: 'atlantis_archivist',
      name: 'بایگانی بلورین پوسیدون',
      raceName: 'حکیمان اوریکالکوم',
      unlockLevel: 7,
      specialty: 'دانش گمشده و کنترل جزرومد',
      description: 'حافظان کتیبه‌های پیشازمان که طوفان‌ها و گنبدهای محافظ انرژی را فرمان می‌دهند.',
      icon: '🌀',
      accentColor: '#818CF8',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 740, wisdom: 400 },
      militaryPower: 765,
    },
  ],
};

const CTHULHU_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'ژرفای تاریک و آیین‌های کهن',
  category: 'ترسناک و گوتیک',
  landmark: {
    name: 'منولیت شوم رلایه',
    subtitle: 'دروازه خفتگان اعماق کیهان',
    description: 'سنگ‌افراشت خمیده از بازالت سبز-سیاه با حکاکی‌های ناشناخته و مه بنفش ماورایی.',
    shape: 'abyss',
    height: 9.7,
    baseRadius: 3.0,
    primaryColor: '#064E3B',
    secondaryColor: '#7C3AED',
    auraColor: '#10B981',
    glowIntensity: 1.4,
    icon: '🐙',
  },
  nativeCities: [
    {
      id: 'cthulhu_cult',
      name: 'بندرگاه مه‌گرفته اینسموث',
      raceName: 'دریامردان ژرفا',
      unlockLevel: 2,
      specialty: 'استخراج مروارید سیاه و انرژی',
      description: 'ماهیگیران مرموز کرانه‌های مه‌آلود که از گنجینه‌های اعماق دریا بهره می‌برند.',
      icon: '🕯️',
      accentColor: '#059669',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 180, wisdom: 75 },
      militaryPower: 155,
    },
    {
      id: 'cthulhu_nightgaunts',
      name: 'برج شبح‌نشین شب‌بالان',
      raceName: 'شب‌بالان سایه',
      unlockLevel: 3,
      specialty: 'کمین شبانه و ترس روانی',
      description: 'موجودات بی‌صدای شب که پیش از فرود سپیده، سپاه دشمن را دچار وحشت می‌کنند.',
      icon: '🦇',
      accentColor: '#7C3AED',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 290, wisdom: 130 },
      militaryPower: 280,
    },
    {
      id: 'cthulhu_shoggoth',
      name: 'گودال نگهبانان بی‌شکل',
      raceName: 'نگهبانان ژرفا',
      unlockLevel: 5,
      specialty: 'دفاع بازتولیدشونده',
      description: 'سد زنده از توده‌های باستانی که هر ضربه فیزیکی را جذب و خنثی می‌سازند.',
      icon: '👁️',
      accentColor: '#14B8A6',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 470, wisdom: 230 },
      militaryPower: 495,
    },
    {
      id: 'cthulhu_elders',
      name: 'محراب نکرونومیکون',
      raceName: 'کاهنان پیر',
      unlockLevel: 7,
      specialty: 'دانش ممنوعه و طلسم‌های کیهانی',
      description: 'دانشمندان دیوانه آیین کهن که صفحات رازآلود کتاب ستارگان را رمزگشایی کرده‌اند.',
      icon: '📖',
      accentColor: '#A855F7',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 780, wisdom: 420 },
      militaryPower: 810,
    },
  ],
};

const MYSTIC_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'حکمت باطنی و رصدخانه افلاک',
  category: 'انتزاعی و فلسفی',
  landmark: {
    name: 'رصدخانه نیلوفر نور',
    subtitle: 'محور چرخش افلاک و آینه روح',
    description: 'منشور بلورین عظیم معلق بر فراز حوضچه آینه‌ای که پرتوهای روحانی هفت‌رنگ می‌تاباند.',
    shape: 'crystal',
    height: 9.4,
    baseRadius: 2.9,
    primaryColor: '#4338CA',
    secondaryColor: '#2DD4BF',
    auraColor: '#A78BFA',
    glowIntensity: 1.4,
    icon: '🔮',
  },
  nativeCities: [
    {
      id: 'mystic_monks',
      name: 'صومعه سکوت ابدی',
      raceName: 'راهبان پرانا',
      unlockLevel: 2,
      specialty: 'پرورش خرد و انرژی باطنی',
      description: 'سالکانی که با مراقبه جمعی، جریان آرامش و نور خالص را در زمین جاری می‌کنند.',
      icon: '🧘',
      accentColor: '#2DD4BF',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 165, wisdom: 80 },
      militaryPower: 135,
    },
    {
      id: 'mystic_astronomers',
      name: 'برج ستاره‌شناسان آینه',
      raceName: 'ستاره‌بینان',
      unlockLevel: 3,
      specialty: 'پیش‌بینی حوادث و سپر ذهنی',
      description: 'حکیمانی که مسیر شهاب‌ها و نیت‌های پنهان دشمنان را از پیش می‌خوانند.',
      icon: '🔭',
      accentColor: '#38BDF8',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 265, wisdom: 145 },
      militaryPower: 255,
    },
    {
      id: 'mystic_guardians',
      name: 'دژ راهبان نورآتش',
      raceName: 'شوالیه‌های اشراق',
      unlockLevel: 5,
      specialty: 'دفاع معنوی و تیغ‌های نور',
      description: 'استادان هنرهای رزمی باطنی که با تمرکز ذهنی، حملات سنگین را منحرف می‌کنند.',
      icon: '🪷',
      accentColor: '#8B5CF6',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 440, wisdom: 240 },
      militaryPower: 465,
    },
    {
      id: 'mystic_oracle',
      name: 'حریم سروش جاودان',
      raceName: 'عرفای مطلق',
      unlockLevel: 7,
      specialty: 'اشراق کیهانی و حکمت ناب',
      description: 'شورای هفت‌گانه بیداران که کلیدهای آگاهی برتر و صلح جهان را نگه می‌دارند.',
      icon: '✨',
      accentColor: '#FDE047',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 720, wisdom: 430 },
      militaryPower: 750,
    },
  ],
};

const APOCALYPTIC_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'برهوت خاکستر و بازماندگان پولادین',
  category: 'آخرالزمانی و تاریک',
  landmark: {
    name: 'پناهگاه و برج راکتور صفر',
    subtitle: 'دژ آهنین بازماندگان در طوفان خاکستر',
    description: 'ستون زرهی عظیم با توربین‌های بادی گردان و کوره خورشیدی سرخ برای گرم‌نگهداشتن سیاره.',
    shape: 'monolith',
    height: 9.0,
    baseRadius: 3.3,
    primaryColor: '#57534E',
    secondaryColor: '#EA580C',
    auraColor: '#F97316',
    glowIntensity: 1.3,
    icon: '☢️',
  },
  nativeCities: [
    {
      id: 'apoc_scrappers',
      name: 'اردوگاه اوراق‌چی‌های شنزار',
      raceName: 'جویندگان آهن',
      unlockLevel: 2,
      specialty: 'بازیافت فلز و سوخت',
      description: 'تلاشگرانی که از دل ویرانه‌های کهن، توربین، طلا و باتری‌های ذخیره بیرون می‌کشند.',
      icon: '🛞',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 170, wisdom: 55 },
      militaryPower: 160,
    },
    {
      id: 'apoc_road_raiders',
      name: 'کاروان زرهی بزرگراه',
      raceName: 'سواران زنگار',
      unlockLevel: 3,
      specialty: 'حملات سریع و تدارکات',
      description: 'مکانیک‌های جنگجو با خودروهای تیغ‌دار که بیابان‌های سوزان را زیر پا می‌گذارند.',
      icon: '🔥',
      accentColor: '#EF4444',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 105 },
      militaryPower: 290,
    },
    {
      id: 'apoc_bunker_guard',
      name: 'پناهگاه زیرزمینی گاما',
      raceName: 'نگهبانان پناهگاه',
      unlockLevel: 5,
      specialty: 'دژهای بتنی نفوذناپذیر',
      description: 'شهر زیرزمینی با درهای فولادی یک‌متری و زرادخانه سلاح‌های سنگین.',
      icon: '🛡️',
      accentColor: '#84CC16',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 460, wisdom: 195 },
      militaryPower: 495,
    },
    {
      id: 'apoc_seed_vault',
      name: 'خزانه احیای زیست‌بوم',
      raceName: 'دانشمندان بقا',
      unlockLevel: 7,
      specialty: 'پادزهر هسته‌ای و احیای زمین',
      description: 'واپسین دانشمندان که نقشه تصفیه هوا و بازگرداندن جنگل‌های سبز را در دست دارند.',
      icon: '🌱',
      accentColor: '#10B981',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 740, wisdom: 360 },
      militaryPower: 760,
    },
  ],
};

const DREAMS_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'قلمرو رویاها و ابرهای نقره‌ای',
  category: 'عاشقانه و رویایی',
  landmark: {
    name: 'قصر معلق ابرهای خیال',
    subtitle: 'تختگاه مهتاب و دروازه رویاهای شیرین',
    description: 'کاخ مرواریدی با گنبدهای بنفش-صورتی که در میان هاله‌ای از ستارگان نقره‌ای شناور است.',
    shape: 'cathedral',
    height: 9.5,
    baseRadius: 3.1,
    primaryColor: '#C084FC',
    secondaryColor: '#F472B6',
    auraColor: '#E879F9',
    glowIntensity: 1.4,
    icon: '☁️',
  },
  nativeCities: [
    {
      id: 'dreams_lantern',
      name: 'بیشه فانوس‌های شب‌تاب',
      raceName: 'پریان رویا',
      unlockLevel: 2,
      specialty: 'بافتن اثیر خیال و نور',
      description: 'فرشتگان کوچک شب که رویاهای پراکنده را به جرقه‌های پرانرژی تبدیل می‌کنند.',
      icon: '🦋',
      accentColor: '#F472B6',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 165, wisdom: 75 },
      militaryPower: 135,
    },
    {
      id: 'dreams_moon_dancers',
      name: 'دریاچه آینه مهتاب',
      raceName: 'رقصندگان ماه',
      unlockLevel: 3,
      specialty: 'توهمات محافظ و چابکی',
      description: 'شاعران و رزمندگانی که با بازتاب نور ماه، دشمن را در هزارتوی خیال سرگردان می‌کنند.',
      icon: '🌙',
      accentColor: '#93C5FD',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 270, wisdom: 130 },
      militaryPower: 255,
    },
    {
      id: 'dreams_sand_keepers',
      name: 'دژ ساعت شنی خواب',
      raceName: 'نگهبانان خیال',
      unlockLevel: 5,
      specialty: 'سپری از رویاهای جامد',
      description: 'مدافعان باوفای قصر خیال که حصارهایی از بلور مهتابی به پا می‌کنند.',
      icon: '⏳',
      accentColor: '#A855F7',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 440, wisdom: 225 },
      militaryPower: 460,
    },
    {
      id: 'dreams_star_weavers',
      name: 'تالار بافندگان ستاره',
      raceName: 'معماران رویا',
      unlockLevel: 7,
      specialty: 'تجسم خیال و حکمت الهام',
      description: 'اربابان الهام که هر آرزو و اندیشه روشن را به حقیقت ملموس تبدیل می‌سازند.',
      icon: '✨',
      accentColor: '#FDE047',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 730, wisdom: 405 },
      militaryPower: 750,
    },
  ],
};

const CELESTIAL_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'افلاک نورانی و سرود ستارگان',
  category: 'طبیعت و کیهانی',
  landmark: {
    name: 'کلیسای جامع خورشید ازلی',
    subtitle: 'محراب ستارگان و شکوه فرشتگان',
    description: 'سازه مرمرین سفید-طلایی با طاق‌های سماوی و ستونی از نور سفید خالص رو به آسمان.',
    shape: 'cathedral',
    height: 10.4,
    baseRadius: 3.1,
    primaryColor: '#FEF08A',
    secondaryColor: '#93C5FD',
    auraColor: '#FDE047',
    glowIntensity: 1.55,
    icon: '✨',
  },
  nativeCities: [
    {
      id: 'celestial_harpers',
      name: 'برج سرود سپیده‌دم',
      raceName: 'نغمه‌سرایان نور',
      unlockLevel: 2,
      specialty: 'انرژی رحمت و روحیه مردم',
      description: 'نوازندگان چنگ‌های طلایی که با طنین موسیقی، شادی و انرژی شهرها را دوچندان می‌کنند.',
      icon: '🎶',
      accentColor: '#FDE047',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 170, wisdom: 75 },
      militaryPower: 145,
    },
    {
      id: 'celestial_starborn',
      name: 'قلعه شوالیه‌های شهاب',
      raceName: 'ستاره‌زادگان',
      unlockLevel: 3,
      specialty: 'یورش نورانی و نیزه‌داران بال‌دار',
      description: 'مدافعان چابک مدار که با سرعت شهاب‌سنگ بر صفوف مهاجمان فرود می‌آیند.',
      icon: '☄️',
      accentColor: '#60A5FA',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 280, wisdom: 125 },
      militaryPower: 280,
    },
    {
      id: 'celestial_seraphim',
      name: 'حریم سرافیم‌های نگهبان',
      raceName: 'سرافیم‌ها',
      unlockLevel: 5,
      specialty: 'سپرهای نور مطلق و عدالت',
      description: 'فرشتگان شش‌بال با سپرهای آفتابی که هیچ نیروی تاریکی از آنان عبور نمی‌کند.',
      icon: '👼',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 460, wisdom: 220 },
      militaryPower: 490,
    },
    {
      id: 'celestial_architects',
      name: 'تختگاه معماران افلاک',
      raceName: 'نگهبانان تقدیر',
      unlockLevel: 7,
      specialty: 'حکمت کهکشانی و نظم کیهان',
      description: 'شورای اعظم افلاک که مدار سیارات و قوانین نورانی هستی را تنظیم می‌نمایند.',
      icon: '🌟',
      accentColor: '#A78BFA',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 410 },
      militaryPower: 800,
    },
  ],
};

const SHADOW_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'امپراتوری گرگ‌ومیش و تیغ سایه',
  category: 'آخرالزمانی و تاریک',
  landmark: {
    name: 'قلعه ابسیدین کسوف',
    subtitle: 'مناره شب ابدی و تاج بنفش ظلمت',
    description: 'دژ صیقل‌یافته از سنگ آتشفشانی سیاه با پنجره‌های باریک بنفش و حلقه کسوف بر فراز قله.',
    shape: 'monolith',
    height: 9.8,
    baseRadius: 3.0,
    primaryColor: '#1E293B',
    secondaryColor: '#9333EA',
    auraColor: '#A855F7',
    glowIntensity: 1.45,
    icon: '🌑',
  },
  nativeCities: [
    {
      id: 'shadow_alchemy',
      name: 'سراپرده کیمیاگران شب',
      raceName: 'سایه‌نشینان',
      unlockLevel: 2,
      specialty: 'تقطیر جوهر ظلمت و تجارت',
      description: 'جاسوسان و تاجران زیرزمینی که از سایه‌ها انرژی و ثروت بی‌سروصدا استخراج می‌کنند.',
      icon: '🕯️',
      accentColor: '#64748B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 180, wisdom: 70 },
      militaryPower: 150,
    },
    {
      id: 'shadow_assassins',
      name: 'آکادمی تیغ‌های خاموش',
      raceName: 'سایه‌روها',
      unlockLevel: 3,
      specialty: 'حملات غافلگیرکننده و سرعت',
      description: 'جنگجویان نقاب‌داری که پیش از آنکه دشمن سایه‌اش را ببیند نبرد را تمام می‌کنند.',
      icon: '🗡️',
      accentColor: '#BE185D',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 285, wisdom: 125 },
      militaryPower: 285,
    },
    {
      id: 'shadow_dread_knights',
      name: 'دژ شوالیه‌های ابسیدین',
      raceName: 'زره‌پوشان شب',
      unlockLevel: 5,
      specialty: 'سپرهای سنگ سیاه و ترس',
      description: 'سربازان باوفای گرگ‌ومیش با زره‌های سنگین ابسیدین و نیزه‌های ظلمت.',
      icon: '🛡️',
      accentColor: '#7E22CE',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 465, wisdom: 215 },
      militaryPower: 490,
    },
    {
      id: 'shadow_council',
      name: 'محفل اسرار کسوف',
      raceName: 'اربابان سایه',
      unlockLevel: 7,
      specialty: 'حکمت شب و جادوی پنهان',
      description: 'شورای سایه‌ها که بر تمامی مسیرهای پنهان، پیمان‌های سری و نیروهای ظلمت فرمان می‌رانند.',
      icon: '🌘',
      accentColor: '#4F46E5',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 400 },
      militaryPower: 790,
    },
  ],
};

const PERSIAN_MYTHIC_ECOSYSTEM: Omit<PlanetEcosystem, 'seedId'> = {
  themeTitle: 'ایران‌ویج و فره ایزدی',
  category: 'اساطیری',
  landmark: {
    name: 'تختگاه بلند سیمرغ و دماوند',
    subtitle: 'کوه مقدس البرز و آتشکده جاوید',
    description: 'کوهی باشکوه با آتشدان طلایی بر فراز قله و پرهای درخشان سیمرغ در افق آسمان.',
    shape: 'mountain',
    height: 9.8,
    baseRadius: 3.5,
    primaryColor: '#B45309',
    secondaryColor: '#14B8A6',
    auraColor: '#F59E0B',
    glowIntensity: 1.5,
    icon: '🦅',
  },
  nativeCities: [
    {
      id: 'iran_mowbeds',
      name: 'آتشکده آذرگشسب',
      raceName: 'موبدان آتش',
      unlockLevel: 2,
      specialty: 'تولید فره و انرژی پاک',
      description: 'نگهبانان شعله مقدس که برکت، روشنایی و انرژی پایدار را به سرزمین می‌بخشند.',
      icon: '🔥',
      accentColor: '#F59E0B',
      position: CITY_QUADRANT_COORDS[0],
      treatyCost: { gold: 175, wisdom: 70 },
      militaryPower: 150,
    },
    {
      id: 'iran_savaran',
      name: 'دشت اسواران زرهی',
      raceName: 'پهلوانان سواره',
      unlockLevel: 3,
      specialty: 'سواره‌نظام سنگین و کمانداران',
      description: 'سوارکاران تیرانداز با اسب‌های بادپا و زره‌های پولادین که نگهبانان دژهای مرزی‌اند.',
      icon: '🐎',
      accentColor: '#14B8A6',
      position: CITY_QUADRANT_COORDS[1],
      treatyCost: { gold: 285, wisdom: 120 },
      militaryPower: 285,
    },
    {
      id: 'iran_immortals',
      name: 'ارگ گارد جاویدان',
      raceName: 'سپاه جاویدان',
      unlockLevel: 5,
      specialty: 'دیوار نفوذناپذیر و انضباط',
      description: 'ده‌هزار سرباز برگزیده با نیزه‌های ته‌طلا که صفوفشان هرگز در نبرد نمی‌شکند.',
      icon: '🦁',
      accentColor: '#EF4444',
      position: CITY_QUADRANT_COORDS[2],
      treatyCost: { gold: 465, wisdom: 215 },
      militaryPower: 500,
    },
    {
      id: 'iran_simurgh',
      name: 'آشیانه حکمت سیمرغ',
      raceName: 'فرزانگان خرد',
      unlockLevel: 7,
      specialty: 'درمانگری، حکمت و تقدیر',
      description: 'خلوتگاه پرنده دانای افسانه‌ای که رازهای کهن شفا، دادگری و پیروزی را می‌داند.',
      icon: '✨',
      accentColor: '#FACC15',
      position: CITY_QUADRANT_COORDS[3],
      treatyCost: { gold: 760, wisdom: 400 },
      militaryPower: 785,
    },
  ],
};

/**
 * نگاشت دقیق بذرهای اصلی (Legacy + بذرهای شاخص کاتالوگ ۱۰۰ بذر)
 */
const HANDCRAFTED_ECOSYSTEMS: Record<string, Omit<PlanetEcosystem, 'seedId'>> = {
  // بذرهای اصلی
  mythic: OLYMPUS_ECOSYSTEM,
  science: SCIENCE_CITADEL_ECOSYSTEM,
  magic: MAGIC_DRAGON_ECOSYSTEM,
  norse: NORSE_ECOSYSTEM,
  egyptian: EGYPTIAN_ECOSYSTEM,
  cyberpunk: CYBERPUNK_ECOSYSTEM,
  steampunk: STEAMPUNK_ECOSYSTEM,
  atlantis: ATLANTIS_ECOSYSTEM,
  cthulhu: CTHULHU_ECOSYSTEM,
  mystic: MYSTIC_ECOSYSTEM,
  apocalyptic: APOCALYPTIC_ECOSYSTEM,
  dreams: DREAMS_ECOSYSTEM,
  celestial: CELESTIAL_ECOSYSTEM,
  shadow: SHADOW_ECOSYSTEM,

  // بذرهای شاخص از کاتالوگ ۱۰۰ بذر
  seed_13: MAGIC_DRAGON_ECOSYSTEM, // امپراتوری اژدهایان
  seed_21: NORSE_ECOSYSTEM, // آزگارد
  seed_22: OLYMPUS_ECOSYSTEM, // کوه المپ
  seed_23: PERSIAN_MYTHIC_ECOSYSTEM, // تختگاه اهورایی
  seed_24: EGYPTIAN_ECOSYSTEM, // اهرام خورشیدی رع
  seed_27: ATLANTIS_ECOSYSTEM, // آتلانتیس کهن
  seed_32: CTHULHU_ECOSYSTEM, // ژرفای کثولفو
  seed_61: CYBERPUNK_ECOSYSTEM, // کلان‌شهر سایبرپانک
  seed_62: STEAMPUNK_ECOSYSTEM, // امپراتوری بخار و برنج
  seed_71: NORSE_ECOSYSTEM, // درخت کیهانی ایگدراسیل
  seed_81: PERSIAN_MYTHIC_ECOSYSTEM, // امپراتوری پارس کهن
  seed_93: SHADOW_ECOSYSTEM, // قلمرو سایه‌های ابسیدین
};

interface CategoryTemplateSpec {
  shape: LandmarkShapeType;
  landmarkPrefix: string;
  landmarkSubtitle: string;
  landmarkHeight: number;
  cities: ReadonlyArray<{
    nameTemplate: string;
    raceTemplate: string;
    unlockLevel: number;
    specialty: string;
    description: string;
    icon: string;
    goldCost: number;
    wisdomCost: number;
    militaryPower: number;
  }>;
}

const CATEGORY_TEMPLATES: Record<string, CategoryTemplateSpec> = {
  'علمی-تخیلی': {
    shape: 'citadel',
    landmarkPrefix: 'برج مداری',
    landmarkSubtitle: 'ایستگاه هسته کوانتومی و لنگر فضایی',
    landmarkHeight: 10.4,
    cities: [
      {
        nameTemplate: 'مجتمع رآکتور {energy}',
        raceTemplate: 'مهندسان {seed}',
        unlockLevel: 2,
        specialty: 'تولید انرژی پاک و استخراج',
        description: 'واحد صنعتی پیشرفته برای مهار {energy} و پشتیبانی از شبکه سیاره.',
        icon: '⚡',
        goldCost: 170,
        wisdomCost: 75,
        militaryPower: 145,
      },
      {
        nameTemplate: 'پایگاه ناوگان {power}',
        raceTemplate: 'پیشگامان مداری',
        unlockLevel: 3,
        specialty: 'پهپادهای تهاجمی و رصد فضایی',
        description: 'آشیانه اسکادران‌های سریع برای حفاظت از حریم هوایی {seed}.',
        icon: '🚀',
        goldCost: 275,
        wisdomCost: 130,
        militaryPower: 275,
      },
      {
        nameTemplate: 'آرکولوژی {population}',
        raceTemplate: 'ترابشرهای دژ',
        unlockLevel: 5,
        specialty: 'سپر مغناطیسی و دفاع خودکار',
        description: 'دژ خودکفای مجهز به دیواره‌های تیتانیومی و سیستم‌های دفاعی هوشمند.',
        icon: '🛡️',
        goldCost: 450,
        wisdomCost: 225,
        militaryPower: 470,
      },
      {
        nameTemplate: 'آکادمی {wisdom}',
        raceTemplate: 'معماران تکینگی',
        unlockLevel: 7,
        specialty: 'فناوری برتر و دانش کوانتومی',
        description: 'مرکز تحقیقات ابرسازه که تمامی پیشرفت‌های علمی {seed} از آن می‌جوشد.',
        icon: '🌌',
        goldCost: 740,
        wisdomCost: 410,
        militaryPower: 780,
      },
    ],
  },
  'فانتزی': {
    shape: 'volcano',
    landmarkPrefix: 'تالار اعظم',
    landmarkSubtitle: 'کانون مانا و میراث کهن جادو',
    landmarkHeight: 9.4,
    cities: [
      {
        nameTemplate: 'کوره کیمیاگران {energy}',
        raceTemplate: 'کیمیاگران بومی',
        unlockLevel: 2,
        specialty: 'استخراج مانا و کیمیاگری',
        description: 'محفل صنعتگران جادویی که از رگه‌های {energy} ثروت و نیرو می‌سازند.',
        icon: '⚗️',
        goldCost: 175,
        wisdomCost: 70,
        militaryPower: 145,
      },
      {
        nameTemplate: 'بیشه نگهبانان {population}',
        raceTemplate: 'تیراندازان جادویی',
        unlockLevel: 3,
        specialty: 'کمانداران سریع و افسون جنگل',
        description: 'کمانداران تیزچشم سرزمین {seed} که از گذرگاه‌ها پاسداری می‌کنند.',
        icon: '🏹',
        goldCost: 280,
        wisdomCost: 120,
        militaryPower: 265,
      },
      {
        nameTemplate: 'دژ گولم‌های {power}',
        raceTemplate: 'شوالیه‌های رون',
        unlockLevel: 5,
        specialty: 'قدرت دفاعی مطلق',
        description: 'قلعه‌ای سنگی تحت حفاظت نگهبانان طلسم‌شده و دیوارهای شکست‌ناپذیر.',
        icon: '🏰',
        goldCost: 455,
        wisdomCost: 220,
        militaryPower: 485,
      },
      {
        nameTemplate: 'برج {wisdom}',
        raceTemplate: 'جادوگران اعظم',
        unlockLevel: 7,
        specialty: 'حکمت آرکین و جادوی برتر',
        description: 'شورای عالی جادو که طومارهای باستانی {seed} را در اختیار دارد.',
        icon: '🔮',
        goldCost: 760,
        wisdomCost: 400,
        militaryPower: 790,
      },
    ],
  },
  'اساطیری': {
    shape: 'mountain',
    landmarkPrefix: 'تختگاه مقدس',
    landmarkSubtitle: 'قله خدایان و پهلوانان اسطوره',
    landmarkHeight: 9.8,
    cities: [
      {
        nameTemplate: 'معبد آفرینش {energy}',
        raceTemplate: 'آهنگران کهن',
        unlockLevel: 2,
        specialty: 'معدن مقدس و تولید انرژی',
        description: 'کوره‌های افسانه‌ای که فلزات آسمانی و {energy} را در قلب صخره‌ها می‌تراشند.',
        icon: '⚒️',
        goldCost: 180,
        wisdomCost: 65,
        militaryPower: 155,
      },
      {
        nameTemplate: 'دشت رزم‌جویان {population}',
        raceTemplate: 'پهلوانان بومی',
        unlockLevel: 3,
        specialty: 'سواره‌نظام تیزتک',
        description: 'جنگجویان نام‌آور سرزمین {seed} با نیزه‌ها و کمان‌های زرین.',
        icon: '⚔️',
        goldCost: 285,
        wisdomCost: 115,
        militaryPower: 280,
      },
      {
        nameTemplate: 'دژ {power}',
        raceTemplate: 'نگهبانان تایتان',
        unlockLevel: 5,
        specialty: 'دیوار سنگی و دفاع استوار',
        description: 'ستون‌های سنگی غول‌پیکر که در برابر خشم طوفان‌ها ایستادگی می‌کنند.',
        icon: '🗿',
        goldCost: 465,
        wisdomCost: 210,
        militaryPower: 495,
      },
      {
        nameTemplate: 'تالار {wisdom}',
        raceTemplate: 'برگزیدگان اسطوره',
        unlockLevel: 7,
        specialty: 'حکمت ازلی و شکوه ایزدی',
        description: 'بزرگ‌ترین نیایشگاه {seed}؛ سرچشمه تقدیر، حکمت و پیروزی.',
        icon: '🏛️',
        goldCost: 760,
        wisdomCost: 390,
        militaryPower: 800,
      },
    ],
  },
  'ترسناک و گوتیک': {
    shape: 'abyss',
    landmarkPrefix: 'مناره تاریک',
    landmarkSubtitle: 'کلیسای سنگی مه و اسرار شب',
    landmarkHeight: 9.6,
    cities: [
      {
        nameTemplate: 'قربانگاه {energy}',
        raceTemplate: 'کاهنان شب',
        unlockLevel: 2,
        specialty: 'استخراج اکسیر و انرژی تاریک',
        description: 'محفل مرموز در دل مه که از {energy} نیرو می‌گیرد.',
        icon: '🕯️',
        goldCost: 180,
        wisdomCost: 75,
        militaryPower: 155,
      },
      {
        nameTemplate: 'بیشه شکارچیان {population}',
        raceTemplate: 'شب‌روان گوتیک',
        unlockLevel: 3,
        specialty: 'کمین شبانه و نبرد چریکی',
        description: 'گروه‌های چابک شکارچی که در تاریکی شب بر دشمنان می‌تازند.',
        icon: '🦇',
        goldCost: 290,
        wisdomCost: 125,
        militaryPower: 280,
      },
      {
        nameTemplate: 'دژ استخوان و {power}',
        raceTemplate: 'نگهبانان نامردگان',
        unlockLevel: 5,
        specialty: 'پایداری وحشت‌آفرین و دفاع',
        description: 'باروهای بلند ابسیدین تحت پاسداری شوالیه‌های خستگی‌ناپذیر شب.',
        icon: '💀',
        goldCost: 470,
        wisdomCost: 220,
        militaryPower: 495,
      },
      {
        nameTemplate: 'تالار ممنوعه {wisdom}',
        raceTemplate: 'اربابان رازهای کهن',
        unlockLevel: 7,
        specialty: 'دانش ممنوعه و طلسم‌های ژرف',
        description: 'بایگانی طومارهای ناشناخته {seed} در عمیق‌ترین تالارهای سنگی.',
        icon: '🎭',
        goldCost: 775,
        wisdomCost: 410,
        militaryPower: 805,
      },
    ],
  },
  'سایبرنتیک و صنعتی': {
    shape: 'spire',
    landmarkPrefix: 'ابرکارخانه',
    landmarkSubtitle: 'برج دودکش‌ها و مدارهای فشارقوی',
    landmarkHeight: 10.2,
    cities: [
      {
        nameTemplate: 'پالایشگاه {energy}',
        raceTemplate: 'اپراتورهای نیروگاه',
        unlockLevel: 2,
        specialty: 'تولید انرژی و ذوب فلز',
        description: 'توربین‌های بی‌وقفه برای تأمین نیازهای کلان‌شهرهای {seed}.',
        icon: '⚙️',
        goldCost: 175,
        wisdomCost: 70,
        militaryPower: 150,
      },
      {
        nameTemplate: 'ایستگاه {population}',
        raceTemplate: 'ناوگان هوایی',
        unlockLevel: 3,
        specialty: 'حمل‌ونقل سریع و گشت‌زنی',
        description: 'تیم‌های پروازی و واکنش سریع مجهز به تجهیزات دقیق مکانیکی.',
        icon: '🚂',
        goldCost: 280,
        wisdomCost: 125,
        militaryPower: 270,
      },
      {
        nameTemplate: 'کارگاه تایتان‌های {power}',
        raceTemplate: 'اتوماتون‌های زرهی',
        unlockLevel: 5,
        specialty: 'زره سنگین صنعتی',
        description: 'خط تولید واحدهای غول‌پیکر فولادی برای محافظت از قلب قلمرو.',
        icon: '🤖',
        goldCost: 460,
        wisdomCost: 210,
        militaryPower: 490,
      },
      {
        nameTemplate: 'مرکز داده {wisdom}',
        raceTemplate: 'مهندسان ارشد',
        unlockLevel: 7,
        specialty: 'الگوریتم فرماندهی و فناوری برتر',
        description: 'مغز متفکر صنعتی که تمام زنجیره‌های تولید و دفاع {seed} را بهینه می‌سازد.',
        icon: '🖥️',
        goldCost: 750,
        wisdomCost: 400,
        militaryPower: 785,
      },
    ],
  },
  'طبیعت و کیهانی': {
    shape: 'tree',
    landmarkPrefix: 'پناهگاه کیهانی',
    landmarkSubtitle: 'نبض حیات سیاره و شکوه افلاک',
    landmarkHeight: 9.6,
    cities: [
      {
        nameTemplate: 'باغ‌های {energy}',
        raceTemplate: 'باغبانان حیات',
        unlockLevel: 2,
        specialty: 'تولید انرژی طبیعی و رشد',
        description: 'دره‌های پرطراوت و چشمه‌های پرانرژی در سرزمین {seed}.',
        icon: '🌿',
        goldCost: 165,
        wisdomCost: 70,
        militaryPower: 140,
      },
      {
        nameTemplate: 'خلیج نگهبانان {population}',
        raceTemplate: 'دیده‌بانان باد و موج',
        unlockLevel: 3,
        specialty: 'چابکی و دیده‌بانی محیط',
        description: 'قبایل هماهنگ با جریان‌های طبیعی که هر حرکتی را در افق حس می‌کنند.',
        icon: '🦅',
        goldCost: 270,
        wisdomCost: 120,
        militaryPower: 260,
      },
      {
        nameTemplate: 'دژ بلورین {power}',
        raceTemplate: 'نگهبانان سنگ و ریشه',
        unlockLevel: 5,
        specialty: 'سپر زیست‌محیطی و پایداری',
        description: 'پناهگاه‌های طبیعی مستحکم با ریشه‌های درهم‌تنیده و صخره‌های زنده.',
        icon: '⛰️',
        goldCost: 445,
        wisdomCost: 215,
        militaryPower: 470,
      },
      {
        nameTemplate: 'محفل {wisdom}',
        raceTemplate: 'حکیمان افلاک',
        unlockLevel: 7,
        specialty: 'دانش کیهانی و توازن هستی',
        description: 'رصدگاه ستارگان و حافظان قانون هماهنگ {seed}.',
        icon: '🌌',
        goldCost: 735,
        wisdomCost: 400,
        militaryPower: 765,
      },
    ],
  },
  'عاشقانه و رویایی': {
    shape: 'cathedral',
    landmarkPrefix: 'کاخ رویایی',
    landmarkSubtitle: 'بنای بلورین نور، مهر و خیال',
    landmarkHeight: 9.4,
    cities: [
      {
        nameTemplate: 'باغ عطر {energy}',
        raceTemplate: 'پریان نور',
        unlockLevel: 2,
        specialty: 'الهام و تولید انرژی لطیف',
        description: 'بهشت گل‌ها و فانوس‌های نورانی در قلمرو {seed}.',
        icon: '🌹',
        goldCost: 165,
        wisdomCost: 75,
        militaryPower: 135,
      },
      {
        nameTemplate: 'تالار نغمه‌های {population}',
        raceTemplate: 'سرایندگان سپیده',
        unlockLevel: 3,
        specialty: 'همدلی و دفاع هارمونیک',
        description: 'هنرمندان و نگهبانانی که با موسیقی آرامش، روحیه لشکریان را زنده نگه می‌دارند.',
        icon: '🎶',
        goldCost: 265,
        wisdomCost: 125,
        militaryPower: 255,
      },
      {
        nameTemplate: 'دژ بلورین {power}',
        raceTemplate: 'شوالیه‌های وفا',
        unlockLevel: 5,
        specialty: 'سپرهای مهتابی و حفاظت',
        description: 'پاسداران وفادار کاخ‌های نقره‌ای با زره‌های صیقلی.',
        icon: '🛡️',
        goldCost: 440,
        wisdomCost: 220,
        militaryPower: 460,
      },
      {
        nameTemplate: 'حریم {wisdom}',
        raceTemplate: 'بیداران سحر',
        unlockLevel: 7,
        specialty: 'دانش دل و الهام کیهانی',
        description: 'بایگانی خاطره‌ها و شعرهای جاودانه {seed}.',
        icon: '✨',
        goldCost: 725,
        wisdomCost: 405,
        militaryPower: 750,
      },
    ],
  },
  'انتزاعی و فلسفی': {
    shape: 'crystal',
    landmarkPrefix: 'منشور متقارن',
    landmarkSubtitle: 'تجسم هندسه، منطق و آگاهی محض',
    landmarkHeight: 9.5,
    cities: [
      {
        nameTemplate: 'کارگاه تقارن {energy}',
        raceTemplate: 'معماران فرم',
        unlockLevel: 2,
        specialty: 'پژواک انرژی و مهندسی هندسی',
        description: 'تولیدکنندگان منشورهای درخشان بر پایه نسبت طلایی در {seed}.',
        icon: '📐',
        goldCost: 170,
        wisdomCost: 80,
        militaryPower: 140,
      },
      {
        nameTemplate: 'رواق اندیشمندان {population}',
        raceTemplate: 'فیلسوفان رواقی',
        unlockLevel: 3,
        specialty: 'تاکتیک دقیق و پیش‌بینی',
        description: 'استراتژیست‌هایی که هر نبرد را پیش از آغاز در ذهن حل می‌کنند.',
        icon: '🧠',
        goldCost: 270,
        wisdomCost: 140,
        militaryPower: 260,
      },
      {
        nameTemplate: 'هزارتوی {power}',
        raceTemplate: 'نگهبانان پارادوکس',
        unlockLevel: 5,
        specialty: 'انحراف حملات و دفاع آینه‌ای',
        description: 'حصارهای معماگونه که نیروهای دشمن را در تقارن‌های بی‌پایان سردرگم می‌سازند.',
        icon: '♾️',
        goldCost: 445,
        wisdomCost: 235,
        militaryPower: 470,
      },
      {
        nameTemplate: 'کتابخانه {wisdom}',
        raceTemplate: 'جویندگان یقین',
        unlockLevel: 7,
        specialty: 'حکمت محض و نظریه همه‌چیز',
        description: 'تالار آینه‌های حقیقت در اوج فلسفه {seed}.',
        icon: '💎',
        goldCost: 730,
        wisdomCost: 430,
        militaryPower: 760,
      },
    ],
  },
  'باستانی و تاریخی': {
    shape: 'pyramid',
    landmarkPrefix: 'تختگاه و زیگورات',
    landmarkSubtitle: 'میراث شاهنشاهی و معماری جاودانه',
    landmarkHeight: 9.2,
    cities: [
      {
        nameTemplate: 'کاروان‌سرای {energy}',
        raceTemplate: 'بازرگانان زرین',
        unlockLevel: 2,
        specialty: 'تجارت طلا و خزانه امپراتوری',
        description: 'چهارراه کاروان‌ها و بازارهای پررونق برای تغذیه اقتصاد {seed}.',
        icon: '🐪',
        goldCost: 165,
        wisdomCost: 65,
        militaryPower: 145,
      },
      {
        nameTemplate: 'پادگان سواران {population}',
        raceTemplate: 'سوارکاران دشت',
        unlockLevel: 3,
        specialty: 'سواره‌نظام سریع و دیده‌بانی',
        description: 'چاپاران و جنگجویان بادپای راه‌های باستانی.',
        icon: '🐎',
        goldCost: 275,
        wisdomCost: 115,
        militaryPower: 275,
      },
      {
        nameTemplate: 'ارگ سنگی {power}',
        raceTemplate: 'گارد سلطنتی',
        unlockLevel: 5,
        specialty: 'انضباط نظامی و دژ دفاعی',
        description: 'سپاهان نیزه‌دار و باروهای سنگی سرزمین کهن {seed}.',
        icon: '🛡️',
        goldCost: 455,
        wisdomCost: 210,
        militaryPower: 485,
      },
      {
        nameTemplate: 'کتابخانه سلطنتی {wisdom}',
        raceTemplate: 'دبیران و حکیمان',
        unlockLevel: 7,
        specialty: 'قانون، نجوم و حکمت کشورداری',
        description: 'خزانه طومارها و اسطرلاب‌های باستانی که شکوه {seed} را جاودانه می‌سازد.',
        icon: '🏛️',
        goldCost: 740,
        wisdomCost: 390,
        militaryPower: 775,
      },
    ],
  },
  'آخرالزمانی و تاریک': {
    shape: 'monolith',
    landmarkPrefix: 'دژ پولادین',
    landmarkSubtitle: 'واپسین سنگر بقا و اراده شکست‌ناپذیر',
    landmarkHeight: 9.1,
    cities: [
      {
        nameTemplate: 'معدن و کوره {energy}',
        raceTemplate: 'بازیافت‌گران برهوت',
        unlockLevel: 2,
        specialty: 'استخراج سوخت و فلزات کمیاب',
        description: 'سخت‌کوشانی که از زیر خاکستر {seed} حیات و انرژی بیرون می‌کشند.',
        icon: '🔥',
        goldCost: 170,
        wisdomCost: 60,
        militaryPower: 155,
      },
      {
        nameTemplate: 'کاروان زرهی {population}',
        raceTemplate: 'دیده‌بانان افق تاریک',
        unlockLevel: 3,
        specialty: 'گشت‌های زرهی و تدارکات',
        description: 'سوارکاران دلیر که راه‌های سخت را میان طوفان‌ها باز نگه می‌دارند.',
        icon: '🛞',
        goldCost: 280,
        wisdomCost: 110,
        militaryPower: 285,
      },
      {
        nameTemplate: 'سنگر بتنی {power}',
        raceTemplate: 'مدافعان زرهپوش',
        unlockLevel: 5,
        specialty: 'استحکامات سنگین و مقاومت',
        description: 'پناهگاه نفوذناپذیر با درهای فولادی و برجک‌های نگهبانی.',
        icon: '🏚️',
        goldCost: 460,
        wisdomCost: 200,
        militaryPower: 495,
      },
      {
        nameTemplate: 'آرشیو بقا و {wisdom}',
        raceTemplate: 'نگهبانان شعله واپسین',
        unlockLevel: 7,
        specialty: 'دانش احیا و فرماندهی کل',
        description: 'آخرین دژ دانشمندان و رهبران برای بازسازی دنیای {seed}.',
        icon: '🕯️',
        goldCost: 745,
        wisdomCost: 370,
        militaryPower: 775,
      },
    ],
  },
};

function interpolateSeedTokens(
  template: string,
  tokens: { seed: string; energy: string; population: string; power: string; wisdom: string }
): string {
  return template
    .replace(/\{seed\}/g, tokens.seed)
    .replace(/\{energy\}/g, tokens.energy)
    .replace(/\{population\}/g, tokens.population)
    .replace(/\{power\}/g, tokens.power)
    .replace(/\{wisdom\}/g, tokens.wisdom);
}

function buildCategoryEcosystem(seedId: string): PlanetEcosystem {
  const skin = getSeedSkin(seedId);
  const category = skin.category ?? 'فانتزی';
  const skinIcon = skin.icon ?? '🪐';
  const archetypeId: LegacySeedId = toArchetypeSeedId(seedId);
  const template: CategoryTemplateSpec =
    CATEGORY_TEMPLATES[category] ??
    CATEGORY_TEMPLATES['فانتزی'];

  const tokens = {
    seed: skin.title,
    energy: skin.variables.energy.name,
    population: skin.variables.population.name,
    power: skin.variables.power.name,
    wisdom: skin.variables.wisdom.name,
  };

  const cityColors = [
    skin.variables.energy.color,
    skin.variables.population.color,
    skin.variables.power.color,
    skin.variables.wisdom.color,
  ];

  const nativeCities: NativeCitySpec[] = template.cities.map((city, idx) => ({
    id: `${seedId}_city_${idx + 1}`,
    name: interpolateSeedTokens(city.nameTemplate, tokens),
    raceName: interpolateSeedTokens(city.raceTemplate, tokens),
    unlockLevel: city.unlockLevel,
    specialty: city.specialty,
    description: interpolateSeedTokens(city.description, tokens),
    icon: city.icon,
    accentColor: cityColors[idx] ?? skin.primaryColor,
    position: CITY_QUADRANT_COORDS[idx] ?? { x: 10, z: 10 },
    treatyCost: {
      gold: city.goldCost,
      wisdom: city.wisdomCost,
    },
    militaryPower: city.militaryPower,
  }));

  const fallbackArchetype = HANDCRAFTED_ECOSYSTEMS[archetypeId];
  const baseRadius = fallbackArchetype?.landmark.baseRadius ?? 3.2;

  return {
    seedId,
    themeTitle: skin.title,
    category,
    landmark: {
      name: `${template.landmarkPrefix} ${skin.title}`,
      subtitle: template.landmarkSubtitle,
      description: skin.description,
      shape: template.shape,
      height: template.landmarkHeight,
      baseRadius,
      primaryColor: skin.primaryColor,
      secondaryColor: skin.accentColor,
      auraColor: skin.accentColor,
      glowIntensity: 1.4,
      icon: skinIcon,
    },
    nativeCities,
  };
}

/**
 * اکوسیستم داستانی اختصاصی هر سیاره را بر اساس شناسه بذر برمی‌گرداند:
 * - ۱ بنای عظیم و نمادین مرکزی (Landmark)
 * - دقیقاً ۴ شهر/قبیله بومی مرتبط با همان بذر (نه ۱۰۰ نژاد تصادفی)
 */
export function getPlanetEcosystem(seedId: SeedId | string): PlanetEcosystem {
  const normalizedId = seedId && seedId !== 'random' ? seedId : 'mythic';
  const handcrafted = HANDCRAFTED_ECOSYSTEMS[normalizedId];

  if (handcrafted) {
    return {
      seedId: normalizedId,
      themeTitle: handcrafted.themeTitle,
      category: handcrafted.category,
      landmark: { ...handcrafted.landmark },
      nativeCities: handcrafted.nativeCities.map((city) => ({
        ...city,
        position: { ...city.position },
        treatyCost: { ...city.treatyCost },
      })),
    };
  }

  return buildCategoryEcosystem(normalizedId);
}

export interface NativeCityIncome {
  goldPerYear: number;
  populationPerYear: number;
  energyPerYear: number;
  wisdomPerYear: number;
}

/**
 * محاسبه درآمد تولیدی سالانه یک شهر بومی پس از امضای تفاهمنامه یا فتح نظامی
 */
export function getNativeCityIncome(
  city: NativeCitySpec,
  status: 'neutral' | 'allied' | 'conquered' = 'neutral',
): NativeCityIncome {
  const baseGold = Math.round(city.unlockLevel * 12 + city.militaryPower * 0.06);
  const basePopulation = Math.max(2, Math.round(city.unlockLevel * 1.2 + 2));
  const baseEnergy = Math.round(city.unlockLevel * 2 + 4);
  const baseWisdom = Math.round(city.unlockLevel * 2 + 3);

  if (status === 'allied') {
    return {
      goldPerYear: baseGold,
      populationPerYear: Math.round(basePopulation * 1.25),
      energyPerYear: baseEnergy,
      wisdomPerYear: Math.round(baseWisdom * 1.25),
    };
  }

  if (status === 'conquered') {
    return {
      goldPerYear: Math.round(baseGold * 1.15),
      populationPerYear: basePopulation,
      energyPerYear: Math.round(baseEnergy * 1.3),
      wisdomPerYear: baseWisdom,
    };
  }

  return {
    goldPerYear: baseGold,
    populationPerYear: basePopulation,
    energyPerYear: baseEnergy,
    wisdomPerYear: baseWisdom,
  };
}

export interface NativeRaceUnitSpec {
  unitTitle: string;
  goldCost: number;
  energyCost: number;
  powerBonus: number;
}

/**
 * مشخصات و هزینه استخدام سرباز اختصاصی از نژاد جذب‌شده (متحد یا فتح‌شده)
 */
export function getNativeRaceUnitSpec(city: NativeCitySpec): NativeRaceUnitSpec {
  return {
    unitTitle: `سرباز ${city.raceName}`,
    goldCost: 50 + city.unlockLevel * 15,
    energyCost: 90 + city.unlockLevel * 10,
    powerBonus: 20 + city.unlockLevel * 4,
  };
}

export interface NativeHeroRecruitCost {
  goldCost: number;
  wisdomCost: number;
}

/**
 * هزینه استخدام قهرمان اختصاصی از نژاد جذب‌شده در داشبورد قهرمانان یا سربازخانه
 */
export function getNativeHeroRecruitCost(city: NativeCitySpec): NativeHeroRecruitCost {
  return {
    goldCost: 140 + city.unlockLevel * 25,
    wisdomCost: 25 + city.unlockLevel * 10,
  };
}

export type DungeonPortalTheme = 'purple' | 'fiery';

export interface DungeonHeroItemReward {
  id: string;
  name: string;
  icon: string;
  powerBonus: number;
  description: string;
}

export interface DungeonFloorMonster {
  name: string;
  race: string;
  hpMultiplier: number;
  armyCount: number;
}

export type DungeonMonsterModelUrl =
  | '/models/golem_titan.glb'
  | '/models/dragon_beast.glb'
  | '/models/insect_creature.glb';

export interface DungeonSpec {
  id: string;
  name: string;
  subtitle: string;
  locationLabel: string;
  icon: string;
  recommendedLevel: number;
  floors: number;
  portalTheme: DungeonPortalTheme;
  accentColor: string;
  position: NativeCityPosition;
  monsterTypes: string[];
  floorWaves: DungeonFloorMonster[];
  bossName: string;
  bossRace: string;
  bossModelUrl: DungeonMonsterModelUrl;
  guardianModelUrl: DungeonMonsterModelUrl;
  baseEnemyPower: number;
  rewards: {
    gold: number;
    diamonds: number;
    daoEnergy: number;
    wisdom: number;
    heroItem: DungeonHeroItemReward;
  };
}

const BASE_PLANET_DUNGEONS: readonly DungeonSpec[] = [
  {
    id: 'dungeon_forest_crypt',
    name: 'دخمه سایه‌های جنگل',
    subtitle: 'معبد متروک در اعماق بیشه تاریک',
    locationLabel: 'وسط جنگل تاریک',
    icon: '🕸️',
    recommendedLevel: 1,
    floors: 3,
    portalTheme: 'purple',
    accentColor: '#a855f7',
    position: { x: 20, z: 22 },
    monsterTypes: ['حشرات سایه‌ای خزنده', 'نگهبانان دخمه جنگل', 'ملکه حشرات سایه (باس)'],
    floorWaves: [
      { name: 'حشرات سایه‌ای خزنده', race: 'سایه', hpMultiplier: 0.55, armyCount: 7 },
      { name: 'نگهبانان ارواح جنگل', race: 'الف والا', hpMultiplier: 0.75, armyCount: 9 },
      { name: 'ملکه حشرات سایه', race: 'سایه', hpMultiplier: 1.0, armyCount: 11 },
    ],
    bossName: 'ملکه حشرات سایه',
    bossRace: 'سایه',
    bossModelUrl: '/models/insect_creature.glb',
    guardianModelUrl: '/models/insect_creature.glb',
    baseEnemyPower: 38,
    rewards: {
      gold: 280,
      diamonds: 18,
      daoEnergy: 65,
      wisdom: 42,
      heroItem: {
        id: 'relic_shadow_orb',
        name: 'گوی سایه‌های باستانی',
        icon: '🔮',
        powerBonus: 12,
        description: 'قدرت قهرمانان تیم نبرد را +۱۲ واحد برای همیشه افزایش می‌دهد.',
      },
    },
  },
  {
    id: 'dungeon_sleeping_dragon',
    name: 'غار اژدهای خفته',
    subtitle: 'تونل‌های گدازه‌ای در دامنه آتشفشان',
    locationLabel: 'کنار کوه آتشفشان',
    icon: '💀',
    recommendedLevel: 2,
    floors: 3,
    portalTheme: 'fiery',
    accentColor: '#f97316',
    position: { x: 36, z: -18 },
    monsterTypes: ['خزندگان گدازه‌ای', 'نگهبانان آتشین غار', 'اژدهای باستانی خفته (باس)'],
    floorWaves: [
      { name: 'خزندگان گدازه‌ای', race: 'اژدها', hpMultiplier: 0.58, armyCount: 8 },
      { name: 'نگهبانان آتشین غار', race: 'اژدها', hpMultiplier: 0.8, armyCount: 10 },
      { name: 'اژدهای باستانی خفته', race: 'اژدها', hpMultiplier: 1.05, armyCount: 12 },
    ],
    bossName: 'اژدهای باستانی خفته',
    bossRace: 'اژدها',
    bossModelUrl: '/models/dragon_beast.glb',
    guardianModelUrl: '/models/insect_creature.glb',
    baseEnemyPower: 58,
    rewards: {
      gold: 440,
      diamonds: 26,
      daoEnergy: 105,
      wisdom: 68,
      heroItem: {
        id: 'relic_dragon_fang',
        name: 'تیغه دندان اژدها',
        icon: '🗡️',
        powerBonus: 18,
        description: 'شمشیر گدازه‌ای افسانه‌ای که +۱۸ قدرت دائمی به قهرمانان شما می‌بخشد.',
      },
    },
  },
  {
    id: 'dungeon_ancient_titans',
    name: 'زندان تایتان‌های کهن',
    subtitle: 'سیاهچال سنگی در مرز شهرهای بومی',
    locationLabel: 'کنار شهرهای بومی غربی',
    icon: '⛓️',
    recommendedLevel: 3,
    floors: 4,
    portalTheme: 'purple',
    accentColor: '#8b5cf6',
    position: { x: -24, z: 14 },
    monsterTypes: ['گولم‌های نگهبان دروازه', 'سنگ‌تراشان آذرخش', 'نگهبانان تایتان', 'تایتان سنگی زندانی (باس)'],
    floorWaves: [
      { name: 'گولم‌های نگهبان دروازه', race: 'گولم سنگین', hpMultiplier: 0.55, armyCount: 9 },
      { name: 'سنگ‌تراشان آذرخش', race: 'گولم سنگین', hpMultiplier: 0.72, armyCount: 11 },
      { name: 'جنگجویان سنگی باستان', race: 'اورک جنگجو', hpMultiplier: 0.9, armyCount: 13 },
      { name: 'تایتان سنگی زندانی', race: 'گولم سنگین', hpMultiplier: 1.08, armyCount: 14 },
    ],
    bossName: 'تایتان سنگی زندانی',
    bossRace: 'گولم سنگین',
    bossModelUrl: '/models/golem_titan.glb',
    guardianModelUrl: '/models/golem_titan.glb',
    baseEnemyPower: 82,
    rewards: {
      gold: 640,
      diamonds: 36,
      daoEnergy: 155,
      wisdom: 98,
      heroItem: {
        id: 'relic_titan_aegis',
        name: 'سپر پولادین تایتان',
        icon: '🛡️',
        powerBonus: 25,
        description: 'زره و سپر باستانی که +۲۵ قدرت دائمی برای قهرمانان تیم به ارمغان می‌آورد.',
      },
    },
  },
  {
    id: 'dungeon_abyssal_sanctum',
    name: 'محراب شکاف ابدیت',
    subtitle: 'دروازه آتش و کیهان در کنار ویرانه‌های بومی',
    locationLabel: 'کنار شهرهای بومی شمالی',
    icon: '🔥',
    recommendedLevel: 5,
    floors: 5,
    portalTheme: 'fiery',
    accentColor: '#ef4444',
    position: { x: -18, z: -32 },
    monsterTypes: ['گولم‌های خاکستر', 'اژدهازاده‌های شکاف', 'نگهبانان ابدیت', 'فرمانروای شکاف ابدیت (باس)'],
    floorWaves: [
      { name: 'گولم‌های خاکستر', race: 'گولم سنگین', hpMultiplier: 0.54, armyCount: 10 },
      { name: 'حشرات شکاف کیهانی', race: 'سایه', hpMultiplier: 0.68, armyCount: 12 },
      { name: 'نگهبانان ستاره‌ای', race: 'گولم سنگین', hpMultiplier: 0.82, armyCount: 13 },
      { name: 'سرداران آتش‌افروز', race: 'اژدها', hpMultiplier: 0.96, armyCount: 15 },
      { name: 'فرمانروای شکاف ابدیت', race: 'اژدها', hpMultiplier: 1.12, armyCount: 16 },
    ],
    bossName: 'فرمانروای شکاف ابدیت',
    bossRace: 'اژدها',
    bossModelUrl: '/models/dragon_beast.glb',
    guardianModelUrl: '/models/golem_titan.glb',
    baseEnemyPower: 112,
    rewards: {
      gold: 920,
      diamonds: 50,
      daoEnergy: 220,
      wisdom: 145,
      heroItem: {
        id: 'relic_eternity_crown',
        name: 'تاج کیهانی ابدیت',
        icon: '👑',
        powerBonus: 36,
        description: 'گران‌بهاترین یادگار باستانی با +۳۶ قدرت دائمی برای قهرمانان شما.',
      },
    },
  },
] as const;

export function getPlanetDungeons(seedId: SeedId): DungeonSpec[] {
  const skin = getSeedSkin(seedId);
  return BASE_PLANET_DUNGEONS.map((dungeon) => ({
    ...dungeon,
    subtitle: `${dungeon.subtitle} · ${skin.title}`,
    position: { ...dungeon.position },
    monsterTypes: [...dungeon.monsterTypes],
    floorWaves: dungeon.floorWaves.map((w) => ({ ...w })),
    rewards: {
      ...dungeon.rewards,
      heroItem: { ...dungeon.rewards.heroItem },
    },
  }));
}

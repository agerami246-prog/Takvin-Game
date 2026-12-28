export const TOTAL_DAO_LAWS = 3000;
export const MAX_ACTIVE_PLANET_LAWS = 3;
export const MIN_COMPREHEND_INSIGHT_COST = 10;
export const DEFAULT_DAO_PAGE_SIZE = 12;
export const MAX_DAO_PAGE_SIZE = 50;

export type SupremeDaoPillarId =
  | 'time'
  | 'space'
  | 'life'
  | 'death'
  | 'flame'
  | 'lightning'
  | 'gravity'
  | 'sword'
  | 'fate'
  | 'karma'
  | 'soul'
  | 'chaos';

export type DaoTier = 'supreme' | 'great' | 'lesser';

export type DaoGeometryArchetype =
  | 'clockwork_rings'
  | 'spatial_rifts'
  | 'crystal_tree'
  | 'eclipse_monolith'
  | 'solar_crown'
  | 'lightning_arcs'
  | 'floating_megaliths'
  | 'orbiting_blades'
  | 'fate_threads'
  | 'karma_yinyang'
  | 'soul_lotus'
  | 'chaos_singularity';

export type DaoParticleStyle =
  | 'chronos_sand'
  | 'void_shards'
  | 'emerald_spores'
  | 'ash_mist'
  | 'solar_embers'
  | 'voltaic_sparks'
  | 'graviton_orbs'
  | 'sword_qi'
  | 'destiny_motes'
  | 'duality_wisps'
  | 'astral_petals'
  | 'entropy_sparks';

export type AvatarHaloStyle =
  | 'chronos_gears'
  | 'polyhedron_rift'
  | 'living_wings'
  | 'reaper_shroud'
  | 'solar_halo'
  | 'thunder_wreath'
  | 'orbiting_stones'
  | 'blade_fan'
  | 'wheel_of_fate'
  | 'twin_karma_orbs'
  | 'spirit_lotus'
  | 'void_corona';

export interface DaoVisualDna3D {
  primaryGeometry: DaoGeometryArchetype;
  secondaryGeometry: DaoGeometryArchetype;
  particleStyle: DaoParticleStyle;
  avatarHaloStyle: AvatarHaloStyle;
  primaryHex: string;
  secondaryHex: string;
  ringCount: number;
  symmetryOrder: number;
  orbitalTiltDeg: number;
  orbitSpeed: number;
  timeScaleEffect: number;
  pulseFrequency: number;
  emissiveIntensity: number;
  particleCount: number;
  domainRadiusScale: number;
}

export interface DaoLawDefinition {
  id: number;
  tier: DaoTier;
  primaryPillar: SupremeDaoPillarId;
  secondaryPillar: SupremeDaoPillarId;
  nameFa: string;
  nameEn: string;
  manifestationDescFa: string;
  manifestationDescEn: string;
  visualDna: DaoVisualDna3D;
}

export interface DaoComprehensionRecord {
  lawId: number;
  comprehensionPercent: number;
  isAvatarManifested: boolean;
  manifestedYear: number;
}

export interface ThreeThousandDaosState {
  activePlanetLawIds: number[];
  heroAvatarLawId: number | null;
  comprehensionRecords: Record<number, DaoComprehensionRecord>;
  totalLawsDiscovered: number;
  totalAvatarsManifested: number;
  daoInsightPoints: number;
}

export interface ThreeThousandDaosSummary {
  discoveredCount: number;
  totalCatalogCount: number;
  manifestedAvatarsCount: number;
  activePlanetLawsCount: number;
  heroAvatarLawNameFa: string;
  heroAvatarLawNameEn: string;
  realmTitleFa: string;
  realmTitleEn: string;
}

export interface SupremeDaoPillarDefinition {
  id: SupremeDaoPillarId;
  lawId: number;
  nameFa: string;
  nameEn: string;
  supremeLawNameFa: string;
  supremeLawNameEn: string;
  manifestationDescFa: string;
  manifestationDescEn: string;
  primaryHex: string;
  secondaryHex: string;
  primaryGeometry: DaoGeometryArchetype;
  particleStyle: DaoParticleStyle;
  avatarHaloStyle: AvatarHaloStyle;
  baseRingCount: number;
  baseSymmetryOrder: number;
  baseOrbitalTiltDeg: number;
  baseOrbitSpeed: number;
  baseTimeScaleEffect: number;
  basePulseFrequency: number;
  baseEmissiveIntensity: number;
  baseParticleCount: number;
  baseDomainRadiusScale: number;
}

export interface DaoLawsPageQueryOptions {
  page?: number;
  pageSize?: number;
  pillar?: SupremeDaoPillarId | 'all';
  tier?: DaoTier | 'all';
  search?: string;
}

export interface DaoLawsPageResult {
  items: DaoLawDefinition[];
  totalMatched: number;
  page: number;
  totalPages: number;
}

export interface ComprehendDaoLawResult {
  success: boolean;
  updatedState: ThreeThousandDaosState;
  record: DaoComprehensionRecord | null;
  becameAvatar: boolean;
  law: DaoLawDefinition | null;
  reasonFa: string;
  reasonEn: string;
}

export interface TogglePlanetManifestedLawResult {
  success: boolean;
  updatedState: ThreeThousandDaosState;
  active: boolean;
  reasonFa: string;
  reasonEn: string;
}

export interface EquipHeroAvatarLawResult {
  success: boolean;
  updatedState: ThreeThousandDaosState;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceThreeThousandDaosTickResult {
  updatedState: ThreeThousandDaosState;
  insightGained: number;
  summary: ThreeThousandDaosSummary;
}

export const SUPREME_DAO_PILLARS: readonly SupremeDaoPillarDefinition[] = [
  {
    id: 'time',
    lawId: 1,
    nameFa: 'زمان',
    nameEn: 'Time',
    supremeLawNameFa: 'دائوی برتر زمان',
    supremeLawNameEn: 'Supreme Dao of Time',
    manifestationDescFa:
      'چرخ‌دنده‌های کیهانی و حلقه‌های ساعتی گرداگرد سیاره می‌چرخند و سرعت گذر ابرها و مدارها را دگرگون می‌کنند.',
    manifestationDescEn:
      'Celestial clockwork rings revolve around the world, visibly bending orbital cadence and drifting chronos sands.',
    primaryHex: '#38bdf8',
    secondaryHex: '#fde047',
    primaryGeometry: 'clockwork_rings',
    particleStyle: 'chronos_sand',
    avatarHaloStyle: 'chronos_gears',
    baseRingCount: 5,
    baseSymmetryOrder: 12,
    baseOrbitalTiltDeg: 18,
    baseOrbitSpeed: 0.75,
    baseTimeScaleEffect: 0.45,
    basePulseFrequency: 1.2,
    baseEmissiveIntensity: 2.1,
    baseParticleCount: 48,
    baseDomainRadiusScale: 2.1,
  },
  {
    id: 'space',
    lawId: 2,
    nameFa: 'مکان',
    nameEn: 'Space',
    supremeLawNameFa: 'دائوی برتر مکان',
    supremeLawNameEn: 'Supreme Dao of Space',
    manifestationDescFa:
      'شکاف‌های چندوجهی فضایی و دروازه‌های هندسی در مدار سیاره گشوده می‌شوند و نور ستارگان را خم می‌کنند.',
    manifestationDescEn:
      'Polyhedral spatial rifts tear across high orbit, refracting starlight through crystalline void shards.',
    primaryHex: '#6366f1',
    secondaryHex: '#c084fc',
    primaryGeometry: 'spatial_rifts',
    particleStyle: 'void_shards',
    avatarHaloStyle: 'polyhedron_rift',
    baseRingCount: 4,
    baseSymmetryOrder: 8,
    baseOrbitalTiltDeg: -28,
    baseOrbitSpeed: 1.15,
    baseTimeScaleEffect: 1.0,
    basePulseFrequency: 1.6,
    baseEmissiveIntensity: 2.2,
    baseParticleCount: 52,
    baseDomainRadiusScale: 2.2,
  },
  {
    id: 'life',
    lawId: 3,
    nameFa: 'حیات',
    nameEn: 'Life',
    supremeLawNameFa: 'دائوی برتر حیات',
    supremeLawNameEn: 'Supreme Dao of Life',
    manifestationDescFa:
      'درختان بلورینِ شاخه‌دار و هاگ‌های زمردین در آسمان سیاره شکوفا می‌شوند و نبض آفرینش را تپنده نگه می‌دارند.',
    manifestationDescEn:
      'Crystalline canopy trees and luminous emerald spores bloom across the atmosphere with verdant vitality.',
    primaryHex: '#10b981',
    secondaryHex: '#bef264',
    primaryGeometry: 'crystal_tree',
    particleStyle: 'emerald_spores',
    avatarHaloStyle: 'living_wings',
    baseRingCount: 3,
    baseSymmetryOrder: 6,
    baseOrbitalTiltDeg: 12,
    baseOrbitSpeed: 0.65,
    baseTimeScaleEffect: 1.15,
    basePulseFrequency: 1.0,
    baseEmissiveIntensity: 1.9,
    baseParticleCount: 56,
    baseDomainRadiusScale: 2.0,
  },
  {
    id: 'death',
    lawId: 4,
    nameFa: 'مرگ',
    nameEn: 'Death',
    supremeLawNameFa: 'دائوی برتر مرگ',
    supremeLawNameEn: 'Supreme Dao of Death',
    manifestationDescFa:
      'تک‌سنگ‌های کسوف و مه خاکسترین در سکوتی سنگین مدار سیاره را در بر می‌گیرند و چرخه فنا را پاس می‌دارند.',
    manifestationDescEn:
      'Eclipse monoliths and silent ash mists circle the horizon, anchoring the solemn cycle of endings.',
    primaryHex: '#64748b',
    secondaryHex: '#a855f7',
    primaryGeometry: 'eclipse_monolith',
    particleStyle: 'ash_mist',
    avatarHaloStyle: 'reaper_shroud',
    baseRingCount: 3,
    baseSymmetryOrder: 5,
    baseOrbitalTiltDeg: -36,
    baseOrbitSpeed: 0.45,
    baseTimeScaleEffect: 0.8,
    basePulseFrequency: 0.75,
    baseEmissiveIntensity: 1.75,
    baseParticleCount: 44,
    baseDomainRadiusScale: 2.15,
  },
  {
    id: 'flame',
    lawId: 5,
    nameFa: 'آتش',
    nameEn: 'Flame',
    supremeLawNameFa: 'دائوی برتر آتش',
    supremeLawNameEn: 'Supreme Dao of Flame',
    manifestationDescFa:
      'تاج خورشیدی شعله‌ور و اخگرهای فروزان همچون هاله‌ای از آتش ازلی بر فراز اتمسفر زبانه می‌کشند.',
    manifestationDescEn:
      'A blazing solar crown radiates surging embers and coronal flares around the planetary skyline.',
    primaryHex: '#f97316',
    secondaryHex: '#fde047',
    primaryGeometry: 'solar_crown',
    particleStyle: 'solar_embers',
    avatarHaloStyle: 'solar_halo',
    baseRingCount: 4,
    baseSymmetryOrder: 9,
    baseOrbitalTiltDeg: 22,
    baseOrbitSpeed: 1.65,
    baseTimeScaleEffect: 1.25,
    basePulseFrequency: 2.4,
    baseEmissiveIntensity: 2.5,
    baseParticleCount: 60,
    baseDomainRadiusScale: 2.25,
  },
  {
    id: 'lightning',
    lawId: 6,
    nameFa: 'آذرخش',
    nameEn: 'Lightning',
    supremeLawNameFa: 'دائوی برتر آذرخش',
    supremeLawNameEn: 'Supreme Dao of Lightning',
    manifestationDescFa:
      'قوس‌های صاعقه و جرقه‌های ولتاژی با ریتمی تند میان قطب‌های سیاره جهش می‌کنند و طوفان کیهانی می‌آفرینند.',
    manifestationDescEn:
      'High-voltage lightning arcs snap between orbital poles in a crackling storm of voltaic sparks.',
    primaryHex: '#0ea5e9',
    secondaryHex: '#e0f2fe',
    primaryGeometry: 'lightning_arcs',
    particleStyle: 'voltaic_sparks',
    avatarHaloStyle: 'thunder_wreath',
    baseRingCount: 5,
    baseSymmetryOrder: 7,
    baseOrbitalTiltDeg: -16,
    baseOrbitSpeed: 2.6,
    baseTimeScaleEffect: 1.45,
    basePulseFrequency: 3.4,
    baseEmissiveIntensity: 2.55,
    baseParticleCount: 64,
    baseDomainRadiusScale: 2.3,
  },
  {
    id: 'gravity',
    lawId: 7,
    nameFa: 'جاذبه',
    nameEn: 'Gravity',
    supremeLawNameFa: 'دائوی برتر جاذبه',
    supremeLawNameEn: 'Supreme Dao of Gravity',
    manifestationDescFa:
      'خرسنگ‌های معلق و گوی‌های گراویتونی در کمربندی متراکم گرداگرد سیاره شناور می‌شوند و کشش فضا را مهار می‌کنند.',
    manifestationDescEn:
      'Floating megaliths and dense graviton orbs lock into a heavy orbital belt bending local trajectories.',
    primaryHex: '#8b5cf6',
    secondaryHex: '#f59e0b',
    primaryGeometry: 'floating_megaliths',
    particleStyle: 'graviton_orbs',
    avatarHaloStyle: 'orbiting_stones',
    baseRingCount: 4,
    baseSymmetryOrder: 6,
    baseOrbitalTiltDeg: 32,
    baseOrbitSpeed: 0.55,
    baseTimeScaleEffect: 0.72,
    basePulseFrequency: 0.9,
    baseEmissiveIntensity: 1.85,
    baseParticleCount: 40,
    baseDomainRadiusScale: 2.35,
  },
  {
    id: 'sword',
    lawId: 8,
    nameFa: 'شمشیر و نظم',
    nameEn: 'Sword & Order',
    supremeLawNameFa: 'دائوی برتر شمشیر و نظم',
    supremeLawNameEn: 'Supreme Dao of Sword & Order',
    manifestationDescFa:
      'آرایه‌ای از تیغه‌های نورانی در تقارنی بی‌نقص به گرد سیاره می‌چرخند و خطوط چی شمشیر را در فضا ترسیم می‌کنند.',
    manifestationDescEn:
      'An array of luminous orbiting blades sweeps in razor-sharp geometric formation, trailing crisp sword qi.',
    primaryHex: '#e2e8f0',
    secondaryHex: '#38bdf8',
    primaryGeometry: 'orbiting_blades',
    particleStyle: 'sword_qi',
    avatarHaloStyle: 'blade_fan',
    baseRingCount: 5,
    baseSymmetryOrder: 10,
    baseOrbitalTiltDeg: -8,
    baseOrbitSpeed: 2.15,
    baseTimeScaleEffect: 1.1,
    basePulseFrequency: 2.1,
    baseEmissiveIntensity: 2.3,
    baseParticleCount: 50,
    baseDomainRadiusScale: 2.2,
  },
  {
    id: 'fate',
    lawId: 9,
    nameFa: 'سرنوشت',
    nameEn: 'Fate',
    supremeLawNameFa: 'دائوی برتر سرنوشت',
    supremeLawNameEn: 'Supreme Dao of Fate',
    manifestationDescFa:
      'رشته‌های زرین تقدیر و ذرات سرنوشت شبکه‌ای کیهانی بر فراز قاره‌ها می‌بافند و مسیر تاریخ را رقم می‌زنند.',
    manifestationDescEn:
      'Golden fate threads weave an astronomical tapestry above the world, illuminated by drifting destiny motes.',
    primaryHex: '#eab308',
    secondaryHex: '#f472b6',
    primaryGeometry: 'fate_threads',
    particleStyle: 'destiny_motes',
    avatarHaloStyle: 'wheel_of_fate',
    baseRingCount: 6,
    baseSymmetryOrder: 12,
    baseOrbitalTiltDeg: 42,
    baseOrbitSpeed: 0.95,
    baseTimeScaleEffect: 0.92,
    basePulseFrequency: 1.5,
    baseEmissiveIntensity: 2.15,
    baseParticleCount: 54,
    baseDomainRadiusScale: 2.25,
  },
  {
    id: 'karma',
    lawId: 10,
    nameFa: 'کارما',
    nameEn: 'Karma',
    supremeLawNameFa: 'دائوی برتر کارما',
    supremeLawNameEn: 'Supreme Dao of Karma',
    manifestationDescFa:
      'دو مدار متعادل یین و یانگ و شراره‌های دوگانگی در رقصی هماهنگ علت و معلول کیهان را متوازن می‌کنند.',
    manifestationDescEn:
      'Interlocking yin-yang rings and duality wisps balance cosmic cause and consequence in twin orbits.',
    primaryHex: '#f43f5e',
    secondaryHex: '#f8fafc',
    primaryGeometry: 'karma_yinyang',
    particleStyle: 'duality_wisps',
    avatarHaloStyle: 'twin_karma_orbs',
    baseRingCount: 4,
    baseSymmetryOrder: 4,
    baseOrbitalTiltDeg: -45,
    baseOrbitSpeed: 1.25,
    baseTimeScaleEffect: 1.0,
    basePulseFrequency: 1.8,
    baseEmissiveIntensity: 2.05,
    baseParticleCount: 46,
    baseDomainRadiusScale: 2.1,
  },
  {
    id: 'soul',
    lawId: 11,
    nameFa: 'روح',
    nameEn: 'Soul',
    supremeLawNameFa: 'دائوی برتر روح',
    supremeLawNameEn: 'Supreme Dao of Soul',
    manifestationDescFa:
      'نیلوفر اثیری و گلبرگ‌های روحانی در سپهر سیاره می‌شکفند و آگاهی تمدن را به اوج عروج می‌رسانند.',
    manifestationDescEn:
      'An astral soul lotus unfolds in radiant symmetry, releasing luminous spirit petals across the cosmos.',
    primaryHex: '#2dd4bf',
    secondaryHex: '#a78bfa',
    primaryGeometry: 'soul_lotus',
    particleStyle: 'astral_petals',
    avatarHaloStyle: 'spirit_lotus',
    baseRingCount: 5,
    baseSymmetryOrder: 8,
    baseOrbitalTiltDeg: 26,
    baseOrbitSpeed: 0.85,
    baseTimeScaleEffect: 1.05,
    basePulseFrequency: 1.35,
    baseEmissiveIntensity: 2.25,
    baseParticleCount: 58,
    baseDomainRadiusScale: 2.15,
  },
  {
    id: 'chaos',
    lawId: 12,
    nameFa: 'خلأ و آشوب',
    nameEn: 'Chaos & Void',
    supremeLawNameFa: 'دائوی برتر خلأ و آشوب',
    supremeLawNameEn: 'Supreme Dao of Chaos & Void',
    manifestationDescFa:
      'تکینگی آشوب و تاج خلأ در اعماق مدار می‌تپند و شراره‌های آنتروپی را از مرزهای هستی فرامی‌خوانند.',
    manifestationDescEn:
      'A swirling chaos singularity pulses with entropy sparks, warping every boundary of primordial reality.',
    primaryHex: '#c026d3',
    secondaryHex: '#312e81',
    primaryGeometry: 'chaos_singularity',
    particleStyle: 'entropy_sparks',
    avatarHaloStyle: 'void_corona',
    baseRingCount: 6,
    baseSymmetryOrder: 11,
    baseOrbitalTiltDeg: -52,
    baseOrbitSpeed: 2.4,
    baseTimeScaleEffect: 1.75,
    basePulseFrequency: 3.1,
    baseEmissiveIntensity: 2.6,
    baseParticleCount: 64,
    baseDomainRadiusScale: 2.4,
  },
];

interface DaoAspectLexiconEntry {
  fa: string;
  en: string;
  descFa: string;
  descEn: string;
}

// 23 unique bilingual cosmic aspects => 12 primary * 11 secondary * 23 aspects = 3,036 unique tuples (> 2,988)
const DAO_ASPECT_LEXICON: readonly DaoAspectLexiconEntry[] = [
  {
    fa: 'تلاقی',
    en: 'Convergent',
    descFa: 'همگرایی مدارهای دوگانه در سپهر سیاره',
    descEn: 'dual orbital convergence across the planetary sphere',
  },
  {
    fa: 'پژواک',
    en: 'Resonant',
    descFa: 'ارتعاش هماهنگ حلقه‌های نورانی در جو بالا',
    descEn: 'harmonic ring vibrations rippling through upper orbit',
  },
  {
    fa: 'واژگونی',
    en: 'Inverted',
    descFa: 'چرخش معکوس تقارن هندسی بر فراز افق',
    descEn: 'counter-rotating geometric symmetry above the horizon',
  },
  {
    fa: 'بلورین',
    en: 'Crystalline',
    descFa: 'تبلور منشوری انرژی دائو در ساختارهای سه‌بعدی',
    descEn: 'prismatic crystallization of Dao energy in 3D facets',
  },
  {
    fa: 'تاجدار',
    en: 'Crowned',
    descFa: 'هاله‌ای شاهانه از نورهای متقاطع در قطب‌ها',
    descEn: 'a regal polar halo of intersecting radiant arcs',
  },
  {
    fa: 'ابدی',
    en: 'Eternal',
    descFa: 'تپش پایدار و بی‌وقفه در لایه‌های بیرونی مدار',
    descEn: 'unbroken cadence pulsing across outer orbital shells',
  },
  {
    fa: 'شکافنده',
    en: 'Sundering',
    descFa: 'شکافت خطوط میدان و گشایش رگه‌های درخشان',
    descEn: 'field lines parting into luminous geometric seams',
  },
  {
    fa: 'آسمانی',
    en: 'Celestial',
    descFa: 'آرایش ستاره‌ای گره‌ها در مدارهای بلند',
    descEn: 'star-charted nodes aligned across high celestial tracks',
  },
  {
    fa: 'ژرفنا',
    en: 'Abyssal',
    descFa: 'تراکم سنگین و ژرف ذرات در هاله تاریک-روشن',
    descEn: 'deep luminous particle currents circling a dark core',
  },
  {
    fa: 'شفق‌گون',
    en: 'Auroral',
    descFa: 'پرده رنگین شفق کیهانی پیرامون میدان سیاره',
    descEn: 'shimmering cosmic aurora veils wrapped around the globe',
  },
  {
    fa: 'بنیادین',
    en: 'Primordial',
    descFa: 'الگوی کهن آفرینش در چرخش حلقه‌های تو در تو',
    descEn: 'ancient genesis geometry spinning in nested rings',
  },
  {
    fa: 'تیزپرواز',
    en: 'Tempestuous',
    descFa: 'جریان‌های سریع ذرات در شیب‌های تند مداری',
    descEn: 'rapid particle streams coursing along steep orbital tilts',
  },
  {
    fa: 'آیینه‌سان',
    en: 'Mirrored',
    descFa: 'بازتاب متقارن دو هندسه مکمل در دو نیم‌کره',
    descEn: 'mirrored dual-hemisphere reflections of paired forms',
  },
  {
    fa: 'زنجیروار',
    en: 'Boundless',
    descFa: 'پیوند زنجیره‌ای قوس‌های انرژی در سراسر مدار',
    descEn: 'interlinked energy arcs spanning the planetary perimeter',
  },
  {
    fa: 'موج‌خیز',
    en: 'Harmonic',
    descFa: 'امواج ایستای موزون در میدان تابش سیاره',
    descEn: 'standing harmonic waves radiating through the domain',
  },
  {
    fa: 'خورشیدی',
    en: 'Radiant',
    descFa: 'درخشش متمرکز کانون‌های نورانی در تقارن چندضلعی',
    descEn: 'focused radiant beacons arranged in polygonal order',
  },
  {
    fa: 'مهتابی',
    en: 'Lunar',
    descFa: 'نور نقره‌فام و آرام بر فراز اقیانوس‌ها و ابرها',
    descEn: 'serene silvery luminance gliding above clouds and seas',
  },
  {
    fa: 'گردبادی',
    en: 'Vortex',
    descFa: 'چرخش مارپیچی ذرات به سوی محور مرکزی دائو',
    descEn: 'spiraling particle eddies drawn toward a central axis',
  },
  {
    fa: 'قدسی',
    en: 'Sacred',
    descFa: 'مُهرهای هندسی متعادل با تپش آرام و باشکوه',
    descEn: 'balanced geometric seals pulsing with solemn majesty',
  },
  {
    fa: 'فروزان',
    en: 'Incandescent',
    descFa: 'تابش شدید گره‌های حرارتی و جرقه‌های پیوسته',
    descEn: 'incandescent focal nodes trailing steady spark curtains',
  },
  {
    fa: 'پنهان',
    en: 'Veiled',
    descFa: 'لایه‌های نیمه‌شفاف و مرموز در مدارهای میانی',
    descEn: 'translucent veiled strata drifting across mid-orbit',
  },
  {
    fa: 'فراگیر',
    en: 'Sovereign',
    descFa: 'دامنه گسترده فرمانروایی که سراسر سیاره را در بر می‌گیرد',
    descEn: 'expansive sovereign domain enveloping the entire world',
  },
  {
    fa: 'بیکران',
    en: 'Transcendent',
    descFa: 'اوج هماهنگی میان دو ستون برتر در فراسوی فضا و زمان',
    descEn: 'transcendent synthesis uniting two pillars beyond horizon',
  },
];

const PILLAR_BY_ID: Record<SupremeDaoPillarId, SupremeDaoPillarDefinition> =
  SUPREME_DAO_PILLARS.reduce(
    (acc, pillar) => {
      acc[pillar.id] = pillar;
      return acc;
    },
    {} as Record<SupremeDaoPillarId, SupremeDaoPillarDefinition>,
  );

const VALID_PILLAR_IDS = new Set<string>(SUPREME_DAO_PILLARS.map((p) => p.id));

function clampNumber(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Pure deterministic 32-bit unsigned integer hash (no Math.random, no Date.now).
 */
function hashLawSeed(lawId: number, salt: number): number {
  let x = (Math.imul(lawId ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

function unitFloatFromSeed(lawId: number, salt: number): number {
  return hashLawSeed(lawId, salt) / 0xffffffff;
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 128,
    Number.isFinite(g) ? g : 128,
    Number.isFinite(b) ? b : 255,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number): string =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 1) + 1) % 1;
  if (s === 0) {
    const val = l * 255;
    return [val, val, val];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number): number => {
    const tn = ((t % 1) + 1) % 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return [hue2rgb(hue + 1 / 3) * 255, hue2rgb(hue) * 255, hue2rgb(hue - 1 / 3) * 255];
}

function deriveDistinctHex(baseHex: string, blendHex: string, lawId: number, salt: number): string {
  const [r1, g1, b1] = hexToRgb(baseHex);
  const [r2, g2, b2] = hexToRgb(blendHex);
  const blendRatio = 0.14 + unitFloatFromSeed(lawId, salt) * 0.34;
  const mr = r1 + (r2 - r1) * blendRatio;
  const mg = g1 + (g2 - g1) * blendRatio;
  const mb = b1 + (b2 - b1) * blendRatio;

  const [h, s, l] = rgbToHsl(mr, mg, mb);
  const hueShift = (unitFloatFromSeed(lawId, salt + 17) - 0.5) * 0.14;
  const satShift = (unitFloatFromSeed(lawId, salt + 31) - 0.5) * 0.16;
  const lightShift = (unitFloatFromSeed(lawId, salt + 47) - 0.5) * 0.14;

  const [nr, ng, nb] = hslToRgb(
    h + hueShift,
    clampNumber(s + satShift, 0.35, 0.96),
    clampNumber(l + lightShift, 0.36, 0.78),
  );
  return rgbToHex(nr, ng, nb);
}

function normalizeSearchDigits(input: string): string {
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return input.replace(/[۰-۹٠-٩]/g, (char) => {
    const faIdx = persianDigits.indexOf(char);
    if (faIdx >= 0) return String(faIdx);
    const arIdx = arabicDigits.indexOf(char);
    if (arIdx >= 0) return String(arIdx);
    return char;
  });
}

function isValidStrictLawId(lawId: unknown): lawId is number {
  return (
    typeof lawId === 'number' &&
    Number.isFinite(lawId) &&
    Number.isInteger(lawId) &&
    lawId >= 1 &&
    lawId <= TOTAL_DAO_LAWS
  );
}

function sanitizeDaoState(state: ThreeThousandDaosState | null | undefined): ThreeThousandDaosState {
  if (!state || typeof state !== 'object') {
    return createInitialThreeThousandDaosState();
  }

  const cleanRecords: Record<number, DaoComprehensionRecord> = {};
  if (state.comprehensionRecords && typeof state.comprehensionRecords === 'object') {
    for (const [key, rawRecord] of Object.entries(state.comprehensionRecords)) {
      const numericId = Number(key);
      if (!isValidStrictLawId(numericId) || !rawRecord || typeof rawRecord !== 'object') {
        continue;
      }
      const pct = roundTo(clampNumber(rawRecord.comprehensionPercent, 0, 100), 2);
      const manifested = pct >= 100 || Boolean(rawRecord.isAvatarManifested);
      const safePct = manifested ? 100 : pct;
      const safeYear =
        manifested && typeof rawRecord.manifestedYear === 'number' && Number.isFinite(rawRecord.manifestedYear) && rawRecord.manifestedYear >= 0
          ? Math.floor(rawRecord.manifestedYear)
          : 0;
      cleanRecords[numericId] = {
        lawId: numericId,
        comprehensionPercent: safePct,
        isAvatarManifested: manifested,
        manifestedYear: safeYear,
      };
    }
  }

  const seenActive = new Set<number>();
  const cleanActive: number[] = [];
  if (Array.isArray(state.activePlanetLawIds)) {
    for (const rawId of state.activePlanetLawIds) {
      if (
        isValidStrictLawId(rawId) &&
        !seenActive.has(rawId) &&
        cleanActive.length < MAX_ACTIVE_PLANET_LAWS
      ) {
        seenActive.add(rawId);
        cleanActive.push(rawId);
      }
    }
  }

  const rawAvatar = state.heroAvatarLawId;
  const cleanHeroAvatarLawId =
    isValidStrictLawId(rawAvatar) && cleanRecords[rawAvatar]?.isAvatarManifested
      ? rawAvatar
      : null;

  const discoveredCount = Object.keys(cleanRecords).length;
  const manifestedCount = Object.values(cleanRecords).filter((r) => r.isAvatarManifested).length;
  const cleanInsight =
    typeof state.daoInsightPoints === 'number' && Number.isFinite(state.daoInsightPoints)
      ? Math.max(0, Math.floor(state.daoInsightPoints))
      : 0;

  return {
    activePlanetLawIds: cleanActive,
    heroAvatarLawId: cleanHeroAvatarLawId,
    comprehensionRecords: cleanRecords,
    totalLawsDiscovered: discoveredCount,
    totalAvatarsManifested: manifestedCount,
    daoInsightPoints: cleanInsight,
  };
}

/**
 * Resolves any Dao Law ID (1..3000) into its deterministic bilingual definition
 * and complete procedural 3D visual DNA blueprint.
 * Clamps/sanitizes invalid, negative, NaN, Infinity, or out-of-range IDs cleanly into 1..3000.
 */
export function getDaoLawById(lawId: number): DaoLawDefinition {
  const safeId =
    typeof lawId === 'number' && Number.isFinite(lawId)
      ? Math.max(1, Math.min(TOTAL_DAO_LAWS, Math.floor(lawId)))
      : 1;

  if (safeId <= 12) {
    const pillar = SUPREME_DAO_PILLARS[safeId - 1];
    return {
      id: safeId,
      tier: 'supreme',
      primaryPillar: pillar.id,
      secondaryPillar: pillar.id,
      nameFa: pillar.supremeLawNameFa,
      nameEn: pillar.supremeLawNameEn,
      manifestationDescFa: pillar.manifestationDescFa,
      manifestationDescEn: pillar.manifestationDescEn,
      visualDna: {
        primaryGeometry: pillar.primaryGeometry,
        secondaryGeometry: pillar.primaryGeometry,
        particleStyle: pillar.particleStyle,
        avatarHaloStyle: pillar.avatarHaloStyle,
        primaryHex: pillar.primaryHex,
        secondaryHex: pillar.secondaryHex,
        ringCount: pillar.baseRingCount,
        symmetryOrder: pillar.baseSymmetryOrder,
        orbitalTiltDeg: pillar.baseOrbitalTiltDeg,
        orbitSpeed: pillar.baseOrbitSpeed,
        timeScaleEffect: pillar.baseTimeScaleEffect,
        pulseFrequency: pillar.basePulseFrequency,
        emissiveIntensity: pillar.baseEmissiveIntensity,
        particleCount: pillar.baseParticleCount,
        domainRadiusScale: pillar.baseDomainRadiusScale,
      },
    };
  }

  const tier: DaoTier = safeId <= 300 ? 'great' : 'lesser';
  const offset = safeId - 13;
  const primaryIdx = offset % 12;
  const secondaryStep = Math.floor(offset / 12) % 11;
  const secondaryIdx = (primaryIdx + 1 + secondaryStep) % 12;
  const aspectIdx = Math.floor(offset / 132) % DAO_ASPECT_LEXICON.length;

  const primaryDef = SUPREME_DAO_PILLARS[primaryIdx];
  const secondaryDef = SUPREME_DAO_PILLARS[secondaryIdx];
  const aspect = DAO_ASPECT_LEXICON[aspectIdx];

  const isGreat = tier === 'great';
  const nameFa = isGreat
    ? `دائوی بزرگ ${aspect.fa} ${primaryDef.nameFa} و ${secondaryDef.nameFa}`
    : `قانون ${aspect.fa} ${primaryDef.nameFa} در پیوند ${secondaryDef.nameFa}`;
  const nameEn = isGreat
    ? `Great Dao of ${aspect.en} ${primaryDef.nameEn} & ${secondaryDef.nameEn}`
    : `Dao of ${aspect.en} ${primaryDef.nameEn}–${secondaryDef.nameEn}`;

  const manifestationDescFa = `تجلی سه‌بعدی با ${aspect.descFa}؛ پیوند هندسی ستون ${primaryDef.nameFa} و ${secondaryDef.nameFa}.`;
  const manifestationDescEn = `3D manifestation featuring ${aspect.descEn}, blending ${primaryDef.nameEn} and ${secondaryDef.nameEn} geometry.`;

  const ringCount = isGreat
    ? 2 + (hashLawSeed(safeId, 11) % 5) // 2..6
    : 1 + (hashLawSeed(safeId, 11) % 5); // 1..5

  const symmetryOrder = 3 + (hashLawSeed(safeId, 23) % 10); // 3..12
  const orbitalTiltDeg = roundTo(-60 + unitFloatFromSeed(safeId, 37) * 120, 1); // -60..60
  const orbitSpeed = roundTo(0.2 + unitFloatFromSeed(safeId, 53) * 2.8, 2); // 0.2..3.0

  // Time pillar laws visibly alter cloud/orbit tempo further from 1.0
  let timeScaleEffect: number;
  if (primaryDef.id === 'time' || secondaryDef.id === 'time') {
    const slowBranch = (hashLawSeed(safeId, 71) & 1) === 0;
    timeScaleEffect = slowBranch
      ? roundTo(0.35 + unitFloatFromSeed(safeId, 73) * 0.35, 2) // 0.35..0.70
      : roundTo(1.35 + unitFloatFromSeed(safeId, 73) * 0.65, 2); // 1.35..2.00
  } else {
    timeScaleEffect = roundTo(0.65 + unitFloatFromSeed(safeId, 73) * 0.9, 2); // 0.65..1.55
  }
  timeScaleEffect = roundTo(clampNumber(timeScaleEffect, 0.35, 2.0), 2);

  const pulseFrequency = roundTo(0.5 + unitFloatFromSeed(safeId, 89) * 3.5, 2); // 0.5..4.0
  const emissiveIntensity = roundTo(
    (isGreat ? 1.1 : 0.7) + unitFloatFromSeed(safeId, 101) * (isGreat ? 1.45 : 1.55),
    2,
  );
  const clampedEmissive = roundTo(clampNumber(emissiveIntensity, 0.7, 2.6), 2);

  const particleCount = isGreat
    ? 28 + (hashLawSeed(safeId, 113) % 37) // 28..64
    : 16 + (hashLawSeed(safeId, 113) % 41); // 16..56

  const domainRadiusScale = roundTo(
    (isGreat ? 1.3 : 1.0) + unitFloatFromSeed(safeId, 131) * (isGreat ? 1.05 : 1.15),
    2,
  );
  const clampedRadius = roundTo(clampNumber(domainRadiusScale, 1.0, 2.4), 2);

  const primaryHex = deriveDistinctHex(primaryDef.primaryHex, secondaryDef.primaryHex, safeId, 149);
  const secondaryHex = deriveDistinctHex(
    secondaryDef.secondaryHex,
    primaryDef.secondaryHex,
    safeId,
    173,
  );

  return {
    id: safeId,
    tier,
    primaryPillar: primaryDef.id,
    secondaryPillar: secondaryDef.id,
    nameFa,
    nameEn,
    manifestationDescFa,
    manifestationDescEn,
    visualDna: {
      primaryGeometry: primaryDef.primaryGeometry,
      secondaryGeometry: secondaryDef.primaryGeometry,
      particleStyle: primaryDef.particleStyle,
      avatarHaloStyle: primaryDef.avatarHaloStyle,
      primaryHex,
      secondaryHex,
      ringCount: clampNumber(ringCount, 1, 6),
      symmetryOrder: clampNumber(symmetryOrder, 3, 12),
      orbitalTiltDeg: clampNumber(orbitalTiltDeg, -60, 60),
      orbitSpeed: clampNumber(orbitSpeed, 0.2, 3.0),
      timeScaleEffect,
      pulseFrequency: clampNumber(pulseFrequency, 0.5, 4.0),
      emissiveIntensity: clampedEmissive,
      particleCount: clampNumber(particleCount, 16, 64),
      domainRadiusScale: clampedRadius,
    },
  };
}

/**
 * Deterministically browses and filters across all 3,000 Great Daos.
 */
export function queryDaoLawsPage(options?: DaoLawsPageQueryOptions): DaoLawsPageResult {
  const safeOpts = options && typeof options === 'object' ? options : {};

  const rawPageSize = safeOpts.pageSize;
  const pageSize =
    typeof rawPageSize === 'number' && Number.isFinite(rawPageSize)
      ? Math.max(1, Math.min(MAX_DAO_PAGE_SIZE, Math.floor(rawPageSize)))
      : DEFAULT_DAO_PAGE_SIZE;

  const tierFilter: DaoTier | 'all' =
    safeOpts.tier === 'supreme' || safeOpts.tier === 'great' || safeOpts.tier === 'lesser'
      ? safeOpts.tier
      : 'all';

  const pillarFilter: SupremeDaoPillarId | 'all' =
    typeof safeOpts.pillar === 'string' && VALID_PILLAR_IDS.has(safeOpts.pillar)
      ? (safeOpts.pillar as SupremeDaoPillarId)
      : 'all';

  const rawSearch = typeof safeOpts.search === 'string' ? safeOpts.search.trim() : '';
  const normalizedSearch = normalizeSearchDigits(rawSearch).toLowerCase();
  const strippedHashSearch = normalizedSearch.startsWith('#')
    ? normalizedSearch.slice(1).trim()
    : normalizedSearch;
  const hasSearch = normalizedSearch.length > 0;

  let startId = 1;
  let endId = TOTAL_DAO_LAWS;
  if (tierFilter === 'supreme') {
    startId = 1;
    endId = 12;
  } else if (tierFilter === 'great') {
    startId = 13;
    endId = 300;
  } else if (tierFilter === 'lesser') {
    startId = 301;
    endId = TOTAL_DAO_LAWS;
  }

  const matchedIds: number[] = [];

  for (let id = startId; id <= endId; id += 1) {
    if (pillarFilter !== 'all') {
      const primaryPillarId =
        id <= 12
          ? SUPREME_DAO_PILLARS[id - 1].id
          : SUPREME_DAO_PILLARS[(id - 13) % 12].id;
      if (primaryPillarId !== pillarFilter) {
        continue;
      }
    }

    if (!hasSearch) {
      matchedIds.push(id);
      continue;
    }

    const law = getDaoLawById(id);
    const idStr = String(id);
    const primaryPillarMeta = PILLAR_BY_ID[law.primaryPillar];
    const secondaryPillarMeta = PILLAR_BY_ID[law.secondaryPillar];

    const matches =
      idStr === strippedHashSearch ||
      idStr.includes(strippedHashSearch) ||
      law.nameFa.toLowerCase().includes(normalizedSearch) ||
      law.nameEn.toLowerCase().includes(normalizedSearch) ||
      law.manifestationDescFa.toLowerCase().includes(normalizedSearch) ||
      law.manifestationDescEn.toLowerCase().includes(normalizedSearch) ||
      law.primaryPillar.includes(normalizedSearch) ||
      law.secondaryPillar.includes(normalizedSearch) ||
      primaryPillarMeta.nameFa.toLowerCase().includes(normalizedSearch) ||
      primaryPillarMeta.nameEn.toLowerCase().includes(normalizedSearch) ||
      secondaryPillarMeta.nameFa.toLowerCase().includes(normalizedSearch) ||
      secondaryPillarMeta.nameEn.toLowerCase().includes(normalizedSearch);

    if (matches) {
      matchedIds.push(id);
    }
  }

  const totalMatched = matchedIds.length;
  const totalPages = Math.max(1, Math.ceil(totalMatched / pageSize));

  const rawPage = safeOpts.page;
  const page =
    typeof rawPage === 'number' && Number.isFinite(rawPage)
      ? Math.max(1, Math.min(totalPages, Math.floor(rawPage)))
      : 1;

  const sliceStart = (page - 1) * pageSize;
  const pageIds = matchedIds.slice(sliceStart, sliceStart + pageSize);
  const items = pageIds.map((id) => getDaoLawById(id));

  return {
    items,
    totalMatched,
    page,
    totalPages,
  };
}

/**
 * Creates the canonical initial state for the 3,000 Great Daos system.
 */
export function createInitialThreeThousandDaosState(): ThreeThousandDaosState {
  return {
    activePlanetLawIds: [1],
    heroAvatarLawId: null,
    comprehensionRecords: {
      1: {
        lawId: 1,
        comprehensionPercent: 25,
        isAvatarManifested: false,
        manifestedYear: 0,
      },
    },
    totalLawsDiscovered: 1,
    totalAvatarsManifested: 0,
    daoInsightPoints: 150,
  };
}

/**
 * Spends Dao Insight points to deepen comprehension of a law (1..3000).
 * Supreme laws (1..12) progress at 0.6x rate with a minimum +10% gain.
 * Reaching 100% manifests the Avatar form and auto-equips heroAvatarLawId if null.
 */
export function comprehendDaoLaw(
  state: ThreeThousandDaosState,
  lawId: number,
  insightCost: number,
  currentYear: number,
): ComprehendDaoLawResult {
  const safeState = sanitizeDaoState(state);

  if (!isValidStrictLawId(lawId)) {
    return {
      success: false,
      updatedState: safeState,
      record: null,
      becameAvatar: false,
      law: null,
      reasonFa: 'شناسه قانون دائو نامعتبر است (باید عددی صحیح بین ۱ تا ۳۰۰۰ باشد).',
      reasonEn: 'Invalid Dao law ID (must be an integer between 1 and 3000).',
    };
  }

  if (
    typeof insightCost !== 'number' ||
    !Number.isFinite(insightCost) ||
    insightCost < MIN_COMPREHEND_INSIGHT_COST
  ) {
    return {
      success: false,
      updatedState: safeState,
      record: safeState.comprehensionRecords[lawId] ?? null,
      becameAvatar: false,
      law: getDaoLawById(lawId),
      reasonFa: 'هزینه بینش دائو باید حداقل ۱۰ واحد معتبر باشد.',
      reasonEn: 'Dao Insight cost must be a finite value of at least 10.',
    };
  }

  const normalizedCost = Math.floor(insightCost);
  const law = getDaoLawById(lawId);
  const existingRecord = safeState.comprehensionRecords[lawId];

  if (existingRecord && existingRecord.comprehensionPercent >= 100) {
    return {
      success: false,
      updatedState: safeState,
      record: existingRecord,
      becameAvatar: false,
      law,
      reasonFa: 'این قانون پیش‌تر به درک کامل ۱۰۰٪ و مرتبه مظهر رسیده است.',
      reasonEn: 'This law has already reached 100% comprehension and Avatar mastery.',
    };
  }

  if (safeState.daoInsightPoints < normalizedCost) {
    return {
      success: false,
      updatedState: safeState,
      record: existingRecord ?? null,
      becameAvatar: false,
      law,
      reasonFa: 'امتیاز بینش دائو برای درک این قانون کافی نیست.',
      reasonEn: 'Insufficient Dao Insight points to comprehend this law.',
    };
  }

  const safeYear =
    typeof currentYear === 'number' && Number.isFinite(currentYear) && currentYear >= 0
      ? Math.floor(currentYear)
      : 0;

  const rateMultiplier = law.tier === 'supreme' ? 0.6 : law.tier === 'great' ? 1.0 : 1.2;
  const gain = Math.max(10, Math.round(normalizedCost * rateMultiplier));

  const prevPercent = existingRecord ? existingRecord.comprehensionPercent : 0;
  const nextPercent = Math.min(100, prevPercent + gain);
  const becameAvatar = !(existingRecord?.isAvatarManifested ?? false) && nextPercent >= 100;

  const nextRecord: DaoComprehensionRecord = {
    lawId,
    comprehensionPercent: nextPercent,
    isAvatarManifested: becameAvatar || Boolean(existingRecord?.isAvatarManifested),
    manifestedYear: becameAvatar ? safeYear : (existingRecord?.manifestedYear ?? 0),
  };

  const nextRecords: Record<number, DaoComprehensionRecord> = {
    ...safeState.comprehensionRecords,
    [lawId]: nextRecord,
  };

  const nextDiscoveredCount = Object.keys(nextRecords).length;
  const nextAvatarsCount = Object.values(nextRecords).filter((r) => r.isAvatarManifested).length;
  const nextHeroAvatarLawId =
    becameAvatar && safeState.heroAvatarLawId === null ? lawId : safeState.heroAvatarLawId;

  const updatedState: ThreeThousandDaosState = {
    activePlanetLawIds: [...safeState.activePlanetLawIds],
    heroAvatarLawId: nextHeroAvatarLawId,
    comprehensionRecords: nextRecords,
    totalLawsDiscovered: nextDiscoveredCount,
    totalAvatarsManifested: nextAvatarsCount,
    daoInsightPoints: Math.max(0, safeState.daoInsightPoints - normalizedCost),
  };

  return {
    success: true,
    updatedState,
    record: nextRecord,
    becameAvatar,
    law,
    reasonFa: becameAvatar
      ? `درک ${law.nameFa} به ۱۰۰٪ رسید و مظهر زنده آن بیدار شد!`
      : `درک ${law.nameFa} به ${nextPercent}٪ ارتقا یافت.`,
    reasonEn: becameAvatar
      ? `${law.nameEn} reached 100% comprehension and awakened its Living Avatar!`
      : `${law.nameEn} comprehension advanced to ${nextPercent}%.`,
  };
}

/**
 * Toggles a discovered Dao law's active 3D planetary manifestation (up to 3 simultaneous laws).
 */
export function togglePlanetManifestedLaw(
  state: ThreeThousandDaosState,
  lawId: number,
): TogglePlanetManifestedLawResult {
  const safeState = sanitizeDaoState(state);

  if (!isValidStrictLawId(lawId)) {
    return {
      success: false,
      updatedState: safeState,
      active: false,
      reasonFa: 'شناسه قانون دائو برای تجلی روی سیاره نامعتبر است.',
      reasonEn: 'Invalid Dao law ID for planetary manifestation.',
    };
  }

  if (!safeState.comprehensionRecords[lawId]) {
    return {
      success: false,
      updatedState: safeState,
      active: false,
      reasonFa: 'پیش از تجلی سه‌بعدی روی سیاره، ابتدا باید این قانون را کشف و درک کنید.',
      reasonEn: 'You must discover and comprehend this law before manifesting it on the planet.',
    };
  }

  const law = getDaoLawById(lawId);
  const isCurrentlyActive = safeState.activePlanetLawIds.includes(lawId);

  if (isCurrentlyActive) {
    const nextActiveIds = safeState.activePlanetLawIds.filter((id) => id !== lawId);
    return {
      success: true,
      updatedState: {
        ...safeState,
        activePlanetLawIds: nextActiveIds,
      },
      active: false,
      reasonFa: `تجلی سه‌بعدی ${law.nameFa} از مدار سیاره خاموش شد.`,
      reasonEn: `3D planetary manifestation of ${law.nameEn} deactivated.`,
    };
  }

  if (safeState.activePlanetLawIds.length >= MAX_ACTIVE_PLANET_LAWS) {
    return {
      success: false,
      updatedState: safeState,
      active: false,
      reasonFa: 'حداکثر ۳ قانون می‌توانند هم‌زمان به صورت سه‌بعدی روی سیاره تجلی یابند.',
      reasonEn: 'At most 3 laws can be manifested in 3D on the planet simultaneously.',
    };
  }

  return {
    success: true,
    updatedState: {
      ...safeState,
      activePlanetLawIds: [...safeState.activePlanetLawIds, lawId],
    },
    active: true,
    reasonFa: `تجلی سه‌بعدی ${law.nameFa} بر فراز سیاره فعال شد.`,
    reasonEn: `3D planetary manifestation of ${law.nameEn} activated.`,
  };
}

/**
 * Equips a manifested law (100% comprehended) as the champion's living 3D Avatar law,
 * or unequips it when `lawId` is `null`.
 */
export function equipHeroAvatarLaw(
  state: ThreeThousandDaosState,
  lawId: number | null,
): EquipHeroAvatarLawResult {
  const safeState = sanitizeDaoState(state);

  if (lawId === null) {
    return {
      success: true,
      updatedState: {
        ...safeState,
        heroAvatarLawId: null,
      },
      reasonFa: 'مظهر زنده قهرمان غیرفعال شد.',
      reasonEn: 'Hero living Dao manifestation unequipped.',
    };
  }

  if (!isValidStrictLawId(lawId)) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'شناسه قانون برای تجهیز مظهر قهرمان نامعتبر است.',
      reasonEn: 'Invalid law ID for equipping hero Avatar manifestation.',
    };
  }

  const record = safeState.comprehensionRecords[lawId];
  if (!record || !record.isAvatarManifested) {
    return {
      success: false,
      updatedState: safeState,
      reasonFa: 'برای تبدیل قهرمان به مظهر این قانون، درک آن باید به ۱۰۰٪ برسد.',
      reasonEn: 'This law must reach 100% comprehension before becoming your hero Avatar.',
    };
  }

  const law = getDaoLawById(lawId);
  return {
    success: true,
    updatedState: {
      ...safeState,
      heroAvatarLawId: lawId,
    },
    reasonFa: `قهرمان اکنون مظهر زنده «${law.nameFa}» است.`,
    reasonEn: `Your champion is now the living Avatar of ${law.nameEn}.`,
  };
}

/**
 * Resolves all active planetary laws into full DaoLawDefinition blueprints with 3D visual DNA
 * ready for Three.js consumption.
 */
export function getActivePlanetVisualManifestations(
  state: ThreeThousandDaosState,
): DaoLawDefinition[] {
  const safeState = sanitizeDaoState(state);
  return safeState.activePlanetLawIds.map((id) => getDaoLawById(id));
}

/**
 * Evaluates catalog progress, active hero manifestation title, and bilingual realm title.
 */
export function evaluateThreeThousandDaosSummary(
  state: ThreeThousandDaosState,
): ThreeThousandDaosSummary {
  const safeState = sanitizeDaoState(state);
  const discoveredCount = safeState.totalLawsDiscovered;
  const manifestedAvatarsCount = safeState.totalAvatarsManifested;
  const activePlanetLawsCount = safeState.activePlanetLawIds.length;

  let heroAvatarLawNameFa = 'بدون مظهر فعال';
  let heroAvatarLawNameEn = 'No Active Manifestation';
  if (safeState.heroAvatarLawId !== null) {
    const heroLaw = getDaoLawById(safeState.heroAvatarLawId);
    heroAvatarLawNameFa = heroLaw.nameFa;
    heroAvatarLawNameEn = heroLaw.nameEn;
  }

  let supremeManifestedCount = 0;
  for (let id = 1; id <= 12; id += 1) {
    if (safeState.comprehensionRecords[id]?.isAvatarManifested) {
      supremeManifestedCount += 1;
    }
  }

  let realmTitleFa = 'سالک دائو';
  let realmTitleEn = 'Dao Seeker';

  if (manifestedAvatarsCount >= 30 || (discoveredCount >= 1000 && manifestedAvatarsCount >= 12)) {
    realmTitleFa = 'مظهر سه هزار دائو';
    realmTitleEn = 'Sovereign of 3,000 Daos';
  } else if (supremeManifestedCount >= 12 || manifestedAvatarsCount >= 12) {
    realmTitleFa = 'ارباب دوازده قانون برتر';
    realmTitleEn = 'Master of the 12 Supreme Laws';
  }

  return {
    discoveredCount,
    totalCatalogCount: TOTAL_DAO_LAWS,
    manifestedAvatarsCount,
    activePlanetLawsCount,
    heroAvatarLawNameFa,
    heroAvatarLawNameEn,
    realmTitleFa,
    realmTitleEn,
  };
}

/**
 * Advances one simulation year: passively grants +20 Dao Insight (+5 per active planet law).
 */
export function advanceThreeThousandDaosTick(
  state: ThreeThousandDaosState,
): AdvanceThreeThousandDaosTickResult {
  const safeState = sanitizeDaoState(state);
  const insightGained = 20 + safeState.activePlanetLawIds.length * 5;
  const updatedState: ThreeThousandDaosState = {
    ...safeState,
    daoInsightPoints: safeState.daoInsightPoints + insightGained,
  };
  const summary = evaluateThreeThousandDaosSummary(updatedState);

  return {
    updatedState,
    insightGained,
    summary,
  };
}

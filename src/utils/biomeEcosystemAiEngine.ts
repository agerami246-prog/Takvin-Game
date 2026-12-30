/**
 * Offline Biome Ecosystem AI & Race Daily Life Engine (Zero-Allocation, Deterministic)
 *
 * Simulates real, living offline ecosystems across all 5 planetary biomes:
 * 1. Sea / Ocean (دریا): plankton -> coral/kelp -> fish/turtles/rays -> marine predators + night bioluminescence
 * 2. Forest (جنگل): saplings/canopy -> deer/songbirds/butterflies -> wolves/foxes + wood/moisture regen + fireflies
 * 3. Desert (بیابان): oasis flora/cacti -> gazelles/camels -> canyon predators + heat sheltering
 * 4. Alpine / Mountain (کوهستان): alpine pines -> ibex -> snow lynx + altitude migration
 * 5. Savanna / Tundra (دشت و تندرا): grasslands -> grazing herds -> steppe predators + seasonal migration
 *
 * Also provides race-specific daily life profiles (زندگی روزمره نژادی) so each race
 * follows distinct schedules, rituals, weather resilience, and visual activity poses.
 */

export type BiomeEcosystemId = 'sea' | 'forest' | 'desert' | 'alpine' | 'savanna_tundra';

export type BiomeActivityPhase =
  | 'foraging'
  | 'migrating'
  | 'hunting'
  | 'resting'
  | 'bioluminescent_night';

export interface BiomeEcosystemMetrics {
  readonly id: BiomeEcosystemId;
  readonly nameFa: string;
  /** Producer biomass (coral/kelp, forest canopy, oasis flora, grasslands) [0..100] */
  floraBiomass: number;
  /** Herbivore / prey population index [0..100] */
  preyIndex: number;
  /** Predator population index [0..100] */
  predatorIndex: number;
  /** Composite biodiversity health [0..100] */
  biodiversityScore: number;
  /** Current offline AI behavioral phase */
  activityPhase: BiomeActivityPhase;
  /** Persian status label for HUD/inspector */
  activityLabelFa: string;
  /** Visual animation energy multiplier [0.25..1.5] */
  motionEnergy: number;
  /** Night bioluminescence / firefly glow intensity [0..1] */
  nightGlowIntensity: number;
}

export interface PlanetaryBiomeAiState {
  readonly schemaVersion: 2;
  tickCount: number;
  sea: BiomeEcosystemMetrics;
  forest: BiomeEcosystemMetrics;
  desert: BiomeEcosystemMetrics;
  alpine: BiomeEcosystemMetrics;
  savanna_tundra: BiomeEcosystemMetrics;
  overallBiodiversity: number;
}

export interface BiomeAiStepInput {
  /** Time of day in hours [0..24] */
  timeOfDayHours: number;
  /** Delta time in seconds */
  dtSec: number;
  /** Ocean coverage normalized [0..1] */
  oceanCoverage?: number;
  /** Forest coverage normalized [0..1] */
  forestCoverage?: number;
  /** Normalized temperature [-1..1] where 0 is temperate */
  temperatureNorm?: number;
  /** Human/city population pressure [0..1] */
  populationPressure?: number;
}

export interface RaceDailyLifeProfile {
  readonly archetypeId: string;
  readonly raceLifestyleTitleFa: string;
  readonly currentRoutineFa: string;
  readonly ritualNameFa: string;
  readonly speedMultiplier: number;
  readonly isNocturnal: boolean;
  readonly stormResilient: boolean;
  readonly skinToneHex: string;
  readonly robeAccentHex: string;
  readonly backAppendage: 'cape' | 'wings' | 'tail' | 'fin_crest';
  readonly headCrest: 'crown_crest' | 'tall_ears_halo' | 'horned_helm' | 'beast_mane' | 'floating_orb' | 'chitin_antennae';
}

const PHASE_LABELS_FA: Readonly<Record<BiomeActivityPhase, string>> = Object.freeze({
  foraging: 'تغذیه و رشد طبیعی',
  migrating: 'مهاجرت گله‌ای فصلی',
  hunting: 'شکار و تعادل زنجیره غذایی',
  resting: 'استراحت و تجدید قوا',
  bioluminescent_night: 'درخشش زیست‌تاب شبانه',
});

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function createInitialBiome(
  id: BiomeEcosystemId,
  nameFa: string,
  flora: number,
  prey: number,
  predator: number,
): BiomeEcosystemMetrics {
  const bio = clamp(flora * 0.42 + prey * 0.36 + predator * 0.22, 10, 100);
  return {
    id,
    nameFa,
    floraBiomass: flora,
    preyIndex: prey,
    predatorIndex: predator,
    biodiversityScore: Math.round(bio),
    activityPhase: 'foraging',
    activityLabelFa: PHASE_LABELS_FA.foraging,
    motionEnergy: 1.0,
    nightGlowIntensity: 0,
  };
}

export function createInitialPlanetaryBiomeAiState(): PlanetaryBiomeAiState {
  const sea = createInitialBiome('sea', 'اکوسیستم دریا و صخره مرجانی', 78, 72, 46);
  const forest = createInitialBiome('forest', 'اکوسیستم جنگل زنده', 82, 74, 48);
  const desert = createInitialBiome('desert', 'اکوسیستم واحه و بیابان', 54, 58, 38);
  const alpine = createInitialBiome('alpine', 'اکوسیستم کوهستان آلپی', 62, 60, 42);
  const savanna_tundra = createInitialBiome('savanna_tundra', 'اکوسیستم دشت و تندرا', 70, 68, 44);
  return {
    schemaVersion: 2,
    tickCount: 0,
    sea,
    forest,
    desert,
    alpine,
    savanna_tundra,
    overallBiodiversity: Math.round(
      (sea.biodiversityScore +
        forest.biodiversityScore +
        desert.biodiversityScore +
        alpine.biodiversityScore +
        savanna_tundra.biodiversityScore) /
        5,
    ),
  };
}

function stepSingleBiomeInPlace(
  b: BiomeEcosystemMetrics,
  dt: number,
  carryingCapacity: number,
  isNight: boolean,
  isDawnOrDusk: boolean,
  isMiddayHeat: boolean,
  hasNightBioluminescence: boolean,
  migrationWave: number,
): void {
  // Deterministic Lotka-Volterra food-web dynamics with anti-extinction floor
  const cap = clamp(carryingCapacity, 32, 98);
  const floraGrowth = 0.08 * b.floraBiomass * (1 - b.floraBiomass / cap) - 0.00055 * b.floraBiomass * b.preyIndex;
  const preyGrowth = 0.00085 * b.floraBiomass * b.preyIndex - 0.0011 * b.preyIndex * b.predatorIndex - 0.012 * b.preyIndex;
  const predGrowth = 0.00075 * b.preyIndex * b.predatorIndex - 0.032 * b.predatorIndex;

  b.floraBiomass = clamp(b.floraBiomass + floraGrowth * dt, 22, 98);
  b.preyIndex = clamp(b.preyIndex + preyGrowth * dt, 18, 96);
  b.predatorIndex = clamp(b.predatorIndex + predGrowth * dt, 12, 85);

  const bio = clamp(b.floraBiomass * 0.42 + b.preyIndex * 0.36 + b.predatorIndex * 0.22, 15, 100);
  b.biodiversityScore = Math.round(bio);

  // Offline behavioral state selection
  let phase: BiomeActivityPhase = 'foraging';
  let motion = 1.0;
  let glow = 0;

  if (isNight) {
    if (hasNightBioluminescence) {
      phase = 'bioluminescent_night';
      motion = 0.88;
      glow = 0.85;
    } else if (b.predatorIndex > 35) {
      phase = 'hunting';
      motion = 0.78;
      glow = 0.15;
    } else {
      phase = 'resting';
      motion = 0.45;
      glow = 0.1;
    }
  } else if (b.id === 'desert' && isMiddayHeat) {
    phase = 'resting';
    motion = 0.48;
  } else if (isDawnOrDusk) {
    phase = b.predatorIndex > 44 ? 'hunting' : 'migrating';
    motion = 1.22;
    glow = hasNightBioluminescence ? 0.35 : 0;
  } else if (migrationWave > 0.62) {
    phase = 'migrating';
    motion = 1.18;
  } else {
    phase = 'foraging';
    motion = 1.0;
  }

  b.activityPhase = phase;
  b.activityLabelFa = PHASE_LABELS_FA[phase];
  b.motionEnergy = motion;
  b.nightGlowIntensity = glow;
}

/**
 * Steps all 5 biome ecosystems in-place with zero heap allocations.
 */
export function stepPlanetaryBiomeAiInPlace(
  state: PlanetaryBiomeAiState,
  input: BiomeAiStepInput,
): PlanetaryBiomeAiState {
  const dt = clamp(input.dtSec, 0.01, 4.0);
  const hour = ((input.timeOfDayHours % 24) + 24) % 24;
  const isNight = hour >= 19.2 || hour < 5.2;
  const isDawnOrDusk = (hour >= 5.2 && hour < 7.5) || (hour >= 16.8 && hour < 19.2);
  const isMiddayHeat = hour >= 11.5 && hour <= 15.5;

  const oceanCov = clamp(input.oceanCoverage ?? 0.52, 0.15, 0.95);
  const forestCov = clamp(input.forestCoverage ?? 0.58, 0.15, 0.95);
  const tempNorm = clamp(input.temperatureNorm ?? 0.0, -1, 1);
  const popPressure = clamp(input.populationPressure ?? 0.2, 0, 0.65);

  state.tickCount += 1;
  const migrationWave = 0.5 + 0.5 * Math.sin(state.tickCount * 0.09);

  stepSingleBiomeInPlace(
    state.sea,
    dt,
    62 + oceanCov * 36 - popPressure * 10,
    isNight,
    isDawnOrDusk,
    false,
    true,
    migrationWave,
  );
  stepSingleBiomeInPlace(
    state.forest,
    dt,
    64 + forestCov * 34 - popPressure * 12,
    isNight,
    isDawnOrDusk,
    false,
    true,
    0.5 + 0.5 * Math.cos(state.tickCount * 0.07),
  );
  stepSingleBiomeInPlace(
    state.desert,
    dt,
    56 + Math.max(0, tempNorm) * 24 - popPressure * 8,
    isNight,
    isDawnOrDusk,
    isMiddayHeat,
    false,
    migrationWave,
  );
  stepSingleBiomeInPlace(
    state.alpine,
    dt,
    60 + Math.max(0, -tempNorm) * 24 - popPressure * 6,
    isNight,
    isDawnOrDusk,
    false,
    false,
    0.5 + 0.5 * Math.sin(state.tickCount * 0.06 + 1.2),
  );
  stepSingleBiomeInPlace(
    state.savanna_tundra,
    dt,
    66 + (1 - Math.abs(tempNorm)) * 22 - popPressure * 10,
    isNight,
    isDawnOrDusk,
    false,
    false,
    migrationWave,
  );

  state.overallBiodiversity = Math.round(
    (state.sea.biodiversityScore +
      state.forest.biodiversityScore +
      state.desert.biodiversityScore +
      state.alpine.biodiversityScore +
      state.savanna_tundra.biodiversityScore) /
      5,
  );
  return state;
}

/**
 * Resolves race-specific daily life, skin tone, back appendage, and head crest
 * so every race looks anatomically distinct and lives its own authentic routine.
 */
export function resolveRaceDailyLifeProfile(
  archetypeId: string,
  timeOfDayHours: number,
  isAerial = false,
  isAquatic = false,
): RaceDailyLifeProfile {
  const h = ((timeOfDayHours % 24) + 24) % 24;
  const isNight = h >= 19.2 || h < 5.5;
  const isEvening = h >= 16.5 && h < 19.2;
  const isMorning = h >= 5.5 && h < 11.5;

  switch (archetypeId) {
    case 'elven_celestial':
      return {
        archetypeId,
        raceLifestyleTitleFa: 'زیست آسمانی و کیهانی',
        currentRoutineFa: isNight
          ? 'رصد ستارگان و آیین نور در معبد'
          : isEvening
            ? 'سرود غروب و مراقبه در باغ'
            : isMorning
              ? 'باغبانی نوری و پژوهش کیهانی'
              : 'ساخت آثار ظریف و گفتگو در میدان',
        ritualNameFa: 'آیین ستاره‌نگری',
        speedMultiplier: 1.08,
        isNocturnal: true,
        stormResilient: false,
        skinToneHex: '#f1e4d8',
        robeAccentHex: '#38bdf8',
        backAppendage: isAerial ? 'wings' : 'cape',
        headCrest: 'tall_ears_halo',
      };
    case 'dwarven_heavy':
      return {
        archetypeId,
        raceLifestyleTitleFa: 'زیست آهنگران و کوه‌نشینان',
        currentRoutineFa: isNight
          ? 'نشست گرد آتشدان و داستان‌گویی'
          : isEvening
            ? 'بازبینی کوره و ضیافت کارگاه'
            : isMorning
              ? 'استخراج سنگ و دمیدن در کوره آهنگری'
              : 'ساخت ابزار و استحکام دیوارها',
        ritualNameFa: 'سرود کوره و سندان',
        speedMultiplier: 0.92,
        isNocturnal: false,
        stormResilient: true,
        skinToneHex: '#dca882',
        robeAccentHex: '#d97706',
        backAppendage: 'cape',
        headCrest: 'horned_helm',
      };
    case 'quadruped_beast':
      return {
        archetypeId,
        raceLifestyleTitleFa: 'زیست گله‌ای و نگهبانان طبیعت',
        currentRoutineFa: isNight
          ? 'نگهبانی شبانه در مرز جنگل'
          : isEvening
            ? 'گشت‌زنی گروهی و بازگشت با شکار'
            : isMorning
              ? 'دویدن سحرگاهی و کاوش بیشه‌زار'
              : 'همراهی با کاروان و حفاظت از دهکده',
        ritualNameFa: 'گشت سپیده‌دم قبیله',
        speedMultiplier: 1.18,
        isNocturnal: false,
        stormResilient: true,
        skinToneHex: '#b98356',
        robeAccentHex: '#10b981',
        backAppendage: isAquatic ? 'fin_crest' : 'tail',
        headCrest: 'beast_mane',
      };
    case 'elemental_spirit':
      return {
        archetypeId,
        raceLifestyleTitleFa: 'زیست عنصری و هم‌نوا با اقلیم',
        currentRoutineFa: isNight
          ? 'جذب انرژی مبدأ و شناوری درخشنده'
          : isEvening
            ? 'هم‌نوایی با جریان آب و باد'
            : 'تغذیه زمین و تعادل عناصر طبیعت',
        ritualNameFa: 'تجدید جریان عنصری',
        speedMultiplier: 1.12,
        isNocturnal: true,
        stormResilient: true,
        skinToneHex: '#7dd3fc',
        robeAccentHex: '#a855f7',
        backAppendage: isAerial ? 'wings' : isAquatic ? 'fin_crest' : 'cape',
        headCrest: 'floating_orb',
      };
    case 'insectoid_chitin':
      return {
        archetypeId,
        raceLifestyleTitleFa: 'زیست کندویی و مهندسی هماهنگ',
        currentRoutineFa: isNight
          ? 'مرمت هماهنگ سازه‌ها و نگهبانی کندو'
          : isMorning
            ? 'جمع‌آوری منظم منابع در صف هماهنگ'
            : 'ساخت‌وساز سریع و تبادل سیگنال کندو',
        ritualNameFa: 'هماهنگی ریتم کندو',
        speedMultiplier: 1.14,
        isNocturnal: false,
        stormResilient: true,
        skinToneHex: '#6ee7b7',
        robeAccentHex: '#14b8a6',
        backAppendage: isAerial ? 'wings' : 'tail',
        headCrest: 'chitin_antennae',
      };
    default:
      return {
        archetypeId: 'humanoid',
        raceLifestyleTitleFa: 'زیست مدنی ایران‌شهری و اصناف',
        currentRoutineFa: isNight
          ? 'استراحت خانوادگی در خانه'
          : isEvening
            ? 'گفتگو در بازارچه و میدان شهر'
            : isMorning
              ? 'کشت‌وزرع و گشودن کارگاه‌های صنفی'
              : 'تجارت، صنعت‌گری و آبادانی شهر',
        ritualNameFa: 'هم‌نشینی میدان شهر',
        speedMultiplier: 1.0,
        isNocturnal: false,
        stormResilient: false,
        skinToneHex: '#e6b896',
        robeAccentHex: '#14b8a6',
        backAppendage: isAerial ? 'wings' : isAquatic ? 'fin_crest' : 'cape',
        headCrest: 'crown_crest',
      };
  }
}

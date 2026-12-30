/**
 * Pure, deterministic, SSR/test-safe 6-Cycle Living Civilization Engine
 * for «تکوین: معمار سیارات».
 *
 * Non-negotiable engineering guarantees:
 * - Zero side effects on import; zero mandatory `window`/`document`/`WebGL` deps.
 * - Zero allocations inside `computeCivilizationCyclesSnapshotInto(input, out)`.
 * - All numeric inputs guarded with `Number.isFinite` and safely clamped.
 * - Preserves `PROFESSION_UNLOCK_REGISTRY.length === 16` by defining the
 *   «خادم معبد» (Temple Keeper) role here within the `faith` cycle.
 * - Anti-soft-lock efficiency floor of `0.7` on every gameplay multiplier.
 * - Preserves `schemaVersion: 2` and `saveId`-scoped optional persistence.
 */

export type CivilizationCycleId =
  | 'food'
  | 'economy'
  | 'weapons'
  | 'knowledge'
  | 'faith'
  | 'crisis';

export type CivilizationCycleHealth = 'locked' | 'healthy' | 'warning' | 'critical';

export type CivilizationCrisisTemplateId =
  | 'crisis_famine_collapse'
  | 'crisis_uprising'
  | 'crisis_mutiny'
  | 'crisis_reactor'
  | 'crisis_virus';

export const CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR = 0.7;
export const CIVILIZATION_CYCLE_MAX_EFFICIENCY = 1.25;
export const CIVILIZATION_CYCLE_COUNT = 6;

export const CIVILIZATION_CYCLE_ORDER: readonly CivilizationCycleId[] = Object.freeze([
  'food',
  'economy',
  'weapons',
  'knowledge',
  'faith',
  'crisis',
]);

/**
 * Temple Keeper role linked strictly to the `faith` cycle (`temple` + `CityCemetery3D`
 * + `arts_pavilion`), keeping `PROFESSION_UNLOCK_REGISTRY` untouched at 16 entries.
 */
export const FAITH_TEMPLE_KEEPER_ROLE = Object.freeze({
  id: 'faith_temple_keeper',
  titleFa: 'خادم معبد',
  buildingKey: 'temple',
  secondaryStructures: Object.freeze(['CityCemetery3D', 'arts_pavilion'] as const),
  unlockMainHouseLevel: 4,
  effectSummaryFa: 'نگهداری آیین، آرامش روحیه و مهار نسیان در سطح ۴ به بالا',
});

export interface CivilizationCycleUnlockSpec {
  readonly id: CivilizationCycleId;
  readonly labelFa: string;
  readonly unlockLevel: number;
  readonly chainSummaryFa: string;
  readonly impactSummaryFa: string;
  readonly linkedCrisisTemplateId: CivilizationCrisisTemplateId | null;
}

export const CIVILIZATION_CYCLE_SPECS: Readonly<
  Record<CivilizationCycleId, CivilizationCycleUnlockSpec>
> = Object.freeze({
  food: Object.freeze({
    id: 'food',
    labelFa: 'غذا',
    unlockLevel: 1,
    chainSummaryFa: 'مزرعه، دامداری و صیاد ← آسیاب ← نانوایی',
    impactSummaryFa: 'رشد جمعیت و پیشگیری از قحطی',
    linkedCrisisTemplateId: 'crisis_famine_collapse',
  }),
  economy: Object.freeze({
    id: 'economy',
    labelFa: 'اقتصاد',
    unlockLevel: 2,
    chainSummaryFa: 'معدن و کارگاه صنعتگری ← بازارچه و انبار',
    impactSummaryFa: 'جریان طلا و تاب‌آوری بازار',
    linkedCrisisTemplateId: 'crisis_uprising',
  }),
  weapons: Object.freeze({
    id: 'weapons',
    labelFa: 'سلاح و دفاع',
    unlockLevel: 2,
    chainSummaryFa: 'معدن‌چی ← آهنگر ← سربازخانه و انجمن شکارچیان',
    impactSummaryFa: 'توان رزمی و امنیت مرزها',
    linkedCrisisTemplateId: 'crisis_mutiny',
  }),
  knowledge: Object.freeze({
    id: 'knowledge',
    labelFa: 'دانش و تحقیق',
    unlockLevel: 3,
    chainSummaryFa: 'مدرسه ← آزمایشگاه ← دانشگاه',
    impactSummaryFa: 'خرد، فناوری و قوانین دائو',
    linkedCrisisTemplateId: 'crisis_reactor',
  }),
  faith: Object.freeze({
    id: 'faith',
    labelFa: 'دین و آیین',
    unlockLevel: 4,
    chainSummaryFa: 'معبد (خادم معبد) و آرامستان ← تالار هنر',
    impactSummaryFa: 'روحیه، جوهر روح و مهار نسیان',
    linkedCrisisTemplateId: 'crisis_virus',
  }),
  crisis: Object.freeze({
    id: 'crisis',
    labelFa: 'فشار بحران',
    unlockLevel: 3,
    chainSummaryFa: 'برآیند کمبودهای پنج چرخه زنده شهر',
    impactSummaryFa: 'جهت‌دهی اولویت بحران بعدی',
    linkedCrisisTemplateId: null,
  }),
});

/**
 * Concise, actionable Persian remedy lines shown whenever a cycle is in
 * `warning` (yellow) or `critical` (red) state. Pre-frozen for zero allocations.
 */
export const CIVILIZATION_CYCLE_REMEDY_FA: Readonly<
  Record<Exclude<CivilizationCycleId, 'crisis'>, string>
> = Object.freeze({
  food: 'مزرعه، آسیاب آب یا نانوایی بساز',
  economy: 'بازارچه یا کارگاه معدن بساز',
  weapons: 'آهنگری و سربازخانه را تقویت کن',
  knowledge: 'مدرسه یا آزمایشگاه بساز',
  faith: 'در آرامستان آیین تدفین برگزار کن',
});

const DEFAULT_CRISIS_REMEDY_FA = 'ضعیف‌ترین چرخه تمدن را تقویت کن';

export function getCivilizationCycleRemedyFa(
  id: CivilizationCycleId,
  health: CivilizationCycleHealth,
  weakestCycleId?: Exclude<CivilizationCycleId, 'crisis'> | null,
): string {
  if (health !== 'warning' && health !== 'critical') {
    return '';
  }
  if (id === 'crisis') {
    return weakestCycleId ? CIVILIZATION_CYCLE_REMEDY_FA[weakestCycleId] : DEFAULT_CRISIS_REMEDY_FA;
  }
  return CIVILIZATION_CYCLE_REMEDY_FA[id] ?? '';
}

export interface CivilizationCyclesInput {
  readonly mainHouseLevel?: number | null;
  readonly population?: number | null;
  readonly moralePct?: number | null;
  readonly farmCount?: number | null;
  readonly domesticLivestockCount?: number | null;
  readonly fisherCount?: number | null;
  readonly waterMillCount?: number | null;
  readonly bakeryCount?: number | null;
  readonly mineShaftCount?: number | null;
  readonly craftsmanCount?: number | null;
  readonly marketCount?: number | null;
  readonly warehouseCount?: number | null;
  readonly minerCount?: number | null;
  readonly blacksmithCount?: number | null;
  readonly barracksCount?: number | null;
  readonly hunterGuildCount?: number | null;
  readonly schoolCount?: number | null;
  readonly labCount?: number | null;
  readonly universityCount?: number | null;
  readonly templeCount?: number | null;
  readonly templeKeeperCount?: number | null;
  readonly hasCemetery?: boolean | null;
  readonly fallenSoulsCount?: number | null;
  readonly artsPavilionCount?: number | null;
}

export interface CivilizationCycleEntry {
  id: CivilizationCycleId;
  labelFa: string;
  unlockLevel: number;
  unlocked: boolean;
  scorePct: number;
  health: CivilizationCycleHealth;
  efficiencyMultiplier: number;
  noteFa: string;
  remedyFa: string;
}

export interface CivilizationCyclesSnapshot {
  mainHouseLevel: number;
  cycles: CivilizationCycleEntry[];
  unlockedCount: number;
  criticalCount: number;
  warningCount: number;
  hasHeaderAlert: boolean;
  weakestCycleId: Exclude<CivilizationCycleId, 'crisis'> | null;
  weakestCycleScorePct: number;
  crisisPressurePct: number;
  recommendedCrisisTemplateId: CivilizationCrisisTemplateId | null;
  populationGrowthMultiplier: number;
  economyFlowMultiplier: number;
  combatPowerMultiplier: number;
  researchSpeedMultiplier: number;
  moraleStabilityMultiplier: number;
}

function safeNonNeg(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function safeLevel(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    return 1;
  }
  return Math.max(1, Math.min(5, Math.floor(value)));
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 100) return 100;
  return Math.round(value);
}

function clampMultiplier(raw: number): number {
  if (!Number.isFinite(raw)) return CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR;
  if (raw < CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR) {
    return CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR;
  }
  if (raw > CIVILIZATION_CYCLE_MAX_EFFICIENCY) {
    return CIVILIZATION_CYCLE_MAX_EFFICIENCY;
  }
  return raw;
}

function scoreToHealth(
  unlocked: boolean,
  scorePct: number,
  isCrisis: boolean,
  newlyUnlockedGrace = false,
): CivilizationCycleHealth {
  if (!unlocked) return 'locked';
  if (isCrisis) {
    if (scorePct >= 65) return 'critical';
    if (scorePct >= 35) return 'warning';
    return 'healthy';
  }
  if (scorePct >= 70) return 'healthy';
  if (scorePct >= 40) return 'warning';
  return newlyUnlockedGrace ? 'warning' : 'critical';
}

function scoreToMultiplier(unlocked: boolean, scorePct: number): number {
  if (!unlocked) return 1;
  const normalized = clamp01(scorePct / 100);
  return clampMultiplier(
    CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR +
      normalized * (CIVILIZATION_CYCLE_MAX_EFFICIENCY - CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR),
  );
}

function resolveFoodNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  hasSource: boolean,
  hasMill: boolean,
  hasBakery: boolean,
): string {
  if (!unlocked) return 'فعال از سطح ۱ خانه اصلی';
  if (!hasSource) return 'نیازمند مزرعه، دامداری یا صیاد';
  if (!hasBakery) return 'نانوایی برای پخت نان و رشد جمعیت کم است';
  if (!hasMill) return 'آسیاب آب جریان غذا را پایدارتر می‌کند';
  if (health === 'healthy') return 'چرخه غذا پایدار است';
  if (health === 'warning') return 'تولید غذا با رشد جمعیت همگام نیست';
  return 'خطر قحطی؛ ظرفیت مزرعه و نانوایی را بالا ببرید';
}

function resolveEconomyNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  hasMine: boolean,
  hasCraft: boolean,
  hasMarket: boolean,
): string {
  if (!unlocked) return 'بازگشایی در سطح ۲ خانه اصلی';
  if (!hasMarket) return 'بازارچه برای گردش طلا نیاز است';
  if (!hasMine && !hasCraft) return 'معدن یا کارگاه صنعتگری بسازید';
  if (health === 'healthy') return 'تجارت و گردش طلا روان است';
  if (health === 'warning') return 'ظرفیت کارگاه و انبار نیاز به تقویت دارد';
  return 'رکود بازار؛ زنجیره تولید و فروش را تکمیل کنید';
}

function resolveWeaponsNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  hasMiner: boolean,
  hasSmith: boolean,
  hasDefense: boolean,
): string {
  if (!unlocked) return 'بازگشایی در سطح ۲ خانه اصلی';
  if (!hasDefense) return 'سربازخانه یا انجمن شکارچیان کم است';
  if (!hasSmith) return 'آهنگر برای ساخت سلاح و زره نیاز است';
  if (!hasMiner) return 'معدن‌چی تأمین فلز را سرعت می‌دهد';
  if (health === 'healthy') return 'مرزها و توان رزمی آماده است';
  if (health === 'warning') return 'تدارکات دفاعی نیاز به تقویت دارد';
  return 'خطر آشوب مرزی؛ آهنگر و سربازخانه را تقویت کنید';
}

function resolveKnowledgeNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  hasSchool: boolean,
  hasLab: boolean,
  hasUni: boolean,
): string {
  if (!unlocked) return 'بازگشایی در سطح ۳ خانه اصلی';
  if (!hasSchool && !hasLab) return 'مدرسه یا آزمایشگاه بسازید';
  if (!hasUni && health !== 'healthy') return 'دانشگاه شتاب پژوهش و دائو را بالا می‌برد';
  if (health === 'healthy') return 'پژوهش و فهم قوانین پرشتاب است';
  if (health === 'warning') return 'گسترش مدرسه و آزمایشگاه پیشنهاد می‌شود';
  return 'وقفه پژوهشی؛ ساختار دانشی شهر ناقص است';
}

function resolveFaithNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  hasTemple: boolean,
  hasKeeper: boolean,
  hasCemetery: boolean,
  hasArts: boolean,
): string {
  if (!unlocked) return 'بازگشایی در سطح ۴ خانه اصلی';
  if (!hasTemple) return 'معبد را برای آغاز آیین بسازید';
  if (!hasKeeper) return 'خادم معبد برای نگهداری آیین و روحیه نیاز است';
  if (!hasCemetery && !hasArts) return 'آرامستان و تالار هنر تاب‌آوری معنوی را می‌سازند';
  if (health === 'healthy') return 'روحیه و پیوند آیینی شهر استوار است';
  if (health === 'warning') return 'آرامش آیینی شهر نیاز به مراقبت دارد';
  return 'سایه نسیان؛ معبد، خادم معبد و آرامستان را فعال کنید';
}

function resolveCrisisNoteFa(
  unlocked: boolean,
  health: CivilizationCycleHealth,
  weakestId: Exclude<CivilizationCycleId, 'crisis'> | null,
): string {
  if (!unlocked) return 'فعال از سطح ۳ خانه اصلی';
  if (health === 'healthy') return 'فشار بحران مهار شده و شهر آرام است';
  if (weakestId === 'food') return 'کمبود غذا خطر قحطی را فعال می‌کند';
  if (weakestId === 'economy') return 'ضعف اقتصاد احتمال ناآرامی را بالا می‌برد';
  if (weakestId === 'weapons') return 'کمبود سلاح خطر شورش و یورش مرزی دارد';
  if (weakestId === 'knowledge') return 'کمبود دانش خطر خطای فناوری و راکتور دارد';
  if (weakestId === 'faith') return 'ضعف آیین خطر فرسایش روحیه و نسیان دارد';
  return 'نیاز به متعادل‌سازی پنج چرخه شهر';
}

function createEmptyCycleEntry(id: CivilizationCycleId): CivilizationCycleEntry {
  const spec = CIVILIZATION_CYCLE_SPECS[id];
  return {
    id,
    labelFa: spec.labelFa,
    unlockLevel: spec.unlockLevel,
    unlocked: false,
    scorePct: 0,
    health: 'locked',
    efficiencyMultiplier: 1,
    noteFa: '',
    remedyFa: '',
  };
}

/**
 * Allocates a reusable snapshot buffer once (outside hot loops / `useFrame`).
 */
export function createCivilizationCyclesSnapshot(): CivilizationCyclesSnapshot {
  return {
    mainHouseLevel: 1,
    cycles: [
      createEmptyCycleEntry('food'),
      createEmptyCycleEntry('economy'),
      createEmptyCycleEntry('weapons'),
      createEmptyCycleEntry('knowledge'),
      createEmptyCycleEntry('faith'),
      createEmptyCycleEntry('crisis'),
    ],
    unlockedCount: 0,
    criticalCount: 0,
    warningCount: 0,
    hasHeaderAlert: false,
    weakestCycleId: null,
    weakestCycleScorePct: 100,
    crisisPressurePct: 0,
    recommendedCrisisTemplateId: null,
    populationGrowthMultiplier: 1,
    economyFlowMultiplier: 1,
    combatPowerMultiplier: 1,
    researchSpeedMultiplier: 1,
    moraleStabilityMultiplier: 1,
  };
}

function writeCycle(
  entry: CivilizationCycleEntry,
  unlocked: boolean,
  scorePct: number,
  isCrisis: boolean,
  efficiencyMultiplier: number,
  noteFa: string,
  weakestCycleId?: Exclude<CivilizationCycleId, 'crisis'> | null,
  newlyUnlockedGrace = false,
): void {
  const clampedScore = unlocked ? clampPct(scorePct) : 0;
  const health = scoreToHealth(unlocked, clampedScore, isCrisis, newlyUnlockedGrace);
  entry.unlocked = unlocked;
  entry.scorePct = clampedScore;
  entry.health = health;
  entry.efficiencyMultiplier = unlocked ? clampMultiplier(efficiencyMultiplier) : 1;
  entry.noteFa = noteFa;
  entry.remedyFa = unlocked
    ? getCivilizationCycleRemedyFa(entry.id, health, weakestCycleId)
    : '';
}

/**
 * ZERO-ALLOCATION hot-path evaluator: mutates `out` and `out.cycles[0..5]` in place.
 * Never allocates arrays, objects, or strings beyond pre-frozen static string literals.
 */
export function computeCivilizationCyclesSnapshotInto(
  input: CivilizationCyclesInput,
  out: CivilizationCyclesSnapshot,
): CivilizationCyclesSnapshot {
  const level = safeLevel(input?.mainHouseLevel);
  const population = safeNonNeg(input?.population, 0);
  const moralePct =
    typeof input?.moralePct === 'number' && Number.isFinite(input.moralePct)
      ? Math.max(0, Math.min(100, input.moralePct))
      : 70;

  // Mild demand scaling from population so growing cities need deeper chains without punishing Lv.1
  const popDemandFactor = 1 + Math.min(0.65, population / 1200);

  // 1. FOOD (Lv.1+): farm + livestock + fisher -> water_mill -> bakery
  const farmCount = safeNonNeg(input?.farmCount, 0);
  const livestockCount = safeNonNeg(input?.domesticLivestockCount, 0);
  const fisherCount = safeNonNeg(input?.fisherCount, 0);
  const waterMillCount = safeNonNeg(input?.waterMillCount, 0);
  const bakeryCount = safeNonNeg(input?.bakeryCount, 0);

  const foodSourceScore = clamp01((farmCount * 0.65 + livestockCount * 0.25 + fisherCount * 0.45) / Math.max(1, popDemandFactor));
  const foodMillScore = waterMillCount > 0 ? 1 : 0.35;
  const foodBakeryScore = bakeryCount > 0 ? clamp01(bakeryCount / Math.max(1, popDemandFactor * 0.6)) : 0;
  const foodUnlocked = level >= 1;
  const foodScore = clampPct((foodSourceScore * 0.5 + foodMillScore * 0.2 + foodBakeryScore * 0.3) * 100);
  const foodMult = scoreToMultiplier(foodUnlocked, foodScore);
  const foodHealth = scoreToHealth(foodUnlocked, foodScore, false);
  writeCycle(
    out.cycles[0],
    foodUnlocked,
    foodScore,
    false,
    foodMult,
    resolveFoodNoteFa(
      foodUnlocked,
      foodHealth,
      farmCount > 0 || livestockCount > 0 || fisherCount > 0,
      waterMillCount > 0,
      bakeryCount > 0,
    ),
  );

  // 2. ECONOMY (Lv.2+): mine_shaft + craftsman_workshop -> market & warehouse
  const mineShaftCount = safeNonNeg(input?.mineShaftCount, 0);
  const craftsmanCount = safeNonNeg(input?.craftsmanCount, 0);
  const marketCount = safeNonNeg(input?.marketCount, 0);
  const warehouseCount = safeNonNeg(input?.warehouseCount, 0);

  const econUnlocked = level >= 2;
  const econSupply = clamp01((mineShaftCount * 0.6 + craftsmanCount * 0.65) / Math.max(1, popDemandFactor * 0.85));
  const econMarket = marketCount > 0 ? 1 : 0;
  const econWarehouse = warehouseCount > 0 ? 1 : 0.35;
  const econRawScore = clampPct((econSupply * 0.45 + econMarket * 0.35 + econWarehouse * 0.2) * 100);
  const econNewlyUnlockedGrace =
    level === 2 && mineShaftCount === 0 && craftsmanCount === 0 && marketCount === 0;
  const econScore = econNewlyUnlockedGrace ? Math.max(45, econRawScore) : econRawScore;
  const econMult = scoreToMultiplier(econUnlocked, econScore);
  const econHealth = scoreToHealth(econUnlocked, econScore, false, econNewlyUnlockedGrace);
  writeCycle(
    out.cycles[1],
    econUnlocked,
    econScore,
    false,
    econMult,
    resolveEconomyNoteFa(
      econUnlocked,
      econHealth,
      mineShaftCount > 0,
      craftsmanCount > 0,
      marketCount > 0,
    ),
    null,
    econNewlyUnlockedGrace,
  );

  // 3. WEAPONS & DEFENSE (Lv.2+): miner -> blacksmith -> barracks & hunter_guild
  const minerCount = safeNonNeg(input?.minerCount, mineShaftCount > 0 ? 1 : 0);
  const blacksmithCount = safeNonNeg(input?.blacksmithCount, 0);
  const barracksCount = safeNonNeg(input?.barracksCount, 0);
  const hunterGuildCount = safeNonNeg(input?.hunterGuildCount, 0);

  const weaponsUnlocked = level >= 2;
  const minerScore = minerCount > 0 ? clamp01(minerCount / 1) : 0;
  const smithScore = blacksmithCount > 0 ? clamp01(blacksmithCount / 1) : 0;
  const defenseScore = clamp01((barracksCount * 0.7 + hunterGuildCount * 0.5) / Math.max(1, popDemandFactor * 0.75));
  const weaponsRawScore = clampPct((minerScore * 0.25 + smithScore * 0.35 + defenseScore * 0.4) * 100);
  const weaponsNewlyUnlockedGrace =
    level === 2 && blacksmithCount === 0 && barracksCount === 0 && hunterGuildCount === 0;
  const weaponsScore = weaponsNewlyUnlockedGrace ? Math.max(45, weaponsRawScore) : weaponsRawScore;
  const weaponsMult = scoreToMultiplier(weaponsUnlocked, weaponsScore);
  const weaponsHealth = scoreToHealth(weaponsUnlocked, weaponsScore, false, weaponsNewlyUnlockedGrace);
  writeCycle(
    out.cycles[2],
    weaponsUnlocked,
    weaponsScore,
    false,
    weaponsMult,
    resolveWeaponsNoteFa(
      weaponsUnlocked,
      weaponsHealth,
      minerCount > 0,
      blacksmithCount > 0,
      barracksCount > 0 || hunterGuildCount > 0,
    ),
    null,
    weaponsNewlyUnlockedGrace,
  );

  // 4. KNOWLEDGE & RESEARCH (Lv.3+): school -> lab -> university
  const schoolCount = safeNonNeg(input?.schoolCount, 0);
  const labCount = safeNonNeg(input?.labCount, 0);
  const universityCount = safeNonNeg(input?.universityCount, 0);

  const knowledgeUnlocked = level >= 3;
  const schoolScore = schoolCount > 0 ? 1 : 0;
  const labScore = labCount > 0 ? 1 : 0;
  const uniScore = universityCount > 0 ? 1 : 0.25;
  const knowledgeRawScore = clampPct((schoolScore * 0.35 + labScore * 0.35 + uniScore * 0.3) * 100);
  const knowledgeNewlyUnlockedGrace =
    level === 3 && schoolCount === 0 && labCount === 0 && universityCount === 0;
  const knowledgeScore = knowledgeNewlyUnlockedGrace
    ? Math.max(45, knowledgeRawScore)
    : knowledgeRawScore;
  const knowledgeMult = scoreToMultiplier(knowledgeUnlocked, knowledgeScore);
  const knowledgeHealth = scoreToHealth(
    knowledgeUnlocked,
    knowledgeScore,
    false,
    knowledgeNewlyUnlockedGrace,
  );
  writeCycle(
    out.cycles[3],
    knowledgeUnlocked,
    knowledgeScore,
    false,
    knowledgeMult,
    resolveKnowledgeNoteFa(
      knowledgeUnlocked,
      knowledgeHealth,
      schoolCount > 0,
      labCount > 0,
      universityCount > 0,
    ),
    null,
    knowledgeNewlyUnlockedGrace,
  );

  // 5. FAITH, RITUAL & REINCARNATION (Lv.4+): temple (خادم معبد) + CityCemetery3D + arts_pavilion
  const templeCount = safeNonNeg(input?.templeCount, 0);
  const templeKeeperCount = safeNonNeg(
    input?.templeKeeperCount,
    templeCount > 0 ? 1 : 0,
  );
  const hasCemetery = Boolean(input?.hasCemetery);
  const fallenSoulsCount = safeNonNeg(input?.fallenSoulsCount, 0);
  const artsPavilionCount = safeNonNeg(input?.artsPavilionCount, 0);

  const faithUnlocked = level >= 4;
  const templeScore = templeCount > 0 ? 1 : 0;
  const keeperScore = templeKeeperCount > 0 ? 1 : 0;
  const cemeteryBonus = hasCemetery ? (fallenSoulsCount > 0 ? 1 : 0.8) : 0.25;
  const artsBonus = artsPavilionCount > 0 ? 1 : 0.2;
  const moraleTerm = clamp01(moralePct / 100);
  const faithRawScore = clampPct(
    (templeScore * 0.28 + keeperScore * 0.22 + cemeteryBonus * 0.2 + artsBonus * 0.15 + moraleTerm * 0.15) *
      100,
  );
  const faithNewlyUnlockedGrace =
    level === 4 && artsPavilionCount === 0 && !hasCemetery;
  const faithScore = faithNewlyUnlockedGrace ? Math.max(45, faithRawScore) : faithRawScore;
  const faithMult = scoreToMultiplier(faithUnlocked, faithScore);
  const faithHealth = scoreToHealth(faithUnlocked, faithScore, false, faithNewlyUnlockedGrace);
  writeCycle(
    out.cycles[4],
    faithUnlocked,
    faithScore,
    false,
    faithMult,
    resolveFaithNoteFa(
      faithUnlocked,
      faithHealth,
      templeCount > 0,
      templeKeeperCount > 0,
      hasCemetery,
      artsPavilionCount > 0,
    ),
    null,
    faithNewlyUnlockedGrace,
  );

  // 6. CRISIS (Lv.3+): causal deficit pressure from unlocked cycles (safe floor = 0.5)
  const crisisUnlocked = level >= 3;
  let weakestId: Exclude<CivilizationCycleId, 'crisis'> | null = null;
  let weakestScore = 101;
  let deficitSum = 0;
  let unlockedPrimaryCount = 0;

  for (let i = 0; i < 5; i += 1) {
    const c = out.cycles[i];
    if (!c.unlocked) continue;
    unlockedPrimaryCount += 1;
    const deficit = Math.max(0, 100 - c.scorePct);
    deficitSum += deficit;
    if (c.scorePct < weakestScore) {
      weakestScore = c.scorePct;
      weakestId = c.id as Exclude<CivilizationCycleId, 'crisis'>;
    }
  }

  const avgDeficit = unlockedPrimaryCount > 0 ? deficitSum / unlockedPrimaryCount : 0;
  const worstDeficit = weakestScore <= 100 ? Math.max(0, 100 - weakestScore) : 0;
  const crisisPressurePct = crisisUnlocked
    ? clampPct(avgDeficit * 0.55 + worstDeficit * 0.45)
    : 0;
  const crisisHealth = scoreToHealth(crisisUnlocked, crisisPressurePct, true);
  // Higher crisis pressure lowers efficiency slightly, strictly clamped >= 0.7
  const crisisResilienceMult = crisisUnlocked
    ? clampMultiplier(1.08 - (crisisPressurePct / 100) * 0.35)
    : 1;
  writeCycle(
    out.cycles[5],
    crisisUnlocked,
    crisisPressurePct,
    true,
    crisisResilienceMult,
    resolveCrisisNoteFa(crisisUnlocked, crisisHealth, weakestId),
    weakestId,
  );

  // Aggregate counters
  let unlockedCount = 0;
  let criticalCount = 0;
  let warningCount = 0;
  for (let i = 0; i < CIVILIZATION_CYCLE_COUNT; i += 1) {
    const entry = out.cycles[i];
    if (!entry.unlocked) continue;
    unlockedCount += 1;
    if (entry.health === 'critical') criticalCount += 1;
    else if (entry.health === 'warning') warningCount += 1;
  }

  const recommendedTemplate: CivilizationCrisisTemplateId | null =
    crisisUnlocked && weakestId !== null
      ? CIVILIZATION_CYCLE_SPECS[weakestId].linkedCrisisTemplateId
      : null;

  out.mainHouseLevel = level;
  out.unlockedCount = unlockedCount;
  out.criticalCount = criticalCount;
  out.warningCount = warningCount;
  out.hasHeaderAlert = crisisUnlocked && criticalCount > 0;
  out.weakestCycleId = weakestId;
  out.weakestCycleScorePct = weakestScore <= 100 ? weakestScore : 100;
  out.crisisPressurePct = crisisPressurePct;
  out.recommendedCrisisTemplateId = recommendedTemplate;

  // All outgoing gameplay multipliers strictly obey the >= 0.5 anti-soft-lock floor
  out.populationGrowthMultiplier = clampMultiplier(foodMult * (crisisUnlocked ? Math.max(0.75, crisisResilienceMult) : 1));
  out.economyFlowMultiplier = clampMultiplier(econMult * (crisisUnlocked ? Math.max(0.75, crisisResilienceMult) : 1));
  out.combatPowerMultiplier = clampMultiplier(weaponsMult);
  out.researchSpeedMultiplier = clampMultiplier(knowledgeMult);
  out.moraleStabilityMultiplier = clampMultiplier(faithMult);

  return out;
}

/**
 * Convenience wrapper for non-hot-path UI / React memoization.
 */
export function computeCivilizationCyclesSnapshot(
  input: CivilizationCyclesInput,
): CivilizationCyclesSnapshot {
  const out = createCivilizationCyclesSnapshot();
  return computeCivilizationCyclesSnapshotInto(input, out);
}

// ---------------------------------------------------------------------------
// Lv.1 Compact 3-Step Touch Starter Quest
// ---------------------------------------------------------------------------

export type Lv1StarterStepId = 'build_farm' | 'build_bakery' | 'upgrade_town_hall_lv2';

export interface Lv1StarterQuestInput {
  readonly mainHouseLevel?: number | null;
  readonly farmCount?: number | null;
  readonly bakeryCount?: number | null;
  readonly dismissed?: boolean | null;
}

export interface Lv1StarterQuestState {
  readonly visible: boolean;
  readonly completedAll: boolean;
  readonly currentStepNumber: 1 | 2 | 3;
  readonly totalSteps: 3;
  readonly stepId: Lv1StarterStepId;
  readonly titleFa: string;
  readonly ctaLabelFa: string;
  readonly targetAction: 'open_build_plots' | 'open_build_workplaces' | 'open_town_hall';
}

export function computeLv1StarterQuestState(
  input: Lv1StarterQuestInput,
): Lv1StarterQuestState {
  const level = safeLevel(input?.mainHouseLevel);
  const farmCount = safeNonNeg(input?.farmCount, 0);
  const bakeryCount = safeNonNeg(input?.bakeryCount, 0);
  const dismissed = Boolean(input?.dismissed);

  if (level >= 2 || dismissed) {
    return {
      visible: false,
      completedAll: level >= 2,
      currentStepNumber: 3,
      totalSteps: 3,
      stepId: 'upgrade_town_hall_lv2',
      titleFa: 'ارتقای خانه اصلی به سطح ۲',
      ctaLabelFa: 'خانه اصلی',
      targetAction: 'open_town_hall',
    };
  }

  if (farmCount < 1) {
    return {
      visible: true,
      completedAll: false,
      currentStepNumber: 1,
      totalSteps: 3,
      stepId: 'build_farm',
      titleFa: 'ساخت نخستین مزرعه',
      ctaLabelFa: 'ساخت مزرعه',
      targetAction: 'open_build_plots',
    };
  }

  if (bakeryCount < 1) {
    return {
      visible: true,
      completedAll: false,
      currentStepNumber: 2,
      totalSteps: 3,
      stepId: 'build_bakery',
      titleFa: 'ساخت نانوایی (از تب کارگاه‌های اصناف)',
      ctaLabelFa: 'کارگاه‌های اصناف',
      targetAction: 'open_build_workplaces',
    };
  }

  return {
    visible: true,
    completedAll: false,
    currentStepNumber: 3,
    totalSteps: 3,
    stepId: 'upgrade_town_hall_lv2',
    titleFa: 'ارتقای خانه اصلی به سطح ۲',
    ctaLabelFa: 'ارتقای خانه',
    targetAction: 'open_town_hall',
  };
}

export function getLv1QuestDismissStorageKey(saveId: string): string {
  const clean = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  return `takvin_lv1_quest_dismissed_${clean}`;
}

export function loadLv1QuestDismissed(saveId: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(getLv1QuestDismissStorageKey(saveId)) === '1';
  } catch {
    return false;
  }
}

export function saveLv1QuestDismissed(saveId: string, dismissed: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (dismissed) {
      window.localStorage.setItem(getLv1QuestDismissStorageKey(saveId), '1');
    } else {
      window.localStorage.removeItem(getLv1QuestDismissStorageKey(saveId));
    }
  } catch {
    // Ignore storage quota/access errors
  }
}

// ---------------------------------------------------------------------------
// Endgame Menu Pruning (Level 4/5 Gating, Legacy Safe)
// ---------------------------------------------------------------------------

export const ENDGAME_MENU_MIN_TOWN_HALL_LEVEL: Readonly<Record<string, number>> = Object.freeze({
  // Level 4: Galactic Fleet & Colonies
  galaxy: 4,
  star: 4,
  colonies: 4,
  shipyard: 4,
  fleets: 4,
  exploration: 4,
  space_combat: 4,
  orbital_teleport: 4,
  trial_tower: 4,
  // Level 5: Endgame Guilds, PvP, World Boss & Cosmic Mastery
  clan_federation: 5,
  async_pvp: 5,
  world_boss: 5,
  megastructures: 5,
  ascension: 5,
  multiverse: 5,
  black_market: 5,
  // Lab & Research subgroup (visible from Lv.3/4 under آزمایشگاه و پژوهش)
  alchemy_runes: 4,
  genetic_engineering: 4,
});

export function isEndgameMenuUnlockedForTownHall(
  tabOrMenuId: string,
  mainHouseLevel: number | null | undefined,
  isLegacyGrandfathered = false,
): boolean {
  if (isLegacyGrandfathered) return true;
  const required = ENDGAME_MENU_MIN_TOWN_HALL_LEVEL[tabOrMenuId];
  if (typeof required !== 'number') return true;
  const level = safeLevel(mainHouseLevel);
  return level >= required;
}

export const RESEARCH_LAB_SUBGROUP_TAB_IDS: ReadonlySet<string> = new Set<string>([
  'alchemy_runes',
  'genetic_engineering',
  'tech_evolution',
  'archaeology',
]);

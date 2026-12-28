import { getSolarBodyConfig } from './solarSystem';
import { selectNextNonRepeatingDecisionId } from '../utils/offlineStateIntegrityEngine';
import type {
  Colony,
  ColonyBodyId,
  PlanetResources,
  PlanetState,
  ResourceKey,
  SeedSkin,
} from '../types/game';

export interface CrisisRequirement {
  key: ResourceKey;
  min: number;
  failPopulationLossPercent: number;
  failLoseColony: boolean;
  failMessage: string;
}

export interface CrisisChoice {
  label: string;
  strategyHint: string;
  warningText: string;
  effects: Partial<PlanetResources>;
  populationLossPercent?: number;
  stabilityDelta?: number;
  loseColony?: boolean;
  requireResource?: CrisisRequirement;
}

export interface CrisisEvent {
  id: string;
  decisionTemplateId?: string;
  title: string;
  description: string;
  severityLabel: string;
  triggeredAtYear: number;
  targetColonyId?: ColonyBodyId;
  targetColonyName?: string;
  leftChoice: CrisisChoice;
  rightChoice: CrisisChoice;
}

export interface CrisisResolutionResult {
  nextResources: PlanetResources;
  nextResourceCaps: PlanetResources;
  nextStability: number;
  nextColonies: Colony[];
  lostColony: Colony | null;
  populationLost: number;
  outcomeSummary: string;
}

const RESOURCE_KEYS: ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];

export function getRequiredEnergyForPopulation(population: number): number {
  return Math.max(20, Math.round(population * 0.25));
}

export function getPopulationEnergyUpkeep(population: number): number {
  return Math.floor(Math.max(0, population) / 60);
}

export function generateCrisisEvent(
  planet: PlanetState,
  colonies: Colony[],
  seedSkin: SeedSkin,
  year: number,
  recentDecisionIds: ReadonlyArray<string> = [],
  seedIndex?: number,
  preferredTemplateId?: string | null,
): CrisisEvent {
  const energyName = seedSkin.variables.energy.name;
  const popName = seedSkin.variables.population.name;
  const powerName = seedSkin.variables.power.name;
  const wisdomName = seedSkin.variables.wisdom.name;

  const requiredEnergy = getRequiredEnergyForPopulation(planet.resources.population);
  const hasEnergyShortage = planet.resources.energy < requiredEnergy + 15;
  const hasColonies = colonies.length > 0;
  const targetColony = hasColonies
    ? colonies[Math.floor(Math.random() * colonies.length)]
    : undefined;

  const candidates: Array<{ templateId: string; build: () => CrisisEvent }> = [];

  if (targetColony) {
    candidates.push({
      templateId: 'crisis_virus',
      build: () => ({
        id: `crisis_virus_${targetColony.id}_${year}_${Date.now()}`,
        decisionTemplateId: 'crisis_virus',
      title: `شیوع بیماری در مستعمره ${targetColony.name}!`,
      description: `بیماری ناشناخته‌ای در گنبدهای ${targetColony.name} پدید آمده است. با اقدام به‌موقع می‌توانید جلوی گسترش آن را بگیرید.`,
      severityLabel: 'بیماری فراگیر',
      triggeredAtYear: year,
      targetColonyId: targetColony.id,
      targetColonyName: targetColony.name,
      rightChoice: {
        label: 'قرنطینه و اعزام کاروان درمان',
        strategyHint: 'مهار پرهزینه برای نجات مستعمره',
        warningText: `نیازمند حداقل ۴۵ ${energyName}؛ در غیر این صورت حصار درمانی می‌شکند و مستعمره سقوط می‌کند.`,
        effects: { energy: -45, wisdom: -20 },
        populationLossPercent: 0.06,
        stabilityDelta: -4,
        requireResource: {
          key: 'energy',
          min: 45,
          failPopulationLossPercent: 0.32,
          failLoseColony: true,
          failMessage: `${energyName} برای حفظ حصار درمانی کافی نبود و مستعمره ${targetColony.name} سقوط کرد!`,
        },
      },
      leftChoice: {
        label: 'قطع ارتباط برای حفظ ذخایر پایتخت',
        strategyHint: 'حفظ منابع سیاره مادری به بهای از دست رفتن مستعمره',
        warningText: `هشدار: مستعمره ${targetColony.name} از دست می‌رود و بخشی از ${popName} آسیب می‌بیند.`,
        effects: { energy: 15, power: -15 },
        populationLossPercent: 0.22,
        stabilityDelta: -14,
        loseColony: true,
      },
    }),
    });

    candidates.push({
      templateId: 'crisis_reactor',
      build: () => ({
        id: `crisis_reactor_${targetColony.id}_${year}_${Date.now()}`,
        decisionTemplateId: 'crisis_reactor',
      title: `آشفتگی کوره انرژی در ${targetColony.name}!`,
      description: `کوره اصلی انرژی در ${targetColony.name} بیش از حد داغ شده است. استادکاران را بفرستید یا فشار را با ریسک بالا مهار کنید.`,
      severityLabel: 'آشفتگی کوره انرژی',
      triggeredAtYear: year,
      targetColonyId: targetColony.id,
      targetColonyName: targetColony.name,
      rightChoice: {
        label: 'اعزام استادکاران و آرام‌سازی کوره',
        strategyHint: 'حفظ مستعمره با صرف منابع',
        warningText: `مصرف ${energyName} و ${powerName} برای آرام‌سازی کوره؛ مستعمره حفظ می‌شود.`,
        effects: { energy: -50, power: -35, wisdom: 10 },
        populationLossPercent: 0.04,
        stabilityDelta: -3,
      },
      leftChoice: {
        label: 'تخلیه شتاب‌زده و فشار حداکثری',
        strategyHint: `ریسک بالا: نیازمند حداقل ۴۰۰ ${wisdomName}`,
        warningText: `اگر ${wisdomName} کمتر از ۴۰۰ باشد، کوره منفجر می‌شود و مستعمره ${targetColony.name} آسیب می‌بیند!`,
        effects: { energy: 35 },
        stabilityDelta: -10,
        requireResource: {
          key: 'wisdom',
          min: 400,
          failPopulationLossPercent: 0.28,
          failLoseColony: true,
          failMessage: `مهار کوره شکست خورد و مستعمره ${targetColony.name} ویران شد!`,
        },
      },
    }),
    });
  }

  if (hasEnergyShortage || candidates.length === 0) {
    candidates.push({
      templateId: 'crisis_uprising',
      build: () => ({
        id: `crisis_uprising_${year}_${Date.now()}`,
        decisionTemplateId: 'crisis_uprising',
      title: `ناآرامی در محله‌های ${planet.name}!`,
      description: `کاهش ذخایر ${energyName} آرامش محله‌های ${planet.name} را بر هم زده است. با تدبیر درست، دوباره صلح را برگردانید.`,
      severityLabel: 'ناآرامی محله‌ها',
      triggeredAtYear: year,
      rightChoice: {
        label: 'گشودن انبارها و پیمان با بزرگان محله',
        strategyHint: 'مصالحه برای حفظ آرامش مردم',
        warningText: `کاهش ${energyName} و ${powerName} اما حفظ جان اکثریت ${popName}.`,
        effects: { energy: -40, power: -30, wisdom: 15 },
        populationLossPercent: 0.05,
        stabilityDelta: -5,
      },
      leftChoice: {
        label: 'اعزام گارد شهر و تحمیل نظم آهنین',
        strategyHint: `نیازمند حداقل ۱۵۰ ${powerName} برای بازگرداندن نظم`,
        warningText: `در صورت کمبود ${powerName}، ناآرامی اوج می‌گیرد و ۴۰٪ ${popName} آسیب می‌بیند!`,
        effects: { wisdom: -35, power: 15 },
        populationLossPercent: 0.14,
        stabilityDelta: -15,
        requireResource: {
          key: 'power',
          min: 150,
          failPopulationLossPercent: 0.42,
          failLoseColony: false,
          failMessage: `گارد شهر نتوانست آشوب را مهار کند و ۴۲٪ از ${popName} آسیب دیدند!`,
        },
      },
    }),
    });
  }

  if (planet.resources.population >= 80) {
    candidates.push({
      templateId: 'crisis_famine_collapse',
      build: () => ({
        id: `crisis_famine_collapse_${year}_${Date.now()}`,
        decisionTemplateId: 'crisis_famine_collapse',
      title: `کمبود آذوقه در ${planet.name}!`,
      description: `رشد سریع ${popName} انبارهای شهر را خالی کرده است. برای بازگرداندن برکت و نجات مردم دست‌به‌کار شوید.`,
      severityLabel: 'کمبود آذوقه',
      triggeredAtYear: year,
      rightChoice: {
        label: 'گسیل همه ذخایر برای تأمین آذوقه',
        strategyHint: 'هزینه در منابع برای نجات مردم',
        warningText: `کاهش ${energyName}، ${powerName} و ${wisdomName}؛ اما جلوی آسیب به مردم گرفته می‌شود.`,
        effects: { energy: -55, power: -25, wisdom: -20 },
        populationLossPercent: 0.08,
        stabilityDelta: -4,
      },
      leftChoice: {
        label: 'حفظ دژ مرکزی و چشم‌پوشی از حاشیه',
        strategyHint: 'نگهداری ذخایر پایتخت به بهای آسیب سنگین',
        warningText: `هشدار: ۳۸٪ از ${popName} در اثر کمبود آذوقه آسیب می‌بینند!`,
        effects: { energy: 10, power: -10 },
        populationLossPercent: 0.38,
        stabilityDelta: -18,
      },
    }),
    });
  }

  candidates.push({
    templateId: 'crisis_mutiny',
    build: () => ({
      id: `crisis_mutiny_${year}_${Date.now()}`,
      decisionTemplateId: 'crisis_mutiny',
    title: `شورش سرداران مرزی در ${planet.name}!`,
    description: `شماری از سرداران مرزی ${planet.name} سر به شورش برداشته‌اند و چشم به خزانه دوخته‌اند. تدبیر به‌موقع آرامش را به شهر بازمی‌گرداند.`,
    severityLabel: 'آشوب مرزها',
    triggeredAtYear: year,
    targetColonyId: targetColony?.id,
    targetColonyName: targetColony?.name,
    rightChoice: {
      label: 'تجدید پیمان با بزرگان و پاسبانان شهر',
      strategyHint: `نیازمند حداقل ۱۲۰ ${wisdomName} برای آرام‌سازی بی‌درگیری`,
      warningText: `هزینه ${powerName} و ${wisdomName}؛ اگر ${wisdomName} کافی نباشد، آشوب ۳۵٪ ${popName} را به خطر می‌اندازد.`,
      effects: { power: -35, wisdom: -30 },
      populationLossPercent: 0.04,
      stabilityDelta: -4,
      requireResource: {
        key: 'wisdom',
        min: 120,
        failPopulationLossPercent: 0.35,
        failLoseColony: false,
        failMessage: `سرداران سرکش از شکاف پدیدآمده سود بردند و ۳۵٪ از ${popName} آسیب دیدند!`,
      },
    },
    leftChoice: {
      label: 'سازش موقت با سرداران سرکش',
      strategyHint: 'آرامش گذرا اما پرخطر برای آینده شهر',
      warningText: targetColony
        ? `هشدار: پس از سازش شکننده، مستعمره ${targetColony.name} و ۳۰٪ ${popName} در خطرند!`
        : `هشدار: پس از پیمان شکننده، ۳۰٪ از ${popName} آسیب می‌بیند و آرامش شهر فرو می‌ریزد!`,
      effects: { power: 20, wisdom: -45, energy: -30 },
      populationLossPercent: 0.3,
      stabilityDelta: -16,
      loseColony: Boolean(targetColony),
    },
  }),
  });

  const candidateIds = candidates.map((entry) => entry.templateId);
  if (typeof preferredTemplateId === 'string' && preferredTemplateId.trim().length > 0) {
    const preferredEntry = candidates.find(
      (entry) => entry.templateId === preferredTemplateId,
    );
    if (preferredEntry) {
      return preferredEntry.build();
    }
  }
  const resolvedSeed =
    typeof seedIndex === 'number' && Number.isFinite(seedIndex)
      ? seedIndex
      : Math.floor(Math.random() * Math.max(1, candidateIds.length));
  const { nextId } = selectNextNonRepeatingDecisionId(
    candidateIds,
    recentDecisionIds,
    resolvedSeed,
  );
  const selectedEntry =
    candidates.find((entry) => entry.templateId === nextId) ?? candidates[0];
  return selectedEntry.build();
}

export function resolveCrisisChoice(
  planet: PlanetState,
  colonies: Colony[],
  crisis: CrisisEvent,
  choice: CrisisChoice,
  seedSkin: SeedSkin,
): CrisisResolutionResult {
  const nextResources: PlanetResources = { ...planet.resources };
  let nextResourceCaps: PlanetResources = { ...planet.resourceCaps };

  for (const key of RESOURCE_KEYS) {
    const delta = choice.effects[key] ?? 0;
    nextResources[key] = Math.min(
      nextResourceCaps[key],
      Math.max(0, nextResources[key] + delta),
    );
  }

  let effectivePopLossPercent = choice.populationLossPercent ?? 0;
  let shouldLoseColony = Boolean(choice.loseColony);
  let failDetail = '';

  if (choice.requireResource) {
    const req = choice.requireResource;
    const availableBefore = planet.resources[req.key];
    if (availableBefore < req.min) {
      effectivePopLossPercent = Math.max(
        effectivePopLossPercent,
        req.failPopulationLossPercent,
      );
      if (req.failLoseColony) {
        shouldLoseColony = true;
      }
      failDetail = req.failMessage;
    }
  }

  let nextColonies = [...colonies];
  let lostColony: Colony | null = null;
  if (shouldLoseColony && nextColonies.length > 0) {
    const targetIndex = crisis.targetColonyId
      ? nextColonies.findIndex((c) => c.id === crisis.targetColonyId)
      : -1;
    const removeIndex = targetIndex >= 0 ? targetIndex : nextColonies.length - 1;
    lostColony = nextColonies[removeIndex];
    nextColonies = nextColonies.filter((_, idx) => idx !== removeIndex);

    const bodyCfg = getSolarBodyConfig(lostColony.id);
    if (bodyCfg) {
      nextResourceCaps = {
        ...nextResourceCaps,
        energy: Math.max(1500, nextResourceCaps.energy - bodyCfg.energyCapBonus),
        population: Math.max(1000, nextResourceCaps.population - bodyCfg.populationCapBonus),
      };
      nextResources.energy = Math.min(nextResources.energy, nextResourceCaps.energy);
      nextResources.population = Math.min(
        nextResources.population,
        nextResourceCaps.population,
      );
    }
  }

  let populationLost = 0;
  if (effectivePopLossPercent > 0 && nextResources.population > 0) {
    populationLost = Math.min(
      nextResources.population,
      Math.max(1, Math.round(nextResources.population * effectivePopLossPercent)),
    );
    nextResources.population = Math.max(0, nextResources.population - populationLost);
  }

  const nextStability = Math.min(
    100,
    Math.max(0, planet.stability + (choice.stabilityDelta ?? -5)),
  );

  const parts: string[] = [];
  if (failDetail) {
    parts.push(failDetail);
  } else {
    parts.push(`تصمیم «${choice.label}» اجرا شد.`);
  }
  if (lostColony && !failDetail.includes(lostColony.name)) {
    parts.push(`مستعمره «${lostColony.name}» از دست رفت!`);
  }
  if (populationLost > 0) {
    parts.push(`${populationLost} نفر از ${seedSkin.variables.population.name} تلف شدند.`);
  }

  return {
    nextResources,
    nextResourceCaps,
    nextStability,
    nextColonies,
    lostColony,
    populationLost,
    outcomeSummary: parts.join(' '),
  };
}

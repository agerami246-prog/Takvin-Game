export type MegastructureType =
  | 'dyson_sphere'
  | 'wormhole_gate'
  | 'space_elevator'
  | 'orbital_energy_ring';

export type MegastructureStage = 0 | 1 | 2 | 3 | 4;

export interface MegastructureState {
  id: string;
  type: MegastructureType;
  nameFa: string;
  descriptionFa: string;
  stage: MegastructureStage;
  maxStage: 4;
  active: boolean;
}

export interface MegastructureResourceBag {
  materials: number;
  energy: number;
  gold: number;
}

export interface MegastructureBonuses {
  energyPerTick: number;
  materialsPerTick: number;
  goldPerTick: number;
  fleetSpeedMultiplier: number;
  originEnergyCapBonus: number;
}

export interface AdvanceMegastructureResult {
  success: boolean;
  updatedStructure: MegastructureState;
  updatedResources: MegastructureResourceBag;
  costPaid: MegastructureResourceBag;
  reasonFa: string;
}

function safeNonNegative(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return fallback;
  }
  return Math.floor(num);
}

function clampStage(stage: unknown): MegastructureStage {
  const num = safeNonNegative(stage, 0);
  if (num >= 4) return 4;
  if (num === 3) return 3;
  if (num === 2) return 2;
  if (num === 1) return 1;
  return 0;
}

const BASE_COSTS: Record<MegastructureType, MegastructureResourceBag> = {
  dyson_sphere: { materials: 300, energy: 250, gold: 200 },
  wormhole_gate: { materials: 260, energy: 300, gold: 240 },
  space_elevator: { materials: 220, energy: 160, gold: 180 },
  orbital_energy_ring: { materials: 250, energy: 220, gold: 190 },
};

export function createInitialMegastructures(): MegastructureState[] {
  return [
    {
      id: 'mega_dyson_sphere',
      type: 'dyson_sphere',
      nameFa: 'کره دایسون',
      descriptionFa: 'مهار مستقیم تابش ستاره‌ای برای تولید عظیم انرژی و افزایش سقف انرژی مبدأ.',
      stage: 0,
      maxStage: 4,
      active: false,
    },
    {
      id: 'mega_wormhole_gate',
      type: 'wormhole_gate',
      nameFa: 'دروازه کرم‌چاله',
      descriptionFa: 'خم‌کردن بافت فضا-زمان برای افزایش چشمگیر سرعت ناوگان و جهش بین‌ستاره‌ای.',
      stage: 0,
      maxStage: 4,
      active: false,
    },
    {
      id: 'mega_space_elevator',
      type: 'space_elevator',
      nameFa: 'آسانسور فضایی',
      descriptionFa: 'انتقال کم‌هزینه مصالح و طلا میان سطح سیاره و مدارهای صنعتی بالا.',
      stage: 0,
      maxStage: 4,
      active: false,
    },
    {
      id: 'mega_orbital_energy_ring',
      type: 'orbital_energy_ring',
      nameFa: 'حلقه مداری انرژی مبدأ',
      descriptionFa: 'شبکه حلقوی متمرکز در مدار سیاره برای تثبیت و ارتقای ظرفیت انرژی مبدأ و بازده اقتصادی.',
      stage: 0,
      maxStage: 4,
      active: false,
    },
  ];
}

export function getMegastructureStageCost(
  structure: MegastructureState
): MegastructureResourceBag {
  const currentStage = clampStage(structure?.stage);
  if (currentStage >= 4) {
    return { materials: 0, energy: 0, gold: 0 };
  }

  const base = BASE_COSTS[structure.type] ?? BASE_COSTS.space_elevator;
  const nextStageMultiplier = currentStage + 1;

  return {
    materials: Math.floor(base.materials * nextStageMultiplier),
    energy: Math.floor(base.energy * nextStageMultiplier),
    gold: Math.floor(base.gold * nextStageMultiplier),
  };
}

export function advanceMegastructureStage(
  structure: MegastructureState,
  resources: MegastructureResourceBag
): AdvanceMegastructureResult {
  const currentStage = clampStage(structure.stage);
  const safeResources: MegastructureResourceBag = {
    materials: safeNonNegative(resources?.materials),
    energy: safeNonNegative(resources?.energy),
    gold: safeNonNegative(resources?.gold),
  };

  const normalizedStructure: MegastructureState = {
    ...structure,
    stage: currentStage,
    maxStage: 4,
    active: currentStage >= 1 ? Boolean(structure.active) : false,
  };

  if (currentStage >= 4) {
    return {
      success: false,
      updatedStructure: normalizedStructure,
      updatedResources: safeResources,
      costPaid: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'این ابرسازه به حداکثر مرحله ساخت (تکمیل نهایی) رسیده است.',
    };
  }

  const cost = getMegastructureStageCost(normalizedStructure);

  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedStructure: normalizedStructure,
      updatedResources: safeResources,
      costPaid: { materials: 0, energy: 0, gold: 0 },
      reasonFa: 'منابع کافی (مصالح، انرژی یا طلا) برای ارتقای مرحله ابرسازه وجود ندارد.',
    };
  }

  const nextStage = clampStage(currentStage + 1);
  const updatedStructure: MegastructureState = {
    ...normalizedStructure,
    stage: nextStage,
    active: true,
  };

  const updatedResources: MegastructureResourceBag = {
    materials: safeResources.materials - cost.materials,
    energy: safeResources.energy - cost.energy,
    gold: safeResources.gold - cost.gold,
  };

  return {
    success: true,
    updatedStructure,
    updatedResources,
    costPaid: cost,
    reasonFa:
      nextStage === 4
        ? `${structure.nameFa} به مرحله نهایی (۴ از ۴) رسید و کاملاً عملیاتی شد!`
        : `${structure.nameFa} با موفقیت به مرحله ${nextStage} از ۴ ارتقا یافت.`,
  };
}

export function toggleMegastructureActive(
  structure: MegastructureState
): MegastructureState {
  const currentStage = clampStage(structure.stage);
  if (currentStage < 1) {
    return {
      ...structure,
      stage: 0,
      maxStage: 4,
      active: false,
    };
  }

  return {
    ...structure,
    stage: currentStage,
    maxStage: 4,
    active: !structure.active,
  };
}

export function calculateMegastructureBonuses(
  structures: MegastructureState[]
): MegastructureBonuses {
  let energyPerTick = 0;
  let materialsPerTick = 0;
  let goldPerTick = 0;
  let fleetSpeedMultiplier = 1.0;
  let originEnergyCapBonus = 0;

  if (!Array.isArray(structures)) {
    return {
      energyPerTick,
      materialsPerTick,
      goldPerTick,
      fleetSpeedMultiplier,
      originEnergyCapBonus,
    };
  }

  for (const raw of structures) {
    if (!raw || !raw.active) continue;
    const stage = clampStage(raw.stage);
    if (stage < 1) continue;

    switch (raw.type) {
      case 'dyson_sphere': {
        energyPerTick += stage * 45;
        goldPerTick += stage * 10;
        originEnergyCapBonus += stage * 150;
        break;
      }
      case 'wormhole_gate': {
        energyPerTick += stage * 10;
        goldPerTick += stage * 15;
        fleetSpeedMultiplier += stage * 0.25;
        break;
      }
      case 'space_elevator': {
        materialsPerTick += stage * 35;
        goldPerTick += stage * 25;
        break;
      }
      case 'orbital_energy_ring': {
        energyPerTick += stage * 30;
        materialsPerTick += stage * 10;
        originEnergyCapBonus += stage * 200;
        break;
      }
    }
  }

  return {
    energyPerTick: Math.round(energyPerTick),
    materialsPerTick: Math.round(materialsPerTick),
    goldPerTick: Math.round(goldPerTick),
    fleetSpeedMultiplier: Number(fleetSpeedMultiplier.toFixed(2)),
    originEnergyCapBonus: Math.round(originEnergyCapBonus),
  };
}

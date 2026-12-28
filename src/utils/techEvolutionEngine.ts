export type TechBranch = 'weapons' | 'armor' | 'rare_tech';

export type TechRarity = 'common' | 'advanced' | 'rare' | 'mythic';

export interface TechResourceBag {
  materials: number;
  energy: number;
  gold: number;
}

export interface TechNodeState {
  id: string;
  branch: TechBranch;
  rarity: TechRarity;
  nameFa: string;
  descriptionFa: string;
  level: number;
  maxLevel: number;
  prerequisiteId?: string;
  baseCost: TechResourceBag;
}

export interface TechEvolutionBonuses {
  weaponPowerMultiplier: number;
  armorMitigationBonus: number;
  shieldEfficiencyBonus: number;
  resourceYieldMultiplier: number;
  rareTechCount: number;
}

export interface TechResearchResult {
  success: boolean;
  updatedNodes: TechNodeState[];
  updatedResources: TechResourceBag;
  costPaid: TechResourceBag;
  reasonFa: string;
}

function safeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function sanitizeLevel(level: number, maxLevel: number): { level: number; maxLevel: number } {
  const safeMax = Math.max(1, Math.floor(safeNonNegative(maxLevel, 1)));
  const safeLvl = clamp(Math.floor(safeNonNegative(level, 0)), 0, safeMax);
  return { level: safeLvl, maxLevel: safeMax };
}

function sanitizeBag(bag: TechResourceBag): TechResourceBag {
  return {
    materials: Math.floor(safeNonNegative(bag?.materials ?? 0, 0)),
    energy: Math.floor(safeNonNegative(bag?.energy ?? 0, 0)),
    gold: Math.floor(safeNonNegative(bag?.gold ?? 0, 0)),
  };
}

export function createInitialTechTree(): TechNodeState[] {
  return [
    {
      id: 'plasma_artillery',
      branch: 'weapons',
      rarity: 'common',
      nameFa: 'توپخانه پلاسما',
      descriptionFa: 'افزایش قدرت آتش پایه ناوگان با گوی‌های پلاسمای فشرده.',
      level: 0,
      maxLevel: 5,
      baseCost: { materials: 120, energy: 90, gold: 60 },
    },
    {
      id: 'quantum_disruptor_beam',
      branch: 'weapons',
      rarity: 'rare',
      nameFa: 'پرتو نابودگر کوانتومی',
      descriptionFa: 'شکافت پیوندهای اتمی زره دشمن با پرتوهای کوانتومی متمرکز.',
      level: 0,
      maxLevel: 5,
      prerequisiteId: 'plasma_artillery',
      baseCost: { materials: 240, energy: 200, gold: 140 },
    },
    {
      id: 'nanocomposite_armor',
      branch: 'armor',
      rarity: 'common',
      nameFa: 'زره نانوکامپوزیت',
      descriptionFa: 'کاهش آسیب وارده به بدنه با لایه‌های خودترمیم‌گر نانویی.',
      level: 0,
      maxLevel: 5,
      baseCost: { materials: 140, energy: 70, gold: 50 },
    },
    {
      id: 'phase_deflection_field',
      branch: 'armor',
      rarity: 'advanced',
      nameFa: 'میدان انحراف فازی',
      descriptionFa: 'افزایش بهره‌وری سپرهای انرژی با تغییر فاز امواج برخوردی.',
      level: 0,
      maxLevel: 5,
      prerequisiteId: 'nanocomposite_armor',
      baseCost: { materials: 210, energy: 190, gold: 130 },
    },
    {
      id: 'singularity_engine',
      branch: 'rare_tech',
      rarity: 'rare',
      nameFa: 'موتور تکینگی',
      descriptionFa: 'استخراج انرژی از ریزسیاه‌چاله‌های مهارشده برای جهش تولید منابع.',
      level: 0,
      maxLevel: 3,
      baseCost: { materials: 320, energy: 280, gold: 220 },
    },
    {
      id: 'dao_law_alignment',
      branch: 'rare_tech',
      rarity: 'mythic',
      nameFa: 'هم‌ترازی قوانین دائو',
      descriptionFa: 'همگام‌سازی فناوری تمدن با قوانین کیهانی برای تقویت همه‌جانبه.',
      level: 0,
      maxLevel: 3,
      prerequisiteId: 'singularity_engine',
      baseCost: { materials: 500, energy: 450, gold: 380 },
    },
  ];
}

export function isTechUnlocked(node: TechNodeState, allNodes: TechNodeState[]): boolean {
  if (!node) return false;
  if (!node.prerequisiteId) return true;
  const safeNodes = Array.isArray(allNodes) ? allNodes : [];
  const prereq = safeNodes.find((item) => item.id === node.prerequisiteId);
  if (!prereq) return false;
  const { level } = sanitizeLevel(prereq.level, prereq.maxLevel);
  return level >= 1;
}

export function getTechUpgradeCost(node: TechNodeState): TechResourceBag {
  if (!node) {
    return { materials: 0, energy: 0, gold: 0 };
  }
  const { level, maxLevel } = sanitizeLevel(node.level, node.maxLevel);
  if (level >= maxLevel) {
    return { materials: 0, energy: 0, gold: 0 };
  }
  const base = sanitizeBag(node.baseCost);
  const scale = 1 + level * 0.55;
  return {
    materials: Math.round(base.materials * scale),
    energy: Math.round(base.energy * scale),
    gold: Math.round(base.gold * scale),
  };
}

export function researchTechNode(
  nodes: TechNodeState[],
  nodeId: string,
  resources: TechResourceBag
): TechResearchResult {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeResources = sanitizeBag(resources);
  const zeroCost: TechResourceBag = { materials: 0, energy: 0, gold: 0 };

  const targetIndex = safeNodes.findIndex((n) => n.id === nodeId);
  if (targetIndex === -1) {
    return {
      success: false,
      updatedNodes: safeNodes,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'فناوری مورد نظر یافت نشد.',
    };
  }

  const target = safeNodes[targetIndex];
  const { level, maxLevel } = sanitizeLevel(target.level, target.maxLevel);

  if (!isTechUnlocked(target, safeNodes)) {
    return {
      success: false,
      updatedNodes: safeNodes,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'پیش‌نیاز این فناوری هنوز پژوهش نشده است.',
    };
  }

  if (level >= maxLevel) {
    return {
      success: false,
      updatedNodes: safeNodes,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'این فناوری به حداکثر سطح رسیده است.',
    };
  }

  const cost = getTechUpgradeCost({ ...target, level, maxLevel });
  if (
    safeResources.materials < cost.materials ||
    safeResources.energy < cost.energy ||
    safeResources.gold < cost.gold
  ) {
    return {
      success: false,
      updatedNodes: safeNodes,
      updatedResources: safeResources,
      costPaid: zeroCost,
      reasonFa: 'منابع کافی برای پژوهش این فناوری وجود ندارد.',
    };
  }

  const updatedResources: TechResourceBag = {
    materials: safeResources.materials - cost.materials,
    energy: safeResources.energy - cost.energy,
    gold: safeResources.gold - cost.gold,
  };

  const updatedNodes = safeNodes.map((node, idx) =>
    idx === targetIndex
      ? {
          ...node,
          level: level + 1,
          maxLevel,
        }
      : node
  );

  return {
    success: true,
    updatedNodes,
    updatedResources,
    costPaid: cost,
    reasonFa: `فناوری «${target.nameFa}» به سطح ${level + 1} ارتقا یافت.`,
  };
}

export function calculateTechEvolutionBonuses(nodes: TechNodeState[]): TechEvolutionBonuses {
  const safeNodes = Array.isArray(nodes) ? nodes : [];

  let weaponBonus = 0;
  let armorMitigation = 0;
  let shieldEfficiency = 0;
  let resourceBonus = 0;
  let rareTechCount = 0;

  for (const node of safeNodes) {
    if (!node) continue;
    const { level } = sanitizeLevel(node.level, node.maxLevel);
    if (level <= 0) continue;

    if (node.branch === 'weapons') {
      const perLevel = node.rarity === 'rare' || node.rarity === 'mythic' ? 0.14 : 0.08;
      weaponBonus += level * perLevel;
    } else if (node.branch === 'armor') {
      if (node.id === 'phase_deflection_field' || node.rarity === 'advanced') {
        shieldEfficiency += level * 0.07;
        armorMitigation += level * 0.03;
      } else {
        armorMitigation += level * 0.06;
        shieldEfficiency += level * 0.02;
      }
    } else if (node.branch === 'rare_tech') {
      rareTechCount += 1;
      const isMythic = node.rarity === 'mythic';
      resourceBonus += level * (isMythic ? 0.15 : 0.1);
      weaponBonus += level * (isMythic ? 0.08 : 0.04);
      shieldEfficiency += level * (isMythic ? 0.05 : 0.02);
      armorMitigation += level * (isMythic ? 0.04 : 0.02);
    }
  }

  return {
    weaponPowerMultiplier: Number((1 + clamp(weaponBonus, 0, 3)).toFixed(2)),
    armorMitigationBonus: Number(clamp(armorMitigation, 0, 0.5).toFixed(2)),
    shieldEfficiencyBonus: Number(clamp(shieldEfficiency, 0, 0.5).toFixed(2)),
    resourceYieldMultiplier: Number((1 + clamp(resourceBonus, 0, 3)).toFixed(2)),
    rareTechCount,
  };
}

export function getProjectedResourceGain(nodes: TechNodeState[]): TechResourceBag {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const bonuses = calculateTechEvolutionBonuses(safeNodes);

  let rawMaterials = 0;
  let rawEnergy = 0;
  let rawGold = 0;

  const rarityMultiplier: Record<TechRarity, number> = {
    common: 1,
    advanced: 1.4,
    rare: 2,
    mythic: 3,
  };

  for (const node of safeNodes) {
    if (!node) continue;
    const { level } = sanitizeLevel(node.level, node.maxLevel);
    if (level <= 0) continue;

    const rMult = rarityMultiplier[node.rarity] ?? 1;

    if (node.branch === 'weapons') {
      rawMaterials += level * 14 * rMult;
      rawEnergy += level * 18 * rMult;
      rawGold += level * 10 * rMult;
    } else if (node.branch === 'armor') {
      rawMaterials += level * 20 * rMult;
      rawEnergy += level * 14 * rMult;
      rawGold += level * 10 * rMult;
    } else if (node.branch === 'rare_tech') {
      rawMaterials += level * 32 * rMult;
      rawEnergy += level * 36 * rMult;
      rawGold += level * 28 * rMult;
    }
  }

  const yieldMult = bonuses.resourceYieldMultiplier;

  return {
    materials: Math.round(rawMaterials * yieldMult),
    energy: Math.round(rawEnergy * yieldMult),
    gold: Math.round(rawGold * yieldMult),
  };
}


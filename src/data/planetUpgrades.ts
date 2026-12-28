import type {
  PlanetResources,
  PlanetUpgradeLocationId,
  PlanetUpgradesState,
  ResourceKey,
} from '../types/game';

export const SPACESHIP_REQUIRED_WISDOM = 20000;
export const SPACESHIP_ENERGY_COST = 2500;
export const SPACESHIP_DIAMOND_COST = 150;
export const MAX_DEVICE_LEVEL = 10;

export type WorkshopDeviceId =
  | 'energy_reactor'
  | 'research_nexus'
  | 'bio_dome'
  | 'orbital_foundry';

export interface WorkshopDeviceConfig {
  id: WorkshopDeviceId;
  name: string;
  icon: string;
  description: string;
  targetResource: ResourceKey;
  rateBonusPerLevel: number;
  capBonusPerLevel: number;
  baseGoldCost: number;
  baseEnergyCost: number;
  baseDiamondCost: number;
}

export const WORKSHOP_DEVICES: readonly WorkshopDeviceConfig[] = [
  {
    id: 'energy_reactor',
    name: 'ماشین تولید انرژی کوانتومی',
    icon: '⚡',
    description: 'تولید خودکار منبع انرژی و افزایش ظرفیت ذخیره‌سازی در هر چرخه زمانی',
    targetResource: 'energy',
    rateBonusPerLevel: 5,
    capBonusPerLevel: 300,
    baseGoldCost: 350,
    baseEnergyCost: 140,
    baseDiamondCost: 15,
  },
  {
    id: 'research_nexus',
    name: 'مرکز تحقیقات و رصدخانه کیهانی',
    icon: '🔬',
    description: 'افزایش خودکار تولید دانش (خرد) برای رسیدن سریع‌تر به سفینه کهکشانی',
    targetResource: 'wisdom',
    rateBonusPerLevel: 4,
    capBonusPerLevel: 400,
    baseGoldCost: 450,
    baseEnergyCost: 180,
    baseDiamondCost: 20,
  },
  {
    id: 'bio_dome',
    name: 'گنبد زیستگاه و شبیه‌ساز حیات',
    icon: '🌿',
    description: 'تقویت زایش خودکار جمعیت و افزایش سقف اسکان شهروندان',
    targetResource: 'population',
    rateBonusPerLevel: 4,
    capBonusPerLevel: 300,
    baseGoldCost: 380,
    baseEnergyCost: 150,
    baseDiamondCost: 15,
  },
  {
    id: 'orbital_foundry',
    name: 'کارخانه تسلیحات و سپر سیاره‌ای',
    icon: '🛡️',
    description: 'تولید خودکار قدرت نظامی و استحکامات دفاعی در برابر مهاجمان فضایی',
    targetResource: 'power',
    rateBonusPerLevel: 4,
    capBonusPerLevel: 300,
    baseGoldCost: 420,
    baseEnergyCost: 165,
    baseDiamondCost: 18,
  },
] as const;

export const UPGRADE_LOCATIONS: ReadonlyArray<{
  id: PlanetUpgradeLocationId;
  label: string;
  title: string;
  icon: string;
  colonyMultiplier: number;
  requiredHomeDevices: number;
}> = [
  { id: 'home', label: 'سیاره مادری', title: 'سیاره مادری', icon: '🪐', colonyMultiplier: 1, requiredHomeDevices: 0 },
  { id: 'moon', label: 'مستعمره ماه', title: 'مستعمره ماه', icon: '🌙', colonyMultiplier: 1.25, requiredHomeDevices: 1 },
  { id: 'mars', label: 'مستعمره مریخ', title: 'مستعمره مریخ', icon: '🔴', colonyMultiplier: 1.5, requiredHomeDevices: 2 },
  { id: 'venus', label: 'مستعمره زهره', title: 'مستعمره زهره', icon: '🟡', colonyMultiplier: 1.35, requiredHomeDevices: 3 },
];

export function createEmptyPlanetUpgrades(): PlanetUpgradesState {
  return {
    home: {},
    moon: {},
    mars: {},
    venus: {},
  };
}

export function sanitizePlanetUpgrades(
  raw: PlanetUpgradesState | undefined,
): PlanetUpgradesState {
  const base = createEmptyPlanetUpgrades();
  if (!raw || typeof raw !== 'object') return base;

  const validDeviceIds = new Set<string>(WORKSHOP_DEVICES.map((d) => d.id));
  for (const loc of UPGRADE_LOCATIONS) {
    const locMap = raw[loc.id];
    if (locMap && typeof locMap === 'object') {
      const cleaned: Record<string, number> = {};
      for (const [devId, lvl] of Object.entries(locMap)) {
        if (validDeviceIds.has(devId) && typeof lvl === 'number' && Number.isFinite(lvl)) {
          const clamped = Math.min(MAX_DEVICE_LEVEL, Math.max(0, Math.floor(lvl)));
          if (clamped > 0) {
            cleaned[devId] = clamped;
          }
        }
      }
      base[loc.id] = cleaned;
    }
  }
  return base;
}

export function getDeviceLevel(
  upgrades: PlanetUpgradesState | undefined,
  locationId: PlanetUpgradeLocationId,
  deviceId: WorkshopDeviceId,
): number {
  if (!upgrades) return 0;
  const locMap = upgrades[locationId];
  if (!locMap) return 0;
  const raw = locMap[deviceId];
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.min(MAX_DEVICE_LEVEL, Math.max(0, Math.floor(raw)))
    : 0;
}

export function getTotalHomeDevicesCount(upgrades: PlanetUpgradesState | undefined): number {
  if (!upgrades || !upgrades.home) return 0;
  return Object.values(upgrades.home).reduce(
    (sum, lvl) => sum + (typeof lvl === 'number' && Number.isFinite(lvl) ? Math.max(0, lvl) : 0),
    0,
  );
}

export function getDeviceUpgradeCost(
  device: WorkshopDeviceConfig,
  currentLevel: number,
  locationId: PlanetUpgradeLocationId = 'home',
): { goldCost: number; energyCost: number; diamondCost: number } {
  const locConfig = UPGRADE_LOCATIONS.find((l) => l.id === locationId) ?? UPGRADE_LOCATIONS[0];
  const levelFactor = Math.pow(1.45, Math.max(0, currentLevel));
  const goldCost = Math.round(device.baseGoldCost * levelFactor * locConfig.colonyMultiplier);
  const energyCost = Math.round(device.baseEnergyCost * levelFactor * locConfig.colonyMultiplier);
  const diamondCost = Math.max(
    5,
    Math.round(device.baseDiamondCost * Math.pow(1.3, Math.max(0, currentLevel)) * locConfig.colonyMultiplier),
  );
  return { goldCost, energyCost, diamondCost };
}

export interface WorkshopBonuses {
  rates: PlanetResources;
  caps: PlanetResources;
  totalDevicesLevel: number;
}

export function calculateWorkshopBonuses(
  upgrades: PlanetUpgradesState | undefined,
): WorkshopBonuses {
  const rates: PlanetResources = {
    energy: 0,
    population: 0,
    power: 0,
    wisdom: 0,
  };
  const caps: PlanetResources = {
    energy: 0,
    population: 0,
    power: 0,
    wisdom: 0,
  };
  let totalDevicesLevel = 0;

  if (!upgrades) {
    return { rates, caps, totalDevicesLevel };
  }

  for (const loc of UPGRADE_LOCATIONS) {
    const locMap = upgrades[loc.id];
    if (!locMap) continue;
    for (const device of WORKSHOP_DEVICES) {
      const level = getDeviceLevel(upgrades, loc.id, device.id);
      if (level <= 0) continue;
      totalDevicesLevel += level;
      const rateAdd = Math.round(device.rateBonusPerLevel * level * loc.colonyMultiplier);
      const capAdd = Math.round(device.capBonusPerLevel * level * loc.colonyMultiplier);
      rates[device.targetResource] += rateAdd;
      caps[device.targetResource] += capAdd;
    }
  }

  return { rates, caps, totalDevicesLevel };
}

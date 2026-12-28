import type { ConcreteSeedId, VillagePlotState } from '../types/game';
import { toArchetypeSeedId } from '../config/seedSkins';

export const VILLAGE_COW_COUNT = 4;
export const COW_ENERGY_PER_TICK = 2;
export const FARM_LIVESTOCK_SYNERGY_PER_FARM = 2;

export interface DomesticLivestockBonus {
  cowCount: number;
  farmCount: number;
  cowBaseEnergy: number;
  farmSynergyEnergy: number;
  totalEnergyBonus: number;
}

export function calculateDomesticLivestockBonus(
  villagePlots?: VillagePlotState[],
): DomesticLivestockBonus {
  const farmCount = Array.isArray(villagePlots)
    ? villagePlots.filter((plot) => plot.kind === 'farm').length
    : 0;
  const cowBaseEnergy = VILLAGE_COW_COUNT * COW_ENERGY_PER_TICK;
  const farmSynergyEnergy = farmCount * FARM_LIVESTOCK_SYNERGY_PER_FARM;

  return {
    cowCount: VILLAGE_COW_COUNT,
    farmCount,
    cowBaseEnergy,
    farmSynergyEnergy,
    totalEnergyBonus: cowBaseEnergy + farmSynergyEnergy,
  };
}

export type TameableBeastKind =
  | 'deer'
  | 'desert_fox'
  | 'wolf'
  | 'seed_beast'
  | 'ice_titan'
  | 'phoenix';

export interface TameableBeastTarget {
  beastKey: string;
  localId: string;
  planetId: string;
  kind: TameableBeastKind;
  name: string;
  subtitle: string;
  emoji: string;
  powerBonus: number;
  goldCost: number;
  energyCost: number;
  diamondCost: number;
  isMythicSpecial?: boolean;
}

export interface BeastCostAndBonus {
  powerBonus: number;
  goldCost: number;
  energyCost: number;
  diamondCost: number;
  isMythicSpecial: boolean;
}

export function getTameableBeastStats(
  kind: TameableBeastKind,
  seedId?: ConcreteSeedId,
): BeastCostAndBonus {
  const archetype = seedId ? toArchetypeSeedId(seedId) : undefined;
  const isHellOrMythic = archetype === 'mythic' || archetype === 'apocalyptic';

  switch (kind) {
    case 'phoenix':
      return {
        powerBonus: 36,
        goldCost: 480,
        energyCost: 260,
        diamondCost: 8,
        isMythicSpecial: true,
      };
    case 'ice_titan':
      return {
        powerBonus: 28,
        goldCost: 380,
        energyCost: 220,
        diamondCost: 5,
        isMythicSpecial: true,
      };
    case 'seed_beast':
      return {
        powerBonus: isHellOrMythic ? 26 : 22,
        goldCost: 300,
        energyCost: 180,
        diamondCost: 2,
        isMythicSpecial: true,
      };
    case 'wolf':
      return {
        powerBonus: 16,
        goldCost: 200,
        energyCost: 120,
        diamondCost: 0,
        isMythicSpecial: false,
      };
    case 'desert_fox':
      return {
        powerBonus: 12,
        goldCost: 160,
        energyCost: 95,
        diamondCost: 0,
        isMythicSpecial: false,
      };
    case 'deer':
    default:
      return {
        powerBonus: 10,
        goldCost: 140,
        energyCost: 85,
        diamondCost: 0,
        isMythicSpecial: false,
      };
  }
}

export function buildBeastKey(planetId: string, localId: string): string {
  const cleanPlanet = planetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'home_planet';
  const cleanLocal = localId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'beast';
  return `${cleanPlanet}__${cleanLocal}`;
}

export function createPhoenixTameTarget(
  planetId: string,
  seedId?: ConcreteSeedId,
): TameableBeastTarget {
  const stats = getTameableBeastStats('phoenix', seedId);
  return {
    beastKey: buildBeastKey(planetId, 'volcano_phoenix'),
    localId: 'volcano_phoenix',
    planetId,
    kind: 'phoenix',
    name: 'ققنوس آتشین آتشفشان',
    subtitle: 'موجود افسانه‌ای فراز دهانه گدازان · همراه رزمی قدرتمند قهرمان',
    emoji: '🔥',
    ...stats,
  };
}

export function createIceTitanTameTarget(
  planetId: string,
  index: number,
  seedId?: ConcreteSeedId,
): TameableBeastTarget {
  const localId = `ice_titan_${index}`;
  const stats = getTameableBeastStats('ice_titan', seedId);
  return {
    beastKey: buildBeastKey(planetId, localId),
    localId,
    planetId,
    kind: 'ice_titan',
    name: 'نگهبان تایتان یخی',
    subtitle: 'غول باستانی فلات قطبی · سپر و هم‌رزم شکست‌ناپذیر',
    emoji: '🧊',
    ...stats,
  };
}

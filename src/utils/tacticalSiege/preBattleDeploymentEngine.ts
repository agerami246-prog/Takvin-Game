/**
 * @file preBattleDeploymentEngine.ts
 * @description Roadmap 5 — Wave 4, Phase 16 (Global Phase 196/200):
 * Pre-battle deployment planner allowing players to position squads, siege weapons,
 * and heroes across 3 entry zones (south_center, west_flank, east_flank) before attack.
 */

import type { TacticalFormationId, TacticalUnitClassId } from './armyFormationEngine';
import type { SiegeAssetId } from './siegeWeaponBeastEngine';
import type { HunterRankTier } from './tacticalHeroAbilityEngine';

export const TACTICAL_SIEGE_DEPLOYMENT_STORAGE_PREFIX =
  'takvin_tactical_siege_deployment_v1_' as const;

export type DeploymentZoneId = 'south_center' | 'west_flank' | 'east_flank';

export interface DeploymentZoneSpec {
  readonly id: DeploymentZoneId;
  readonly labelFa: string;
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly facingRad: number;
}

export const DEPLOYMENT_ZONES: Readonly<Record<DeploymentZoneId, DeploymentZoneSpec>> =
  Object.freeze({
    south_center: Object.freeze({
      id: 'south_center',
      labelFa: 'جبهه جنوبی (روبه‌روی دروازه اصلی)',
      anchorX: 32,
      anchorZ: 54,
      facingRad: Math.PI,
    }),
    west_flank: Object.freeze({
      id: 'west_flank',
      labelFa: 'جناح غربی (مسیر دور زدن بارو)',
      anchorX: 10,
      anchorZ: 34,
      facingRad: Math.PI * 0.5,
    }),
    east_flank: Object.freeze({
      id: 'east_flank',
      labelFa: 'جناح شرقی (تپه کمانداران و سواره)',
      anchorX: 54,
      anchorZ: 34,
      facingRad: -Math.PI * 0.5,
    }),
  });

export interface DeployedSquadSlot {
  readonly squadId: string;
  readonly unitClass: TacticalUnitClassId;
  readonly count: number;
  zone: DeploymentZoneId;
  formation: TacticalFormationId;
}

export interface DeployedHeroSlot {
  readonly heroId: string;
  readonly nameFa: string;
  readonly rank: HunterRankTier;
  zone: DeploymentZoneId;
}

export interface PreBattleDeploymentPlan {
  readonly schemaVersion: 2;
  readonly cityTier: number;
  readonly squads: DeployedSquadSlot[];
  readonly heroes: DeployedHeroSlot[];
  readonly siegeAssets: Array<{ readonly assetId: SiegeAssetId; zone: DeploymentZoneId }>;
  readonly totalAttackerUnits: number;
}

export function createAutoDeploymentPlan(input: {
  readonly cityTier?: number;
  readonly infantryCount?: number;
  readonly archerCount?: number;
  readonly cavalryCount?: number;
  readonly siegeCount?: number;
  readonly includeDragon?: boolean;
  readonly includePhoenix?: boolean;
}): PreBattleDeploymentPlan {
  const cityTier = Math.max(1, Math.min(10, Math.round(input.cityTier ?? 3)));
  const infantry = Math.max(0, Math.min(200, Math.round(input.infantryCount ?? 120)));
  const archer = Math.max(0, Math.min(150, Math.round(input.archerCount ?? 80)));
  const cavalry = Math.max(0, Math.min(120, Math.round(input.cavalryCount ?? 60)));
  const siege = Math.max(0, Math.min(30, Math.round(input.siegeCount ?? 20)));

  const squads: DeployedSquadSlot[] = [
    {
      squadId: 'sq_infantry',
      unitClass: 'infantry',
      count: infantry,
      zone: 'south_center',
      formation: 'shield_wall',
    },
    {
      squadId: 'sq_archer',
      unitClass: 'archer',
      count: archer,
      zone: 'east_flank',
      formation: 'encirclement',
    },
    {
      squadId: 'sq_cavalry',
      unitClass: 'cavalry',
      count: cavalry,
      zone: 'west_flank',
      formation: 'flank_strike',
    },
    {
      squadId: 'sq_siege',
      unitClass: 'siege',
      count: siege,
      zone: 'south_center',
      formation: 'wedge',
    },
  ];

  const heroes: DeployedHeroSlot[] = [
    { heroId: 'hero_vanguard', nameFa: 'پهلوان رستم دستان', rank: 'S', zone: 'south_center' },
    { heroId: 'hero_flank', nameFa: 'سردار کیهان‌نورد', rank: 'A', zone: 'west_flank' },
  ];

  const siegeAssets: Array<{ readonly assetId: SiegeAssetId; zone: DeploymentZoneId }> = [
    { assetId: 'battering_ram', zone: 'south_center' },
    { assetId: 'catapult', zone: 'east_flank' },
  ];
  if (input.includePhoenix !== false) {
    siegeAssets.push({ assetId: 'phoenix', zone: 'south_center' });
  }
  if (input.includeDragon !== false) {
    siegeAssets.push({ assetId: 'dragon', zone: 'west_flank' });
  }

  return {
    schemaVersion: 2,
    cityTier,
    squads,
    heroes,
    siegeAssets,
    totalAttackerUnits: infantry + archer + cavalry + siege,
  };
}

export function reassignSquadDeploymentZone(
  plan: PreBattleDeploymentPlan,
  squadId: string,
  newZone: DeploymentZoneId,
): boolean {
  const squad = plan.squads.find((s) => s.squadId === squadId);
  if (!squad) return false;
  squad.zone = newZone;
  return true;
}

export function buildTacticalDeploymentStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_DEPLOYMENT_STORAGE_PREFIX}${safeId}`;
}

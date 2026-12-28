/**
 * @file siegeWeaponBeastEngine.ts
 * @description Roadmap 5 — Wave 2, Phase 10 (Global Phase 190/200):
 * Siege weapons (catapult, battering_ram) and tamed mythic aerial beasts (phoenix, dragon)
 * with gate breach multipliers, aerial wall-bypass attacks, compact InstancedMesh blueprints,
 * and balanced anti-Power-Creep cooldowns.
 */

import {
  applyGateDamage,
  type CityFortificationState,
} from './cityFortificationEngine';
import type { SiegeFlankId, TacticalSiegeMapGrid } from './tacticalSiegeMapEngine';

export const TACTICAL_SIEGE_WEAPONS_BEASTS_STORAGE_PREFIX =
  'takvin_tactical_siege_weapons_beasts_v1_' as const;

export type SiegeAssetId = 'catapult' | 'battering_ram' | 'phoenix' | 'dragon';
export type SiegeAssetCategory = 'siege_weapon' | 'mythic_beast';

export interface SiegeAssetProfile {
  readonly id: SiegeAssetId;
  readonly category: SiegeAssetCategory;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly isAerial: boolean;
  readonly ignoresWalls: boolean;
  readonly rangeMeters: number;
  readonly gateDamage: number;
  readonly areaUnitDamage: number;
  readonly moraleImpact: number;
  readonly reloadSec: number;
  /** Compact mesh silhouette key consumed by Wave 3 InstancedMesh renderer */
  readonly instanceBlueprintId: string;
}

export const SIEGE_ASSET_PROFILES: Readonly<Record<SiegeAssetId, SiegeAssetProfile>> =
  Object.freeze({
    catapult: Object.freeze({
      id: 'catapult',
      category: 'siege_weapon',
      labelFa: 'منجنیق سنگ‌انداز',
      labelEn: 'Stone Catapult',
      isAerial: false,
      ignoresWalls: false,
      rangeMeters: 24,
      gateDamage: 185,
      areaUnitDamage: 48,
      moraleImpact: -10,
      reloadSec: 6.5,
      instanceBlueprintId: 'siege_catapult_lowpoly_v1',
    }),
    battering_ram: Object.freeze({
      id: 'battering_ram',
      category: 'siege_weapon',
      labelFa: 'دژکوب آهنین',
      labelEn: 'Iron Battering Ram',
      isAerial: false,
      ignoresWalls: false,
      rangeMeters: 2.5,
      gateDamage: 320,
      areaUnitDamage: 15,
      moraleImpact: -14,
      reloadSec: 5.0,
      instanceBlueprintId: 'siege_ram_lowpoly_v1',
    }),
    phoenix: Object.freeze({
      id: 'phoenix',
      category: 'mythic_beast',
      labelFa: 'ققنوس آتشین (سیمرغ)',
      labelEn: 'Mythic Phoenix',
      isAerial: true,
      ignoresWalls: true,
      rangeMeters: 28,
      gateDamage: 110,
      areaUnitDamage: 72,
      moraleImpact: 18, // positive = lifts ally morale
      reloadSec: 12.0,
      instanceBlueprintId: 'beast_phoenix_lowpoly_v1',
    }),
    dragon: Object.freeze({
      id: 'dragon',
      category: 'mythic_beast',
      labelFa: 'اژدهای کهن',
      labelEn: 'Elder Dragon',
      isAerial: true,
      ignoresWalls: true,
      rangeMeters: 26,
      gateDamage: 240,
      areaUnitDamage: 95,
      moraleImpact: -24, // negative = shocks enemy morale
      reloadSec: 15.0,
      instanceBlueprintId: 'beast_dragon_lowpoly_v1',
    }),
  });

export interface ActiveSiegeAssetUnit {
  readonly uid: string;
  readonly assetId: SiegeAssetId;
  x: number;
  z: number;
  altitude: number;
  cooldownSec: number;
  shotsFired: number;
}

export function createActiveSiegeAsset(
  uid: string,
  assetId: SiegeAssetId,
  x: number,
  z: number,
): ActiveSiegeAssetUnit {
  const profile = SIEGE_ASSET_PROFILES[assetId];
  return {
    uid,
    assetId,
    x,
    z,
    altitude: profile.isAerial ? 9.5 : 0,
    cooldownSec: 0,
    shotsFired: 0,
  };
}

export function executeSiegeAssetStrike(
  unit: ActiveSiegeAssetUnit,
  fortification: CityFortificationState,
  map: TacticalSiegeMapGrid,
  targetGateId: Exclude<SiegeFlankId, 'central_plaza'>,
): {
  readonly fired: boolean;
  readonly gateDamageApplied: number;
  readonly breachJustOpened: boolean;
  readonly areaUnitDamage: number;
  readonly moraleImpact: number;
  readonly map: TacticalSiegeMapGrid;
  readonly barkFa: string;
} {
  const profile = SIEGE_ASSET_PROFILES[unit.assetId];
  if (unit.cooldownSec > 0) {
    return {
      fired: false,
      gateDamageApplied: 0,
      breachJustOpened: false,
      areaUnitDamage: 0,
      moraleImpact: 0,
      map,
      barkFa: `${profile.labelFa} در حال بارگذاری مجدد است.`,
    };
  }

  unit.cooldownSec = profile.reloadSec;
  unit.shotsFired += 1;

  const gateResult = applyGateDamage(
    fortification,
    map,
    targetGateId,
    profile.gateDamage,
    true,
  );

  const barkFa = gateResult.breachJustOpened
    ? `${profile.labelFa} دروازه را در هم شکست و راه نفوذ گشوده شد!`
    : profile.isAerial
      ? `${profile.labelFa} از فراز بارو یورش هوایی خود را فرود آورد!`
      : `${profile.labelFa} ضربه سنگینی به استحکامات دروازه وارد کرد!`;

  return {
    fired: true,
    gateDamageApplied: gateResult.damageApplied,
    breachJustOpened: gateResult.breachJustOpened,
    areaUnitDamage: profile.areaUnitDamage,
    moraleImpact: profile.moraleImpact,
    map: gateResult.map,
    barkFa,
  };
}

export function tickSiegeAssetCooldowns(
  units: readonly ActiveSiegeAssetUnit[],
  dtSec: number,
): void {
  const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(5, dtSec)) : 0;
  for (let i = 0; i < units.length; i++) {
    units[i].cooldownSec = Math.max(0, units[i].cooldownSec - dt);
  }
}

export function buildTacticalWeaponsBeastsStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_WEAPONS_BEASTS_STORAGE_PREFIX}${safeId}`;
}

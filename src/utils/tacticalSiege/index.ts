/**
 * @file index.ts
 * @description Barrel exports & phase pointers for Roadmap 5 — Tactical Siege & City Command (20/20 — 100% Complete).
 */

export const TACTICAL_SIEGE_ROADMAP_TOTAL_PHASES = 20 as const;
export const TACTICAL_SIEGE_ROADMAP_CURRENT_PHASE = 20 as const;
export const TACTICAL_SIEGE_GLOBAL_PHASE_NUMBER = 200 as const;

export * from './tacticalSiegeMapEngine';
export * from './armyFormationEngine';
export * from './tacticalFlowFieldEngine';
export * from './tacticalCombatResolverEngine';
export * from './cityFortificationEngine';
export * from './commanderOrderEngine';
export * from './tacticalSelectionInputEngine';
export * from './cityDefenderAiEngine';
export * from './tacticalHeroAbilityEngine';
export * from './siegeWeaponBeastEngine';
export * from './instancedArmyBattleRenderer';
export * from './tacticalVfxPoolEngine';
export * from './tacticalCameraRigEngine';
export * from './preBattleDeploymentEngine';
export * from './siegeAutoResolveEngine';
export * from './siegeOutcomeCampaignEngine';
export * from './battleAfterActionReportEngine';
export * from './tacticalSiegeFinalStressAudit';

import { TACTICAL_SIEGE_MAP_STORAGE_PREFIX } from './tacticalSiegeMapEngine';
import { TACTICAL_SIEGE_FORMATION_STORAGE_PREFIX } from './armyFormationEngine';
import { TACTICAL_SIEGE_FLOW_STORAGE_PREFIX } from './tacticalFlowFieldEngine';
import { TACTICAL_SIEGE_COMBAT_STORAGE_PREFIX } from './tacticalCombatResolverEngine';
import { TACTICAL_SIEGE_FORTIFICATION_STORAGE_PREFIX } from './cityFortificationEngine';
import { TACTICAL_SIEGE_ORDERS_STORAGE_PREFIX } from './commanderOrderEngine';
import { TACTICAL_SIEGE_INPUT_STORAGE_PREFIX } from './tacticalSelectionInputEngine';
import { TACTICAL_SIEGE_DEFENDER_AI_STORAGE_PREFIX } from './cityDefenderAiEngine';
import { TACTICAL_SIEGE_HERO_ABILITIES_STORAGE_PREFIX } from './tacticalHeroAbilityEngine';
import { TACTICAL_SIEGE_WEAPONS_BEASTS_STORAGE_PREFIX } from './siegeWeaponBeastEngine';
import { TACTICAL_SIEGE_RENDERER_STORAGE_PREFIX } from './instancedArmyBattleRenderer';
import { TACTICAL_SIEGE_VFX_STORAGE_PREFIX } from './tacticalVfxPoolEngine';
import { TACTICAL_SIEGE_CAMERA_STORAGE_PREFIX } from './tacticalCameraRigEngine';
import { TACTICAL_SIEGE_DEPLOYMENT_STORAGE_PREFIX } from './preBattleDeploymentEngine';
import { TACTICAL_SIEGE_AUTORESOLVE_STORAGE_PREFIX } from './siegeAutoResolveEngine';
import { TACTICAL_SIEGE_CAMPAIGN_STORAGE_PREFIX } from './siegeOutcomeCampaignEngine';
import { TACTICAL_SIEGE_AAR_STORAGE_PREFIX } from './battleAfterActionReportEngine';
import { TACTICAL_SIEGE_STRESS_STORAGE_PREFIX } from './tacticalSiegeFinalStressAudit';

export const TACTICAL_SIEGE_WAVES_1_TO_2_STORAGE_PREFIXES: readonly string[] = Object.freeze([
  TACTICAL_SIEGE_MAP_STORAGE_PREFIX,
  TACTICAL_SIEGE_FORMATION_STORAGE_PREFIX,
  TACTICAL_SIEGE_FLOW_STORAGE_PREFIX,
  TACTICAL_SIEGE_COMBAT_STORAGE_PREFIX,
  TACTICAL_SIEGE_FORTIFICATION_STORAGE_PREFIX,
  TACTICAL_SIEGE_ORDERS_STORAGE_PREFIX,
  TACTICAL_SIEGE_INPUT_STORAGE_PREFIX,
  TACTICAL_SIEGE_DEFENDER_AI_STORAGE_PREFIX,
  TACTICAL_SIEGE_HERO_ABILITIES_STORAGE_PREFIX,
  TACTICAL_SIEGE_WEAPONS_BEASTS_STORAGE_PREFIX,
]);

export const TACTICAL_SIEGE_WAVES_3_TO_4_STORAGE_PREFIXES: readonly string[] = Object.freeze([
  TACTICAL_SIEGE_RENDERER_STORAGE_PREFIX,
  TACTICAL_SIEGE_VFX_STORAGE_PREFIX,
  TACTICAL_SIEGE_CAMERA_STORAGE_PREFIX,
  TACTICAL_SIEGE_DEPLOYMENT_STORAGE_PREFIX,
  TACTICAL_SIEGE_AUTORESOLVE_STORAGE_PREFIX,
  TACTICAL_SIEGE_CAMPAIGN_STORAGE_PREFIX,
  TACTICAL_SIEGE_AAR_STORAGE_PREFIX,
  TACTICAL_SIEGE_STRESS_STORAGE_PREFIX,
]);

export const TACTICAL_SIEGE_ALL_STORAGE_PREFIXES: readonly string[] = Object.freeze([
  ...TACTICAL_SIEGE_WAVES_1_TO_2_STORAGE_PREFIXES,
  ...TACTICAL_SIEGE_WAVES_3_TO_4_STORAGE_PREFIXES,
]);

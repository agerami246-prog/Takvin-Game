/**
 * @file siegeAutoResolveEngine.ts
 * @description Roadmap 5 — Wave 4, Phase 17 (Global Phase 197/200):
 * Transparent pre-battle choice between Live Field Command (`live_command`)
 * and deterministic Auto-Resolve (`auto_resolve`), giving Live Command a genuine
 * tactical casualty-reduction reward while keeping Auto-Resolve fast and fair.
 */

import type { PreBattleDeploymentPlan } from './preBattleDeploymentEngine';
import { TACTICAL_UNIT_CLASSES } from './armyFormationEngine';
import { HUNTER_RANK_TACTICAL_MULTIPLIERS } from './tacticalHeroAbilityEngine';

export const TACTICAL_SIEGE_AUTORESOLVE_STORAGE_PREFIX =
  'takvin_tactical_siege_autoresolve_v1_' as const;

export type SiegeCommandMode = 'live_command' | 'auto_resolve';
export type SiegeRiskBandId = 'low_risk' | 'balanced' | 'high_risk';

export interface SiegePowerForecast {
  readonly attackerPower: number;
  readonly defenderPower: number;
  readonly powerRatio: number;
  readonly winProbabilityPct: number;
  readonly riskBand: SiegeRiskBandId;
  readonly riskLabelFa: string;
  readonly estimatedAutoResolveCasualtyPct: number;
  readonly estimatedLiveCommandCasualtyPct: number;
}

export interface AutoResolveBattleResult {
  readonly mode: 'auto_resolve';
  readonly victory: boolean;
  readonly attackerCasualties: number;
  readonly defenderCasualties: number;
  readonly gateBreached: boolean;
  readonly finalAttackerMorale: number;
  readonly finalDefenderMorale: number;
  readonly durationSecSimulated: number;
  readonly summaryFa: string;
}

export function computeSiegePowerForecast(
  plan: PreBattleDeploymentPlan,
  defenderGarrisonUnits: number,
  fortificationTier: number,
): SiegePowerForecast {
  let attackerPower = 0;
  for (const sq of plan.squads) {
    const prof = TACTICAL_UNIT_CLASSES[sq.unitClass];
    attackerPower += sq.count * (prof.attack + prof.defense * 0.65);
  }
  for (const hero of plan.heroes) {
    attackerPower += 180 * (HUNTER_RANK_TACTICAL_MULTIPLIERS[hero.rank] ?? 1);
  }
  attackerPower += plan.siegeAssets.length * 240;

  const safeGarrison = Math.max(10, Math.round(defenderGarrisonUnits));
  const safeTier = Math.max(1, Math.min(10, Math.round(fortificationTier)));
  const defenderPower = safeGarrison * 24 + safeTier * 360;

  const powerRatio = attackerPower / Math.max(1, defenderPower);
  const winProbabilityPct = Math.round(Math.max(8, Math.min(96, powerRatio * 55)));

  const riskBand: SiegeRiskBandId =
    powerRatio >= 1.35 ? 'low_risk' : powerRatio >= 0.9 ? 'balanced' : 'high_risk';
  const riskLabelFa =
    riskBand === 'low_risk' ? 'کم‌خطر' : riskBand === 'balanced' ? 'متعادل' : 'پرخطر';

  const estimatedAutoResolveCasualtyPct = Math.round(
    Math.max(8, Math.min(68, 42 / Math.max(0.45, powerRatio))),
  );
  // Live command rewards tactical micro with ~25% lower casualties
  const estimatedLiveCommandCasualtyPct = Math.max(
    4,
    Math.round(estimatedAutoResolveCasualtyPct * 0.75),
  );

  return {
    attackerPower: Math.round(attackerPower),
    defenderPower: Math.round(defenderPower),
    powerRatio: Number(powerRatio.toFixed(2)),
    winProbabilityPct,
    riskBand,
    riskLabelFa,
    estimatedAutoResolveCasualtyPct,
    estimatedLiveCommandCasualtyPct,
  };
}

export function runDeterministicAutoResolve(
  plan: PreBattleDeploymentPlan,
  defenderGarrisonUnits: number,
  fortificationTier: number,
  seedInput = 197,
): AutoResolveBattleResult {
  const forecast = computeSiegePowerForecast(plan, defenderGarrisonUnits, fortificationTier);
  const hash = ((Math.abs(Math.floor(seedInput)) * 2654435761) >>> 0) % 100;
  const victory = forecast.powerRatio >= 1.05 || hash < forecast.winProbabilityPct;

  const attCasualtyRatio = victory
    ? forecast.estimatedAutoResolveCasualtyPct / 100
    : Math.min(0.72, (forecast.estimatedAutoResolveCasualtyPct + 18) / 100);
  const attackerCasualties = Math.min(
    plan.totalAttackerUnits,
    Math.max(0, Math.round(plan.totalAttackerUnits * attCasualtyRatio)),
  );
  const defenderCasualties = victory
    ? Math.max(1, Math.round(defenderGarrisonUnits * 0.85))
    : Math.round(defenderGarrisonUnits * 0.42);

  return {
    mode: 'auto_resolve',
    victory,
    attackerCasualties,
    defenderCasualties,
    gateBreached: victory,
    finalAttackerMorale: victory ? 78 : 22,
    finalDefenderMorale: victory ? 14 : 68,
    durationSecSimulated: Math.round(45 + fortificationTier * 8),
    summaryFa: victory
      ? 'محاسبه سریع با فتح دروازه و تسلیم پادگان شهر به پایان رسید.'
      : 'مدافعان بارو یورش خودکار را مهار کردند؛ فرماندهی زنده شانس پیروزی بیشتری دارد.',
  };
}

export function buildTacticalAutoResolveStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_AUTORESOLVE_STORAGE_PREFIX}${safeId}`;
}

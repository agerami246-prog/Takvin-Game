/**
 * @file battleAfterActionReportEngine.ts
 * @description Roadmap 5 — Wave 4, Phase 19 (Global Phase 199/200):
 * Comprehensive After-Action Report (AAR) summarizing per-squad performance,
 * top damage dealer, morale status, MVP Hero («پهلوان برتر میدان»),
 * and concise Persian mythic summary (<= 2 lines for mobile).
 */

import type { TacticalUnitClassId } from './armyFormationEngine';
import { TACTICAL_UNIT_CLASSES } from './armyFormationEngine';
import { getMoraleBand, getMoraleBandLabelFa } from './tacticalCombatResolverEngine';
import type { SiegeLootGrant } from './siegeOutcomeCampaignEngine';

export const TACTICAL_SIEGE_AAR_STORAGE_PREFIX = 'takvin_tactical_siege_aar_v1_' as const;

export interface SquadBattleStats {
  readonly squadId: string;
  readonly unitClass: TacticalUnitClassId;
  readonly labelFa: string;
  readonly deployed: number;
  readonly survived: number;
  readonly casualties: number;
  readonly damageDealt: number;
  readonly kills: number;
}

export interface HeroBattleStats {
  readonly heroId: string;
  readonly nameFa: string;
  readonly damageDealt: number;
  readonly abilitiesCast: number;
  readonly moraleRestored: number;
}

export interface BattleAfterActionReport {
  readonly schemaVersion: 2;
  readonly victory: boolean;
  readonly cityNameFa: string;
  readonly durationSec: number;
  readonly finalAttackerMorale: number;
  readonly moraleBandLabelFa: string;
  readonly squadBreakdown: readonly SquadBattleStats[];
  readonly topDamageSquadLabelFa: string;
  readonly topDamageValue: number;
  readonly mvpHeroNameFa: string;
  readonly mvpHeroScore: number;
  readonly loot: SiegeLootGrant;
  readonly epicSummaryFa: string;
}

export function buildBattleAfterActionReport(input: {
  readonly victory: boolean;
  readonly cityNameFa: string;
  readonly durationSec: number;
  readonly finalAttackerMorale: number;
  readonly squads: readonly Omit<SquadBattleStats, 'labelFa' | 'casualties'>[];
  readonly heroes: readonly HeroBattleStats[];
  readonly loot: SiegeLootGrant;
}): BattleAfterActionReport {
  const squadBreakdown: SquadBattleStats[] = input.squads.map((sq) => {
    const survived = Math.max(0, Math.min(sq.deployed, sq.survived));
    return {
      ...sq,
      survived,
      casualties: Math.max(0, sq.deployed - survived),
      labelFa: TACTICAL_UNIT_CLASSES[sq.unitClass].labelFa,
    };
  });

  let topSquad = squadBreakdown[0];
  for (let i = 1; i < squadBreakdown.length; i++) {
    if (squadBreakdown[i].damageDealt > (topSquad?.damageDealt ?? -1)) {
      topSquad = squadBreakdown[i];
    }
  }

  let mvpHero = input.heroes[0];
  let mvpScore = -1;
  for (let i = 0; i < input.heroes.length; i++) {
    const h = input.heroes[i];
    const score = h.damageDealt + h.moraleRestored * 12 + h.abilitiesCast * 150;
    if (score > mvpScore) {
      mvpScore = score;
      mvpHero = h;
    }
  }

  const moraleBand = getMoraleBand(input.finalAttackerMorale);
  const moraleBandLabelFa = getMoraleBandLabelFa(moraleBand);

  const epicSummaryFa = input.victory
    ? `درفش پیروزی بر فراز ${input.cityNameFa} برافراشته شد؛ ${mvpHero?.nameFa ?? 'سپاه معمار'} میدان را به نام خود ثبت کرد.`
    : `سپاه از برابر باروی ${input.cityNameFa} عقب‌نشینی منظم کرد؛ با تقویت ادوات محاصره بار دیگر بازگردید.`;

  return {
    schemaVersion: 2,
    victory: input.victory,
    cityNameFa: input.cityNameFa,
    durationSec: Math.max(1, Math.round(input.durationSec)),
    finalAttackerMorale: Math.round(Math.max(0, Math.min(100, input.finalAttackerMorale))),
    moraleBandLabelFa,
    squadBreakdown,
    topDamageSquadLabelFa: topSquad?.labelFa ?? 'پیاده‌نظام سپردار',
    topDamageValue: topSquad?.damageDealt ?? 0,
    mvpHeroNameFa: mvpHero?.nameFa ?? 'فرمانده معمار',
    mvpHeroScore: Math.max(0, Math.round(mvpScore)),
    loot: input.loot,
    epicSummaryFa,
  };
}

export function buildTacticalAarStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_AAR_STORAGE_PREFIX}${safeId}`;
}

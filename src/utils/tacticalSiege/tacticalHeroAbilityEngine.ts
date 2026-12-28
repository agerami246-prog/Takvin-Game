/**
 * @file tacticalHeroAbilityEngine.ts
 * @description Roadmap 5 — Wave 2, Phase 9 (Global Phase 189/200):
 * Tactical hero & F–S rank hunter active abilities (morale_aura, shockwave, vanguard_charge)
 * with Point-Buy Power-Cap anti-Power-Creep scaling, cooldown tracking, and Persian mythic labels.
 */

export const TACTICAL_SIEGE_HERO_ABILITIES_STORAGE_PREFIX =
  'takvin_tactical_siege_hero_abilities_v1_' as const;

export type HunterRankTier = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export type TacticalHeroAbilityId = 'morale_aura' | 'shockwave' | 'vanguard_charge';

export interface TacticalHeroAbilitySpec {
  readonly id: TacticalHeroAbilityId;
  readonly labelFa: string;
  readonly labelEn: string;
  readonly shortDescriptionFa: string;
  readonly baseCooldownSec: number;
  readonly baseRadiusMeters: number;
  readonly baseMagnitude: number;
  readonly durationSec: number;
}

export interface TacticalHeroAbilityResult {
  readonly activated: boolean;
  readonly reason?: 'on_cooldown' | 'invalid_ability';
  readonly abilityId: TacticalHeroAbilityId;
  readonly rank: HunterRankTier;
  readonly scaledMagnitude: number;
  readonly scaledRadiusMeters: number;
  readonly cooldownSec: number;
  readonly moraleRestored: number;
  readonly shockwaveDamage: number;
  readonly chargeSpeedMultiplier: number;
  readonly barkFa: string;
}

/**
 * Bounded Point-Buy scaling per rank (F=1.00 .. S=1.85) so S-rank feels heroic
 * without breaking combat balance or causing Power Creep.
 */
export const HUNTER_RANK_TACTICAL_MULTIPLIERS: Readonly<Record<HunterRankTier, number>> =
  Object.freeze({
    F: 1.0,
    E: 1.12,
    D: 1.24,
    C: 1.38,
    B: 1.52,
    A: 1.68,
    S: 1.85,
  });

export const TACTICAL_HERO_ABILITIES: Readonly<
  Record<TacticalHeroAbilityId, TacticalHeroAbilitySpec>
> = Object.freeze({
  morale_aura: Object.freeze({
    id: 'morale_aura',
    labelFa: 'هاله روحیه و درفش',
    labelEn: 'Banner Morale Aura',
    shortDescriptionFa: 'بازگرداندن روحیه دسته‌های پیرامون و جلوگیری از شکستن صف.',
    baseCooldownSec: 18,
    baseRadiusMeters: 10,
    baseMagnitude: 24,
    durationSec: 6,
  }),
  shockwave: Object.freeze({
    id: 'shockwave',
    labelFa: 'موج ضربه کیهانی',
    labelEn: 'Cosmic Shockwave',
    shortDescriptionFa: 'انفجار موجی که صف مدافعان نزدیک را عقب می‌راند و گیج می‌کند.',
    baseCooldownSec: 14,
    baseRadiusMeters: 7.5,
    baseMagnitude: 46,
    durationSec: 2.5,
  }),
  vanguard_charge: Object.freeze({
    id: 'vanguard_charge',
    labelFa: 'یورش پهلوانی',
    labelEn: 'Vanguard Charge',
    shortDescriptionFa: 'شتاب ناگهانی و ضربه زره\u200cشکاف خط مقدم به سوی دروازه.',
    baseCooldownSec: 16,
    baseRadiusMeters: 8.5,
    baseMagnitude: 1.32,
    durationSec: 5,
  }),
});

export interface HeroAbilityCooldownMap {
  morale_aura: number;
  shockwave: number;
  vanguard_charge: number;
}

export function createHeroAbilityCooldownMap(): HeroAbilityCooldownMap {
  return {
    morale_aura: 0,
    shockwave: 0,
    vanguard_charge: 0,
  };
}

export function tickHeroAbilityCooldowns(cooldowns: HeroAbilityCooldownMap, dtSec: number): void {
  const dt = Number.isFinite(dtSec) ? Math.max(0, Math.min(5, dtSec)) : 0;
  cooldowns.morale_aura = Math.max(0, cooldowns.morale_aura - dt);
  cooldowns.shockwave = Math.max(0, cooldowns.shockwave - dt);
  cooldowns.vanguard_charge = Math.max(0, cooldowns.vanguard_charge - dt);
}

export function triggerTacticalHeroAbility(
  cooldowns: HeroAbilityCooldownMap,
  abilityId: TacticalHeroAbilityId,
  rank: HunterRankTier,
): TacticalHeroAbilityResult {
  const spec = TACTICAL_HERO_ABILITIES[abilityId];
  if (!spec) {
    return {
      activated: false,
      reason: 'invalid_ability',
      abilityId,
      rank,
      scaledMagnitude: 0,
      scaledRadiusMeters: 0,
      cooldownSec: 0,
      moraleRestored: 0,
      shockwaveDamage: 0,
      chargeSpeedMultiplier: 1,
      barkFa: 'مهارت انتخاب‌شده معتبر نیست.',
    };
  }

  if (cooldowns[abilityId] > 0) {
    return {
      activated: false,
      reason: 'on_cooldown',
      abilityId,
      rank,
      scaledMagnitude: 0,
      scaledRadiusMeters: spec.baseRadiusMeters,
      cooldownSec: Number(cooldowns[abilityId].toFixed(1)),
      moraleRestored: 0,
      shockwaveDamage: 0,
      chargeSpeedMultiplier: 1,
      barkFa: `${spec.labelFa} هنوز در حال بازیابی است.`,
    };
  }

  const mul = HUNTER_RANK_TACTICAL_MULTIPLIERS[rank] ?? 1.0;
  const scaledRadiusMeters = Number((spec.baseRadiusMeters * (1 + (mul - 1) * 0.35)).toFixed(2));
  const cooldownSec = Math.max(8, Number((spec.baseCooldownSec / (1 + (mul - 1) * 0.2)).toFixed(1)));
  cooldowns[abilityId] = cooldownSec;

  const moraleRestored =
    abilityId === 'morale_aura' ? Math.min(48, Math.round(spec.baseMagnitude * mul)) : 0;
  const shockwaveDamage =
    abilityId === 'shockwave' ? Math.min(120, Math.round(spec.baseMagnitude * mul)) : 0;
  const chargeSpeedMultiplier =
    abilityId === 'vanguard_charge'
      ? Number(Math.min(1.75, 1 + (spec.baseMagnitude - 1) * mul).toFixed(2))
      : 1;

  const barkFa =
    abilityId === 'morale_aura'
      ? `درفش قهرمان رتبه ${rank} برافراشته شد؛ روحیه صف‌ها احیا گردید!`
      : abilityId === 'shockwave'
        ? `موج ضربه کیهانی قهرمان رتبه ${rank} صف مدافعان را در هم کوبید!`
        : `فرمان یورش پهلوانی رتبه ${rank} صادر شد؛ پیش به سوی شکاف دروازه!`;

  return {
    activated: true,
    abilityId,
    rank,
    scaledMagnitude:
      abilityId === 'morale_aura'
        ? moraleRestored
        : abilityId === 'shockwave'
          ? shockwaveDamage
          : chargeSpeedMultiplier,
    scaledRadiusMeters,
    cooldownSec,
    moraleRestored,
    shockwaveDamage,
    chargeSpeedMultiplier,
    barkFa,
  };
}

export function buildTacticalHeroAbilitiesStorageKey(saveId: string): string {
  const safeId = (saveId || 'default').trim() || 'default';
  return `${TACTICAL_SIEGE_HERO_ABILITIES_STORAGE_PREFIX}${safeId}`;
}

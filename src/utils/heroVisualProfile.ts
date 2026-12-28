import type { HeroRarity } from '../types/game';

export type HeroHeadModel = 'humanoid' | 'fae' | 'reptilian' | 'aquatic' | 'mechanical' | 'shadow';
export type HeroHeadgear =
  | 'hood'
  | 'circlet'
  | 'horned_helm'
  | 'crested_helm'
  | 'visor'
  | 'knight_helm'
  | 'rune_helm'
  | 'arcane_circlet'
  | 'legendary_crest'
  | 'mythic_crown';
export type HeroVisualWeapon = 'blade' | 'staff' | 'bow' | 'plasma' | 'hammer' | 'scythe';
export type HeroVisualConcept = 'knight' | 'rune_vanguard' | 'arcane_adept' | 'legendary_champion' | 'mythic_celestial';
export type HeroArmorStyle = 'knight_plate' | 'rune_plate' | 'arcane_robes' | 'relic_armor' | 'celestial_armor';
export type HeroCloakStyle = 'knight_mantle' | 'split_cape' | 'arcane_cloak' | 'royal_mantle' | 'starfall_cape';
export type HeroAuraStyle = 'none' | 'rune_ring' | 'arcane_orbit' | 'legendary_flare' | 'celestial_halo';

export interface HeroVisualIdentity {
  id: string;
  race: string;
  heroClass: string;
  role?: string;
  rarity?: HeroRarity;
}

export interface HeroVisualProfile {
  identityKey: string;
  seed: number;
  headModel: HeroHeadModel;
  skinColor: string;
  armorColor: string;
  cloakColor: string;
  accentColor: string;
  headgearColor: string;
  weaponColor: string;
  headgear: HeroHeadgear;
  weapon: HeroVisualWeapon;
  rarity: HeroRarity;
  role: string;
  concept: HeroVisualConcept;
  armorStyle: HeroArmorStyle;
  cloakStyle: HeroCloakStyle;
  auraStyle: HeroAuraStyle;
  shieldColor: string;
  armorTrimColor: string;
  auraColor: string;
}

export interface HeroAvatarVisualTokens {
  skinColor: string;
  armorColor: string;
  cloakColor: string;
  accentColor: string;
  headgearColor: string;
  weaponColor: string;
  headModel: HeroHeadModel;
  headgear: HeroHeadgear;
  weapon: HeroVisualWeapon;
  rarity: HeroRarity;
  role: string;
  concept: HeroVisualConcept;
  armorStyle: HeroArmorStyle;
  cloakStyle: HeroCloakStyle;
  auraStyle: HeroAuraStyle;
  shieldColor: string;
  armorTrimColor: string;
  auraColor: string;
}

const SKIN_PALETTES: Record<HeroHeadModel, readonly string[]> = {
  humanoid: ['#d29b79', '#b97858', '#e3b18a', '#8d5d49'],
  fae: ['#e7c7a2', '#b9c9a0', '#f0d7b1', '#9dbeaa'],
  reptilian: ['#73956b', '#a8a06a', '#7d8f78', '#b07d61'],
  aquatic: ['#6ca7a5', '#82b5c3', '#568e9b', '#9bc4b3'],
  mechanical: ['#a8b7bd', '#8eabb6', '#c4c6ba', '#8795a7'],
  shadow: ['#956e72', '#7c657e', '#a87868', '#675a70'],
};

const ARMOR_PALETTE = ['#356b67', '#526d8a', '#7a593f', '#566c4c', '#76556e', '#537381'] as const;
const CLOAK_PALETTE = ['#273d53', '#493047', '#384a39', '#624536', '#344451', '#55463a'] as const;
const ACCENT_PALETTE = ['#e0ad55', '#63c6bb', '#db8061', '#9dbb72', '#8da7e0', '#d38ab0'] as const;
const HEADGEAR_PALETTE = ['#c18a48', '#4b8a83', '#7889a1', '#a55f4e', '#81945d', '#a577a2'] as const;
const SHIELD_PALETTE = ['#345b77', '#6a493c', '#386b59', '#63466a', '#7a5536', '#3f6474'] as const;

const RARITY_DESIGNS: Record<HeroRarity, {
  concept: HeroVisualConcept;
  armorStyle: HeroArmorStyle;
  cloakStyle: HeroCloakStyle;
  auraStyle: HeroAuraStyle;
  headgear: HeroHeadgear;
}> = {
  common: {
    concept: 'knight',
    armorStyle: 'knight_plate',
    cloakStyle: 'knight_mantle',
    auraStyle: 'none',
    headgear: 'knight_helm',
  },
  rare: {
    concept: 'rune_vanguard',
    armorStyle: 'rune_plate',
    cloakStyle: 'split_cape',
    auraStyle: 'rune_ring',
    headgear: 'rune_helm',
  },
  epic: {
    concept: 'arcane_adept',
    armorStyle: 'arcane_robes',
    cloakStyle: 'arcane_cloak',
    auraStyle: 'arcane_orbit',
    headgear: 'arcane_circlet',
  },
  legendary: {
    concept: 'legendary_champion',
    armorStyle: 'relic_armor',
    cloakStyle: 'royal_mantle',
    auraStyle: 'legendary_flare',
    headgear: 'legendary_crest',
  },
  mythic: {
    concept: 'mythic_celestial',
    armorStyle: 'celestial_armor',
    cloakStyle: 'starfall_cape',
    auraStyle: 'celestial_halo',
    headgear: 'mythic_crown',
  },
};

function hashIdentity(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function detectHeadModel(race: string): HeroHeadModel {
  const normalized = race.toLocaleLowerCase();
  if (/سایبورگ|اندروید|مکانیک|ربات|cyborg|android/.test(normalized)) return 'mechanical';
  if (/اژدها|خزنده|مار|سوسمار|dragon|reptile/.test(normalized)) return 'reptilian';
  if (/دریا|آبزی|سیرن|آتلانتی|ماهی|aquatic|siren/.test(normalized)) return 'aquatic';
  if (/سایه|شبح|ومپایر|خون‌آشام|shadow|vampire/.test(normalized)) return 'shadow';
  if (/الف|پری|فرشته|والکیری|elf|fae|angel/.test(normalized)) return 'fae';
  return 'humanoid';
}

function resolveWeapon(race: string, heroClass: string, seed: number): HeroVisualWeapon {
  const normalizedRace = race.toLocaleLowerCase();
  const normalizedClass = heroClass.toLocaleLowerCase();
  if (/خون‌آشام|ومپایر|شبح|shadow|vampire/.test(normalizedRace)) return 'scythe';
  if (/دورف|کوتوله|بربر|غول|تایتان|گولم|dwarf|barbarian/.test(normalizedRace)) return 'hammer';
  if (/سایبورگ|اندروید|مکانیک|cyborg|android/.test(normalizedRace)) return seed % 3 === 0 ? 'staff' : 'plasma';
  if (/الف|پری|elf|fae/.test(normalizedRace) && !/mage|جادو|research|محقق/.test(normalizedClass)) return 'bow';
  if (/mage|جادوگر|جادو|ساحر|research|محقق|پژوهشگر/.test(normalizedClass)) return 'staff';
  return 'blade';
}

function resolveCommonClassIndex(heroClass: string, role: string, seed: number): number {
  const normalized = `${heroClass} ${role}`.toLocaleLowerCase();
  if (/guardian|محافظ|نگهبان/.test(normalized)) return 0;
  if (/warrior|جنگجو|رزمی/.test(normalized)) return 1;
  if (/mage|جادوگر|جادو|ساحر/.test(normalized)) return 2;
  if (/research|محقق|پژوهشگر|کاتب/.test(normalized)) return 3;
  return seed % ACCENT_PALETTE.length;
}

export function createHeroVisualProfile(identity: HeroVisualIdentity): HeroVisualProfile {
  const race = identity.race.trim();
  const heroClass = identity.heroClass.trim();
  const rarity = identity.rarity ?? 'common';
  const role = (identity.role ?? heroClass).trim();
  const identityKey = `${identity.id.trim()}|${race.toLocaleLowerCase()}|${heroClass.toLocaleLowerCase()}|${role.toLocaleLowerCase()}|${rarity}`;
  const variationKey = rarity === 'common'
    ? `${race.toLocaleLowerCase()}|${heroClass.toLocaleLowerCase()}|${role.toLocaleLowerCase()}`
    : identityKey;
  const seed = hashIdentity(variationKey);
  const headModel = rarity === 'common' ? 'humanoid' : detectHeadModel(race);
  const rarityDesign = RARITY_DESIGNS[rarity];
  const commonClassIndex = resolveCommonClassIndex(heroClass, role, seed);

  return {
    identityKey,
    seed,
    headModel,
    skinColor: SKIN_PALETTES[headModel][(seed + rarity.length) % SKIN_PALETTES[headModel].length],
    armorColor: ARMOR_PALETTE[((seed >>> 4) + rarity.length * 3) % ARMOR_PALETTE.length],
    cloakColor: CLOAK_PALETTE[((seed >>> 8) + rarity.length) % CLOAK_PALETTE.length],
    accentColor: ACCENT_PALETTE[((seed >>> 12) + rarity.length * 2) % ACCENT_PALETTE.length],
    headgearColor: HEADGEAR_PALETTE[((seed >>> 16) + rarity.length * 3) % HEADGEAR_PALETTE.length],
    weaponColor: ACCENT_PALETTE[((seed >>> 20) + rarity.length) % ACCENT_PALETTE.length],
    headgear: rarity === 'common' ? 'knight_helm' : rarityDesign.headgear,
    weapon: resolveWeapon(race, `${heroClass} ${role}`, seed),
    rarity,
    role,
    concept: rarityDesign.concept,
    armorStyle: rarityDesign.armorStyle,
    cloakStyle: rarityDesign.cloakStyle,
    auraStyle: rarityDesign.auraStyle,
    shieldColor: SHIELD_PALETTE[((seed >>> 4) + rarity.length) % SHIELD_PALETTE.length],
    armorTrimColor: rarity === 'common'
      ? ACCENT_PALETTE[commonClassIndex]
      : ACCENT_PALETTE[((seed >>> 12) + heroClass.length) % ACCENT_PALETTE.length],
    auraColor: ACCENT_PALETTE[((seed >>> 20) + rarity.length * 2) % ACCENT_PALETTE.length],
  };
}

export function toHeroAvatarVisualTokens(profile: HeroVisualProfile): HeroAvatarVisualTokens {
  return {
    skinColor: profile.skinColor,
    armorColor: profile.armorColor,
    cloakColor: profile.cloakColor,
    accentColor: profile.accentColor,
    headgearColor: profile.headgearColor,
    weaponColor: profile.weaponColor,
    headModel: profile.headModel,
    headgear: profile.headgear,
    weapon: profile.weapon,
    rarity: profile.rarity,
    role: profile.role,
    concept: profile.concept,
    armorStyle: profile.armorStyle,
    cloakStyle: profile.cloakStyle,
    auraStyle: profile.auraStyle,
    shieldColor: profile.shieldColor,
    armorTrimColor: profile.armorTrimColor,
    auraColor: profile.auraColor,
  };
}

export function toHero3DVisualTokens(profile: HeroVisualProfile): HeroAvatarVisualTokens {
  return {
    skinColor: profile.skinColor,
    armorColor: profile.armorColor,
    cloakColor: profile.cloakColor,
    accentColor: profile.accentColor,
    headgearColor: profile.headgearColor,
    weaponColor: profile.weaponColor,
    headModel: profile.headModel,
    headgear: profile.headgear,
    weapon: profile.weapon,
    rarity: profile.rarity,
    role: profile.role,
    concept: profile.concept,
    armorStyle: profile.armorStyle,
    cloakStyle: profile.cloakStyle,
    auraStyle: profile.auraStyle,
    shieldColor: profile.shieldColor,
    armorTrimColor: profile.armorTrimColor,
    auraColor: profile.auraColor,
  };
}
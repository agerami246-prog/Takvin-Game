import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import type { HeroVisualProfile } from '../utils/heroVisualProfile';
import { SafeGLTFModel, preloadSafeGLTF } from './SafeGLTFModel';
import {
  getAgeStageModifiers,
  mapRaceToCharacterRecipe,
  type CharacterAgeStage,
  type CharacterModularRecipe,
} from '../data/characterRigConfig';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import {
  computeCitizenAnimationPose,
  createCitizenRoutineState,
  normalizeCitizenRole,
  stepCitizenRoutineInPlace,
  type CitizenRoutineAgentState,
  type CitizenRoutineAnchors,
  type CitizenRoutineRole,
  type CitizenRoutineState,
} from '../utils/livingWorldRoutines';
import {
  resolveAquaticTailConfig,
  type AquaticTailConfig,
} from '../utils/worldWaterBehaviorHelpers';

/**
 * Feature flag controlling the Step 2 modular character bridge.
 * Flip to `false` (or pass `useModularAssembler={false}` per instance) to revert
 * instantly to the legacy GLB / procedural fallback path.
 */
export const USE_MODULAR_CHARACTER_ASSEMBLER = true;

export type RaceArchetype =
  | 'angel'
  | 'dragon'
  | 'cyborg'
  | 'alien'
  | 'orc'
  | 'elf'
  | 'human';

export type RaceModelBodyType = 'humanoid' | 'angel' | 'dragon' | 'golem' | 'demon';
export type HumanoidBodyVariant = 'knight' | 'elf' | 'cyborg' | 'mage' | 'base';

export type RaceWeaponKind =
  | 'human_sword'
  | 'elven_blade'
  | 'cyber_gun'
  | 'dao_staff'
  | 'dwarf_hammer'
  | 'shadow_scythe';

export const RACE_MODEL_URLS: Record<RaceModelBodyType, string> = {
  humanoid: '/models/humanoid_base.glb',
  angel: '/models/angel_winged.glb',
  dragon: '/models/dragon_beast.glb',
  golem: '/models/golem_titan.glb',
  demon: '/models/demon_boss.glb',
};

export const HUMANOID_MODEL_URLS: Record<HumanoidBodyVariant, string> = {
  knight: '/models/humanoid_knight.glb',
  elf: '/models/humanoid_elf.glb',
  cyborg: '/models/humanoid_cyborg.glb',
  mage: '/models/humanoid_mage.glb',
  base: '/models/humanoid_base.glb',
};

export const RACE_WEAPON_URLS: Record<RaceWeaponKind, string> = {
  human_sword: '/models/weapon_human_sword.glb',
  elven_blade: '/models/weapon_elven_blade.glb',
  cyber_gun: '/models/weapon_cyber_gun.glb',
  dao_staff: '/models/weapon_dao_staff.glb',
  dwarf_hammer: '/models/weapon_dwarf_hammer.glb',
  shadow_scythe: '/models/weapon_shadow_scythe.glb',
};

export function preloadRaceCharacterModels(): void {
  preloadSafeGLTF(RACE_MODEL_URLS.humanoid);
  preloadSafeGLTF(RACE_MODEL_URLS.angel);
  preloadSafeGLTF(RACE_MODEL_URLS.dragon);
  preloadSafeGLTF(RACE_MODEL_URLS.golem);
  preloadSafeGLTF(RACE_MODEL_URLS.demon);

  preloadSafeGLTF(HUMANOID_MODEL_URLS.knight);
  preloadSafeGLTF(HUMANOID_MODEL_URLS.elf);
  preloadSafeGLTF(HUMANOID_MODEL_URLS.cyborg);
  preloadSafeGLTF(HUMANOID_MODEL_URLS.mage);

  preloadSafeGLTF(RACE_WEAPON_URLS.human_sword);
  preloadSafeGLTF(RACE_WEAPON_URLS.elven_blade);
  preloadSafeGLTF(RACE_WEAPON_URLS.cyber_gun);
  preloadSafeGLTF(RACE_WEAPON_URLS.dwarf_hammer);
  preloadSafeGLTF(RACE_WEAPON_URLS.shadow_scythe);
}

if (!USE_MODULAR_CHARACTER_ASSEMBLER) {
  preloadRaceCharacterModels();
}

export type AvatarActivityMode =
  | 'idle'
  | 'walk'
  | 'patrol'
  | 'sword_training'
  | 'carry'
  | 'work'
  | 'sleep'
  | 'swim'
  | 'hunt';

export type UnderwaterAvatarForm = 'mermaid' | 'aquatic_human' | 'leviathan';
export type CarryPropKind = 'none' | 'crate' | 'ore' | 'wheat';

export type ShowcasePowerStyle = 'insectoid' | 'arcane' | 'martial' | 'tech';

export interface RaceAvatar3DProps {
  race?: string;
  isHero?: boolean;
  scale?: number;
  primaryColor?: string;
  accentColor?: string;
  visualProfile?: HeroVisualProfile;
  rarityColor?: string;
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian';
  isEnemy?: boolean;
  isHellLord?: boolean;
  isShaking?: boolean;
  prefersReducedMotion?: boolean;
  phaseOffset?: number;
  activityMode?: AvatarActivityMode;
  isMercenary?: boolean;
  bannerColor?: string;
  carryProp?: CarryPropKind;
  underwaterForm?: UnderwaterAvatarForm;
  motionState?: {
    isResting: boolean;
    activity?: AvatarActivityMode;
    carryProp?: CarryPropKind;
    routineState?: CitizenRoutineState;
    role?: CitizenRoutineRole;
    velocityX?: number;
    velocityZ?: number;
  };
  /** Optional autonomous daily-routine waypoint configuration driven inside useFrame. */
  routineConfig?: {
    agentId: string;
    role?: string;
    anchors: CitizenRoutineAnchors;
    speed?: number;
    timeOfDayRef?: React.MutableRefObject<number>;
    boundsRadius?: number;
    boundsMinRadius?: number;
    boundsCenter?: { x: number; z: number };
    enabled?: boolean;
  };
  /** Optional shared routine state ref from a parent settlement orchestrator. */
  routineStateRef?: React.MutableRefObject<CitizenRoutineAgentState | null>;
  /** When true (default via USE_MODULAR_CHARACTER_ASSEMBLER), renders via lightweight CharacterAssembler. */
  useModularAssembler?: boolean;
  /** Optional explicit unit role/job mapped into CharacterModularRecipe.jobId. */
  role?: string;
  /** Optional age stage mapped into CharacterModularRecipe.ageStage. */
  ageStage?: CharacterAgeStage;
  /** Optional graphics quality passed through to CharacterAssembler. */
  graphicsQuality?: GraphicsQuality;
  /** Optional studio/showcase power-burst animation mode (true auto-resolves from race). */
  showcaseAction?: boolean | ShowcasePowerStyle;
  /** Optional mutable ref written with 0..1 showcase burst intensity each frame (zero React state). */
  showcaseBurstRef?: React.MutableRefObject<number>;
}

export function resolveRaceArchetype(race?: string): RaceArchetype {
  const normalized = (race ?? '').trim().toLowerCase();
  if (!normalized) return 'human';

  if (
    normalized.includes('فرشته') ||
    normalized.includes('angel') ||
    normalized.includes('سرافیم') ||
    normalized.includes('والکیری') ||
    normalized.includes('پریان') ||
    normalized.includes('فیری') ||
    normalized.includes('ققنوس') ||
    normalized.includes('ستاره‌زادگان') ||
    normalized.includes('ستاره‌زاده') ||
    normalized.includes('خورشید') ||
    normalized.includes('سحابی') ||
    normalized.includes('نوران') ||
    normalized.includes('نغمه‌سرایان') ||
    normalized.includes('بافندگان') ||
    normalized.includes('تکینگی')
  ) {
    return 'angel';
  }

  if (
    normalized.includes('اژدها') ||
    normalized.includes('dragon') ||
    normalized.includes('کیمرا') ||
    normalized.includes('لویاتان') ||
    normalized.includes('لیزارد') ||
    normalized.includes('سوسمار') ||
    normalized.includes('سمندر') ||
    normalized.includes('خون‌آشام')
  ) {
    return 'dragon';
  }

  if (
    normalized.includes('حشره') ||
    normalized.includes('مانتیس') ||
    normalized.includes('بیگانه') ||
    normalized.includes('alien') ||
    normalized.includes('ژرفانشین') ||
    normalized.includes('دوزیست') ||
    normalized.includes('میسلیوم') ||
    normalized.includes('قارچی') ||
    normalized.includes('نئومورف') ||
    normalized.includes('سایونیک') ||
    normalized.includes('ذهن‌خوان') ||
    normalized.includes('رادیواکتیو') ||
    normalized.includes('بلورزادگان') ||
    normalized.includes('سایه‌نشین') ||
    normalized.includes('مسافر')
  ) {
    return 'alien';
  }

  if (
    normalized.includes('سایبورگ') ||
    normalized.includes('سایبر') ||
    normalized.includes('cyborg') ||
    normalized.includes('اندروید') ||
    normalized.includes('آندروئید') ||
    normalized.includes('سینتتیک') ||
    normalized.includes('مکانیکوس') ||
    normalized.includes('اتوماتون') ||
    normalized.includes('ترابشر') ||
    normalized.includes('زره‌پوش') ||
    normalized.includes('پلاسما') ||
    normalized.includes('ماتریکس') ||
    normalized.includes('نانو') ||
    normalized.includes('کوانتوم') ||
    normalized.includes('معماران')
  ) {
    return 'cyborg';
  }

  if (
    normalized.includes('اورک') ||
    normalized.includes('orc') ||
    normalized.includes('ترول') ||
    normalized.includes('تایتان') ||
    normalized.includes('غول') ||
    normalized.includes('گولم') ||
    normalized.includes('سیکلوپ') ||
    normalized.includes('دیو') ||
    normalized.includes('شیطان') ||
    normalized.includes('ارباب تاریکی') ||
    normalized.includes('دوزخ') ||
    normalized.includes('جهنم') ||
    normalized.includes('گابلین') ||
    normalized.includes('گدازه') ||
    normalized.includes('گرگینه')
  ) {
    return 'orc';
  }

  if (
    normalized.includes('الف') ||
    normalized.includes('elf') ||
    normalized.includes('سنتور') ||
    normalized.includes('سانتور') ||
    normalized.includes('آتلانتی') ||
    normalized.includes('سیرن') ||
    normalized.includes('سایرن')
  ) {
    return 'elf';
  }

  return 'human';
}

export type RaceLocomotionKind =
  | 'walk'
  | 'flap_hover'
  | 'dragon_stride'
  | 'heavy_stomp'
  | 'demon_hover'
  | 'float';

export interface RaceVisualProfile {
  bodyType: RaceModelBodyType;
  humanoidVariant?: HumanoidBodyVariant;
  modelUrl: string;
  hiddenNodeNames: readonly string[];
  modelRotationY: number;
  targetHeight: number;
  scaleVec: [number, number, number];
  primaryHex: string;
  accentHex: string;
  emissiveHex: string;
  emissiveIntensity: number;
  accentEmissiveIntensity: number;
  metalnessShift: number;
  roughnessShift: number;
  locomotion: RaceLocomotionKind;
}

const EMPTY_HIDDEN_NODES: readonly string[] = [];
const CYBORG_HIDDEN_NODES: readonly string[] = ['Cyborg_Display_Ground'];
const DRAGON_HIDDEN_NODES: readonly string[] = ['Dragon_Stage_Ground'];
const DEMON_HIDDEN_NODES: readonly string[] = ['Demon_Ground'];
const FALLBACK_RIGHT_HAND_POSITION: [number, number, number] = [0.35, 1.0, 0.15];

/**
 * انتخاب دقیق مدل GLB متناسب با تیپ بدنی هر یک از ۱۰۰+ نژاد بازی و فرمانروایان جهنم
 */
export function resolveRaceModelBodyType(
  race?: string,
  options?: { isMercenary?: boolean; isHellLord?: boolean },
): RaceModelBodyType {
  if (options?.isMercenary) return 'humanoid';
  if (options?.isHellLord) return 'demon';

  const normalized = (race ?? '').trim().toLowerCase();
  if (!normalized) return 'humanoid';

  // خون‌آشام‌ها و ومپایرها از تیپ جادوگر انسان‌نما (humanoid_mage.glb) استفاده می‌کنند
  if (
    normalized.includes('خون‌آشام') ||
    normalized.includes('خون اشام') ||
    normalized.includes('ومپایر') ||
    normalized.includes('vampire')
  ) {
    return 'humanoid';
  }

  // ۱. شیاطین و فرمانروایان ۸ طبقه جهنم
  if (
    normalized.includes('شیطان') ||
    normalized.includes('شیاطین') ||
    normalized.includes('demon') ||
    normalized.includes('ارباب تاریکی') ||
    normalized.includes('اینفرنو') ||
    normalized.includes('آزازیل') ||
    normalized.includes('مالکور') ||
    normalized.includes('نکتیس') ||
    normalized.includes('نُکتیس') ||
    normalized.includes('وسپر') ||
    normalized.includes('وِسپِر') ||
    normalized.includes('بلیال') ||
    normalized.includes('بِلیال') ||
    normalized.includes('اهریمن') ||
    normalized.includes('دوزخ') ||
    normalized.includes('جهنم') ||
    normalized.includes('زنجیرشده') ||
    normalized.includes('دیو') ||
    normalized.includes('سایه‌نشین') ||
    normalized.includes('سایه نشین') ||
    normalized.includes('اربابان سایه') ||
    normalized.includes('افق رویداد') ||
    (normalized.includes('سایه') && !normalized.includes('الف'))
  ) {
    return 'demon';
  }

  // ۲. نژاد اژدها و اژدهاسانان
  if (
    normalized.includes('اژدها') ||
    normalized.includes('dragon') ||
    normalized.includes('کیمرا') ||
    normalized.includes('لویاتان') ||
    normalized.includes('لیزارد') ||
    normalized.includes('سوسمار') ||
    normalized.includes('سمندر') ||
    normalized.includes('ویورن') ||
    normalized.includes('wyvern') ||
    normalized.includes('drake')
  ) {
    return 'dragon';
  }

  // ۳. فرشتگان و نژادهای بال‌دار / آسمانی
  if (
    normalized.includes('فرشته') ||
    normalized.includes('angel') ||
    normalized.includes('سرافیم') ||
    normalized.includes('والکیری') ||
    normalized.includes('پریان') ||
    normalized.includes('فیری') ||
    normalized.includes('ققنوس') ||
    normalized.includes('بال‌دار') ||
    normalized.includes('بالدار') ||
    normalized.includes('شب‌بال') ||
    normalized.includes('ستاره‌زادگان') ||
    normalized.includes('ستاره‌زاده') ||
    normalized.includes('خورشید') ||
    normalized.includes('سحابی') ||
    normalized.includes('بافندگان') ||
    normalized.includes('نغمه‌سرایان') ||
    normalized.includes('تکینگی') ||
    normalized.includes('نوران') ||
    normalized.includes('اشراق') ||
    normalized.includes('آسمانی')
  ) {
    return 'angel';
  }

  // ۴. غول‌ها، تایتان‌ها و ربات‌های سنگین
  if (
    normalized.includes('تایتان') ||
    normalized.includes('titan') ||
    normalized.includes('غول') ||
    normalized.includes('giant') ||
    normalized.includes('گولم') ||
    normalized.includes('golem') ||
    normalized.includes('ترول') ||
    normalized.includes('سیکلوپ') ||
    normalized.includes('اورک') ||
    normalized.includes('orc') ||
    normalized.includes('مکانیکوس') ||
    normalized.includes('اتوماتون') ||
    normalized.includes('زره‌پوش') ||
    normalized.includes('زره پوش') ||
    normalized.includes('بلورزادگان') ||
    normalized.includes('جنگجویان سنگی') ||
    normalized.includes('ربات سنگین') ||
    normalized.includes('مکا') ||
    normalized.includes('mech')
  ) {
    return 'golem';
  }

  // ۵. نژادهای انسان‌نما، الف، سایبورگ، جادوگر، سربازان و مزدوران
  return 'humanoid';
}

/**
 * انتخاب زیرمدل اختصاصی برای نژادهای انسان‌نما (شوالیه، الف، سایبورگ، جادوگر)
 */
export function resolveHumanoidBodyVariant(
  race?: string,
  options?: {
    isMercenary?: boolean;
    heroClassKey?: RaceAvatar3DProps['heroClassKey'];
  },
): HumanoidBodyVariant {
  if (options?.isMercenary) return 'knight';

  const normalized = (race ?? '').trim().toLowerCase();
  if (!normalized) {
    return options?.heroClassKey === 'mage' ? 'mage' : 'knight';
  }

  // جادوگران، راهبان دائو، خون‌آشام‌ها و نیمه‌خدایان -> humanoid_mage.glb
  if (
    normalized.includes('جادو') ||
    normalized.includes('ساحر') ||
    normalized.includes('آرکین') ||
    normalized.includes('ارکین') ||
    normalized.includes('طلسم') ||
    normalized.includes('کاهن') ||
    normalized.includes('عارف') ||
    normalized.includes('دائو') ||
    normalized.includes('داو') ||
    normalized.includes('راهب') ||
    normalized.includes('خون‌آشام') ||
    normalized.includes('خون اشام') ||
    normalized.includes('ومپایر') ||
    normalized.includes('نیمه‌خدا') ||
    normalized.includes('نیمه خدا') ||
    normalized.includes('خدازاده') ||
    normalized.includes('آنوبیس') ||
    normalized.includes('رویاپرداز') ||
    normalized.includes('خیال') ||
    normalized.includes('روح') ||
    normalized.includes('ارواح') ||
    normalized.includes('شبح') ||
    normalized.includes('سایونیک') ||
    normalized.includes('ذهن‌خوان') ||
    normalized.includes('mage') ||
    normalized.includes('wizard') ||
    normalized.includes('sorcerer') ||
    normalized.includes('warlock') ||
    normalized.includes('mystic') ||
    normalized.includes('arcane') ||
    normalized.includes('dao') ||
    normalized.includes('monk') ||
    normalized.includes('vampire') ||
    normalized.includes('demigod')
  ) {
    return 'mage';
  }

  // سایبورگ‌ها، اندرویدها و نژادهای فضایی -> humanoid_cyborg.glb
  if (
    normalized.includes('سایبورگ') ||
    normalized.includes('سایبر') ||
    normalized.includes('اندروید') ||
    normalized.includes('آندروئید') ||
    normalized.includes('سینتتیک') ||
    normalized.includes('ترابشر') ||
    normalized.includes('ربات') ||
    normalized.includes('هکر') ||
    normalized.includes('رپلیکانت') ||
    normalized.includes('نانو') ||
    normalized.includes('ماتریکس') ||
    normalized.includes('دیجیتال') ||
    normalized.includes('فضا') ||
    normalized.includes('فضایی') ||
    normalized.includes('کیهان') ||
    normalized.includes('کیهانی') ||
    normalized.includes('مدار') ||
    normalized.includes('مداری') ||
    normalized.includes('کوانتوم') ||
    normalized.includes('کوانتومی') ||
    normalized.includes('لژیون ستاره‌ای') ||
    normalized.includes('کلون') ||
    normalized.includes('بیگانه') ||
    normalized.includes('بعد چهارم') ||
    normalized.includes('مسافر') ||
    normalized.includes('آسمان‌نورد') ||
    normalized.includes('پلاسما') ||
    normalized.includes('رادیواکتیو') ||
    normalized.includes('cyborg') ||
    normalized.includes('android') ||
    normalized.includes('synthetic') ||
    normalized.includes('space') ||
    normalized.includes('alien')
  ) {
    return 'cyborg';
  }

  // الف‌ها و نژادهای طبیعت‌گرا -> humanoid_elf.glb
  if (
    normalized.includes('الف') ||
    normalized.includes('طبیعت') ||
    normalized.includes('جنگل') ||
    normalized.includes('دشت') ||
    normalized.includes('درخت') ||
    normalized.includes('گیاه') ||
    normalized.includes('میسلیوم') ||
    normalized.includes('قارچ') ||
    normalized.includes('دروید') ||
    normalized.includes('دریاد') ||
    normalized.includes('فرزند باد') ||
    normalized.includes('سبز') ||
    normalized.includes('آتلانتی') ||
    normalized.includes('سیرن') ||
    normalized.includes('سایرن') ||
    normalized.includes('دریامرد') ||
    normalized.includes('هابیت') ||
    normalized.includes('سنتور') ||
    normalized.includes('سانتور') ||
    normalized.includes('قنطورس') ||
    normalized.includes('لیزارد') ||
    normalized.includes('سوسمار') ||
    normalized.includes('elf') ||
    normalized.includes('elven') ||
    normalized.includes('nature') ||
    normalized.includes('sylvan') ||
    normalized.includes('druid') ||
    normalized.includes('dryad') ||
    normalized.includes('forest')
  ) {
    return 'elf';
  }

  // شوالیه‌ها، انسان‌ها، سربازان و مزدوران -> humanoid_knight.glb
  return 'knight';
}

function hashRaceIdentifier(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hslToHex(h: number, s: number, l: number): string {
  const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, THREE.MathUtils.clamp(s, 0, 1), THREE.MathUtils.clamp(l, 0, 1));
  return `#${c.getHexString()}`;
}

function blendHex(base: string, target: string, ratio: number): string {
  try {
    return `#${new THREE.Color(base).lerp(new THREE.Color(target), ratio).getHexString()}`;
  } catch {
    return base;
  }
}

/**
 * محاسبه امضای بصری منحصربه‌فرد (رنگ متریال، مقیاس، هاله درخشش و الگوی حرکت) برای تمایز کامل ۱۰۰+ نژاد
 */
export function resolveRaceVisualProfile(params: {
  race?: string;
  isHero?: boolean;
  isEnemy?: boolean;
  isMercenary?: boolean;
  isHellLord?: boolean;
  heroClassKey?: RaceAvatar3DProps['heroClassKey'];
  primaryColor?: string;
  accentColor?: string;
  rarityColor?: string;
}): RaceVisualProfile {
  const {
    race = '',
    isHero = false,
    isEnemy = false,
    isMercenary = false,
    isHellLord = false,
    heroClassKey,
    primaryColor = '#38bdf8',
    accentColor = '#fbbf24',
    rarityColor,
  } = params;

  const normalized = race.trim().toLowerCase();
  const bodyType = resolveRaceModelBodyType(race, { isMercenary, isHellLord });
  const humanoidVariant =
    bodyType === 'humanoid'
      ? resolveHumanoidBodyVariant(race, { isMercenary, heroClassKey })
      : undefined;
  const hash = hashRaceIdentifier(normalized || humanoidVariant || bodyType);

  // توزیع زاویه طلایی برای رنگ‌آمیزی یکتا و هماهنگ هر یک از ۱۰۰ نژاد
  const goldenHue = ((hash * 0.61803398875) % 1 + 1) % 1;
  const secondaryHue = (goldenHue + 0.34 + ((hash >> 8) % 17) * 0.012) % 1;
  const emissiveHue = (goldenHue + 0.14 + ((hash >> 16) % 11) * 0.015) % 1;

  // تنوع ظریف و قطعی در قد و عرض برای هر نژاد (±۷٪)
  const heightHashJitter = 0.93 + (((hash >> 4) % 100) / 100) * 0.14;
  const widthHashJitter = 0.94 + (((hash >> 12) % 100) / 100) * 0.12;

  let primaryHex = hslToHex(goldenHue, 0.62, 0.44);
  let accentHex = hslToHex(secondaryHue, 0.72, 0.56);
  let emissiveHex = hslToHex(emissiveHue, 0.88, 0.58);
  let emissiveIntensity = isHero ? 0.34 : 0.24;
  let accentEmissiveIntensity = isHero ? 1.85 : 1.35;
  let metalnessShift = 0;
  let roughnessShift = 0;
  let statureX = widthHashJitter;
  let statureY = heightHashJitter;
  let statureZ = widthHashJitter;
  let locomotion: RaceLocomotionKind = 'walk';

  // تنظیمات اختصاصی بر اساس تیپ بدنی پایه
  if (bodyType === 'angel') {
    primaryHex = blendHex(hslToHex(goldenHue, 0.38, 0.78), '#f8fafc', 0.42);
    accentHex = blendHex(hslToHex(secondaryHue, 0.82, 0.62), accentColor, 0.4);
    emissiveHex = blendHex(hslToHex(emissiveHue, 0.92, 0.66), '#fde047', 0.35);
    emissiveIntensity = isHero ? 0.44 : 0.32;
    accentEmissiveIntensity = isHero ? 2.1 : 1.65;
    metalnessShift = 0.08;
    roughnessShift = -0.1;
    locomotion = 'flap_hover';
  } else if (bodyType === 'dragon') {
    primaryHex = blendHex(hslToHex(goldenHue, 0.68, 0.34), primaryColor, 0.28);
    accentHex = blendHex(hslToHex(secondaryHue, 0.82, 0.48), '#ea580c', 0.32);
    emissiveHex = blendHex(hslToHex(emissiveHue, 0.95, 0.54), '#f97316', 0.36);
    emissiveIntensity = isHero ? 0.36 : 0.26;
    accentEmissiveIntensity = isHero ? 2.0 : 1.55;
    metalnessShift = 0.08;
    roughnessShift = -0.05;
    statureX *= 1.06;
    statureY *= 1.04;
    statureZ *= 1.08;
    locomotion = 'dragon_stride';
  } else if (bodyType === 'golem') {
    primaryHex = blendHex(hslToHex(goldenHue, 0.42, 0.34), primaryColor, 0.26);
    accentHex = blendHex(hslToHex(secondaryHue, 0.72, 0.52), accentColor, 0.35);
    emissiveHex = hslToHex(emissiveHue, 0.9, 0.56);
    emissiveIntensity = isHero ? 0.34 : 0.24;
    accentEmissiveIntensity = isHero ? 2.15 : 1.65;
    metalnessShift = 0.14;
    roughnessShift = 0.08;
    statureX *= 1.1;
    statureY *= 1.1;
    statureZ *= 1.1;
    locomotion = 'heavy_stomp';
  } else if (bodyType === 'demon') {
    primaryHex = blendHex(hslToHex(goldenHue, 0.64, 0.24), '#450a0a', 0.36);
    accentHex = blendHex(hslToHex(secondaryHue, 0.84, 0.46), accentColor, 0.45);
    emissiveHex = blendHex(accentColor, hslToHex(emissiveHue, 0.96, 0.54), 0.38);
    emissiveIntensity = isHero ? 0.42 : 0.32;
    accentEmissiveIntensity = isHero ? 2.25 : 1.8;
    metalnessShift = 0.12;
    roughnessShift = -0.04;
    statureX *= 1.08;
    statureY *= 1.1;
    statureZ *= 1.08;
    locomotion = 'demon_hover';
  } else {
    // humanoid
    primaryHex = blendHex(hslToHex(goldenHue, 0.58, 0.42), primaryColor, 0.38);
    accentHex = blendHex(hslToHex(secondaryHue, 0.74, 0.54), accentColor, 0.36);
    emissiveHex = blendHex(hslToHex(emissiveHue, 0.88, 0.56), rarityColor ?? accentColor, 0.35);
    locomotion = 'walk';
  }

  // شخصی‌سازی ظریف برای زیرگروه‌های مشهور نژادی (قد، متریال، هاله و سبک حرکت)
  if (normalized.includes('کوتوله') || normalized.includes('دورف') || normalized.includes('هابیت') || normalized.includes('گابلین')) {
    statureX *= 1.04;
    statureY *= 0.8;
    statureZ *= 1.04;
  } else if (normalized.includes('پریان') || normalized.includes('فیری')) {
    statureX *= 0.84;
    statureY *= 0.84;
    statureZ *= 0.84;
    emissiveIntensity += 0.14;
  } else if (normalized.includes('الف تاریک') || normalized.includes('دارک الف')) {
    primaryHex = '#312e81';
    accentHex = '#a855f7';
    emissiveHex = '#c084fc';
    statureX *= 0.93;
    statureY *= 1.08;
    statureZ *= 0.93;
  } else if (normalized.includes('الف') || normalized.includes('elf')) {
    primaryHex = blendHex('#047857', primaryHex, 0.35);
    accentHex = '#fbbf24';
    emissiveHex = '#34d399';
    statureX *= 0.93;
    statureY *= 1.08;
    statureZ *= 0.93;
  } else if (
    normalized.includes('سایبورگ') ||
    normalized.includes('سایبر') ||
    normalized.includes('اندروید') ||
    normalized.includes('آندروئید') ||
    normalized.includes('سینتتیک') ||
    normalized.includes('مکانیکوس') ||
    normalized.includes('اتوماتون') ||
    normalized.includes('پلاسما') ||
    normalized.includes('نانو')
  ) {
    metalnessShift = 0.38;
    roughnessShift = -0.26;
    emissiveIntensity += 0.1;
    accentEmissiveIntensity += 0.25;
  } else if (
    normalized.includes('روح') ||
    normalized.includes('کوانتوم') ||
    normalized.includes('ماتریکس') ||
    normalized.includes('مسافر') ||
    normalized.includes('سایونیک') ||
    normalized.includes('ذهن‌خوان') ||
    normalized.includes('جادوزاده') ||
    normalized.includes('سیرن') ||
    normalized.includes('سایرن')
  ) {
    locomotion = 'float';
    emissiveIntensity += 0.18;
    accentEmissiveIntensity += 0.3;
  } else if (normalized.includes('بلورزادگان')) {
    metalnessShift = 0.22;
    roughnessShift = -0.32;
    emissiveIntensity += 0.18;
    accentEmissiveIntensity += 0.4;
  } else if (normalized.includes('ققنوس') || normalized.includes('خورشید')) {
    primaryHex = '#f59e0b';
    accentHex = '#ef4444';
    emissiveHex = '#fb923c';
    emissiveIntensity += 0.16;
  } else if (normalized.includes('گدازه') || normalized.includes('آتشین')) {
    primaryHex = '#7f1d1d';
    accentHex = '#f97316';
    emissiveHex = '#fb923c';
    emissiveIntensity += 0.14;
  } else if (normalized.includes('یخی')) {
    primaryHex = '#0369a1';
    accentHex = '#7dd3fc';
    emissiveHex = '#38bdf8';
    roughnessShift = -0.22;
  } else if (normalized.includes('دیو سفید')) {
    primaryHex = '#e2e8f0';
    accentHex = '#ef4444';
    emissiveHex = '#38bdf8';
    statureX *= 1.12;
    statureY *= 1.12;
    statureZ *= 1.12;
  } else if (normalized.includes('ارباب تاریکی') || normalized.includes('اینفرنو')) {
    primaryHex = '#1c060d';
    accentHex = '#fde047';
    emissiveHex = '#fb7185';
    statureX *= 1.14;
    statureY *= 1.16;
    statureZ *= 1.14;
    emissiveIntensity = 0.48;
    accentEmissiveIntensity = 2.4;
  } else if (normalized.includes('شیطان سایه')) {
    primaryHex = '#1e1035';
    accentHex = accentColor || '#c084fc';
    emissiveHex = accentColor || '#a855f7';
    locomotion = 'demon_hover';
  } else if (normalized.includes('غول زنجیرشده')) {
    primaryHex = '#291712';
    accentHex = accentColor || '#f59e0b';
    emissiveHex = accentColor || '#ea580c';
    statureX *= 1.12;
    statureY *= 1.12;
    statureZ *= 1.12;
    locomotion = 'heavy_stomp';
  } else if (
    normalized.includes('خون‌آشام') ||
    normalized.includes('خون اشام') ||
    normalized.includes('ومپایر') ||
    normalized.includes('vampire')
  ) {
    primaryHex = '#4c0519';
    accentHex = '#e11d48';
    emissiveHex = '#fb7185';
    emissiveIntensity += 0.12;
  } else if (normalized.includes('دائو') || normalized.includes('راهب')) {
    primaryHex = blendHex('#0f766e', primaryHex, 0.35);
    accentHex = '#fbbf24';
    emissiveHex = '#2dd4bf';
    emissiveIntensity += 0.14;
  }

  // در حالت دشمن، ترکیب هوشمند با رنگ هشدار دشمن بدون از بین بردن هویت رنگی نژاد
  if (isEnemy && !isHellLord) {
    primaryHex = blendHex(primaryHex, primaryColor || '#dc2626', 0.34);
    emissiveHex = blendHex(emissiveHex, accentColor || '#f43f5e', 0.42);
  } else if (isHellLord) {
    primaryHex = blendHex(primaryHex, primaryColor || '#ef4444', 0.42);
    accentHex = accentColor || accentHex;
    emissiveHex = accentColor || emissiveHex;
  } else if (isHero && rarityColor) {
    emissiveHex = blendHex(emissiveHex, rarityColor, 0.36);
  }

  const targetHeightByBody: Record<RaceModelBodyType, number> = {
    humanoid: 1.12,
    angel: 1.18,
    dragon: 1.26,
    golem: 1.32,
    demon: 1.34,
  };

  const hiddenNodeNames =
    bodyType === 'dragon'
      ? DRAGON_HIDDEN_NODES
      : bodyType === 'demon'
        ? DEMON_HIDDEN_NODES
        : humanoidVariant === 'cyborg'
          ? CYBORG_HIDDEN_NODES
          : EMPTY_HIDDEN_NODES;

  const modelUrl =
    bodyType === 'humanoid' && humanoidVariant
      ? HUMANOID_MODEL_URLS[humanoidVariant]
      : RACE_MODEL_URLS[bodyType];

  return {
    bodyType,
    humanoidVariant,
    modelUrl,
    hiddenNodeNames,
    // مدل dragon_beast در فایل GLB رو به +X ساخته شده؛ با چرخش -90 درجه حول Y هم‌جهت +Z بقیه نژادها می‌شود
    modelRotationY: bodyType === 'dragon' ? -Math.PI / 2 : 0,
    targetHeight: targetHeightByBody[bodyType],
    scaleVec: [
      THREE.MathUtils.clamp(statureX, 0.76, 1.3),
      THREE.MathUtils.clamp(statureY, 0.74, 1.32),
      THREE.MathUtils.clamp(statureZ, 0.76, 1.3),
    ],
    primaryHex,
    accentHex,
    emissiveHex,
    emissiveIntensity: THREE.MathUtils.clamp(emissiveIntensity, 0.14, 0.62),
    accentEmissiveIntensity: THREE.MathUtils.clamp(accentEmissiveIntensity, 1.1, 2.5),
    metalnessShift,
    roughnessShift,
    locomotion,
  };
}

type RightHandWeaponKind = 'blade' | 'staff' | 'bow' | 'plasma' | 'hammer' | 'scythe';

export interface RaceWeaponAttachmentConfig {
  kind: RaceWeaponKind;
  url: string;
  fallbackKind: RightHandWeaponKind;
}

export function resolveRaceWeaponConfig(params: {
  race?: string;
  bodyType: RaceModelBodyType;
  isMercenary?: boolean;
  isHellLord?: boolean;
  heroClassKey?: RaceAvatar3DProps['heroClassKey'];
  hasWeaponSocket?: boolean;
}): RaceWeaponAttachmentConfig | null {
  const {
    race = '',
    bodyType,
    isMercenary = false,
    isHellLord = false,
    heroClassKey,
    hasWeaponSocket = false,
  } = params;

  const normalized = race.trim().toLowerCase();

  // فرشتگان (دارای نیزه آسمانی)، اژدها و شیاطین (دارای شمشیر عظیم دوزخی) تنها در صورت وجود Weapon_Socket سلاح جداگانه می‌گیرند
  if (
    !hasWeaponSocket &&
    (isHellLord || bodyType === 'angel' || bodyType === 'dragon' || bodyType === 'demon')
  ) {
    return null;
  }

  // ۱. خون‌آشام‌ها و الف‌های تاریک (بررسی پیش از الف‌های معمولی برای تداخل نداشتن «الف تاریک» با «الف»)
  if (
    normalized.includes('خون‌آشام') ||
    normalized.includes('خون اشام') ||
    normalized.includes('ومپایر') ||
    normalized.includes('vampire') ||
    normalized.includes('الف تاریک') ||
    normalized.includes('دارک الف') ||
    normalized.includes('dark elf')
  ) {
    return {
      kind: 'shadow_scythe',
      url: RACE_WEAPON_URLS.shadow_scythe,
      fallbackKind: 'scythe',
    };
  }

  // ۲. دورف‌ها، بربرها و غول‌ها (و تایتان‌ها/گولم‌ها)
  if (
    bodyType === 'golem' ||
    normalized.includes('دورف') ||
    normalized.includes('کوتوله') ||
    normalized.includes('بربر') ||
    normalized.includes('غول') ||
    normalized.includes('تایتان') ||
    normalized.includes('گولم') ||
    normalized.includes('ترول') ||
    normalized.includes('اورک') ||
    normalized.includes('سیکلوپ') ||
    normalized.includes('dwarf') ||
    normalized.includes('barbarian') ||
    normalized.includes('giant') ||
    normalized.includes('titan') ||
    normalized.includes('golem') ||
    normalized.includes('orc')
  ) {
    return {
      kind: 'dwarf_hammer',
      url: RACE_WEAPON_URLS.dwarf_hammer,
      fallbackKind: 'hammer',
    };
  }

  // ۳. جادوگران و راهبان دائو (و نیمه‌خدایان/ارواح جادویی)
  if (
    normalized.includes('جادو') ||
    normalized.includes('ساحر') ||
    normalized.includes('آرکین') ||
    normalized.includes('ارکین') ||
    normalized.includes('طلسم') ||
    normalized.includes('کاهن') ||
    normalized.includes('عارف') ||
    normalized.includes('دائو') ||
    normalized.includes('داو') ||
    normalized.includes('راهب') ||
    normalized.includes('نیمه‌خدا') ||
    normalized.includes('نیمه خدا') ||
    normalized.includes('خدازاده') ||
    normalized.includes('رویاپرداز') ||
    normalized.includes('روح') ||
    normalized.includes('ارواح') ||
    normalized.includes('شبح') ||
    normalized.includes('سایونیک') ||
    normalized.includes('ذهن‌خوان') ||
    normalized.includes('mage') ||
    normalized.includes('wizard') ||
    normalized.includes('sorcerer') ||
    normalized.includes('warlock') ||
    normalized.includes('mystic') ||
    normalized.includes('dao') ||
    normalized.includes('monk') ||
    (!normalized && heroClassKey === 'mage')
  ) {
    return {
      kind: 'dao_staff',
      url: RACE_WEAPON_URLS.dao_staff,
      fallbackKind: 'staff',
    };
  }

  // ۴. سایبورگ‌ها و فضایی‌ها
  if (
    normalized.includes('سایبورگ') ||
    normalized.includes('سایبر') ||
    normalized.includes('اندروید') ||
    normalized.includes('آندروئید') ||
    normalized.includes('سینتتیک') ||
    normalized.includes('ترابشر') ||
    normalized.includes('ربات') ||
    normalized.includes('هکر') ||
    normalized.includes('رپلیکانت') ||
    normalized.includes('نانو') ||
    normalized.includes('ماتریکس') ||
    normalized.includes('دیجیتال') ||
    normalized.includes('فضا') ||
    normalized.includes('فضایی') ||
    normalized.includes('کیهان') ||
    normalized.includes('کیهانی') ||
    normalized.includes('مدار') ||
    normalized.includes('مداری') ||
    normalized.includes('کوانتوم') ||
    normalized.includes('کوانتومی') ||
    normalized.includes('لژیون ستاره‌ای') ||
    normalized.includes('کلون') ||
    normalized.includes('بیگانه') ||
    normalized.includes('بعد چهارم') ||
    normalized.includes('مسافر') ||
    normalized.includes('آسمان‌نورد') ||
    normalized.includes('پلاسما') ||
    normalized.includes('رادیواکتیو') ||
    normalized.includes('cyborg') ||
    normalized.includes('android') ||
    normalized.includes('synthetic') ||
    normalized.includes('space') ||
    normalized.includes('alien')
  ) {
    return {
      kind: 'cyber_gun',
      url: RACE_WEAPON_URLS.cyber_gun,
      fallbackKind: 'plasma',
    };
  }

  // ۵. الف‌ها و نژادهای طبیعت‌گرا
  if (
    normalized.includes('الف') ||
    normalized.includes('طبیعت') ||
    normalized.includes('جنگل') ||
    normalized.includes('دشت') ||
    normalized.includes('درخت') ||
    normalized.includes('گیاه') ||
    normalized.includes('میسلیوم') ||
    normalized.includes('قارچ') ||
    normalized.includes('دروید') ||
    normalized.includes('دریاد') ||
    normalized.includes('فرزند باد') ||
    normalized.includes('سبز') ||
    normalized.includes('آتلانتی') ||
    normalized.includes('سیرن') ||
    normalized.includes('سایرن') ||
    normalized.includes('دریامرد') ||
    normalized.includes('هابیت') ||
    normalized.includes('سنتور') ||
    normalized.includes('سانتور') ||
    normalized.includes('قنطورس') ||
    normalized.includes('elf') ||
    normalized.includes('elven') ||
    normalized.includes('nature') ||
    normalized.includes('sylvan') ||
    normalized.includes('druid') ||
    normalized.includes('dryad') ||
    normalized.includes('forest')
  ) {
    return {
      kind: 'elven_blade',
      url: RACE_WEAPON_URLS.elven_blade,
      fallbackKind: 'blade',
    };
  }

  // ۶. انسان‌ها، شوالیه‌ها، سربازان و مزدوران
  if (isMercenary || bodyType === 'humanoid' || hasWeaponSocket) {
    return {
      kind: 'human_sword',
      url: RACE_WEAPON_URLS.human_sword,
      fallbackKind: 'blade',
    };
  }

  return null;
}

function resolveRightHandWeaponKind(
  archetype: RaceArchetype,
  heroClassKey?: RaceAvatar3DProps['heroClassKey'],
  race?: string,
): RightHandWeaponKind {
  const normalized = (race ?? '').toLowerCase();
  if (
    normalized.includes('خون‌آشام') ||
    normalized.includes('خون اشام') ||
    normalized.includes('ومپایر') ||
    normalized.includes('الف تاریک') ||
    normalized.includes('دارک الف')
  ) {
    return 'scythe';
  }
  if (
    normalized.includes('دورف') ||
    normalized.includes('کوتوله') ||
    normalized.includes('بربر') ||
    normalized.includes('غول') ||
    normalized.includes('تایتان') ||
    normalized.includes('گولم')
  ) {
    return 'hammer';
  }
  if (archetype === 'elf') {
    if (heroClassKey === 'mage' || heroClassKey === 'researcher') return 'staff';
    return 'bow';
  }
  if (archetype === 'cyborg') {
    if (heroClassKey === 'mage' || heroClassKey === 'researcher') return 'staff';
    return 'plasma';
  }
  if (heroClassKey === 'mage' || heroClassKey === 'researcher') return 'staff';
  if (heroClassKey === 'warrior' || heroClassKey === 'guardian') return 'blade';

  if (
    normalized.includes('جادو') ||
    normalized.includes('ساحر') ||
    normalized.includes('کاهن') ||
    normalized.includes('دائو') ||
    normalized.includes('راهب') ||
    normalized.includes('دانشمند') ||
    normalized.includes('mage') ||
    normalized.includes('wizard') ||
    normalized.includes('mystic')
  ) {
    return 'staff';
  }
  if (
    normalized.includes('کمان') ||
    normalized.includes('تیرانداز') ||
    normalized.includes('archer')
  ) {
    return 'bow';
  }
  return 'blade';
}

/* ============================================================================
 * 1. SHARED PROCEDURAL GEOMETRIES (Module-level singleton cache for mobile FPS)
 * ============================================================================ */

interface SharedAvatarGeometries {
  cuirassGeo: THREE.ExtrudeGeometry;
  pauldronGeo: THREE.ExtrudeGeometry;
  capeUpperGeo: THREE.ExtrudeGeometry;
  capeLowerGeo: THREE.ExtrudeGeometry;
  helmCrestGeo: THREE.ExtrudeGeometry;
  greaveGeo: THREE.LatheGeometry;
  dragonWingInnerGeo: THREE.ExtrudeGeometry;
  dragonWingOuterGeo: THREE.ExtrudeGeometry;
  mercBannerGeo: THREE.ExtrudeGeometry;
  mermaidFinGeo: THREE.ExtrudeGeometry;
  dorsalFinGeo: THREE.ExtrudeGeometry;
}

let cachedAvatarGeos: SharedAvatarGeometries | null = null;

function getAvatarGeometries(): SharedAvatarGeometries {
  if (cachedAvatarGeos) return cachedAvatarGeos;

  // Sculpted armored breastplate / cuirass silhouette
  const cuirassShape = new THREE.Shape();
  cuirassShape.moveTo(-0.11, -0.14);
  cuirassShape.lineTo(0.11, -0.14);
  cuirassShape.lineTo(0.155, 0.06);
  cuirassShape.lineTo(0.09, 0.14);
  cuirassShape.lineTo(-0.09, 0.14);
  cuirassShape.lineTo(-0.155, 0.06);
  cuirassShape.closePath();
  const cuirassGeo = new THREE.ExtrudeGeometry(cuirassShape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 2,
    steps: 1,
  });
  cuirassGeo.center();
  cuirassGeo.computeVertexNormals();

  // Curved layered shoulder pauldron
  const pauldronShape = new THREE.Shape();
  pauldronShape.moveTo(-0.085, -0.025);
  pauldronShape.quadraticCurveTo(0, 0.065, 0.09, -0.015);
  pauldronShape.lineTo(0.065, -0.055);
  pauldronShape.quadraticCurveTo(0, 0.01, -0.065, -0.055);
  pauldronShape.closePath();
  const pauldronGeo = new THREE.ExtrudeGeometry(pauldronShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    steps: 1,
  });
  pauldronGeo.center();
  pauldronGeo.computeVertexNormals();

  // Flowing cape upper panel (top-pivoted at y = 0)
  const capeUpperShape = new THREE.Shape();
  capeUpperShape.moveTo(-0.135, 0);
  capeUpperShape.lineTo(0.135, 0);
  capeUpperShape.lineTo(0.165, -0.24);
  capeUpperShape.lineTo(-0.165, -0.24);
  capeUpperShape.closePath();
  const capeUpperGeo = new THREE.ExtrudeGeometry(capeUpperShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    steps: 1,
  });
  capeUpperGeo.translate(0, 0, -0.009);
  capeUpperGeo.computeVertexNormals();

  // Flowing cape lower panel (top-pivoted at y = 0, jagged tapered tail)
  const capeLowerShape = new THREE.Shape();
  capeLowerShape.moveTo(-0.162, 0);
  capeLowerShape.lineTo(0.162, 0);
  capeLowerShape.lineTo(0.195, -0.23);
  capeLowerShape.lineTo(0.075, -0.27);
  capeLowerShape.lineTo(0, -0.235);
  capeLowerShape.lineTo(-0.075, -0.27);
  capeLowerShape.lineTo(-0.195, -0.23);
  capeLowerShape.closePath();
  const capeLowerGeo = new THREE.ExtrudeGeometry(capeLowerShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    steps: 1,
  });
  capeLowerGeo.translate(0, 0, -0.007);
  capeLowerGeo.computeVertexNormals();

  // Swept knight/cyborg helm crest fin
  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.11, 0);
  crestShape.quadraticCurveTo(-0.04, 0.13, 0.11, 0.085);
  crestShape.lineTo(0.13, 0);
  crestShape.closePath();
  const helmCrestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
    steps: 1,
  });
  helmCrestGeo.translate(0, 0, -0.013);
  helmCrestGeo.rotateY(Math.PI / 2);
  helmCrestGeo.computeVertexNormals();

  // Anatomical tapered armored greave (Lathe)
  const greavePoints = [
    new THREE.Vector2(0.044, -0.09),
    new THREE.Vector2(0.056, -0.03),
    new THREE.Vector2(0.06, 0.04),
    new THREE.Vector2(0.05, 0.09),
  ];
  const greaveGeo = new THREE.LatheGeometry(greavePoints, 10);
  greaveGeo.computeVertexNormals();

  // Scalloped dragon inner wing membrane
  const dwInner = new THREE.Shape();
  dwInner.moveTo(0, 0);
  dwInner.lineTo(-0.36, 0.14);
  dwInner.quadraticCurveTo(-0.28, -0.14, -0.18, -0.28);
  dwInner.quadraticCurveTo(-0.08, -0.18, 0, -0.24);
  dwInner.closePath();
  const dragonWingInnerGeo = new THREE.ExtrudeGeometry(dwInner, {
    depth: 0.012,
    bevelEnabled: false,
    steps: 1,
  });
  dragonWingInnerGeo.translate(0, 0, -0.006);
  dragonWingInnerGeo.computeVertexNormals();

  // Scalloped dragon outer wing membrane
  const dwOuter = new THREE.Shape();
  dwOuter.moveTo(0, 0);
  dwOuter.lineTo(-0.46, 0.16);
  dwOuter.quadraticCurveTo(-0.38, -0.16, -0.26, -0.34);
  dwOuter.quadraticCurveTo(-0.14, -0.2, 0, -0.3);
  dwOuter.closePath();
  const dragonWingOuterGeo = new THREE.ExtrudeGeometry(dwOuter, {
    depth: 0.01,
    bevelEnabled: false,
    steps: 1,
  });
  dragonWingOuterGeo.translate(0, 0, -0.005);
  dragonWingOuterGeo.computeVertexNormals();

  // Swallowtail mercenary war-banner pennant (top-left pivoted at pole edge x = 0)
  const bannerShape = new THREE.Shape();
  bannerShape.moveTo(0, 0.22);
  bannerShape.lineTo(0.36, 0.16);
  bannerShape.lineTo(0.28, 0.0);
  bannerShape.lineTo(0.36, -0.16);
  bannerShape.lineTo(0, -0.22);
  bannerShape.closePath();
  const mercBannerGeo = new THREE.ExtrudeGeometry(bannerShape, {
    depth: 0.012,
    bevelEnabled: false,
    steps: 1,
  });
  mercBannerGeo.translate(0, 0, -0.006);
  mercBannerGeo.computeVertexNormals();

  // Crescent mermaid & leviathan caudal tail fin (pivoted at base y = 0 pointing -Y)
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.04, 0);
  finShape.quadraticCurveTo(-0.24, -0.12, -0.26, -0.34);
  finShape.quadraticCurveTo(-0.1, -0.2, 0, -0.14);
  finShape.quadraticCurveTo(0.1, -0.2, 0.26, -0.34);
  finShape.quadraticCurveTo(0.24, -0.12, 0.04, 0);
  finShape.closePath();
  const mermaidFinGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    steps: 1,
  });
  mermaidFinGeo.translate(0, 0, -0.009);
  mermaidFinGeo.computeVertexNormals();

  // Swept dorsal aquatic fin
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0, 0);
  dorsalShape.quadraticCurveTo(0.08, 0.18, -0.14, 0.24);
  dorsalShape.quadraticCurveTo(-0.06, 0.09, -0.18, 0);
  dorsalShape.closePath();
  const dorsalFinGeo = new THREE.ExtrudeGeometry(dorsalShape, {
    depth: 0.016,
    bevelEnabled: false,
    steps: 1,
  });
  dorsalFinGeo.translate(0, 0, -0.008);
  dorsalFinGeo.rotateY(Math.PI / 2);
  dorsalFinGeo.computeVertexNormals();

  cachedAvatarGeos = {
    cuirassGeo,
    pauldronGeo,
    capeUpperGeo,
    capeLowerGeo,
    helmCrestGeo,
    greaveGeo,
    dragonWingInnerGeo,
    dragonWingOuterGeo,
    mercBannerGeo,
    mermaidFinGeo,
    dorsalFinGeo,
  };
  return cachedAvatarGeos;
}

/* ============================================================================
 * 2. CUSTOM GLSL PBR SHADER (onBeforeCompile: Rim Fresnel + Race Energy Pulse)
 * ============================================================================ */

interface RaceShaderUniforms {
  uTime: { value: number };
  uRaceColor: { value: THREE.Color };
  // x: raceMode (0..6), y: fresnelStrength, z: pulseStrength, w: hitFlash
  uShaderParams: { value: THREE.Vector4 };
}

const ARCHETYPE_SHADER_MODE: Record<RaceArchetype, number> = {
  angel: 0,
  dragon: 1,
  cyborg: 2,
  alien: 3,
  orc: 4,
  elf: 5,
  human: 6,
};

function createRacePbrMaterial(
  params: THREE.MeshStandardMaterialParameters,
  sharedUniforms: RaceShaderUniforms,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.customProgramCacheKey = () => 'takvin-race-pbr-shader-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uRaceColor = sharedUniforms.uRaceColor;
    shader.uniforms.uShaderParams = sharedUniforms.uShaderParams;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vRaceLocalPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRaceLocalPos = position;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uRaceColor;
uniform vec4 uShaderParams;
varying vec3 vRaceLocalPos;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 raceViewDir = normalize(vViewPosition);
float raceFresnel = pow(clamp(1.0 - max(dot(normalize(normal), raceViewDir), 0.0), 0.0, 1.0), 2.5);
float rMode = uShaderParams.x;
float racePulse = 0.0;
if (rMode < 0.5) {
  // Angel: golden celestial radiance sweep
  float wave = 0.55 + 0.45 * sin(vRaceLocalPos.y * 12.0 - uTime * 3.2);
  racePulse = wave * smoothstep(0.25, 0.92, abs(sin(vRaceLocalPos.x * 7.5 + uTime * 1.3)));
} else if (rMode < 1.5) {
  // Dragon: volcanic magma veins across scales
  float v1 = sin(vRaceLocalPos.y * 17.0 + vRaceLocalPos.z * 13.0 + uTime * 2.1);
  float v2 = cos(vRaceLocalPos.x * 15.0 - vRaceLocalPos.y * 11.0 - uTime * 1.5);
  racePulse = smoothstep(0.55, 0.96, abs(v1 * v2)) * (0.72 + 0.28 * sin(uTime * 3.8));
} else if (rMode < 2.5) {
  // Cyborg: neon cybernetic scanlines & circuit lattice
  float scan = smoothstep(0.78, 0.99, sin(vRaceLocalPos.y * 22.0 - uTime * 5.0));
  float grid = smoothstep(0.84, 0.98, abs(sin(vRaceLocalPos.x * 24.0) * cos(vRaceLocalPos.z * 24.0)));
  racePulse = max(scan * 0.85, grid * (0.65 + 0.35 * sin(uTime * 3.4)));
} else if (rMode < 3.5) {
  // Alien: bioluminescent cellular rings
  float bio = sin(length(vRaceLocalPos.xz) * 18.0 - uTime * 3.6 + vRaceLocalPos.y * 9.5);
  racePulse = smoothstep(0.32, 0.95, bio) * 0.88;
} else if (rMode < 4.5) {
  // Orc: molten battle-fury ember pulse
  float throb = 0.5 + 0.5 * sin(uTime * 4.2);
  float scar = smoothstep(0.68, 0.97, sin(vRaceLocalPos.x * 13.0 + vRaceLocalPos.y * 13.0));
  racePulse = scar * (0.4 + 0.6 * throb);
} else if (rMode < 5.5) {
  // Elf: arcane sylvan rune shimmer
  float rune = sin(vRaceLocalPos.y * 15.0 + vRaceLocalPos.x * 10.0 + uTime * 2.5);
  racePulse = smoothstep(0.54, 0.95, rune) * (0.6 + 0.4 * cos(uTime * 2.3));
} else {
  // Human: crisp heroic steel rim sheen
  racePulse = smoothstep(0.66, 0.98, sin(vRaceLocalPos.y * 10.0 - uTime * 2.7)) * 0.68;
}
totalEmissiveRadiance += uRaceColor * (raceFresnel * uShaderParams.y + racePulse * uShaderParams.z);
totalEmissiveRadiance += vec3(1.0, 0.22, 0.16) * uShaderParams.w * (0.35 + raceFresnel * 0.95);`,
      );
  };
  return mat;
}

/* ============================================================================
 * 3. SPRING DAMPING PHYSICS HELPERS (Zero Heap Allocations in useFrame)
 * ============================================================================ */

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
): [number, number] {
  const force = (target - value) * stiffness;
  const nextVel = (velocity + force * dt) * Math.exp(-damping * dt);
  const nextVal = value + nextVel * dt;
  return [nextVal, nextVel];
}

/* ============================================================================
 * 4. WEAPONS & COMPOSITE WINGS
 * ============================================================================ */

const RightHandWeaponMesh: React.FC<{
  kind: RightHandWeaponKind;
  glowColor: string;
  isHero: boolean;
}> = ({ kind, glowColor, isHero }) => {
  if (kind === 'staff') {
    return (
      <group position={[0.02, -0.02, 0.08]} rotation={[0.42, 0, 0]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.025, 0.74, 8]} />
          <meshStandardMaterial color="#5c2d0c" roughness={0.78} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <torusGeometry args={[0.027, 0.008, 6, 12]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.56, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.028, 0.09, 6]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.2} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.69, 0]}>
          <octahedronGeometry args={[0.078, 0]} />
          <meshStandardMaterial
            color="#e9d5ff"
            emissive={isHero ? glowColor : '#38bdf8'}
            emissiveIntensity={isHero ? 2.1 : 1.5}
            roughness={0.12}
            metalness={0.2}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.69, 0]} rotation={[Math.PI / 3, 0.4, 0]}>
          <torusGeometry args={[0.105, 0.009, 6, 16]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive={isHero ? glowColor : '#38bdf8'}
            emissiveIntensity={1.6}
            roughness={0.18}
            metalness={0.8}
            toneMapped={false}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'bow') {
    const bowGlow = isHero ? glowColor : '#34d399';
    return (
      <group position={[0.03, -0.02, 0.14]} rotation={[0.12, Math.PI / 2, 0]}>
        <mesh position={[0.24, 0, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.026, 0.14, 8]} />
          <meshStandardMaterial color="#451a03" roughness={0.82} metalness={0.1} />
        </mesh>
        <mesh rotation={[0, 0, -Math.PI / 2]} castShadow>
          <torusGeometry args={[0.27, 0.02, 8, 20, Math.PI]} />
          <meshStandardMaterial color="#d97706" roughness={0.3} metalness={0.74} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation={[0, 0, 0.45]} castShadow>
          <coneGeometry args={[0.024, 0.11, 6]} />
          <meshStandardMaterial color="#fde047" roughness={0.22} metalness={0.88} />
        </mesh>
        <mesh position={[0, -0.27, 0]} rotation={[0, 0, Math.PI - 0.45]} castShadow>
          <coneGeometry args={[0.024, 0.11, 6]} />
          <meshStandardMaterial color="#fde047" roughness={0.22} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[0.0055, 0.0055, 0.54, 4]} />
          <meshStandardMaterial
            color="#ecfeff"
            emissive={bowGlow}
            emissiveIntensity={1.25}
            roughness={0.2}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0.14, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <cylinderGeometry args={[0.01, 0.01, 0.48, 6]} />
          <meshStandardMaterial
            color="#fef9c3"
            emissive={bowGlow}
            emissiveIntensity={1.15}
            roughness={0.2}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0.39, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.026, 0.085, 4]} />
          <meshStandardMaterial
            color="#f8fafc"
            emissive={bowGlow}
            emissiveIntensity={0.85}
            metalness={0.9}
            roughness={0.16}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'plasma') {
    const plasmaGlow = isHero ? glowColor : '#22d3ee';
    return (
      <group position={[0.02, -0.02, 0.12]} rotation={[1.38, 0, 0]}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <boxGeometry args={[0.085, 0.34, 0.095]} />
          <meshStandardMaterial color="#1e293b" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.24, 0.048]}>
          <boxGeometry args={[0.036, 0.28, 0.025]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive={plasmaGlow}
            emissiveIntensity={2.2}
            roughness={0.12}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.42, 0]} castShadow>
          <cylinderGeometry args={[0.028, 0.034, 0.22, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.14} />
        </mesh>
        <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.034, 0.009, 6, 14]} />
          <meshStandardMaterial
            color={plasmaGlow}
            emissive={plasmaGlow}
            emissiveIntensity={2.5}
            toneMapped={false}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'hammer') {
    const hammerGlow = isHero ? glowColor : '#f59e0b';
    return (
      <group position={[0.02, -0.02, 0.08]} rotation={[0.55, 0, 0]}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <cylinderGeometry args={[0.026, 0.032, 0.64, 8]} />
          <meshStandardMaterial color="#451a03" roughness={0.8} metalness={0.14} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <torusGeometry args={[0.034, 0.008, 6, 12]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.22} metalness={0.9} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <boxGeometry args={[0.3, 0.17, 0.16]} />
          <meshStandardMaterial color="#475569" roughness={0.32} metalness={0.88} />
        </mesh>
        <mesh position={[0, 0.48, 0.085]}>
          <octahedronGeometry args={[0.042, 0]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive={hammerGlow}
            emissiveIntensity={isHero ? 1.9 : 1.35}
            toneMapped={false}
          />
        </mesh>
      </group>
    );
  }

  if (kind === 'scythe') {
    const scytheGlow = isHero ? glowColor : '#f43f5e';
    return (
      <group position={[0.02, -0.02, 0.08]} rotation={[0.38, 0, 0]}>
        <mesh position={[0, 0.2, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.026, 0.82, 8]} />
          <meshStandardMaterial color="#18181b" roughness={0.48} metalness={0.56} />
        </mesh>
        <mesh position={[0, 0.56, 0.02]}>
          <octahedronGeometry args={[0.048, 0]} />
          <meshStandardMaterial
            color="#fecdd3"
            emissive={scytheGlow}
            emissiveIntensity={isHero ? 2.1 : 1.5}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0.14, 0.6, 0]} rotation={[0, 0, -0.35]} castShadow>
          <boxGeometry args={[0.3, 0.055, 0.022]} />
          <meshStandardMaterial
            color="#312e81"
            emissive={scytheGlow}
            emissiveIntensity={0.45}
            metalness={0.9}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[0.32, 0.5, 0]} rotation={[0, 0, -2.1]} castShadow>
          <coneGeometry args={[0.036, 0.2, 4]} />
          <meshStandardMaterial
            color="#e2e8f0"
            emissive={scytheGlow}
            emissiveIntensity={0.75}
            metalness={0.92}
            roughness={0.14}
          />
        </mesh>
      </group>
    );
  }

  const bladeEdgeColor = isHero ? glowColor : '#38bdf8';
  return (
    <group position={[0.02, -0.02, 0.11]} rotation={[1.05, 0, 0]}>
      <mesh position={[0, -0.1, 0]} castShadow>
        <octahedronGeometry args={[0.032, 0]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0, -0.02, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.024, 0.14, 8]} />
        <meshStandardMaterial color="#451a03" roughness={0.84} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[0.18, 0.036, 0.052]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0, 0.06, 0.028]}>
        <octahedronGeometry args={[0.022, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive={bladeEdgeColor}
          emissiveIntensity={2.1}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.056, 0.44, 0.02]} />
        <meshStandardMaterial
          color="#e2e8f0"
          emissive={bladeEdgeColor}
          emissiveIntensity={isHero ? 0.65 : 0.25}
          metalness={0.94}
          roughness={0.14}
        />
      </mesh>
      <mesh position={[0, 0.3, 0.012]}>
        <boxGeometry args={[0.016, 0.36, 0.008]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive={bladeEdgeColor}
          emissiveIntensity={isHero ? 1.9 : 0.9}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0.56, 0]}>
        <coneGeometry args={[0.032, 0.1, 4]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive={bladeEdgeColor}
          emissiveIntensity={isHero ? 1.15 : 0.45}
          metalness={0.95}
          roughness={0.12}
        />
      </mesh>
    </group>
  );
};

const ANGEL_INNER_FEATHERS: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  rotZ: number;
  len: number;
  width: number;
}> = [
  { x: 0.11, y: 0.18, z: -0.01, rotZ: -0.35, len: 0.34, width: 0.065 },
  { x: 0.19, y: 0.08, z: -0.02, rotZ: -0.72, len: 0.42, width: 0.072 },
  { x: 0.2, y: -0.05, z: -0.02, rotZ: -1.12, len: 0.38, width: 0.068 },
  { x: 0.14, y: -0.16, z: -0.02, rotZ: -1.48, len: 0.28, width: 0.058 },
];

const ANGEL_OUTER_FEATHERS: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  rotZ: number;
  len: number;
  width: number;
}> = [
  { x: 0.09, y: 0.16, z: -0.02, rotZ: -0.45, len: 0.5, width: 0.078 },
  { x: 0.19, y: 0.08, z: -0.03, rotZ: -0.78, len: 0.58, width: 0.08 },
  { x: 0.22, y: -0.04, z: -0.04, rotZ: -1.12, len: 0.54, width: 0.074 },
  { x: 0.18, y: -0.16, z: -0.04, rotZ: -1.44, len: 0.44, width: 0.066 },
];

const AngelArticulatedWing: React.FC<{
  side: -1 | 1;
  outerRef: React.RefObject<THREE.Group | null>;
  wingMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
}> = ({ side, outerRef, wingMat, trimMat }) => (
  <group>
    <mesh
      position={[side * 0.14, 0.12, 0]}
      rotation={[0, 0, side * -0.95]}
      material={trimMat}
      castShadow
    >
      <cylinderGeometry args={[0.022, 0.034, 0.3, 8]} />
    </mesh>
    {ANGEL_INNER_FEATHERS.map((f, idx) => (
      <mesh
        key={`af_in_${idx}`}
        position={[side * f.x, f.y, f.z]}
        rotation={[0.06, side * 0.12, side * f.rotZ]}
        scale={[1, 1, 0.28]}
        material={wingMat}
        castShadow
      >
        <coneGeometry args={[f.width, f.len, 6]} />
      </mesh>
    ))}
    {/* مفصل دوم بال برای موج طبیعی پرها */}
    <group ref={outerRef} position={[side * 0.24, 0.2, -0.01]}>
      <mesh material={trimMat} castShadow>
        <sphereGeometry args={[0.03, 8, 8]} />
      </mesh>
      <mesh
        position={[side * 0.14, 0.04, 0]}
        rotation={[0, 0, side * -1.28]}
        material={trimMat}
        castShadow
      >
        <cylinderGeometry args={[0.014, 0.022, 0.32, 6]} />
      </mesh>
      {ANGEL_OUTER_FEATHERS.map((f, idx) => (
        <mesh
          key={`af_out_${idx}`}
          position={[side * f.x, f.y, f.z]}
          rotation={[0.08, side * 0.16, side * f.rotZ]}
          scale={[1, 1, 0.26]}
          material={wingMat}
          castShadow
        >
          <coneGeometry args={[f.width, f.len, 6]} />
        </mesh>
      ))}
    </group>
  </group>
);

/* ============================================================================
 * 5. PROCEDURAL FALLBACK COMPONENT (Fallback + Underwater Marine Rigs)
 * ============================================================================ */

const ProceduralRaceAvatarFallback: React.FC<RaceAvatar3DProps> = ({
  race,
  isHero = false,
  scale = 1,
  primaryColor = '#38bdf8',
  accentColor = '#fbbf24',
  visualProfile,
  rarityColor,
  heroClassKey,
  isEnemy = false,
  isHellLord = false,
  isShaking = false,
  prefersReducedMotion = false,
  phaseOffset = 0,
  activityMode,
  isMercenary = false,
  bannerColor,
  carryProp = 'none',
  underwaterForm,
  motionState,
}) => {
  const archetype = useMemo(() => resolveRaceArchetype(race), [race]);
  const sharedGeos = useMemo(() => getAvatarGeometries(), []);

  // Unified Hierarchical Joint Refs:
  // Root -> Pelvis -> (LeftLeg->LeftKnee, RightLeg->RightKnee, Torso -> Head / Arms->Forearms / CapeUpper->CapeLower / Wings)
  const rootAnimRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);

  const leftLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);

  const capeUpperRef = useRef<THREE.Group>(null);
  const capeLowerRef = useRef<THREE.Group>(null);
  const heroRingRef = useRef<THREE.Mesh>(null);
  const mercBannerClothRef = useRef<THREE.Group>(null);
  const carryGroupRef = useRef<THREE.Group>(null);

  // Underwater marine race articulated tail & spine refs
  const swimTailUpperRef = useRef<THREE.Group>(null);
  const swimTailLowerRef = useRef<THREE.Group>(null);
  const swimTailFinRef = useRef<THREE.Group>(null);
  const leviathanSegRefs = useRef<Array<THREE.Group | null>>([]);
  const leviathanFlipperLRef = useRef<THREE.Group>(null);
  const leviathanFlipperRRef = useRef<THREE.Group>(null);

  // Angel specific refs
  const angelLeftWingRef = useRef<THREE.Group>(null);
  const angelLeftOuterWingRef = useRef<THREE.Group>(null);
  const angelRightWingRef = useRef<THREE.Group>(null);
  const angelRightOuterWingRef = useRef<THREE.Group>(null);
  const angelHaloRef = useRef<THREE.Group>(null);

  // Dragon quadruped specific refs
  const dragonLeftWingRef = useRef<THREE.Group>(null);
  const dragonRightWingRef = useRef<THREE.Group>(null);
  const dragonLeftOuterWingRef = useRef<THREE.Group>(null);
  const dragonRightOuterWingRef = useRef<THREE.Group>(null);
  const dragonTailRef = useRef<THREE.Group>(null);
  const dragonTailTipRef = useRef<THREE.Group>(null);
  const dragonLegFLRef = useRef<THREE.Group>(null);
  const dragonLegFRRef = useRef<THREE.Group>(null);
  const dragonLegBLRef = useRef<THREE.Group>(null);
  const dragonLegBRRef = useRef<THREE.Group>(null);

  // Cyborg accent refs
  const cyborgLaserBeamRef = useRef<THREE.Mesh>(null);
  const cyborgCoreRef = useRef<THREE.Mesh>(null);

  // Alien hexapod refs
  const alienLegRefs = useRef<Array<THREE.Group | null>>([]);
  const alienAntennaLRef = useRef<THREE.Group>(null);
  const alienAntennaRRef = useRef<THREE.Group>(null);

  // Spring physics state (zero allocations per frame)
  const physRef = useRef({
    gaitBlend: 0.15,
    sleepBlend: 0,
    pelvisY: 0,
    pelvisVelY: 0,
    torsoPitch: 0,
    torsoPitchVel: 0,
    torsoTwist: 0,
    torsoTwistVel: 0,
    capePitch: 0.12,
    capePitchVel: 0,
    capeLowerPitch: 0.08,
    capeLowerVel: 0,
    recoil: 0,
    recoilVel: 0,
    hitFlash: 0,
  });

  const rightHandWeaponKind = useMemo(
    () => (isMercenary ? 'blade' : visualProfile?.weapon ?? resolveRightHandWeaponKind(archetype, heroClassKey, race)),
    [archetype, heroClassKey, race, isMercenary, visualProfile?.weapon],
  );

  const heroGlow = rarityColor ?? accentColor;

  const palette = useMemo(() => {
    if (archetype === 'angel') {
      return {
        body: isEnemy ? '#ffe4e6' : visualProfile?.skinColor ?? '#f8fafc',
        armor: isEnemy ? '#fda4af' : visualProfile?.armorColor ?? '#e2e8f0',
        trim: isEnemy ? '#fb7185' : visualProfile?.accentColor ?? '#fbbf24',
        head: visualProfile?.skinColor ?? '#fffbeb',
        wing: isEnemy ? '#fecdd3' : '#ffffff',
        wingGlow: isEnemy ? '#f43f5e' : '#bae6fd',
        shaderGlow: isEnemy ? '#fb7185' : '#fde047',
      };
    }
    if (archetype === 'dragon') {
      return {
        body: isEnemy ? '#7f1d1d' : visualProfile?.skinColor ?? '#2e1065',
        belly: isEnemy ? '#b91c1c' : visualProfile?.cloakColor ?? blendHex(primaryColor, '#581c87', 0.42),
        wing: isEnemy ? '#dc2626' : '#ea580c',
        wingBone: isEnemy ? '#450a0a' : '#1e1b4b',
        horn: '#fbbf24',
        ember: isEnemy ? '#ff2a55' : '#f97316',
        shaderGlow: isEnemy ? '#ff2a55' : '#fb923c',
      };
    }
    if (archetype === 'cyborg') {
      return {
        body: isEnemy ? '#475569' : visualProfile?.skinColor ?? '#94a3b8',
        trim: isEnemy ? '#7f1d1d' : visualProfile?.accentColor ?? '#0f172a',
        roboArm: isEnemy ? '#ef4444' : '#38bdf8',
        laser: isEnemy ? '#ff1a3c' : '#ff2244',
        head: '#cbd5e1',
        shaderGlow: isEnemy ? '#f43f5e' : '#22d3ee',
      };
    }
    if (archetype === 'alien') {
      return {
        body: isEnemy ? '#831843' : visualProfile?.skinColor ?? blendHex(primaryColor, '#0d9488', 0.55),
        chitin: isEnemy ? '#4c0519' : visualProfile?.armorColor ?? '#134e4a',
        eye: isEnemy ? '#fde047' : '#a3e635',
        shaderGlow: isEnemy ? '#fde047' : '#34d399',
      };
    }
    if (archetype === 'orc') {
      return {
        body: isEnemy ? '#14532d' : visualProfile?.skinColor ?? '#15803d',
        trim: isEnemy ? '#7f1d1d' : visualProfile?.accentColor ?? '#78350f',
        iron: visualProfile?.armorColor ?? '#475569',
        head: '#16a34a',
        clubWood: '#78350f',
        clubMetal: '#64748b',
        shaderGlow: isEnemy ? '#ef4444' : '#f97316',
      };
    }
    if (archetype === 'elf') {
      return {
        body: isEnemy ? '#881337' : visualProfile?.skinColor ?? blendHex(primaryColor, '#047857', 0.52),
        tunic: isEnemy ? '#be123c' : visualProfile?.cloakColor ?? '#065f46',
        trim: visualProfile?.accentColor ?? '#fbbf24',
        head: visualProfile?.skinColor ?? '#fef3c7',
        hair: isEnemy ? '#fecdd3' : '#fef08a',
        gem: isEnemy ? '#fb7185' : '#34d399',
        shaderGlow: isEnemy ? '#fb7185' : '#34d399',
      };
    }
    return {
      body: isEnemy ? '#991b1b' : visualProfile?.skinColor ?? blendHex(primaryColor, '#334155', 0.5),
      steel: isEnemy ? '#64748b' : visualProfile?.armorColor ?? '#cbd5e1',
      darkSteel: isEnemy ? '#450a0a' : '#334155',
      trim: isEnemy ? '#f87171' : visualProfile?.accentColor ?? '#f59e0b',
      head: visualProfile?.skinColor ?? '#fde68a',
      cloth: isEnemy ? '#7f1d1d' : visualProfile?.cloakColor ?? '#1d4ed8',
      shaderGlow: isHero ? visualProfile?.accentColor ?? heroGlow : isEnemy ? '#f87171' : '#60a5fa',
    };
  }, [
    archetype,
    isEnemy,
    primaryColor,
    isHero,
    heroGlow,
    visualProfile?.identityKey,
    visualProfile?.skinColor,
    visualProfile?.armorColor,
    visualProfile?.cloakColor,
    visualProfile?.accentColor,
  ]);

  // Shared GLSL Shader Uniform Object per Avatar Instance
  const shaderUniforms = useMemo<RaceShaderUniforms>(
    () => ({
      uTime: { value: phaseOffset },
      uRaceColor: { value: new THREE.Color(palette.shaderGlow) },
      uShaderParams: {
        value: new THREE.Vector4(
          ARCHETYPE_SHADER_MODE[archetype],
          isHero ? 0.92 : 0.58,
          isHero ? 0.72 : 0.42,
          0,
        ),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Sync shader uniform values when props change without recreating materials
  useEffect(() => {
    const teamRimHex = isHellLord
      ? '#c084fc'
      : isEnemy
        ? '#f43f5e'
        : isHero
          ? '#fbbf24'
          : '#38bdf8';
    shaderUniforms.uRaceColor.value.set(palette.shaderGlow).lerp(new THREE.Color(teamRimHex), 0.35);
    shaderUniforms.uShaderParams.value.set(
      ARCHETYPE_SHADER_MODE[archetype],
      isHellLord ? 1.05 : isEnemy ? 0.96 : isHero ? 0.94 : 0.66,
      isHero ? 0.72 : 0.42,
      shaderUniforms.uShaderParams.value.w,
    );
  }, [archetype, isHero, isEnemy, isHellLord, palette.shaderGlow, shaderUniforms]);

  // Shader-enhanced PBR Materials (disposed cleanly on unmount)
  const shaderMats = useMemo(() => {
    const bodyMat = createRacePbrMaterial(
      {
        color: palette.body,
        roughness: archetype === 'cyborg' ? 0.16 : archetype === 'orc' ? 0.76 : 0.42,
        metalness: archetype === 'cyborg' ? 0.94 : archetype === 'human' ? 0.52 : 0.28,
      },
      shaderUniforms,
    );
    const armorColor =
      archetype === 'human'
        ? palette.steel
        : archetype === 'angel'
          ? palette.armor
          : archetype === 'orc'
            ? palette.iron
            : archetype === 'dragon'
              ? palette.belly
              : archetype === 'alien'
                ? palette.chitin
                : palette.trim;
    const armorMat = createRacePbrMaterial(
      {
        color: armorColor ?? '#cbd5e1',
        roughness: archetype === 'orc' || archetype === 'dragon' ? 0.34 : 0.2,
        metalness: archetype === 'dragon' || archetype === 'alien' ? 0.42 : 0.88,
      },
      shaderUniforms,
    );
    const headMat = createRacePbrMaterial(
      {
        color: palette.head ?? palette.body,
        roughness: archetype === 'cyborg' ? 0.14 : 0.44,
        metalness: archetype === 'cyborg' ? 0.94 : 0.12,
      },
      shaderUniforms,
    );
    const wingMat = createRacePbrMaterial(
      {
        color: palette.wing ?? '#ffffff',
        roughness: archetype === 'dragon' ? 0.5 : 0.34,
        metalness: archetype === 'dragon' ? 0.18 : 0.2,
        side: THREE.DoubleSide,
      },
      shaderUniforms,
    );
    const trimMat = createRacePbrMaterial(
      {
        color: palette.trim ?? palette.horn ?? '#fbbf24',
        roughness: 0.2,
        metalness: 0.88,
      },
      shaderUniforms,
    );
    return { bodyMat, armorMat, headMat, wingMat, trimMat };
  }, [archetype, palette, shaderUniforms]);

  useEffect(() => {
    return () => {
      shaderMats.bodyMat.dispose();
      shaderMats.armorMat.dispose();
      shaderMats.headMat.dispose();
      shaderMats.wingMat.dispose();
      shaderMats.trimMat.dispose();
    };
  }, [shaderMats]);

  const basePelvisY = useMemo(() => {
    switch (archetype) {
      case 'angel':
        return 0.25;
      case 'dragon':
        return 0.34;
      case 'alien':
        return 0.34;
      case 'orc':
        return 0.26;
      case 'cyborg':
        return 0.28;
      case 'elf':
        return 0.28;
      default:
        return 0.27;
    }
  }, [archetype]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime + phaseOffset;
    const phys = physRef.current;

    // Update GLSL shader time + hit flash decay
    shaderUniforms.uTime.value = t;
    const targetFlash = isShaking ? 1.15 : 0;
    phys.hitFlash = THREE.MathUtils.damp(phys.hitFlash, targetFlash, 14, dt);
    shaderUniforms.uShaderParams.value.w = phys.hitFlash;

    if (prefersReducedMotion) return;

    const liveActivity: AvatarActivityMode =
      motionState?.activity ??
      activityMode ??
      (motionState?.isResting ? 'idle' : 'walk');

    const isSleeping = liveActivity === 'sleep';
    const isSwordTraining = liveActivity === 'sword_training';
    const isWorking = liveActivity === 'work';
    const isCarrying = liveActivity === 'carry';
    const isHunting = liveActivity === 'hunt';
    const isResting =
      isSleeping ||
      isSwordTraining ||
      isWorking ||
      liveActivity === 'idle' ||
      Boolean(motionState?.isResting && !isCarrying && liveActivity !== 'patrol' && liveActivity !== 'walk');

    const targetGait = isResting ? 0.0 : 1.0;
    phys.gaitBlend = THREE.MathUtils.damp(phys.gaitBlend, targetGait, 6.5, dt);
    phys.sleepBlend = THREE.MathUtils.damp(phys.sleepBlend, isSleeping ? 1.0 : 0.0, 4.5, dt);
    const gait = phys.gaitBlend;
    const idleBlend = 1.0 - gait;
    const sleepB = phys.sleepBlend;

    // Spring recoil when hit
    const recoilTarget = isShaking ? -0.18 * Math.sin(t * 36) : 0;
    [phys.recoil, phys.recoilVel] = stepSpring(phys.recoil, phys.recoilVel, recoilTarget, 180, 14, dt);

    // Composite idle breathing waveform
    const breathWave = Math.sin(t * 2.15) * 0.72 + Math.sin(t * 4.3 + 0.5) * 0.28;

    // Mercenary war-banner flutter
    if (mercBannerClothRef.current) {
      mercBannerClothRef.current.rotation.y = Math.sin(t * 6.4 + phaseOffset) * 0.24;
      mercBannerClothRef.current.rotation.z = Math.cos(t * 4.8 + phaseOffset) * 0.06;
    }

    // Hero floor ring
    if (heroRingRef.current) {
      const ringPulse = 1 + Math.sin(t * 2.8) * 0.045;
      heroRingRef.current.scale.set(ringPulse, ringPulse, 1);
      heroRingRef.current.rotation.z = t * 0.55;
    }

    // ------------------------------------------------------------------
    // UNDERWATER MARINE RACE RIGS (Mermaid / Aquatic Human / Leviathan)
    // ------------------------------------------------------------------
    if (underwaterForm === 'mermaid') {
      const swimFreq = isHunting ? 6.4 : 4.2;
      const swimWave = Math.sin(t * swimFreq);
      const swimCos = Math.cos(t * swimFreq);
      if (pelvisRef.current) {
        pelvisRef.current.position.y = 0.22 + swimCos * 0.055;
        pelvisRef.current.rotation.x = 0.68 + swimWave * 0.08;
        pelvisRef.current.rotation.z = Math.sin(t * swimFreq * 0.5) * 0.09;
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.x = -0.22 + swimCos * 0.08;
        torsoRef.current.rotation.y = Math.sin(t * swimFreq * 0.5) * 0.12;
      }
      if (headRef.current) {
        headRef.current.rotation.x = -0.34 - swimCos * 0.06;
        headRef.current.rotation.y = Math.sin(t * 1.4) * 0.15;
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.5 + swimWave * 0.48;
        leftArmRef.current.rotation.z = 0.42 + swimCos * 0.32;
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHunting
          ? -1.25 + Math.sin(t * 7.2) * 0.35
          : -0.42 - swimWave * 0.42;
        rightArmRef.current.rotation.z = -0.38 - swimCos * 0.28;
      }
      if (swimTailUpperRef.current) {
        swimTailUpperRef.current.rotation.x = -0.24 + Math.sin(t * swimFreq - 0.6) * 0.36;
      }
      if (swimTailLowerRef.current) {
        swimTailLowerRef.current.rotation.x = Math.sin(t * swimFreq - 1.35) * 0.48;
      }
      if (swimTailFinRef.current) {
        swimTailFinRef.current.rotation.x = Math.sin(t * swimFreq - 2.1) * 0.58;
      }
      return;
    }

    if (underwaterForm === 'aquatic_human') {
      const kickFreq = isHunting ? 7.6 : 5.2;
      const kick = Math.sin(t * kickFreq);
      const kickCos = Math.cos(t * kickFreq);
      if (pelvisRef.current) {
        pelvisRef.current.position.y = 0.24 + kickCos * 0.04;
        pelvisRef.current.rotation.x = 0.82 + kick * 0.06;
        pelvisRef.current.rotation.z = Math.sin(t * kickFreq * 0.5) * 0.1;
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.x = -0.18 + kickCos * 0.06;
        torsoRef.current.rotation.y = Math.sin(t * kickFreq * 0.5) * 0.14;
      }
      if (headRef.current) {
        headRef.current.rotation.x = -0.52;
        headRef.current.rotation.y = Math.sin(t * 1.6) * 0.14;
      }
      if (leftLegRef.current) leftLegRef.current.rotation.x = kick * 0.48;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -kick * 0.48;
      if (leftKneeRef.current) leftKneeRef.current.rotation.x = Math.max(0, -kickCos) * 0.44;
      if (rightKneeRef.current) rightKneeRef.current.rotation.x = Math.max(0, kickCos) * 0.44;
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.65 + kick * 0.52;
        leftArmRef.current.rotation.z = 0.34 + Math.abs(kickCos) * 0.26;
      }
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHunting
          ? -1.45 + Math.sin(t * 8.4) * 0.32
          : -0.58 - kick * 0.46;
        rightArmRef.current.rotation.z = -0.28 - Math.abs(kickCos) * 0.2;
      }
      return;
    }

    if (underwaterForm === 'leviathan') {
      const undulFreq = isHunting ? 4.4 : 2.8;
      if (pelvisRef.current) {
        pelvisRef.current.position.y = 0.32 + Math.sin(t * undulFreq * 0.7) * 0.09;
        pelvisRef.current.rotation.y = Math.sin(t * undulFreq) * 0.14;
        pelvisRef.current.rotation.z = Math.cos(t * undulFreq) * 0.08;
      }
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * undulFreq + 0.7) * 0.16;
        headRef.current.rotation.x = isHunting
          ? Math.sin(t * 5.2) * 0.14
          : Math.sin(t * 1.4) * 0.06;
      }
      if (leviathanFlipperLRef.current) {
        leviathanFlipperLRef.current.rotation.z = 0.22 + Math.sin(t * undulFreq) * 0.42;
        leviathanFlipperLRef.current.rotation.y = Math.cos(t * undulFreq) * 0.2;
      }
      if (leviathanFlipperRRef.current) {
        leviathanFlipperRRef.current.rotation.z = -0.22 - Math.sin(t * undulFreq) * 0.42;
        leviathanFlipperRRef.current.rotation.y = -Math.cos(t * undulFreq) * 0.2;
      }
      for (let s = 0; s < 4; s += 1) {
        const seg = leviathanSegRefs.current[s];
        if (seg) {
          seg.rotation.y = Math.sin(t * undulFreq - (s + 1) * 0.85) * (0.24 + s * 0.08);
          seg.rotation.x = Math.cos(t * undulFreq * 0.7 - s * 0.6) * 0.08;
        }
      }
      if (swimTailFinRef.current) {
        swimTailFinRef.current.rotation.y = Math.sin(t * undulFreq - 3.6) * 0.56;
      }
      return;
    }

    // ------------------------------------------------------------------
    // QUAD-LEGGED DRAGON RIG
    // ------------------------------------------------------------------
    if (archetype === 'dragon') {
      const strideFreq = t * 5.8;
      const strideSin = Math.sin(strideFreq);
      const stride = strideSin * 0.48 * gait;

      if (dragonLegFLRef.current) dragonLegFLRef.current.rotation.x = stride;
      if (dragonLegBRRef.current) dragonLegBRRef.current.rotation.x = stride;
      if (dragonLegFRRef.current) dragonLegFRRef.current.rotation.x = -stride;
      if (dragonLegBLRef.current) dragonLegBLRef.current.rotation.x = -stride;

      const bounceTarget =
        Math.abs(strideSin) * 0.032 * gait + breathWave * 0.008 * idleBlend;
      [phys.pelvisY, phys.pelvisVelY] = stepSpring(
        phys.pelvisY,
        phys.pelvisVelY,
        bounceTarget,
        140,
        15,
        dt,
      );

      if (pelvisRef.current) {
        pelvisRef.current.position.y = basePelvisY + phys.pelvisY;
        pelvisRef.current.rotation.z = Math.sin(strideFreq * 0.5) * 0.035 * gait;
        pelvisRef.current.rotation.x = phys.recoil * 0.6;
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.x = 0.04 * gait + breathWave * 0.025 * idleBlend;
        torsoRef.current.scale.set(
          1 + breathWave * 0.015 * idleBlend,
          1 + breathWave * 0.018 * idleBlend,
          1,
        );
      }
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 0.9) * 0.12 * idleBlend;
        headRef.current.rotation.x = breathWave * 0.04 * idleBlend + phys.recoil * 0.9;
      }

      const flapSpeed = 4.6 + gait * 1.4;
      const innerFlap = Math.sin(t * flapSpeed) * (0.14 + gait * 0.18);
      const outerFlex = Math.sin(t * flapSpeed - 0.68) * (0.15 + gait * 0.22);
      if (dragonLeftWingRef.current) dragonLeftWingRef.current.rotation.z = 0.26 + innerFlap;
      if (dragonRightWingRef.current) dragonRightWingRef.current.rotation.z = -0.26 - innerFlap;
      if (dragonLeftOuterWingRef.current) dragonLeftOuterWingRef.current.rotation.z = -0.2 + outerFlex;
      if (dragonRightOuterWingRef.current) dragonRightOuterWingRef.current.rotation.z = 0.2 - outerFlex;

      if (dragonTailRef.current) {
        dragonTailRef.current.rotation.y = Math.sin(t * 3.4) * (0.14 + gait * 0.12);
      }
      if (dragonTailTipRef.current) {
        dragonTailTipRef.current.rotation.y = Math.sin(t * 3.4 - 0.85) * (0.18 + gait * 0.14);
      }
      return;
    }

    // ------------------------------------------------------------------
    // HEXAPOD ALIEN RIG
    // ------------------------------------------------------------------
    if (archetype === 'alien') {
      const scuttle = t * 9.8;
      for (let i = 0; i < 6; i += 1) {
        const leg = alienLegRefs.current[i];
        if (!leg) continue;
        const tripodSign = i === 0 || i === 4 || i === 2 ? 1 : -1;
        const sideSign = i < 3 ? -1 : 1;
        const wave = Math.sin(scuttle) * tripodSign * gait;
        leg.rotation.y = wave * 0.32;
        leg.rotation.z = sideSign * (0.16 + Math.max(0, wave) * 0.26);
      }

      const bounceTarget =
        Math.abs(Math.cos(scuttle)) * 0.022 * gait + breathWave * 0.008 * idleBlend;
      [phys.pelvisY, phys.pelvisVelY] = stepSpring(
        phys.pelvisY,
        phys.pelvisVelY,
        bounceTarget,
        160,
        16,
        dt,
      );
      if (pelvisRef.current) {
        pelvisRef.current.position.y = basePelvisY + phys.pelvisY;
        pelvisRef.current.rotation.z = Math.sin(scuttle * 0.5) * 0.04 * gait;
        pelvisRef.current.rotation.x = phys.recoil * 0.6;
      }
      if (torsoRef.current) {
        torsoRef.current.scale.set(1, 1 + breathWave * 0.022 * idleBlend, 1);
      }
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 1.15) * 0.14 * idleBlend;
      }
      if (alienAntennaLRef.current) {
        alienAntennaLRef.current.rotation.x = 0.3 + Math.sin(t * 7.2) * 0.14;
      }
      if (alienAntennaRRef.current) {
        alienAntennaRRef.current.rotation.x = 0.3 + Math.cos(t * 7.6) * 0.14;
      }
      return;
    }

    // ------------------------------------------------------------------
    // BIPED HIERARCHICAL RIGS (Angel / Cyborg / Orc / Elf / Human)
    // ------------------------------------------------------------------
    const strideFreq =
      archetype === 'orc'
        ? t * 5.8
        : archetype === 'cyborg'
          ? t * 6.8
          : archetype === 'angel'
            ? t * 6.2
            : t * 7.4;

    const strideSin = Math.sin(strideFreq);
    const strideCos = Math.cos(strideFreq);
    const stepAmp =
      archetype === 'orc' ? 0.5 : archetype === 'angel' ? 0.38 : 0.56;
    const step = strideSin * stepAmp * gait;

    // 1. Pelvis spring bounce, lateral weight shift & hip counter-twist
    const bounceTarget =
      Math.abs(strideSin) * 0.036 * gait + breathWave * 0.006 * idleBlend;
    [phys.pelvisY, phys.pelvisVelY] = stepSpring(
      phys.pelvisY,
      phys.pelvisVelY,
      bounceTarget,
      170,
      15,
      dt,
    );
    const twistTarget = strideCos * 0.075 * gait;
    [phys.torsoTwist, phys.torsoTwistVel] = stepSpring(
      phys.torsoTwist,
      phys.torsoTwistVel,
      twistTarget,
      120,
      14,
      dt,
    );

    if (pelvisRef.current) {
      pelvisRef.current.position.y = basePelvisY + phys.pelvisY - sleepB * 0.14;
      pelvisRef.current.position.x = strideCos * 0.014 * gait;
      pelvisRef.current.rotation.y =
        phys.torsoTwist + (isSwordTraining ? Math.sin(t * 4.4) * 0.26 : 0);
      pelvisRef.current.rotation.z = strideSin * 0.03 * gait;
      pelvisRef.current.rotation.x = sleepB * 0.32;
    }

    // 2. Torso forward lean (sprint / work / sword training / sleep), counter-twist, and Idle Breathing
    const baseLean = archetype === 'orc' ? 0.28 : 0.0;
    const workLean = isWorking ? 0.26 + Math.sin(t * 5.2) * 0.2 : 0;
    const swordLean = isSwordTraining ? 0.16 + Math.max(0, Math.sin(t * 4.8)) * 0.14 : 0;
    const pitchTarget =
      baseLean +
      0.095 * gait +
      workLean +
      swordLean +
      breathWave * 0.022 * idleBlend +
      sleepB * 0.18 +
      phys.recoil;
    [phys.torsoPitch, phys.torsoPitchVel] = stepSpring(
      phys.torsoPitch,
      phys.torsoPitchVel,
      pitchTarget,
      135,
      13,
      dt,
    );

    if (torsoRef.current) {
      torsoRef.current.rotation.x = phys.torsoPitch;
      torsoRef.current.rotation.y =
        -phys.torsoTwist * 1.45 + (isSwordTraining ? Math.sin(t * 4.8) * 0.42 : 0);
      torsoRef.current.position.y = 0.04 + breathWave * 0.01 * idleBlend;
      const chestExpand = 1 + breathWave * 0.022 * idleBlend;
      torsoRef.current.scale.set(chestExpand, 1, chestExpand);
    }

    // 3. Head stabilization + idle curious scan / sleeping nod
    if (headRef.current) {
      headRef.current.rotation.x =
        -phys.torsoPitch * 0.45 +
        breathWave * -0.025 * idleBlend +
        sleepB * 0.35 +
        phys.recoil * 0.6;
      headRef.current.rotation.y =
        phys.torsoTwist * 0.65 +
        (isSleeping ? 0 : Math.sin(t * 0.85) * 0.1 * idleBlend);
    }

    // 4. Legs + articulated knee bend during forward swing / seated sleep
    const swordStanceLeg = isSwordTraining ? 0.28 : 0;
    if (leftLegRef.current) {
      leftLegRef.current.rotation.x = step * (1 - sleepB) - sleepB * 1.05 + swordStanceLeg;
    }
    if (rightLegRef.current) {
      rightLegRef.current.rotation.x = -step * (1 - sleepB) - sleepB * 1.05 - swordStanceLeg;
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.x = Math.max(0, -strideCos) * 0.48 * gait + sleepB * 1.15;
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.x = Math.max(0, strideCos) * 0.48 * gait + sleepB * 1.15;
    }

    // 5. Arms + articulated elbow flex (normal gait, sword training, working, carrying cargo, sleeping)
    const armIdleSway = breathWave * 0.035 * idleBlend;
    if (isSwordTraining) {
      const slashCycle = Math.sin(t * 4.8);
      const parryCycle = Math.cos(t * 4.8);
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -1.15 + slashCycle * 1.05;
        rightArmRef.current.rotation.z = -0.22 - Math.max(0, parryCycle) * 0.45;
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = -0.35 - Math.max(0, -slashCycle) * 0.65;
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.82 - parryCycle * 0.32;
        leftArmRef.current.rotation.z = 0.28 + Math.max(0, slashCycle) * 0.25;
      }
      if (leftForearmRef.current) {
        leftForearmRef.current.rotation.x = -0.62;
      }
    } else if (isWorking) {
      const strike = Math.sin(t * 5.2);
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -1.05 + strike * 0.92;
        rightArmRef.current.rotation.z = -0.14;
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x = -0.35 - Math.max(0, -strike) * 0.55;
      }
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.9 + strike * 0.72;
        leftArmRef.current.rotation.z = 0.16;
      }
      if (leftForearmRef.current) {
        leftForearmRef.current.rotation.x = -0.45;
      }
    } else if (isCarrying) {
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = -0.92 + Math.abs(strideSin) * 0.06;
        leftArmRef.current.rotation.z = 0.08;
      }
      if (leftForearmRef.current) leftForearmRef.current.rotation.x = -0.58;
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.92 + Math.abs(strideSin) * 0.06;
        rightArmRef.current.rotation.z = -0.08;
      }
      if (rightForearmRef.current) rightForearmRef.current.rotation.x = -0.58;
    } else {
      if (leftArmRef.current) {
        leftArmRef.current.rotation.x =
          (-step * 0.92 + armIdleSway) * (1 - sleepB) - sleepB * 0.35;
        leftArmRef.current.rotation.z =
          (archetype === 'orc' ? 0.14 : 0.16) + breathWave * 0.025 * idleBlend;
      }
      if (leftForearmRef.current) {
        leftForearmRef.current.rotation.x =
          -0.12 - Math.max(0, -step) * 0.42 - 0.08 * idleBlend - sleepB * 0.45;
      }

      if (rightArmRef.current) {
        const cyborgAimOffset = archetype === 'cyborg' ? -0.18 : 0;
        rightArmRef.current.rotation.x =
          (cyborgAimOffset + step * 0.88 - armIdleSway + phys.recoil * 0.5) * (1 - sleepB) -
          sleepB * 0.35;
        rightArmRef.current.rotation.z =
          (archetype === 'orc' ? -0.14 : -0.16) - breathWave * 0.02 * idleBlend;
      }
      if (rightForearmRef.current) {
        rightForearmRef.current.rotation.x =
          -0.18 - Math.max(0, step) * 0.38 - 0.1 * idleBlend - sleepB * 0.45;
      }
    }

    if (carryGroupRef.current) {
      const liveCarry = motionState?.carryProp ?? carryProp;
      carryGroupRef.current.visible = isCarrying && liveCarry !== 'none';
      carryGroupRef.current.position.y = 0.44 + Math.abs(strideSin) * 0.025 * gait;
    }

    // 6. Multi-segment Spring-Damped Cape Ripple in Wind
    const capeTarget =
      0.12 +
      gait * (0.28 + Math.sin(t * 7.6) * 0.12) +
      idleBlend * (0.04 + Math.sin(t * 2.1) * 0.045);
    [phys.capePitch, phys.capePitchVel] = stepSpring(
      phys.capePitch,
      phys.capePitchVel,
      capeTarget,
      95,
      10,
      dt,
    );
    const capeLowerTarget =
      0.06 +
      gait * (0.16 + Math.sin(t * 7.6 - 1.15) * 0.18) +
      idleBlend * (0.03 + Math.sin(t * 2.1 - 0.9) * 0.06);
    [phys.capeLowerPitch, phys.capeLowerVel] = stepSpring(
      phys.capeLowerPitch,
      phys.capeLowerVel,
      capeLowerTarget,
      85,
      8.5,
      dt,
    );

    if (capeUpperRef.current) {
      capeUpperRef.current.rotation.x = phys.capePitch;
      capeUpperRef.current.rotation.z = Math.sin(t * 3.8) * 0.03 * gait;
    }
    if (capeLowerRef.current) {
      capeLowerRef.current.rotation.x = phys.capeLowerPitch;
      capeLowerRef.current.rotation.z = Math.sin(t * 3.8 - 1.0) * 0.045 * gait;
    }

    // 7. Race-specific secondary attachments
    if (archetype === 'angel') {
      const flapAmp = 0.18 + gait * 0.14;
      const flap = Math.sin(t * 5.8) * flapAmp;
      const outerFlap = Math.sin(t * 5.8 - 0.72) * (flapAmp * 1.15);
      if (angelLeftWingRef.current) {
        angelLeftWingRef.current.rotation.y = 0.42 + flap;
        angelLeftWingRef.current.rotation.z = 0.1 + flap * 0.24;
      }
      if (angelLeftOuterWingRef.current) {
        angelLeftOuterWingRef.current.rotation.y = outerFlap * 0.75;
      }
      if (angelRightWingRef.current) {
        angelRightWingRef.current.rotation.y = -0.42 - flap;
        angelRightWingRef.current.rotation.z = -0.1 - flap * 0.24;
      }
      if (angelRightOuterWingRef.current) {
        angelRightOuterWingRef.current.rotation.y = -outerFlap * 0.75;
      }
      if (angelHaloRef.current) {
        angelHaloRef.current.rotation.y = t * 1.15;
        angelHaloRef.current.position.y = 0.29 + Math.sin(t * 3.2) * 0.022;
      }
    }

    if (archetype === 'cyborg') {
      if (cyborgLaserBeamRef.current) {
        const pulse = 0.85 + Math.sin(t * 14) * 0.15;
        cyborgLaserBeamRef.current.scale.set(pulse, 1, pulse);
      }
      if (cyborgCoreRef.current) {
        const corePulse = 1 + Math.sin(t * 5.2) * 0.09;
        cyborgCoreRef.current.scale.setScalar(corePulse);
      }
    }
  });

  const isQuadrupedOrHexapod = archetype === 'dragon' || archetype === 'alien';
  const avatarHeightScale = isHero ? 1.12 : 0.94;

  const avatarCore = (
    <group
      ref={rootAnimRef}
      position={[0, archetype === 'angel' && prefersReducedMotion ? 0.2 : 0, 0]}
      scale={[scale, scale * avatarHeightScale, scale]}
    >
      {/* حلقه نوری قهرمان روی زمین */}
      {isHero && (
        <group position={[0, 0.025, 0]}>
          <mesh ref={heroRingRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isQuadrupedOrHexapod ? 0.44 : 0.32, isQuadrupedOrHexapod ? 0.52 : 0.39, 32]}
            />
            <meshStandardMaterial
              color={heroGlow}
              emissive={heroGlow}
              emissiveIntensity={1.75}
              side={THREE.DoubleSide}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isQuadrupedOrHexapod ? 0.35 : 0.25, isQuadrupedOrHexapod ? 0.39 : 0.28, 28]}
            />
            <meshStandardMaterial
              color="#ffffff"
              emissive={heroGlow}
              emissiveIntensity={1.15}
              transparent
              opacity={0.74}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* ==================== UNDERWATER MARINE RACES (Mermaid / Aquatic Human / Leviathan) ==================== */}
      {underwaterForm === 'mermaid' && (
        <group ref={pelvisRef} position={[0, 0.22, 0]} rotation={[0.68, 0, 0]}>
          {/* دم دو‌بندی مواج پری دریایی با باله هلالی درخشان */}
          <group ref={swimTailUpperRef} position={[0, -0.04, 0]}>
            <mesh position={[0, -0.18, 0]} castShadow>
              <cylinderGeometry args={[0.135, 0.088, 0.36, 12]} />
              <meshStandardMaterial
                color={primaryColor}
                emissive={accentColor}
                emissiveIntensity={0.45}
                roughness={0.22}
                metalness={0.62}
              />
            </mesh>
            <group ref={swimTailLowerRef} position={[0, -0.34, 0]}>
              <mesh position={[0, -0.16, 0]} castShadow>
                <cylinderGeometry args={[0.085, 0.042, 0.32, 10]} />
                <meshStandardMaterial
                  color={accentColor}
                  emissive={primaryColor}
                  emissiveIntensity={0.55}
                  roughness={0.2}
                  metalness={0.68}
                />
              </mesh>
              <group ref={swimTailFinRef} position={[0, -0.31, 0]}>
                <mesh geometry={sharedGeos.mermaidFinGeo} scale={[1.15, 1.15, 1.0]}>
                  <meshStandardMaterial
                    color={accentColor}
                    emissive={accentColor}
                    emissiveIntensity={1.25}
                    transparent
                    opacity={0.86}
                    roughness={0.18}
                    metalness={0.25}
                    side={THREE.DoubleSide}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            </group>
          </group>

          {/* بالاتنه پری دریایی + زره صدفی و نیزه سه‌شاخه مرواریدی */}
          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.16, 0]}>
              <cylinderGeometry args={[0.13, 0.115, 0.28, 12]} />
              <meshStandardMaterial color="#e0f2fe" roughness={0.38} metalness={0.15} />
            </mesh>
            <mesh position={[0, 0.21, 0.05]} geometry={sharedGeos.cuirassGeo} scale={[0.82, 0.72, 0.75]}>
              <meshStandardMaterial
                color={accentColor}
                emissive={primaryColor}
                emissiveIntensity={0.75}
                roughness={0.2}
                metalness={0.75}
              />
            </mesh>
            {/* بازوها در حالت شنا */}
            <group ref={leftArmRef} position={[-0.18, 0.26, 0]}>
              <mesh position={[0, -0.13, 0]}>
                <cylinderGeometry args={[0.036, 0.032, 0.26, 8]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.38} metalness={0.12} />
              </mesh>
              <mesh position={[-0.03, -0.16, -0.02]} geometry={sharedGeos.dorsalFinGeo} scale={[0.55, 0.55, 0.55]}>
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.1} transparent opacity={0.8} toneMapped={false} />
              </mesh>
            </group>
            <group ref={rightArmRef} position={[0.18, 0.26, 0]}>
              <mesh position={[0, -0.13, 0]}>
                <cylinderGeometry args={[0.036, 0.032, 0.26, 8]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.38} metalness={0.12} />
              </mesh>
              {/* نیزه سه‌شاخه درخشان دریایی */}
              <group position={[0.02, -0.22, 0.12]} rotation={[1.25, 0, 0]}>
                <mesh position={[0, 0.25, 0]}>
                  <cylinderGeometry args={[0.018, 0.02, 0.85, 8]} />
                  <meshStandardMaterial color="#fbbf24" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.72, 0]}>
                  <coneGeometry args={[0.035, 0.18, 6]} />
                  <meshStandardMaterial color="#e0f2fe" emissive={accentColor} emissiveIntensity={2.0} toneMapped={false} />
                </mesh>
                <mesh position={[-0.075, 0.68, 0]} rotation={[0, 0, 0.25]}>
                  <coneGeometry args={[0.024, 0.14, 5]} />
                  <meshStandardMaterial color="#e0f2fe" emissive={accentColor} emissiveIntensity={1.8} toneMapped={false} />
                </mesh>
                <mesh position={[0.075, 0.68, 0]} rotation={[0, 0, -0.25]}>
                  <coneGeometry args={[0.024, 0.14, 5]} />
                  <meshStandardMaterial color="#e0f2fe" emissive={accentColor} emissiveIntensity={1.8} toneMapped={false} />
                </mesh>
              </group>
            </group>
            {/* سر، تاج مرجانی و موهای مواج نورانی */}
            <group ref={headRef} position={[0, 0.35, 0]}>
              <mesh position={[0, 0.12, 0]}>
                <sphereGeometry args={[0.145, 14, 12]} />
                <meshStandardMaterial color="#e0f2fe" roughness={0.35} metalness={0.1} />
              </mesh>
              <mesh position={[0, 0.14, -0.09]} rotation={[0.45, 0, 0]}>
                <coneGeometry args={[0.14, 0.38, 8]} />
                <meshStandardMaterial
                  color={primaryColor}
                  emissive={accentColor}
                  emissiveIntensity={0.85}
                  roughness={0.35}
                />
              </mesh>
              <mesh position={[0, 0.22, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.135, 0.015, 8, 18]} />
                <meshStandardMaterial color="#fde047" emissive="#fbbf24" emissiveIntensity={1.5} metalness={0.85} roughness={0.2} toneMapped={false} />
              </mesh>
              <mesh position={[-0.05, 0.13, 0.125]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive={accentColor} emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
              <mesh position={[0.05, 0.13, 0.125]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive={accentColor} emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {underwaterForm === 'aquatic_human' && (
        <group ref={pelvisRef} position={[0, 0.24, 0]} rotation={[0.82, 0, 0]}>
          {/* پاهای شناگر انسان آبی با باله شنا */}
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.095 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.095 },
          ].map((leg, idx) => (
            <group key={`aqleg_${idx}`} ref={leg.ref} position={[leg.x, 0, 0]}>
              <mesh position={[0, -0.09, 0]}>
                <cylinderGeometry args={[0.055, 0.048, 0.18, 8]} />
                <meshStandardMaterial color={primaryColor} roughness={0.3} metalness={0.45} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.18, 0]}>
                <mesh position={[0, -0.09, 0]}>
                  <cylinderGeometry args={[0.048, 0.04, 0.18, 8]} />
                  <meshStandardMaterial color={primaryColor} roughness={0.3} metalness={0.45} />
                </mesh>
                <mesh position={[0, -0.2, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
                  <boxGeometry args={[0.12, 0.24, 0.022]} />
                  <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.85} roughness={0.25} />
                </mesh>
              </group>
            </group>
          ))}
          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.19, 0]}>
              <boxGeometry args={[0.3, 0.3, 0.19]} />
              <meshStandardMaterial color={primaryColor} roughness={0.28} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0.2, 0.04]} geometry={sharedGeos.cuirassGeo} scale={[0.92, 0.92, 0.9]}>
              <meshStandardMaterial color="#0f766e" emissive={accentColor} emissiveIntensity={0.55} roughness={0.22} metalness={0.78} />
            </mesh>
            {/* باله پشتی آتلانتی */}
            <mesh position={[0, 0.22, -0.12]} geometry={sharedGeos.dorsalFinGeo} scale={[1.25, 1.35, 1.1]}>
              <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.35} transparent opacity={0.85} toneMapped={false} />
            </mesh>
            <group ref={leftArmRef} position={[-0.22, 0.3, 0]}>
              <mesh position={[0, -0.15, 0]}>
                <cylinderGeometry args={[0.046, 0.04, 0.3, 8]} />
                <meshStandardMaterial color={primaryColor} roughness={0.3} metalness={0.45} />
              </mesh>
            </group>
            <group ref={rightArmRef} position={[0.22, 0.3, 0]}>
              <mesh position={[0, -0.15, 0]}>
                <cylinderGeometry args={[0.046, 0.04, 0.3, 8]} />
                <meshStandardMaterial color={primaryColor} roughness={0.3} metalness={0.45} />
              </mesh>
              <group position={[0.02, -0.24, 0.1]} rotation={[1.3, 0, 0]}>
                <mesh position={[0, 0.24, 0]}>
                  <cylinderGeometry args={[0.02, 0.022, 0.88, 8]} />
                  <meshStandardMaterial color="#38bdf8" metalness={0.88} roughness={0.18} />
                </mesh>
                <mesh position={[0, 0.72, 0]}>
                  <octahedronGeometry args={[0.068, 0]} />
                  <meshStandardMaterial color="#e0f2fe" emissive={accentColor} emissiveIntensity={2.3} toneMapped={false} />
                </mesh>
              </group>
            </group>
            <group ref={headRef} position={[0, 0.39, 0]}>
              <mesh position={[0, 0.14, 0]}>
                <sphereGeometry args={[0.16, 14, 12]} />
                <meshStandardMaterial color={primaryColor} roughness={0.28} metalness={0.4} />
              </mesh>
              <mesh position={[0, 0.26, -0.02]} geometry={sharedGeos.dorsalFinGeo} scale={[0.95, 0.95, 0.95]}>
                <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.4} toneMapped={false} />
              </mesh>
              <mesh position={[-0.055, 0.15, 0.14]}>
                <sphereGeometry args={[0.026, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive="#fef08a" emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
              <mesh position={[0.055, 0.15, 0.14]}>
                <sphereGeometry args={[0.026, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive="#fef08a" emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {underwaterForm === 'leviathan' && (
        <group ref={pelvisRef} position={[0, 0.32, 0]}>
          {/* سر و فک شاخدار لویاتان اعماق */}
          <group ref={headRef} position={[0, 0.04, 0.48]}>
            <mesh scale={[1.15, 0.82, 1.45]}>
              <boxGeometry args={[0.34, 0.24, 0.36]} />
              <meshStandardMaterial color={primaryColor} roughness={0.24} metalness={0.62} />
            </mesh>
            <mesh position={[0, -0.08, 0.16]} rotation={[0.12, 0, 0]}>
              <boxGeometry args={[0.26, 0.08, 0.38]} />
              <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
            </mesh>
            {/* شاخ‌های نوری لویاتان */}
            <mesh position={[-0.16, 0.16, -0.08]} rotation={[-0.95, 0, 0.25]}>
              <coneGeometry args={[0.045, 0.42, 6]} />
              <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
            <mesh position={[0.16, 0.16, -0.08]} rotation={[-0.95, 0, -0.25]}>
              <coneGeometry args={[0.045, 0.42, 6]} />
              <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
            {/* چشمان درخشان اعماق */}
            <mesh position={[-0.17, 0.05, 0.14]}>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color="#ffffff" emissive={accentColor} emissiveIntensity={3.0} toneMapped={false} />
            </mesh>
            <mesh position={[0.17, 0.05, 0.14]}>
              <sphereGeometry args={[0.042, 8, 8]} />
              <meshStandardMaterial color="#ffffff" emissive={accentColor} emissiveIntensity={3.0} toneMapped={false} />
            </mesh>
          </group>

          {/* تنه مرکزی + باله‌های سینه‌ای غول‌پیکر */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.24, 0.26, 0.68, 12]} />
            <meshStandardMaterial color={primaryColor} roughness={0.26} metalness={0.58} />
          </mesh>
          <mesh position={[0, 0.24, 0]} geometry={sharedGeos.dorsalFinGeo} scale={[1.6, 1.7, 1.3]}>
            <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.65} transparent opacity={0.86} toneMapped={false} />
          </mesh>
          <group ref={leviathanFlipperLRef} position={[-0.24, -0.02, 0.14]}>
            <mesh position={[-0.36, 0, -0.06]} rotation={[0.1, 0.35, 0.1]}>
              <boxGeometry args={[0.72, 0.045, 0.32]} />
              <meshStandardMaterial color={accentColor} emissive={primaryColor} emissiveIntensity={0.85} roughness={0.25} />
            </mesh>
          </group>
          <group ref={leviathanFlipperRRef} position={[0.24, -0.02, 0.14]}>
            <mesh position={[0.36, 0, -0.06]} rotation={[0.1, -0.35, -0.1]}>
              <boxGeometry args={[0.72, 0.045, 0.32]} />
              <meshStandardMaterial color={accentColor} emissive={primaryColor} emissiveIntensity={0.85} roughness={0.25} />
            </mesh>
          </group>

          {/* ستون فقرات ۴-بندی موج‌دار + باله دم عظیم */}
          <group
            ref={(el) => {
              leviathanSegRefs.current[0] = el;
            }}
            position={[0, 0, -0.34]}
          >
            <mesh position={[0, 0, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.22, 0.19, 0.48, 10]} />
              <meshStandardMaterial color={primaryColor} roughness={0.26} metalness={0.56} />
            </mesh>
            <mesh position={[0, 0.2, -0.22]} geometry={sharedGeos.dorsalFinGeo} scale={[1.3, 1.35, 1.1]}>
              <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.55} transparent opacity={0.84} toneMapped={false} />
            </mesh>
            <group
              ref={(el) => {
                leviathanSegRefs.current[1] = el;
              }}
              position={[0, 0, -0.44]}
            >
              <mesh position={[0, 0, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.18, 0.14, 0.48, 10]} />
                <meshStandardMaterial color={primaryColor} roughness={0.28} metalness={0.52} />
              </mesh>
              <group
                ref={(el) => {
                  leviathanSegRefs.current[2] = el;
                }}
                position={[0, 0, -0.44]}
              >
                <mesh position={[0, 0, -0.22]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.135, 0.085, 0.46, 8]} />
                  <meshStandardMaterial color={primaryColor} roughness={0.3} metalness={0.48} />
                </mesh>
                <group
                  ref={(el) => {
                    leviathanSegRefs.current[3] = el;
                  }}
                  position={[0, 0, -0.42]}
                >
                  <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.08, 0.04, 0.38, 8]} />
                    <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.85} />
                  </mesh>
                  <group ref={swimTailFinRef} position={[0, 0, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
                    <mesh geometry={sharedGeos.mermaidFinGeo} scale={[1.95, 1.85, 1.2]}>
                      <meshStandardMaterial
                        color={accentColor}
                        emissive={accentColor}
                        emissiveIntensity={1.85}
                        transparent
                        opacity={0.88}
                        side={THREE.DoubleSide}
                        toneMapped={false}
                      />
                    </mesh>
                  </group>
                </group>
              </group>
            </group>
          </group>
        </group>
      )}

      {/* ==================== 1. DRAGON (ساختار سلسله‌مراتبی چهارپا + بال دومفصلی + دم مفصلی) ==================== */}
      {!underwaterForm && archetype === 'dragon' && (
        <group ref={pelvisRef} position={[0, 0.34, 0]}>
          {/* پاهای عقب متصل به لگن */}
          {[
            { ref: dragonLegBLRef, x: -0.18, z: -0.27 },
            { ref: dragonLegBRRef, x: 0.18, z: -0.27 },
          ].map((leg, idx) => (
            <group key={`dleg_b_${idx}`} ref={leg.ref} position={[leg.x, -0.02, leg.z]}>
              <mesh position={[0, -0.07, -0.01]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.068, 0.052, 0.16, 8]} />
              </mesh>
              <mesh position={[0, -0.2, 0.02]} material={shaderMats.armorMat} castShadow>
                <cylinderGeometry args={[0.046, 0.04, 0.16, 8]} />
              </mesh>
              <mesh position={[0, -0.295, 0.045]} castShadow>
                <boxGeometry args={[0.1, 0.045, 0.12]} />
                <meshStandardMaterial color={palette.wingBone} roughness={0.45} metalness={0.35} />
              </mesh>
              {[-0.032, 0, 0.032].map((cx, cIdx) => (
                <mesh key={`claw_b_${cIdx}`} position={[cx, -0.3, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.012, 0.055, 5]} />
                  <meshStandardMaterial color={palette.horn} roughness={0.28} metalness={0.62} />
                </mesh>
              ))}
            </group>
          ))}

          {/* دم مفصلی دو‌بند متصل به لگن */}
          <group ref={dragonTailRef} position={[0, 0.01, -0.4]}>
            <mesh position={[0, -0.01, -0.22]} rotation={[-Math.PI / 2.05, 0, 0]} material={shaderMats.bodyMat} castShadow>
              <cylinderGeometry args={[0.068, 0.115, 0.46, 8]} />
            </mesh>
            <group ref={dragonTailTipRef} position={[0, -0.02, -0.44]}>
              <mesh position={[0, 0.02, -0.2]} rotation={[-Math.PI / 2.2, 0, 0]} material={shaderMats.armorMat} castShadow>
                <coneGeometry args={[0.068, 0.46, 8]} />
              </mesh>
              <mesh position={[0, 0.04, -0.44]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.4, 1, 0.3]}>
                <octahedronGeometry args={[0.08, 0]} />
                <meshStandardMaterial
                  color={palette.horn}
                  emissive={palette.ember}
                  emissiveIntensity={0.85}
                  metalness={0.75}
                  roughness={0.22}
                />
              </mesh>
            </group>
          </group>

          {/* تنه اژدها (Torso) */}
          <group ref={torsoRef} position={[0, 0, 0]}>
            <mesh position={[0, 0.04, 0.14]} scale={[1.08, 1.05, 1.15]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <sphereGeometry args={[0.23, 14, 12]} />
            </mesh>
            <mesh position={[0, 0.02, -0.08]} rotation={[Math.PI / 2, 0, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <cylinderGeometry args={[0.19, 0.16, 0.72, 12]} />
            </mesh>

            {/* تیغ‌های ستون فقرات */}
            {[0.24, 0.08, -0.08, -0.24, -0.38].map((zPos, i) => (
              <mesh
                key={`spine_${i}`}
                position={[0, 0.22 - i * 0.015, zPos]}
                rotation={[-0.28, 0, 0]}
                castShadow
              >
                <coneGeometry args={[0.044 - i * 0.004, 0.16 - i * 0.012, 4]} />
                <meshStandardMaterial
                  color={palette.horn}
                  emissive={palette.ember}
                  emissiveIntensity={0.65}
                  roughness={0.26}
                  metalness={0.68}
                />
              </mesh>
            ))}

            {/* صفحات فلس‌دار شکم */}
            {[-0.22, -0.05, 0.12, 0.28].map((zPos, i) => (
              <mesh key={`belly_${i}`} position={[0, -0.1, zPos]} material={shaderMats.armorMat} castShadow>
                <boxGeometry args={[0.24 - Math.abs(zPos) * 0.18, 0.08, 0.14]} />
              </mesh>
            ))}

            {/* پاهای جلو متصل به شانه تنه */}
            {[
              { ref: dragonLegFLRef, x: -0.19, z: 0.27 },
              { ref: dragonLegFRRef, x: 0.19, z: 0.27 },
            ].map((leg, idx) => (
              <group key={`dleg_f_${idx}`} ref={leg.ref} position={[leg.x, -0.02, leg.z]}>
                <mesh position={[0, -0.07, -0.01]} material={shaderMats.bodyMat} castShadow>
                  <cylinderGeometry args={[0.068, 0.052, 0.16, 8]} />
                </mesh>
                <mesh position={[0, -0.2, 0.02]} material={shaderMats.armorMat} castShadow>
                  <cylinderGeometry args={[0.046, 0.04, 0.16, 8]} />
                </mesh>
                <mesh position={[0, -0.295, 0.045]} castShadow>
                  <boxGeometry args={[0.1, 0.045, 0.12]} />
                  <meshStandardMaterial color={palette.wingBone} roughness={0.45} metalness={0.35} />
                </mesh>
                {[-0.032, 0, 0.032].map((cx, cIdx) => (
                  <mesh key={`claw_f_${cIdx}`} position={[cx, -0.3, 0.115]} rotation={[Math.PI / 2, 0, 0]}>
                    <coneGeometry args={[0.012, 0.055, 5]} />
                    <meshStandardMaterial color={palette.horn} roughness={0.28} metalness={0.62} />
                  </mesh>
                ))}
              </group>
            ))}

            {/* گردن و سر اژدها (Head Group) */}
            <group ref={headRef} position={[0, 0.1, 0.4]}>
              <mesh position={[0, 0.13, 0.1]} rotation={[0.58, 0, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.105, 0.14, 0.36, 10]} />
              </mesh>
              <mesh position={[0, 0.09, 0.17]} rotation={[0.58, 0, 0]}>
                <boxGeometry args={[0.09, 0.24, 0.04]} />
                <meshStandardMaterial
                  color={palette.ember}
                  emissive={palette.ember}
                  emissiveIntensity={1.45}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[0, 0.28, 0.23]} material={shaderMats.bodyMat} castShadow>
                <boxGeometry args={[0.2, 0.16, 0.22]} />
              </mesh>
              <mesh position={[0, 0.27, 0.39]} rotation={[Math.PI / 2, 0, 0]} material={shaderMats.armorMat} castShadow>
                <coneGeometry args={[0.11, 0.28, 8]} />
              </mesh>
              <mesh position={[0, 0.2, 0.34]} rotation={[0.14, 0, 0]} castShadow>
                <boxGeometry args={[0.13, 0.05, 0.24]} />
                <meshStandardMaterial color={palette.wingBone} roughness={0.45} metalness={0.4} />
              </mesh>
              <mesh position={[-0.085, 0.41, 0.12]} rotation={[-0.82, 0, 0.24]} material={shaderMats.trimMat} castShadow>
                <coneGeometry args={[0.036, 0.28, 6]} />
              </mesh>
              <mesh position={[0.085, 0.41, 0.12]} rotation={[-0.82, 0, -0.24]} material={shaderMats.trimMat} castShadow>
                <coneGeometry args={[0.036, 0.28, 6]} />
              </mesh>
              <mesh position={[-0.095, 0.32, 0.29]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshStandardMaterial color="#fef08a" emissive={palette.ember} emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
              <mesh position={[0.095, 0.32, 0.29]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshStandardMaterial color="#fef08a" emissive={palette.ember} emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
            </group>

            {/* بال‌های دومفصلی با پرده هندسی اختصاصی */}
            <group ref={dragonLeftWingRef} position={[-0.17, 0.16, 0.12]} rotation={[0.14, 0.16, 0.28]}>
              <mesh position={[-0.2, 0.08, 0.02]} rotation={[0, 0, 1.2]} castShadow>
                <cylinderGeometry args={[0.024, 0.034, 0.42, 6]} />
                <meshStandardMaterial color={palette.wingBone} roughness={0.42} metalness={0.45} />
              </mesh>
              <mesh position={[-0.02, 0.02, -0.02]} rotation={[-Math.PI / 2, 0, 0]} geometry={sharedGeos.dragonWingInnerGeo} material={shaderMats.wingMat} castShadow />
              <group ref={dragonLeftOuterWingRef} position={[-0.38, 0.15, 0.02]}>
                <mesh material={shaderMats.trimMat} castShadow>
                  <sphereGeometry args={[0.034, 8, 8]} />
                </mesh>
                <mesh position={[-0.24, 0.08, -0.02]} rotation={[0, 0.15, 1.32]} castShadow>
                  <cylinderGeometry args={[0.014, 0.024, 0.52, 6]} />
                  <meshStandardMaterial color={palette.wingBone} roughness={0.42} metalness={0.45} />
                </mesh>
                <mesh position={[-0.02, 0.02, -0.02]} rotation={[-Math.PI / 2, 0, 0]} geometry={sharedGeos.dragonWingOuterGeo} material={shaderMats.wingMat} castShadow />
              </group>
            </group>

            <group ref={dragonRightWingRef} position={[0.17, 0.16, 0.12]} rotation={[0.14, -0.16, -0.28]}>
              <mesh position={[0.2, 0.08, 0.02]} rotation={[0, 0, -1.2]} castShadow>
                <cylinderGeometry args={[0.024, 0.034, 0.42, 6]} />
                <meshStandardMaterial color={palette.wingBone} roughness={0.42} metalness={0.45} />
              </mesh>
              <mesh position={[0.02, 0.02, -0.02]} rotation={[-Math.PI / 2, Math.PI, 0]} geometry={sharedGeos.dragonWingInnerGeo} material={shaderMats.wingMat} castShadow />
              <group ref={dragonRightOuterWingRef} position={[0.38, 0.15, 0.02]}>
                <mesh material={shaderMats.trimMat} castShadow>
                  <sphereGeometry args={[0.034, 8, 8]} />
                </mesh>
                <mesh position={[0.24, 0.08, -0.02]} rotation={[0, -0.15, -1.32]} castShadow>
                  <cylinderGeometry args={[0.014, 0.024, 0.52, 6]} />
                  <meshStandardMaterial color={palette.wingBone} roughness={0.42} metalness={0.45} />
                </mesh>
                <mesh position={[0.02, 0.02, -0.02]} rotation={[-Math.PI / 2, Math.PI, 0]} geometry={sharedGeos.dragonWingOuterGeo} material={shaderMats.wingMat} castShadow />
              </group>
            </group>
          </group>
        </group>
      )}

      {/* ==================== 2. ANGEL (فرشته - ساختار سلسله‌مراتبی + بال‌های دومفصلی + هاله دوگانه) ==================== */}
      {!underwaterForm && archetype === 'angel' && (
        <group ref={pelvisRef} position={[0, 0.25, 0]}>
          {/* پاهای زرهی با مفصل زانو */}
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.088 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.088 },
          ].map((leg, idx) => (
            <group key={`aleg_${idx}`} ref={leg.ref} position={[leg.x, 0, 0]}>
              <mesh position={[0, -0.06, 0]} material={shaderMats.armorMat} castShadow>
                <cylinderGeometry args={[0.052, 0.048, 0.12, 8]} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.12, 0]}>
                <mesh position={[0, -0.05, 0]} geometry={sharedGeos.greaveGeo} material={shaderMats.armorMat} castShadow />
                <mesh position={[0, -0.1, 0.024]} material={shaderMats.trimMat} castShadow>
                  <boxGeometry args={[0.094, 0.06, 0.13]} />
                </mesh>
              </group>
            </group>
          ))}

          {/* دامنه ردای آسمانی و کمربند زرین */}
          <mesh position={[0, 0.02, 0]} material={shaderMats.bodyMat} castShadow>
            <cylinderGeometry args={[0.145, 0.2, 0.2, 12]} />
          </mesh>
          <mesh position={[0, 0.09, 0]} material={shaderMats.trimMat} castShadow>
            <boxGeometry args={[0.28, 0.07, 0.19]} />
          </mesh>

          {/* بالاتنه سلسله‌مراتبی (Torso) */}
          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.22, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <boxGeometry args={[0.3, 0.29, 0.19]} />
            </mesh>
            {/* زره سینه حکاکی‌شده */}
            <mesh position={[0, 0.23, 0.035]} geometry={sharedGeos.cuirassGeo} material={shaderMats.armorMat} castShadow />
            <mesh position={[0, 0.24, 0.13]}>
              <octahedronGeometry args={[0.062, 0]} />
              <meshStandardMaterial color="#fef9c3" emissive={palette.trim} emissiveIntensity={2.1} toneMapped={false} />
            </mesh>

            {/* شانه‌بندهای بال‌دار طلایی */}
            <mesh position={[-0.2, 0.35, 0]} rotation={[0, 0.2, 0.34]} geometry={sharedGeos.pauldronGeo} material={shaderMats.trimMat} castShadow />
            <mesh position={[0.2, 0.35, 0]} rotation={[0, -0.2, -0.34]} geometry={sharedGeos.pauldronGeo} material={shaderMats.trimMat} castShadow />

            {/* شنل نورانی پشت فرشته */}
            {isHero && (
              <group ref={capeUpperRef} position={[0, 0.34, -0.11]} rotation={[0.12, 0, 0]}>
                <mesh geometry={sharedGeos.capeUpperGeo} material={shaderMats.wingMat} castShadow />
                <group ref={capeLowerRef} position={[0, -0.235, 0]}>
                  <mesh geometry={sharedGeos.capeLowerGeo} material={shaderMats.wingMat} castShadow />
                </group>
              </group>
            )}

            {/* بازوها با ساعد مفصلی */}
            <group ref={leftArmRef} position={[-0.23, 0.33, 0]} rotation={[0, 0, 0.15]}>
              <mesh position={[0, -0.075, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.044, 0.042, 0.15, 8]} />
              </mesh>
              <group ref={leftForearmRef} position={[0, -0.15, 0]}>
                <mesh position={[0, -0.07, 0]} material={shaderMats.trimMat} castShadow>
                  <cylinderGeometry args={[0.048, 0.045, 0.13, 8]} />
                </mesh>
                <mesh position={[0, -0.15, 0]} material={shaderMats.headMat} castShadow>
                  <sphereGeometry args={[0.048, 8, 8]} />
                </mesh>
              </group>
            </group>

            <group ref={rightArmRef} position={[0.23, 0.33, 0]} rotation={[0, 0, -0.15]}>
              <mesh position={[0, -0.075, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.044, 0.042, 0.15, 8]} />
              </mesh>
              <group ref={rightForearmRef} position={[0, -0.15, 0]}>
                <mesh position={[0, -0.07, 0]} material={shaderMats.trimMat} castShadow>
                  <cylinderGeometry args={[0.048, 0.045, 0.13, 8]} />
                </mesh>
                <mesh position={[0, -0.15, 0]} material={shaderMats.headMat} castShadow>
                  <sphereGeometry args={[0.048, 8, 8]} />
                </mesh>
                <group position={[0, -0.14, 0]}>
                  <RightHandWeaponMesh kind={rightHandWeaponKind} glowColor={heroGlow} isHero={isHero} />
                </group>
              </group>
            </group>

            {/* سر + تاج و هاله نورانی دوگانه (Head) */}
            <group ref={headRef} position={[0, 0.42, 0]}>
              <mesh position={[0, -0.02, 0]} material={shaderMats.headMat} castShadow>
                <cylinderGeometry args={[0.052, 0.064, 0.08, 8]} />
              </mesh>
              <mesh position={[0, 0.15, 0]} material={shaderMats.headMat} castShadow>
                <sphereGeometry args={[0.168, 14, 14]} />
              </mesh>
              {/* نیم‌تاج بال‌مانند */}
              <mesh position={[0, 0.25, 0.02]} material={shaderMats.trimMat} castShadow>
                <torusGeometry args={[0.165, 0.015, 8, 20, Math.PI]} />
              </mesh>
              <mesh position={[-0.055, 0.16, 0.145]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive={palette.trim} emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
              <mesh position={[0.055, 0.16, 0.145]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color="#ffffff" emissive={palette.trim} emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
              <group ref={angelHaloRef} position={[0, 0.44, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.19, 0.022, 10, 28]} />
                  <meshStandardMaterial color="#fef08a" emissive={palette.trim} emissiveIntensity={2.2} roughness={0.15} metalness={0.9} toneMapped={false} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.125, 0.01, 8, 20]} />
                  <meshStandardMaterial color="#ffffff" emissive={palette.wingGlow} emissiveIntensity={2.0} toneMapped={false} />
                </mesh>
                {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ang, mIdx) => (
                  <mesh key={`mote_${mIdx}`} position={[Math.cos(ang) * 0.24, 0, Math.sin(ang) * 0.24]}>
                    <octahedronGeometry args={[0.024, 0]} />
                    <meshStandardMaterial color="#ffffff" emissive={palette.trim} emissiveIntensity={2.6} toneMapped={false} />
                  </mesh>
                ))}
              </group>
            </group>

            {/* بال‌های پرمانند دومفصلی متصل به تنه */}
            <group ref={angelLeftWingRef} position={[-0.1, 0.29, -0.14]} rotation={[0.08, 0.42, 0.1]}>
              <AngelArticulatedWing
                side={-1}
                outerRef={angelLeftOuterWingRef}
                wingMat={shaderMats.wingMat}
                trimMat={shaderMats.trimMat}
              />
            </group>
            <group ref={angelRightWingRef} position={[0.1, 0.29, -0.14]} rotation={[0.08, -0.42, -0.1]}>
              <AngelArticulatedWing
                side={1}
                outerRef={angelRightOuterWingRef}
                wingMat={shaderMats.wingMat}
                trimMat={shaderMats.trimMat}
              />
            </group>
          </group>
        </group>
      )}

      {/* ==================== 3. CYBORG (سایبورگ - شیدر رگه‌های نئونی + اسکلت مکانیکی سلسله‌مراتبی) ==================== */}
      {!underwaterForm && archetype === 'cyborg' && (
        <group ref={pelvisRef} position={[0, 0.28, 0]}>
          {/* پاهای مکانیکی مفصل‌دار */}
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.105 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.105 },
          ].map((leg, idx) => (
            <group key={`cleg_${idx}`} ref={leg.ref} position={[leg.x, 0, 0]}>
              <mesh position={[0, -0.065, 0]} material={shaderMats.bodyMat} castShadow>
                <boxGeometry args={[0.105, 0.14, 0.115]} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.14, 0]}>
                <mesh position={[0, 0, 0.032]} rotation={[0, 0, Math.PI / 2]} material={shaderMats.armorMat}>
                  <cylinderGeometry args={[0.036, 0.036, 0.12, 10]} />
                </mesh>
                <mesh position={[0, -0.065, -0.008]} material={shaderMats.armorMat} castShadow>
                  <cylinderGeometry args={[0.044, 0.052, 0.13, 8]} />
                </mesh>
                <mesh position={[0, -0.115, 0.03]} castShadow>
                  <boxGeometry args={[0.115, 0.05, 0.165]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.92} roughness={0.24} />
                </mesh>
              </group>
            </group>
          ))}

          {/* کمر کربنی */}
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.12, 0.12, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.45} roughness={0.62} />
          </mesh>

          {/* تنه تیتانیومی (Torso) */}
          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.19, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <boxGeometry args={[0.34, 0.29, 0.21]} />
            </mesh>
            <mesh position={[0, 0.2, 0.045]} geometry={sharedGeos.cuirassGeo} material={shaderMats.armorMat} castShadow />
            <mesh position={[0, 0.21, 0.155]}>
              <torusGeometry args={[0.058, 0.013, 8, 18]} />
              <meshStandardMaterial color={palette.roboArm} emissive={palette.roboArm} emissiveIntensity={2.0} toneMapped={false} />
            </mesh>
            <mesh ref={cyborgCoreRef} position={[0, 0.21, 0.155]}>
              <sphereGeometry args={[0.038, 10, 10]} />
              <meshStandardMaterial color="#ffffff" emissive={palette.roboArm} emissiveIntensity={2.8} toneMapped={false} />
            </mesh>

            {/* جت‌پک پشت */}
            <mesh position={[0, 0.21, -0.145]} material={shaderMats.armorMat} castShadow>
              <boxGeometry args={[0.24, 0.22, 0.09]} />
            </mesh>
            {[-0.07, 0.07].map((tx, tIdx) => (
              <mesh key={`jet_${tIdx}`} position={[tx, 0.12, -0.175]}>
                <cylinderGeometry args={[0.032, 0.04, 0.09, 8]} />
                <meshStandardMaterial color={palette.roboArm} emissive={palette.roboArm} emissiveIntensity={1.6} toneMapped={false} />
              </mesh>
            ))}

            {/* شانه‌بند مکانیکی چپ */}
            <mesh position={[-0.22, 0.34, 0]} rotation={[0, 0, 0.24]} geometry={sharedGeos.pauldronGeo} castShadow>
              <meshStandardMaterial color={palette.roboArm} metalness={0.86} roughness={0.18} />
            </mesh>

            {/* بازوی مکانیکی چپ مفصل‌دار */}
            <group ref={leftArmRef} position={[-0.25, 0.3, 0]}>
              <mesh position={[0, -0.08, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.046, 0.04, 0.16, 8]} />
              </mesh>
              <group ref={leftForearmRef} position={[0, -0.16, 0]}>
                <mesh material={shaderMats.armorMat}>
                  <sphereGeometry args={[0.048, 8, 8]} />
                </mesh>
                <mesh position={[0, -0.09, 0.02]} material={shaderMats.bodyMat} castShadow>
                  <boxGeometry args={[0.075, 0.16, 0.085]} />
                </mesh>
                <mesh position={[0, -0.15, 0.04]}>
                  <boxGeometry args={[0.08, 0.04, 0.06]} />
                  <meshStandardMaterial color={palette.roboArm} emissive={palette.roboArm} emissiveIntensity={1.4} toneMapped={false} />
                </mesh>
              </group>
            </group>

            {/* بازوی سایبرنتیک راست + اسلحه پلاسما */}
            <group ref={rightArmRef} position={[0.3, 0.32, 0]}>
              <mesh position={[0.01, 0, 0]} castShadow>
                <boxGeometry args={[0.2, 0.19, 0.22]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.96} roughness={0.12} />
              </mesh>
              <group ref={rightForearmRef} position={[0.03, -0.16, 0.03]}>
                <mesh position={[0, -0.06, 0.02]} material={shaderMats.armorMat} castShadow>
                  <boxGeometry args={[0.15, 0.28, 0.16]} />
                </mesh>
                <mesh position={[0.08, -0.06, 0.03]}>
                  <boxGeometry args={[0.02, 0.22, 0.045]} />
                  <meshStandardMaterial color={palette.roboArm} emissive={palette.roboArm} emissiveIntensity={2.1} toneMapped={false} />
                </mesh>
                <mesh position={[0, -0.22, 0.04]} castShadow>
                  <boxGeometry args={[0.16, 0.1, 0.18]} />
                  <meshStandardMaterial color={palette.roboArm} emissive={palette.laser} emissiveIntensity={0.65} metalness={0.85} roughness={0.2} />
                </mesh>
                <group position={[0, -0.22, 0.04]}>
                  <RightHandWeaponMesh kind={rightHandWeaponKind} glowColor={heroGlow} isHero={isHero} />
                </group>
              </group>
            </group>

            {/* سر مکانیکی + ویزور و پرتو لیزر */}
            <group ref={headRef} position={[0, 0.39, 0]}>
              <mesh position={[0, -0.02, 0]} castShadow>
                <cylinderGeometry args={[0.058, 0.07, 0.08, 8]} />
                <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.42} />
              </mesh>
              <mesh position={[0, 0.18, 0]} material={shaderMats.headMat} castShadow>
                <boxGeometry args={[0.3, 0.3, 0.3]} />
              </mesh>
              <mesh position={[0, 0.33, -0.02]} geometry={sharedGeos.helmCrestGeo} material={shaderMats.armorMat} castShadow />
              <mesh position={[0, 0.2, 0.145]}>
                <boxGeometry args={[0.27, 0.095, 0.065]} />
                <meshStandardMaterial color="#020617" metalness={0.9} roughness={0.1} />
              </mesh>
              <mesh position={[0.045, 0.205, 0.182]}>
                <torusGeometry args={[0.042, 0.008, 8, 16]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.12} />
              </mesh>
              <mesh position={[0.045, 0.205, 0.186]}>
                <sphereGeometry args={[0.034, 10, 10]} />
                <meshStandardMaterial color="#ffffff" emissive={palette.laser} emissiveIntensity={3.4} toneMapped={false} />
              </mesh>
              <mesh ref={cyborgLaserBeamRef} position={[0.045, 0.205, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.007, 0.016, 0.5, 8]} />
                <meshStandardMaterial
                  color={palette.laser}
                  emissive={palette.laser}
                  emissiveIntensity={3.2}
                  transparent
                  opacity={0.52}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <mesh position={[-0.065, 0.205, 0.18]}>
                <boxGeometry args={[0.065, 0.022, 0.018]} />
                <meshStandardMaterial color={palette.roboArm} emissive={palette.roboArm} emissiveIntensity={2.0} toneMapped={false} />
              </mesh>
              <mesh position={[-0.17, 0.35, -0.02]}>
                <cylinderGeometry args={[0.012, 0.018, 0.26, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.14} />
              </mesh>
              <mesh position={[-0.17, 0.49, -0.02]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color={palette.laser} emissive={palette.laser} emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* ==================== 4. ALIEN (بیگانه - ساختار سلسله‌مراتبی + ۶ پای سه‌گام + شاخک) ==================== */}
      {!underwaterForm && archetype === 'alien' && (
        <group ref={pelvisRef} position={[0, 0.34, 0]}>
          <group ref={torsoRef} position={[0, 0, 0]}>
            <mesh position={[0, 0, -0.04]} rotation={[Math.PI / 2, 0, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <capsuleGeometry args={[0.21, 0.44, 6, 14]} />
            </mesh>
            <mesh position={[0, 0.12, -0.14]} scale={[1.05, 0.55, 1.25]} material={shaderMats.armorMat} castShadow>
              <sphereGeometry args={[0.2, 12, 10]} />
            </mesh>

            {[-0.22, 0, 0.22].map((zOff, rowIdx) => (
              <React.Fragment key={`alien_legs_${rowIdx}`}>
                <group
                  ref={(el) => {
                    alienLegRefs.current[rowIdx] = el;
                  }}
                  position={[-0.17, -0.03, zOff]}
                  rotation={[0, (rowIdx - 1) * -0.24, 0]}
                >
                  <mesh position={[-0.11, 0.04, 0]} rotation={[0, 0, -1.15]} material={shaderMats.armorMat} castShadow>
                    <cylinderGeometry args={[0.022, 0.026, 0.24, 6]} />
                  </mesh>
                  <mesh position={[-0.21, -0.14, 0]} rotation={[0, 0, 0.14]} material={shaderMats.bodyMat} castShadow>
                    <cylinderGeometry args={[0.022, 0.015, 0.34, 6]} />
                  </mesh>
                </group>

                <group
                  ref={(el) => {
                    alienLegRefs.current[rowIdx + 3] = el;
                  }}
                  position={[0.17, -0.03, zOff]}
                  rotation={[0, (rowIdx - 1) * 0.24, 0]}
                >
                  <mesh position={[0.11, 0.04, 0]} rotation={[0, 0, 1.15]} material={shaderMats.armorMat} castShadow>
                    <cylinderGeometry args={[0.022, 0.026, 0.24, 6]} />
                  </mesh>
                  <mesh position={[0.21, -0.14, 0]} rotation={[0, 0, -0.14]} material={shaderMats.bodyMat} castShadow>
                    <cylinderGeometry args={[0.022, 0.015, 0.34, 6]} />
                  </mesh>
                </group>
              </React.Fragment>
            ))}

            <group ref={headRef} position={[0, 0.1, 0.42]}>
              <mesh scale={[1.15, 0.88, 1.05]} material={shaderMats.headMat} castShadow>
                <sphereGeometry args={[0.17, 14, 12]} />
              </mesh>
              <mesh position={[-0.1, 0.03, 0.12]} scale={[0.85, 1.25, 0.9]}>
                <sphereGeometry args={[0.062, 10, 10]} />
                <meshStandardMaterial color={palette.eye} emissive={palette.eye} emissiveIntensity={1.9} toneMapped={false} />
              </mesh>
              <mesh position={[0.1, 0.03, 0.12]} scale={[0.85, 1.25, 0.9]}>
                <sphereGeometry args={[0.062, 10, 10]} />
                <meshStandardMaterial color={palette.eye} emissive={palette.eye} emissiveIntensity={1.9} toneMapped={false} />
              </mesh>
              <group ref={alienAntennaLRef} position={[-0.06, 0.14, 0.05]} rotation={[0.3, 0, 0.28]}>
                <mesh position={[0, 0.16, 0]} material={shaderMats.armorMat}>
                  <cylinderGeometry args={[0.012, 0.018, 0.32, 6]} />
                </mesh>
                <mesh position={[0, 0.33, 0]}>
                  <sphereGeometry args={[0.032, 8, 8]} />
                  <meshStandardMaterial color={palette.eye} emissive={palette.eye} emissiveIntensity={2.2} toneMapped={false} />
                </mesh>
              </group>
              <group ref={alienAntennaRRef} position={[0.06, 0.14, 0.05]} rotation={[0.3, 0, -0.28]}>
                <mesh position={[0, 0.16, 0]} material={shaderMats.armorMat}>
                  <cylinderGeometry args={[0.012, 0.018, 0.32, 6]} />
                </mesh>
                <mesh position={[0, 0.33, 0]}>
                  <sphereGeometry args={[0.032, 8, 8]} />
                  <meshStandardMaterial color={palette.eye} emissive={palette.eye} emissiveIntensity={2.2} toneMapped={false} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      )}

      {/* ==================== 5. ORC (اورک - لگن سنگین + تنه قوزکرده + شانه‌بند میخ‌دار) ==================== */}
      {!underwaterForm && archetype === 'orc' && (
        <group ref={pelvisRef} position={[0, 0.26, 0]}>
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.14 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.14 },
          ].map((leg, idx) => (
            <group key={`oleg_${idx}`} ref={leg.ref} position={[leg.x, 0, -0.02]}>
              <mesh position={[0, -0.065, 0]} material={shaderMats.trimMat} castShadow>
                <cylinderGeometry args={[0.095, 0.088, 0.13, 10]} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.13, 0]}>
                <mesh position={[0, -0.065, 0]} material={shaderMats.trimMat} castShadow>
                  <cylinderGeometry args={[0.088, 0.105, 0.13, 10]} />
                </mesh>
              </group>
            </group>
          ))}

          <mesh position={[0, 0.02, 0]} material={shaderMats.trimMat} castShadow>
            <cylinderGeometry args={[0.27, 0.28, 0.12, 12]} />
          </mesh>

          <group ref={torsoRef} position={[0, 0.06, 0.02]}>
            <mesh position={[0, 0.22, 0]} scale={[1.22, 1, 0.95]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <cylinderGeometry args={[0.31, 0.24, 0.44, 12]} />
            </mesh>
            <mesh position={[0, 0.34, -0.14]} scale={[1.15, 0.85, 0.95]} material={shaderMats.bodyMat} castShadow>
              <sphereGeometry args={[0.24, 12, 10]} />
            </mesh>

            {/* شانه‌بندهای آهنی با تیغ */}
            {[-1, 1].map((side) => (
              <group key={`orc_pauldron_${side}`} position={[side * 0.31, 0.36, 0]}>
                <mesh material={shaderMats.armorMat} castShadow>
                  <boxGeometry args={[0.18, 0.2, 0.24]} />
                </mesh>
                <mesh position={[side * 0.04, 0.14, 0]} rotation={[0, 0, side * -0.25]} material={shaderMats.armorMat} castShadow>
                  <coneGeometry args={[0.04, 0.12, 5]} />
                </mesh>
              </group>
            ))}

            <group ref={headRef} position={[0, 0.42, 0.18]} rotation={[-0.22, 0, 0]}>
              <mesh scale={[1.12, 1.0, 1.08]} material={shaderMats.headMat} castShadow>
                <sphereGeometry args={[0.19, 14, 12]} />
              </mesh>
              <mesh position={[-0.06, 0.04, 0.17]}>
                <sphereGeometry args={[0.025, 8, 8]} />
                <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
              <mesh position={[0.06, 0.04, 0.17]}>
                <sphereGeometry args={[0.025, 8, 8]} />
                <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.2} toneMapped={false} />
              </mesh>
              <mesh position={[-0.072, -0.055, 0.18]} rotation={[0.22, 0, -0.16]}>
                <coneGeometry args={[0.026, 0.11, 6]} />
                <meshStandardMaterial color="#fefce8" roughness={0.34} metalness={0.12} />
              </mesh>
              <mesh position={[0.072, -0.055, 0.18]} rotation={[0.22, 0, 0.16]}>
                <coneGeometry args={[0.026, 0.11, 6]} />
                <meshStandardMaterial color="#fefce8" roughness={0.34} metalness={0.12} />
              </mesh>
            </group>

            <group ref={leftArmRef} position={[-0.36, 0.3, 0.04]} rotation={[-0.2, 0, 0.12]}>
              <mesh position={[0, -0.13, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.072, 0.068, 0.26, 8]} />
              </mesh>
              <group ref={leftForearmRef} position={[0, -0.26, 0]}>
                <mesh position={[0, -0.13, 0]} material={shaderMats.bodyMat} castShadow>
                  <cylinderGeometry args={[0.068, 0.078, 0.26, 8]} />
                </mesh>
              </group>
            </group>

            <group ref={rightArmRef} position={[0.36, 0.3, 0.04]} rotation={[-0.25, 0, -0.12]}>
              <mesh position={[0, -0.13, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.072, 0.068, 0.26, 8]} />
              </mesh>
              <group ref={rightForearmRef} position={[0, -0.26, 0]}>
                <mesh position={[0, -0.13, 0]} material={shaderMats.bodyMat} castShadow>
                  <cylinderGeometry args={[0.068, 0.078, 0.26, 8]} />
                </mesh>
                {heroClassKey ? (
                  <group position={[0.02, -0.22, 0.04]}>
                    <RightHandWeaponMesh kind={rightHandWeaponKind} glowColor={heroGlow} isHero={isHero} />
                  </group>
                ) : (
                  <group position={[0.02, -0.22, 0.08]} rotation={[0.9, 0, 0]}>
                    <mesh position={[0, 0.16, 0]} castShadow>
                      <cylinderGeometry args={[0.036, 0.045, 0.48, 8]} />
                      <meshStandardMaterial color={palette.clubWood} roughness={0.85} metalness={0.08} />
                    </mesh>
                    <mesh position={[0, 0.42, 0]} castShadow>
                      <sphereGeometry args={[0.12, 10, 10]} />
                      <meshStandardMaterial color={palette.clubMetal} roughness={0.28} metalness={0.84} />
                    </mesh>
                  </group>
                )}
              </group>
            </group>
          </group>
        </group>
      )}

      {/* ==================== 6. ELF (الف - سلسله‌مراتبی + شنل مواج دو-بخشی + ترکش و تاج زرین) ==================== */}
      {!underwaterForm && archetype === 'elf' && (
        <group ref={pelvisRef} position={[0, 0.28, 0]}>
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.085 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.085 },
          ].map((leg, idx) => (
            <group key={`eleg_${idx}`} ref={leg.ref} position={[leg.x, 0, 0]}>
              <mesh position={[0, -0.06, 0]} castShadow>
                <cylinderGeometry args={[0.048, 0.044, 0.12, 10]} />
                <meshStandardMaterial color={palette.tunic} roughness={0.72} metalness={0.08} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.12, 0]}>
                <mesh position={[0, 0, 0.045]} material={shaderMats.trimMat}>
                  <octahedronGeometry args={[0.032, 0]} />
                </mesh>
                <mesh position={[0, -0.055, 0]} castShadow>
                  <cylinderGeometry args={[0.044, 0.04, 0.11, 10]} />
                  <meshStandardMaterial color={palette.tunic} roughness={0.72} metalness={0.08} />
                </mesh>
                <mesh position={[0, -0.125, 0.02]} castShadow>
                  <boxGeometry args={[0.086, 0.07, 0.13]} />
                  <meshStandardMaterial color="#451a03" roughness={0.68} metalness={0.18} />
                </mesh>
              </group>
            </group>
          ))}

          {/* کمر چرمی و تونیک الفی */}
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.125, 0.16, 0.14, 10]} />
            <meshStandardMaterial color={palette.tunic} roughness={0.74} metalness={0.08} />
          </mesh>

          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.19, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <boxGeometry args={[0.26, 0.28, 0.16]} />
            </mesh>
            <mesh position={[0, 0.21, 0.03]} geometry={sharedGeos.cuirassGeo} material={shaderMats.trimMat} castShadow />
            <mesh position={[0, 0.22, 0.12]}>
              <octahedronGeometry args={[0.038, 0]} />
              <meshStandardMaterial color={palette.gem} emissive={palette.gem} emissiveIntensity={2.0} toneMapped={false} />
            </mesh>

            {/* شانه‌بندهای برگی طلایی */}
            <mesh position={[-0.18, 0.31, 0]} rotation={[0, 0, 0.42]} scale={[1.2, 0.6, 1]} material={shaderMats.trimMat} castShadow>
              <coneGeometry args={[0.09, 0.16, 6]} />
            </mesh>
            <mesh position={[0.18, 0.31, 0]} rotation={[0, 0, -0.42]} scale={[1.2, 0.6, 1]} material={shaderMats.trimMat} castShadow>
              <coneGeometry args={[0.09, 0.16, 6]} />
            </mesh>

            {/* ترکش تیر روی پشت */}
            <group position={[-0.08, 0.22, -0.14]} rotation={[0.12, 0, -0.32]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.042, 0.034, 0.34, 8]} />
                <meshStandardMaterial color="#5c2d0c" roughness={0.8} metalness={0.1} />
              </mesh>
              {[-0.015, 0, 0.015].map((ax, aIdx) => (
                <mesh key={`qarrow_${aIdx}`} position={[ax, 0.21, 0]}>
                  <coneGeometry args={[0.014, 0.075, 4]} />
                  <meshStandardMaterial color="#fef08a" emissive={palette.gem} emissiveIntensity={1.5} toneMapped={false} />
                </mesh>
              ))}
            </group>

            {/* شنل مواج دو-بخشی */}
            <group ref={capeUpperRef} position={[0, 0.31, -0.1]} rotation={[0.14, 0, 0]}>
              <mesh geometry={sharedGeos.capeUpperGeo} castShadow>
                <meshStandardMaterial color={isHero ? heroGlow : palette.tunic} roughness={0.8} metalness={0.05} />
              </mesh>
              <group ref={capeLowerRef} position={[0, -0.235, 0]}>
                <mesh geometry={sharedGeos.capeLowerGeo} castShadow>
                  <meshStandardMaterial color={isHero ? heroGlow : palette.tunic} roughness={0.8} metalness={0.05} />
                </mesh>
              </group>
            </group>

            {/* بازوها با مچ‌بند و آرنج مفصلی */}
            <group ref={leftArmRef} position={[-0.2, 0.29, 0]} rotation={[0, 0, 0.14]}>
              <mesh position={[0, -0.07, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.042, 0.038, 0.14, 8]} />
              </mesh>
              <group ref={leftForearmRef} position={[0, -0.14, 0]}>
                <mesh position={[0, -0.06, 0]} material={shaderMats.trimMat}>
                  <cylinderGeometry args={[0.044, 0.042, 0.12, 8]} />
                </mesh>
                <mesh position={[0, -0.13, 0]} material={shaderMats.headMat}>
                  <sphereGeometry args={[0.045, 8, 8]} />
                </mesh>
              </group>
            </group>

            <group ref={rightArmRef} position={[0.2, 0.29, 0]} rotation={[0, 0, -0.14]}>
              <mesh position={[0, -0.07, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.042, 0.038, 0.14, 8]} />
              </mesh>
              <group ref={rightForearmRef} position={[0, -0.14, 0]}>
                <mesh position={[0, -0.06, 0]} material={shaderMats.trimMat}>
                  <cylinderGeometry args={[0.044, 0.042, 0.12, 8]} />
                </mesh>
                <mesh position={[0, -0.13, 0]} material={shaderMats.headMat}>
                  <sphereGeometry args={[0.045, 8, 8]} />
                </mesh>
                <group position={[0, -0.12, 0]}>
                  <RightHandWeaponMesh kind={rightHandWeaponKind} glowColor={heroGlow} isHero={isHero} />
                </group>
              </group>
            </group>

            {/* سر الف با گوش‌های کشیده و تاج */}
            <group ref={headRef} position={[0, 0.37, 0]}>
              <mesh position={[0, -0.02, 0]} material={shaderMats.headMat} castShadow>
                <cylinderGeometry args={[0.048, 0.058, 0.08, 8]} />
              </mesh>
              <mesh position={[0, 0.17, 0]} material={shaderMats.headMat} castShadow>
                <sphereGeometry args={[0.165, 14, 14]} />
              </mesh>
              <mesh position={[0, 0.19, -0.07]} castShadow>
                <sphereGeometry args={[0.155, 12, 12]} />
                <meshStandardMaterial color={palette.hair} roughness={0.62} metalness={0.15} />
              </mesh>
              <mesh position={[0, 0.03, -0.14]} rotation={[0.24, 0, 0]} castShadow>
                <coneGeometry args={[0.075, 0.28, 8]} />
                <meshStandardMaterial color={palette.hair} roughness={0.62} metalness={0.15} />
              </mesh>
              <mesh position={[0, 0.25, 0.01]} rotation={[Math.PI / 2, 0, 0]} material={shaderMats.trimMat}>
                <torusGeometry args={[0.162, 0.012, 8, 22]} />
              </mesh>
              <mesh position={[0, 0.265, 0.165]}>
                <octahedronGeometry args={[0.028, 0]} />
                <meshStandardMaterial color={palette.gem} emissive={palette.gem} emissiveIntensity={2.3} toneMapped={false} />
              </mesh>
              <mesh position={[-0.055, 0.17, 0.145]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color={palette.gem} emissive={palette.gem} emissiveIntensity={1.6} toneMapped={false} />
              </mesh>
              <mesh position={[0.055, 0.17, 0.145]}>
                <sphereGeometry args={[0.022, 8, 8]} />
                <meshStandardMaterial color={palette.gem} emissive={palette.gem} emissiveIntensity={1.6} toneMapped={false} />
              </mesh>
              {[-1, 1].map((side) => (
                <group
                  key={`elf_ear_${side}`}
                  position={[side * 0.16, 0.18, -0.02]}
                  rotation={[-0.22, side * 0.35, side * -1.18]}
                >
                  <mesh position={[0, 0.1, 0]} material={shaderMats.headMat} castShadow>
                    <coneGeometry args={[0.036, 0.24, 6]} />
                  </mesh>
                  <mesh position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} material={shaderMats.trimMat}>
                    <torusGeometry args={[0.025, 0.006, 6, 10]} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
        </group>
      )}

      {/* ==================== 7. HUMAN (انسان شوالیه - سلسله‌مراتبی + زره چندتکه + شنل موج‌دار دو-بخشی) ==================== */}
      {!underwaterForm && archetype === 'human' && (
        <group ref={pelvisRef} position={[0, 0.27, 0]}>
          {/* دو پا با مفصل زانو و چکمه روی زمین (y = 0) */}
          {[
            { ref: leftLegRef, kneeRef: leftKneeRef, x: -0.098 },
            { ref: rightLegRef, kneeRef: rightKneeRef, x: 0.098 },
          ].map((leg, idx) => (
            <group key={`hleg_${idx}`} ref={leg.ref} position={[leg.x, 0, 0]}>
              <mesh position={[0, -0.065, 0]} castShadow>
                <cylinderGeometry args={[0.06, 0.056, 0.13, 10]} />
                <meshStandardMaterial color={palette.darkSteel} roughness={0.34} metalness={0.82} />
              </mesh>
              <group ref={leg.kneeRef} position={[0, -0.13, 0]}>
                <mesh position={[0, 0, 0.044]} material={shaderMats.armorMat} castShadow>
                  <boxGeometry args={[0.072, 0.058, 0.042]} />
                </mesh>
                <mesh position={[0, -0.06, 0]} geometry={sharedGeos.greaveGeo} material={shaderMats.armorMat} castShadow />
                <mesh position={[0, -0.11, 0.028]} castShadow>
                  <boxGeometry args={[0.105, 0.06, 0.15]} />
                  <meshStandardMaterial color="#3b1d0a" roughness={0.78} metalness={0.12} />
                </mesh>
              </group>
            </group>
          ))}

          {/* کمربند و محافظ ران (Tassets) متصل به لگن */}
          <mesh position={[0, 0.025, 0]} castShadow>
            <boxGeometry args={[0.29, 0.1, 0.19]} />
            <meshStandardMaterial color="#451a03" roughness={0.8} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.025, 0.105]} material={shaderMats.trimMat}>
            <boxGeometry args={[0.085, 0.065, 0.025]} />
          </mesh>
          <mesh position={[-0.13, -0.02, 0.06]} rotation={[0.12, 0, 0.15]} material={shaderMats.armorMat} castShadow>
            <boxGeometry args={[0.095, 0.12, 0.032]} />
          </mesh>
          <mesh position={[0.13, -0.02, 0.06]} rotation={[0.12, 0, -0.15]} material={shaderMats.armorMat} castShadow>
            <boxGeometry args={[0.095, 0.12, 0.032]} />
          </mesh>

          {/* تنه شوالیه (Torso) */}
          <group ref={torsoRef} position={[0, 0.04, 0]}>
            <mesh position={[0, 0.18, 0]} material={shaderMats.bodyMat} castShadow receiveShadow>
              <boxGeometry args={[0.32, 0.29, 0.2]} />
            </mesh>
            <mesh position={[0, 0.2, 0.04]} geometry={sharedGeos.cuirassGeo} material={shaderMats.armorMat} castShadow />
            <mesh position={[0, 0.21, 0.145]}>
              <octahedronGeometry args={[0.044, 0]} />
              <meshStandardMaterial
                color={palette.trim}
                emissive={isHero ? heroGlow : palette.trim}
                emissiveIntensity={isHero ? 1.85 : 0.75}
                metalness={0.8}
                roughness={0.2}
                toneMapped={!isHero}
              />
            </mesh>

            {/* شانه‌بندهای چندلایه */}
            {[-1, 1].map((side) => (
              <group key={`hpauldron_${side}`} position={[side * 0.215, 0.325, 0]} rotation={[0, 0, side * -0.28]}>
                <mesh geometry={sharedGeos.pauldronGeo} material={shaderMats.armorMat} castShadow />
                <mesh position={[0, 0.048, 0]} material={shaderMats.trimMat}>
                  <boxGeometry args={[0.125, 0.024, 0.2]} />
                </mesh>
              </group>
            ))}

            {/* شنل موج‌دار دو-بخشی */}
            <group ref={capeUpperRef} position={[0, 0.32, -0.12]} rotation={[0.14, 0, 0]}>
              <mesh position={[0, 0.01, 0.025]} material={shaderMats.trimMat} castShadow>
                <boxGeometry args={[0.3, 0.044, 0.054]} />
              </mesh>
              <mesh geometry={sharedGeos.capeUpperGeo} castShadow>
                <meshStandardMaterial color={isHero ? heroGlow : palette.cloth} roughness={0.86} metalness={0.04} />
              </mesh>
              <group ref={capeLowerRef} position={[0, -0.235, 0]}>
                <mesh geometry={sharedGeos.capeLowerGeo} castShadow>
                  <meshStandardMaterial color={isHero ? heroGlow : palette.cloth} roughness={0.86} metalness={0.04} />
                </mesh>
              </group>
            </group>

            {/* بازوی چپ زرهی + سپر محافظ */}
            <group ref={leftArmRef} position={[-0.24, 0.3, 0]} rotation={[0, 0, 0.16]}>
              <mesh position={[0, -0.075, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.052, 0.048, 0.15, 10]} />
              </mesh>
              <group ref={leftForearmRef} position={[0, -0.15, 0]}>
                <mesh position={[0, -0.065, 0]} material={shaderMats.armorMat} castShadow>
                  <cylinderGeometry args={[0.05, 0.046, 0.13, 10]} />
                </mesh>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <sphereGeometry args={[0.052, 10, 10]} />
                  <meshStandardMaterial color={palette.darkSteel} roughness={0.32} metalness={0.84} />
                </mesh>
                {isHero && heroClassKey === 'guardian' && (
                  <mesh position={[-0.065, -0.05, 0.085]} rotation={[0, -0.35, 0]} material={shaderMats.trimMat} castShadow>
                    <boxGeometry args={[0.06, 0.36, 0.29]} />
                  </mesh>
                )}
              </group>
            </group>

            {/* بازوی راست زرهی + شمشیر */}
            <group ref={rightArmRef} position={[0.24, 0.3, 0]} rotation={[0, 0, -0.16]}>
              <mesh position={[0, -0.075, 0]} material={shaderMats.bodyMat} castShadow>
                <cylinderGeometry args={[0.052, 0.048, 0.15, 10]} />
              </mesh>
              <group ref={rightForearmRef} position={[0, -0.15, 0]}>
                <mesh position={[0, -0.065, 0]} material={shaderMats.armorMat} castShadow>
                  <cylinderGeometry args={[0.05, 0.046, 0.13, 10]} />
                </mesh>
                <mesh position={[0, -0.14, 0]} castShadow>
                  <sphereGeometry args={[0.052, 10, 10]} />
                  <meshStandardMaterial color={palette.darkSteel} roughness={0.32} metalness={0.84} />
                </mesh>
                <group position={[0, -0.12, 0]}>
                  <RightHandWeaponMesh kind={rightHandWeaponKind} glowColor={heroGlow} isHero={isHero} />
                </group>
              </group>
            </group>

            {/* سر + کلاه‌خود شوالیه و پر تاج */}
            <group ref={headRef} position={[0, 0.38, 0]}>
              <mesh position={[0, -0.03, 0]} castShadow>
                <cylinderGeometry args={[0.092, 0.105, 0.065, 10]} />
                <meshStandardMaterial color={palette.darkSteel} roughness={0.3} metalness={0.84} />
              </mesh>
              <mesh position={[0, 0.16, 0]} material={shaderMats.headMat} castShadow>
                <sphereGeometry args={[0.172, 14, 14]} />
              </mesh>
              <mesh position={[0, 0.21, -0.015]} material={shaderMats.armorMat} castShadow>
                <sphereGeometry args={[0.184, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
              </mesh>
              <mesh position={[0, 0.195, 0.168]} material={shaderMats.trimMat} castShadow>
                <boxGeometry args={[0.21, 0.032, 0.04]} />
              </mesh>
              <mesh position={[0, 0.155, 0.175]} material={shaderMats.armorMat} castShadow>
                <boxGeometry args={[0.032, 0.08, 0.028]} />
              </mesh>
              <mesh position={[0, 0.35, -0.02]} geometry={sharedGeos.helmCrestGeo} castShadow>
                <meshStandardMaterial
                  color={isHero ? heroGlow : palette.cloth}
                  emissive={isHero ? heroGlow : '#000000'}
                  emissiveIntensity={isHero ? 0.6 : 0}
                  roughness={0.68}
                  metalness={0.12}
                />
              </mesh>
              <mesh position={[-0.055, 0.158, 0.155]}>
                <sphereGeometry args={[0.02, 6, 6]} />
                <meshStandardMaterial color={isHero ? '#e0f2fe' : '#0f172a'} emissive={isHero ? heroGlow : '#000000'} emissiveIntensity={isHero ? 1.4 : 0} roughness={0.2} />
              </mesh>
              <mesh position={[0.055, 0.158, 0.155]}>
                <sphereGeometry args={[0.02, 6, 6]} />
                <meshStandardMaterial color={isHero ? '#e0f2fe' : '#0f172a'} emissive={isHero ? heroGlow : '#000000'} emissiveIntensity={isHero ? 1.4 : 0} roughness={0.2} />
              </mesh>
            </group>
          </group>
        </group>
      )}

      {/* پرچم و زره اختصاصی مزدوران (Mercenary Back-Banner & Emblem) */}
      {!underwaterForm && isMercenary && (
        <group position={[0.14, 0.56, -0.18]} rotation={[0.08, 0, -0.05]}>
          {/* میله پرچم مزدور */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.02, 0.96, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* سرنیزه طلایی نوک پرچم */}
          <mesh position={[0, 0.85, 0]}>
            <octahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.1} metalness={0.9} roughness={0.18} />
          </mesh>
          {/* پرچم مواج با نشان صنف مزدوران */}
          <group ref={mercBannerClothRef} position={[0, 0.58, 0]}>
            <mesh geometry={sharedGeos.mercBannerGeo} castShadow>
              <meshStandardMaterial
                color={bannerColor ?? accentColor}
                emissive={bannerColor ?? accentColor}
                emissiveIntensity={0.35}
                roughness={0.62}
                metalness={0.14}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh position={[0.15, 0, 0.012]}>
              <octahedronGeometry args={[0.052, 0]} />
              <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={1.25} metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        </group>
      )}

      {/* بار قابل حمل توسط شهروندان، کشاورزان و معدن‌چیان */}
      {!underwaterForm && (
        <group
          ref={carryGroupRef}
          position={[0, 0.44, 0.28]}
          visible={
            (motionState?.activity ?? activityMode) === 'carry' &&
            (motionState?.carryProp ?? carryProp) !== 'none'
          }
        >
          {(motionState?.carryProp ?? carryProp) === 'ore' ? (
            <group>
              <mesh castShadow>
                <boxGeometry args={[0.26, 0.16, 0.22]} />
                <meshStandardMaterial color="#57534e" roughness={0.85} metalness={0.2} />
              </mesh>
              <mesh position={[-0.05, 0.12, 0]}>
                <octahedronGeometry args={[0.075, 0]} />
                <meshStandardMaterial color="#38bdf8" emissive="#22d3ee" emissiveIntensity={1.65} toneMapped={false} />
              </mesh>
              <mesh position={[0.06, 0.11, 0.02]}>
                <octahedronGeometry args={[0.065, 0]} />
                <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.35} toneMapped={false} />
              </mesh>
            </group>
          ) : (motionState?.carryProp ?? carryProp) === 'wheat' ? (
            <group rotation={[0, 0, Math.PI / 2]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.11, 0.11, 0.34, 8]} />
                <meshStandardMaterial color="#eab308" roughness={0.88} metalness={0.05} />
              </mesh>
              <mesh>
                <torusGeometry args={[0.115, 0.016, 6, 12]} />
                <meshStandardMaterial color="#92400e" roughness={0.85} />
              </mesh>
            </group>
          ) : (
            <mesh castShadow>
              <boxGeometry args={[0.26, 0.22, 0.24]} />
              <meshStandardMaterial color="#92400e" roughness={0.82} metalness={0.08} />
            </mesh>
          )}
        </group>
      )}

      {/* نشانگر ویژه کلاس محافظ برای نژادهای غیرانسان‌نما */}
      {!underwaterForm && isHero && heroClassKey === 'guardian' && archetype !== 'human' && archetype !== 'elf' && (
        <mesh
          position={[0, isQuadrupedOrHexapod ? 0.4 : 0.48, isQuadrupedOrHexapod ? 0.52 : 0.34]}
          material={shaderMats.trimMat}
          castShadow
        >
          <boxGeometry args={[0.42, 0.52, 0.08]} />
        </mesh>
      )}
    </group>
  );

  if (!underwaterForm && archetype === 'angel' && !prefersReducedMotion) {
    return (
      <Float
        speed={2.6}
        rotationIntensity={0.22}
        floatIntensity={0.55}
        floatingRange={[0.14, 0.42]}
      >
        {avatarCore}
      </Float>
    );
  }

  return avatarCore;
};

/* ============================================================================
 * 6. GLB CHARACTER AVATAR (SafeGLTFModel + 100-Race Material/Scale/Emissive + useFrame)
 * ============================================================================ */

const _matScratchColor = new THREE.Color();
const _matScratchEmissive = new THREE.Color();
const _hitFlashColor = new THREE.Color('#ff2442');
const _tmpBox = new THREE.Box3();
const _tmpCenter = new THREE.Vector3();

interface AnimatedMaterialEntry {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
  isEnergySlot: boolean;
}

interface ArticulatedRigNodes {
  dragonLeftWingPivot: THREE.Group | null;
  dragonRightWingPivot: THREE.Group | null;
  dragonTailPivot: THREE.Group | null;
  angelWingsPivot: THREE.Group | null;
  angelHaloPivot: THREE.Group | null;
  capePivot: THREE.Group | null;
  heartCores: THREE.Object3D[];
}

function wrapMeshesIntoPivot(
  parent: THREE.Object3D,
  meshes: THREE.Object3D[],
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  name: string,
): THREE.Group | null {
  if (meshes.length === 0) return null;
  const pivot = new THREE.Group();
  pivot.name = name;
  pivot.position.set(pivotX, pivotY, pivotZ);
  parent.add(pivot);
  for (let i = 0; i < meshes.length; i += 1) {
    const child = meshes[i];
    if (!child.parent) continue;
    child.parent.remove(child);
    child.position.x -= pivotX;
    child.position.y -= pivotY;
    child.position.z -= pivotZ;
    pivot.add(child);
  }
  return pivot;
}

function setupGLBArticulatedPivots(
  clonedScene: THREE.Object3D,
  bodyType: RaceModelBodyType,
): ArticulatedRigNodes {
  const existing = clonedScene.userData.__takvinArticulatedRig as ArticulatedRigNodes | undefined;
  if (existing) return existing;

  const rig: ArticulatedRigNodes = {
    dragonLeftWingPivot: null,
    dragonRightWingPivot: null,
    dragonTailPivot: null,
    angelWingsPivot: null,
    angelHaloPivot: null,
    capePivot: null,
    heartCores: [],
  };

  if (bodyType === 'dragon') {
    const leftWingMeshes: THREE.Object3D[] = [];
    const rightWingMeshes: THREE.Object3D[] = [];
    const tailMeshes: THREE.Object3D[] = [];
    let wingParent: THREE.Object3D | null = null;
    let tailParent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const n = obj.name.toLowerCase();
      if (n.includes('wing')) {
        _tmpBox.setFromObject(obj);
        _tmpBox.getCenter(_tmpCenter);
        if (!wingParent && obj.parent) wingParent = obj.parent;
        if (_tmpCenter.z >= 0) rightWingMeshes.push(obj);
        else leftWingMeshes.push(obj);
      } else if (n.includes('tail')) {
        if (!tailParent && obj.parent) tailParent = obj.parent;
        tailMeshes.push(obj);
      }
    });

    if (wingParent) {
      rig.dragonRightWingPivot = wrapMeshesIntoPivot(
        wingParent,
        rightWingMeshes,
        0.35,
        1.48,
        0.45,
        'Takvin_Dragon_RightWing_Pivot',
      );
      rig.dragonLeftWingPivot = wrapMeshesIntoPivot(
        wingParent,
        leftWingMeshes,
        0.35,
        1.48,
        -0.45,
        'Takvin_Dragon_LeftWing_Pivot',
      );
    }
    if (tailParent) {
      rig.dragonTailPivot = wrapMeshesIntoPivot(
        tailParent,
        tailMeshes,
        -0.95,
        0.95,
        0,
        'Takvin_Dragon_Tail_Pivot',
      );
    }
  } else if (bodyType === 'angel') {
    const wingMeshes: THREE.Object3D[] = [];
    const haloMeshes: THREE.Object3D[] = [];
    const capeMeshes: THREE.Object3D[] = [];
    let rootParent: THREE.Object3D | null = null;

    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const n = obj.name.toLowerCase();
      if (!rootParent && obj.parent) rootParent = obj.parent;
      if (n.includes('wing') && !n.includes('spear')) {
        wingMeshes.push(obj);
      } else if (n.includes('halo')) {
        haloMeshes.push(obj);
      } else if (n.includes('flowing_back_cape')) {
        capeMeshes.push(obj);
      }
    });

    if (rootParent) {
      rig.angelWingsPivot = wrapMeshesIntoPivot(
        rootParent,
        wingMeshes,
        0,
        1.38,
        -0.14,
        'Takvin_Angel_Wings_Pivot',
      );
      rig.angelHaloPivot = wrapMeshesIntoPivot(
        rootParent,
        haloMeshes,
        0,
        2.02,
        -0.01,
        'Takvin_Angel_Halo_Pivot',
      );
      rig.capePivot = wrapMeshesIntoPivot(
        rootParent,
        capeMeshes,
        0,
        1.28,
        -0.15,
        'Takvin_Angel_Cape_Pivot',
      );
    }
  } else if (bodyType === 'humanoid') {
    const capeMeshes: THREE.Object3D[] = [];
    let capeParent: THREE.Object3D | null = null;
    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const n = obj.name.toLowerCase();
      if (n.includes('cape') && !n.includes('buckle')) {
        if (!capeParent && obj.parent) capeParent = obj.parent;
        capeMeshes.push(obj);
      }
    });
    if (capeParent) {
      rig.capePivot = wrapMeshesIntoPivot(
        capeParent,
        capeMeshes,
        0,
        1.58,
        -0.12,
        'Takvin_Humanoid_Cape_Pivot',
      );
    }
  } else if (bodyType === 'golem') {
    clonedScene.traverse((obj) => {
      const n = obj.name.toLowerCase();
      if (n.includes('heart_core') || n.includes('heart_crystal')) {
        rig.heartCores.push(obj);
      }
    });
  } else if (bodyType === 'demon') {
    const tailMeshes: THREE.Object3D[] = [];
    let tailParent: THREE.Object3D | null = null;
    clonedScene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const n = obj.name.toLowerCase();
      if (n.includes('tail')) {
        if (!tailParent && obj.parent) tailParent = obj.parent;
        tailMeshes.push(obj);
      }
    });
    if (tailParent) {
      rig.dragonTailPivot = wrapMeshesIntoPivot(
        tailParent,
        tailMeshes,
        0,
        0.95,
        -0.35,
        'Takvin_Demon_Tail_Pivot',
      );
    }
  }

  clonedScene.userData.__takvinArticulatedRig = rig;
  return rig;
}

function applyRaceMaterialsToClonedScene(
  clonedScene: THREE.Object3D,
  profile: RaceVisualProfile,
): AnimatedMaterialEntry[] {
  const entries: AnimatedMaterialEntry[] = [];
  const seen = new Set<THREE.Material>();

  const primaryCol = new THREE.Color(profile.primaryHex);
  const accentCol = new THREE.Color(profile.accentHex);
  const emissiveCol = new THREE.Color(profile.emissiveHex);

  const styleMaterial = (mat: THREE.Material, meshName: string) => {
    if (seen.has(mat)) return;
    seen.add(mat);

    if (!(mat instanceof THREE.MeshStandardMaterial)) return;

    // ذخیره رنگ و پارامترهای اصلی متریال برای اعمال تمیز هنگام تغییر props بدون تجمیع خطا
    if (!mat.userData.__takvinOrigSaved) {
      mat.userData.__takvinOrigSaved = true;
      mat.userData.__takvinOrigColor = mat.color.clone();
      mat.userData.__takvinOrigMetalness = mat.metalness;
      mat.userData.__takvinOrigRoughness = mat.roughness;
    }

    const origColor = mat.userData.__takvinOrigColor as THREE.Color;
    const origMetalness = mat.userData.__takvinOrigMetalness as number;
    const origRoughness = mat.userData.__takvinOrigRoughness as number;

    const label = `${mat.name || ''} ${meshName || ''}`.toLowerCase();
    const isEnergySlot =
      /energy|radiance|eye|heart|magma|flame|crystal|halo|core|glow|visor|gem/.test(label);
    const isAccentSlot =
      /wing|membrane|feather|cape|gold|bronze|trim|blood|robe|cloth|crest|blade/.test(label);
    const isDemonSkin = /obsidian skin|crimson skin/.test(label);
    const isNaturalSkinOrBone =
      !isDemonSkin && /skin|porcelain|underbelly|bone|horn|ivory|claw|fang/.test(label);

    mat.color.copy(origColor);

    if (isEnergySlot) {
      mat.color.lerp(emissiveCol, 0.72);
      mat.emissive.copy(emissiveCol);
      mat.emissiveIntensity = profile.accentEmissiveIntensity;
      mat.metalness = THREE.MathUtils.clamp(origMetalness + 0.1, 0.08, 0.92);
      mat.roughness = THREE.MathUtils.clamp(origRoughness - 0.18, 0.08, 0.6);
    } else if (isAccentSlot) {
      mat.color.lerp(accentCol, 0.56);
      mat.emissive.copy(emissiveCol);
      mat.emissiveIntensity = profile.emissiveIntensity * 0.88;
      mat.metalness = THREE.MathUtils.clamp(origMetalness + profile.metalnessShift * 0.7, 0.05, 0.96);
      mat.roughness = THREE.MathUtils.clamp(origRoughness + profile.roughnessShift * 0.7, 0.12, 0.95);
    } else if (isNaturalSkinOrBone) {
      mat.color.lerp(primaryCol, profile.bodyType === 'humanoid' ? 0.18 : 0.28);
      mat.emissive.copy(emissiveCol);
      mat.emissiveIntensity = profile.emissiveIntensity * 0.35;
      mat.metalness = THREE.MathUtils.clamp(origMetalness, 0.02, 0.5);
      mat.roughness = THREE.MathUtils.clamp(origRoughness, 0.25, 0.92);
    } else {
      // بدنه اصلی، زره، فلس‌ها یا پوسته سنگی/آتشفشانی
      mat.color.lerp(primaryCol, isDemonSkin ? 0.58 : 0.66);
      mat.emissive.copy(emissiveCol);
      mat.emissiveIntensity = profile.emissiveIntensity;
      mat.metalness = THREE.MathUtils.clamp(origMetalness + profile.metalnessShift, 0.05, 0.96);
      mat.roughness = THREE.MathUtils.clamp(origRoughness + profile.roughnessShift, 0.12, 0.95);
    }

    mat.needsUpdate = true;

    entries.push({
      mat,
      baseEmissive: mat.emissive.clone(),
      baseIntensity: mat.emissiveIntensity,
      isEnergySlot,
    });
  };

  clonedScene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    if (Array.isArray(mesh.material)) {
      for (let i = 0; i < mesh.material.length; i += 1) {
        styleMaterial(mesh.material[i], mesh.name);
      }
    } else {
      styleMaterial(mesh.material, mesh.name);
    }
  });

  return entries;
}

function findWeaponSocketNode(root: THREE.Object3D): THREE.Object3D | null {
  const exact = root.getObjectByName('Weapon_Socket');
  if (exact) return exact;
  let matched: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (!matched && obj.name && obj.name.toLowerCase() === 'weapon_socket') {
      matched = obj;
    }
  });
  return matched;
}

const GLBRaceAvatar: React.FC<RaceAvatar3DProps> = (props) => {
  const {
    race,
    isHero = false,
    scale = 1,
    primaryColor = '#38bdf8',
    accentColor = '#fbbf24',
    visualProfile,
    rarityColor,
    heroClassKey,
    isEnemy = false,
    isHellLord = false,
    isShaking = false,
    prefersReducedMotion = false,
    phaseOffset = 0,
    activityMode,
    isMercenary = false,
    bannerColor,
    carryProp = 'none',
    motionState,
  } = props;

  const sharedGeos = useMemo(() => getAvatarGeometries(), []);

  const profile = useMemo(
    () =>
      resolveRaceVisualProfile({
        race,
        isHero,
        isEnemy,
        isMercenary,
        isHellLord,
        heroClassKey,
        primaryColor,
        accentColor,
        rarityColor,
      }),
    [race, isHero, isEnemy, isMercenary, isHellLord, heroClassKey, primaryColor, accentColor, rarityColor],
  );

  const modelAnimGroupRef = useRef<THREE.Group>(null);
  const heroRingRef = useRef<THREE.Mesh>(null);
  const auraGlowRingRef = useRef<THREE.Mesh>(null);
  const mercBannerClothRef = useRef<THREE.Group>(null);
  const carryGroupRef = useRef<THREE.Group>(null);

  const clonedSceneRef = useRef<THREE.Object3D | null>(null);
  const animMaterialsRef = useRef<AnimatedMaterialEntry[]>([]);
  const rigNodesRef = useRef<ArticulatedRigNodes | null>(null);

  const [weaponMount, setWeaponMount] = useState<{
    target: THREE.Object3D;
    hasSocket: boolean;
  } | null>(null);

  const animStateRef = useRef({
    gaitBlend: 0.2,
    sleepBlend: 0,
    recoil: 0,
    recoilVel: 0,
    hitFlash: 0,
  });

  useEffect(() => {
    setWeaponMount((prev) => (prev ? null : prev));
  }, [profile.modelUrl]);

  const handleSceneReady = useCallback(
    (clonedScene: THREE.Object3D) => {
      clonedSceneRef.current = clonedScene;
      rigNodesRef.current = setupGLBArticulatedPivots(clonedScene, profile.bodyType);
      animMaterialsRef.current = applyRaceMaterialsToClonedScene(clonedScene, profile);

      const socketNode = findWeaponSocketNode(clonedScene);
      setWeaponMount({
        target: socketNode ?? clonedScene,
        hasSocket: Boolean(socketNode),
      });
    },
    [profile],
  );

  // همگام‌سازی فوری متریال‌ها هنگام تغییر رنگ یا نژاد بدون کلون مجدد صحنه
  useEffect(() => {
    if (!clonedSceneRef.current) return;
    animMaterialsRef.current = applyRaceMaterialsToClonedScene(clonedSceneRef.current, profile);
  }, [profile]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime + phaseOffset;
    const st = animStateRef.current;

    // فلاش برخورد در نبرد روی متریال‌های کلون‌شده + پالس هاله درخشش نژادی
    const targetFlash = isShaking ? 1.0 : 0.0;
    st.hitFlash = THREE.MathUtils.damp(st.hitFlash, targetFlash, 14, dt);

    const mats = animMaterialsRef.current;
    if (mats.length > 0) {
      const auraWave = prefersReducedMotion ? 0 : Math.sin(t * 3.1) * 0.16;
      const flashAmt = st.hitFlash;
      for (let i = 0; i < mats.length; i += 1) {
        const entry = mats[i];
        const pulseMult = entry.isEnergySlot ? 1 + auraWave * 1.45 : 1 + auraWave * 0.55;
        if (flashAmt > 0.02) {
          _matScratchColor.copy(entry.baseEmissive).lerp(_hitFlashColor, flashAmt * 0.85);
          entry.mat.emissive.copy(_matScratchColor);
          entry.mat.emissiveIntensity = entry.baseIntensity * pulseMult + flashAmt * 1.35;
        } else {
          _matScratchEmissive.copy(entry.baseEmissive);
          entry.mat.emissive.copy(_matScratchEmissive);
          entry.mat.emissiveIntensity = entry.baseIntensity * pulseMult;
        }
      }
    }

    if (prefersReducedMotion) return;

    const liveActivity: AvatarActivityMode =
      motionState?.activity ??
      activityMode ??
      (motionState?.isResting ? 'idle' : 'walk');

    const isSleeping = liveActivity === 'sleep';
    const isSwordTraining = liveActivity === 'sword_training';
    const isWorking = liveActivity === 'work';
    const isCarrying = liveActivity === 'carry';
    const isHunting = liveActivity === 'hunt';
    const isResting =
      isSleeping ||
      isSwordTraining ||
      isWorking ||
      liveActivity === 'idle' ||
      Boolean(
        motionState?.isResting &&
          !isCarrying &&
          liveActivity !== 'patrol' &&
          liveActivity !== 'walk',
      );

    st.gaitBlend = THREE.MathUtils.damp(st.gaitBlend, isResting ? 0.0 : 1.0, 6.5, dt);
    st.sleepBlend = THREE.MathUtils.damp(st.sleepBlend, isSleeping ? 1.0 : 0.0, 4.5, dt);
    const gait = st.gaitBlend;
    const idleBlend = 1.0 - gait;
    const sleepB = st.sleepBlend;

    // پس‌زدن فنری هنگام دریافت ضربه در میدان نبرد
    const recoilTarget = isShaking ? -0.14 * Math.sin(t * 34) : 0;
    [st.recoil, st.recoilVel] = stepSpring(st.recoil, st.recoilVel, recoilTarget, 175, 14, dt);

    // چرخش و تپش حلقه قهرمان و هاله زمینی نژاد
    if (heroRingRef.current) {
      const ringPulse = 1 + Math.sin(t * 2.8) * 0.048;
      heroRingRef.current.scale.set(ringPulse, ringPulse, 1);
      heroRingRef.current.rotation.z = t * 0.58;
    }
    if (auraGlowRingRef.current) {
      const auraScale = 1 + Math.sin(t * 2.4) * 0.06;
      auraGlowRingRef.current.scale.set(auraScale, auraScale, 1);
    }

    // اهتزاز پرچم مزدور
    if (mercBannerClothRef.current) {
      mercBannerClothRef.current.rotation.y = Math.sin(t * 6.4 + phaseOffset) * 0.24;
      mercBannerClothRef.current.rotation.z = Math.cos(t * 4.8 + phaseOffset) * 0.06;
    }

    // انیمیشن بار قابل حمل
    if (carryGroupRef.current) {
      const liveCarry = motionState?.carryProp ?? carryProp;
      carryGroupRef.current.visible = isCarrying && liveCarry !== 'none';
      carryGroupRef.current.position.y = 0.48 + Math.abs(Math.sin(t * 6.6)) * 0.025 * gait;
    }

    const animGrp = modelAnimGroupRef.current;
    const rig = rigNodesRef.current;

    if (animGrp) {
      const breath = Math.sin(t * 2.25) * 0.014;
      let posY = 0;
      let rotX = 0;
      let rotY = 0;
      let rotZ = 0;
      let scaleYMod = 1 + breath;
      let scaleXZMod = 1 - breath * 0.45;

      if (profile.locomotion === 'flap_hover') {
        // فرشتگان و نژادهای بال‌دار: شناوری نرم آسمانی + بال زدن
        const hoverFreq = 2.4 + gait * 0.9;
        posY = (0.14 + Math.sin(t * hoverFreq) * (0.065 + gait * 0.03)) * (1 - sleepB);
        rotX = (0.08 * gait + Math.sin(t * hoverFreq - 0.5) * 0.04 + st.recoil * 0.5) * (1 - sleepB);
        rotZ = Math.sin(t * 1.45) * (0.045 + gait * 0.03) * (1 - sleepB);
        rotY = Math.sin(t * 1.2) * 0.05 * idleBlend;
      } else if (profile.locomotion === 'dragon_stride') {
        // اژدها و اژدهاسانان: گام قدرتمند + بال زدن بال‌های دوطرفه
        const strideFreq = isHunting ? 6.2 : 4.8;
        const stepSin = Math.sin(t * strideFreq);
        posY = (Math.abs(stepSin) * 0.065 * gait + Math.sin(t * 2.1) * 0.022) * (1 - sleepB);
        rotX = (0.06 * gait + Math.cos(t * strideFreq) * 0.045 * gait + st.recoil * 0.45) * (1 - sleepB);
        rotZ = stepSin * 0.055 * gait * (1 - sleepB);
        rotY = stepSin * 0.05 * gait * (1 - sleepB);
        scaleYMod = 1 + Math.sin(t * 2.0) * 0.022;
        scaleXZMod = 1 - Math.sin(t * 2.0) * 0.01;
      } else if (profile.locomotion === 'heavy_stomp') {
        // غول‌ها، تایتان‌ها و ربات‌های سنگین: گام سنگین و کوبنده
        const stompFreq = isHunting ? 5.0 : 4.0;
        const stompSin = Math.sin(t * stompFreq);
        const stompLift = Math.pow(Math.abs(stompSin), 0.72);
        posY = stompLift * 0.045 * gait * (1 - sleepB);
        rotZ = stompSin * 0.072 * gait * (1 - sleepB);
        rotX = (0.075 * gait + Math.abs(stompSin) * 0.03 * gait + st.recoil * 0.4) * (1 - sleepB);
        rotY = stompSin * 0.055 * gait * (1 - sleepB);
        scaleYMod = 1 + Math.sin(t * 1.8) * 0.018;
      } else if (profile.locomotion === 'demon_hover') {
        // شیاطین و فرمانروایان ۸ طبقه جهنم: شناوری تهدیدآمیز / گام ارباب دوزخ
        const hoverFreq = 2.3 + gait * 0.8;
        posY = (0.07 + Math.sin(t * hoverFreq) * 0.055) * (1 - sleepB);
        rotX = (0.08 * gait + Math.sin(t * 1.9) * 0.035 + st.recoil * 0.5) * (1 - sleepB);
        rotZ = Math.sin(t * 1.6) * (0.04 + gait * 0.035) * (1 - sleepB);
        rotY = Math.sin(t * 1.3) * 0.06 * (1 - sleepB);
        scaleYMod = 1 + Math.sin(t * 2.4) * 0.02;
      } else if (profile.locomotion === 'float') {
        // ارواح، کوانتومی‌ها و نژادهای اثیری: شناور بدون گرانش
        posY = (0.11 + Math.sin(t * 2.5) * 0.055) * (1 - sleepB);
        rotX = (0.07 * gait + Math.sin(t * 1.7) * 0.03 + st.recoil * 0.5) * (1 - sleepB);
        rotZ = Math.sin(t * 1.55) * 0.05 * (1 - sleepB);
        rotY = Math.sin(t * 1.1) * 0.06 * idleBlend;
      } else {
        // انسان‌نماها، الف‌ها، سایبورگ‌ها، سربازان و مزدوران: گام برداشتن روان
        const walkFreq = isHunting ? 8.2 : isCarrying ? 5.6 : 6.8;
        const stepSin = Math.sin(t * walkFreq);
        posY = (Math.abs(stepSin) * 0.048 * gait + Math.sin(t * 2.15) * 0.01 * idleBlend) * (1 - sleepB);
        rotZ = stepSin * 0.054 * gait * (1 - sleepB);
        rotX = (0.085 * gait + Math.sin(t * 2.15) * 0.018 * idleBlend + st.recoil * 0.55) * (1 - sleepB);
        rotY = stepSin * 0.068 * gait * (1 - sleepB);
      }

      // حرکات ویژه تمرین شمشیرزنی و کارگری روی مدل GLB
      if (isSwordTraining && sleepB < 0.5) {
        const slash = Math.sin(t * 5.2);
        rotY += slash * 0.34;
        rotX += Math.max(0, slash) * 0.16;
        posY += Math.max(0, slash) * 0.035;
      } else if (isWorking && sleepB < 0.5) {
        const strike = Math.sin(t * 4.8);
        rotX += 0.12 + strike * 0.18;
      }

      // حالت خوابیدن ملایم روی زمین
      if (sleepB > 0.001) {
        rotX = THREE.MathUtils.lerp(rotX, -Math.PI * 0.46, sleepB);
        posY = THREE.MathUtils.lerp(posY, 0.06, sleepB);
      }

      animGrp.position.set(0, posY, st.recoil * 0.12);
      animGrp.rotation.set(rotX, rotY, rotZ);
      animGrp.scale.set(
        profile.scaleVec[0] * scaleXZMod,
        profile.scaleVec[1] * scaleYMod,
        profile.scaleVec[2] * scaleXZMod,
      );
    }

    // انیمیشن زیرنودهای مفصل‌دار مدل GLB (بال‌ها، هاله، شنل، دم و هسته تایتان)
    if (rig) {
      // بال زدن مستقل چپ و راست اژدها
      if (rig.dragonLeftWingPivot && rig.dragonRightWingPivot) {
        const flapFreq = 4.2 + gait * 2.0;
        const flapAmp = 0.24 + gait * 0.18;
        const flap = Math.sin(t * flapFreq) * flapAmp;
        rig.dragonRightWingPivot.rotation.x = flap;
        rig.dragonLeftWingPivot.rotation.x = -flap;
      }
      // حرکت دم اژدها یا شیطان
      if (rig.dragonTailPivot) {
        rig.dragonTailPivot.rotation.y = Math.sin(t * (2.6 + gait * 1.4)) * (0.18 + gait * 0.1);
      }
      // بال زدن و تنفس بال‌های فرشته
      if (rig.angelWingsPivot) {
        const wingFreq = 4.6 + gait * 1.6;
        const wingWave = Math.sin(t * wingFreq);
        rig.angelWingsPivot.rotation.x = -0.06 + wingWave * (0.1 + gait * 0.07);
        rig.angelWingsPivot.scale.set(1 + wingWave * 0.06, 1 + wingWave * 0.04, 1);
      }
      // چرخش هاله طلایی فرشته
      if (rig.angelHaloPivot) {
        rig.angelHaloPivot.rotation.y = t * 1.25;
        rig.angelHaloPivot.position.y = 2.02 + Math.sin(t * 3.0) * 0.045;
      }
      // موج شنل در باد
      if (rig.capePivot) {
        rig.capePivot.rotation.x = 0.06 + gait * 0.16 + Math.sin(t * (3.2 + gait * 3.4)) * (0.04 + gait * 0.08);
      }
      // تپش هسته انرژی گولم / تایتان
      if (rig.heartCores.length > 0) {
        const coreScale = 1 + Math.sin(t * 4.4) * 0.075;
        for (let i = 0; i < rig.heartCores.length; i += 1) {
          rig.heartCores[i].scale.setScalar(coreScale);
        }
      }
    }
  });

  const heroGlow = rarityColor ?? profile.emissiveHex;
  const isWideBody = profile.bodyType === 'dragon' || profile.bodyType === 'golem' || profile.bodyType === 'demon';
  const avatarHeightScale = isHero ? 1.1 : 0.96;

  const weaponConfig = useMemo(
    () => visualProfile
      ? null
      : resolveRaceWeaponConfig({
        race,
        bodyType: profile.bodyType,
        isMercenary,
        isHellLord,
        heroClassKey,
        hasWeaponSocket: Boolean(weaponMount?.hasSocket),
      }),
    [race, profile.bodyType, isMercenary, isHellLord, heroClassKey, weaponMount?.hasSocket, visualProfile?.identityKey],
  );

  const fallbackNode = <ProceduralRaceAvatarFallback {...props} />;
  const bodyFallbackNode =
    profile.bodyType === 'humanoid' && profile.modelUrl !== RACE_MODEL_URLS.humanoid ? (
      <SafeGLTFModel
        url={RACE_MODEL_URLS.humanoid}
        rotation={[0, profile.modelRotationY, 0]}
        alignBottomToZero
        targetHeight={profile.targetHeight}
        cloneMaterials
        hiddenNodeNames={EMPTY_HIDDEN_NODES}
        castShadow
        receiveShadow
        onSceneReady={handleSceneReady}
        fallback={fallbackNode}
      />
    ) : (
      fallbackNode
    );

  return (
    <group scale={[scale, scale * avatarHeightScale, scale]}>
      {/* حلقه نوری قهرمان یا هاله ظریف اختصاصی نژاد روی زمین */}
      {isHero ? (
        <group position={[0, 0.024, 0]}>
          <mesh ref={heroRingRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isWideBody ? 0.46 : 0.34, isWideBody ? 0.54 : 0.41, 32]}
            />
            <meshStandardMaterial
              color={heroGlow}
              emissive={heroGlow}
              emissiveIntensity={1.8}
              side={THREE.DoubleSide}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isWideBody ? 0.36 : 0.25, isWideBody ? 0.4 : 0.29, 28]}
            />
            <meshStandardMaterial
              color="#ffffff"
              emissive={profile.emissiveHex}
              emissiveIntensity={1.2}
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ) : (
        <mesh ref={auraGlowRingRef} position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[isWideBody ? 0.32 : 0.22, isWideBody ? 0.4 : 0.28, 24]} />
          <meshStandardMaterial
            color={profile.emissiveHex}
            emissive={profile.emissiveHex}
            emissiveIntensity={1.15}
            transparent
            opacity={0.48}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* بدنه اصلی مدل GLB کلون‌شده با رنگ متریال، مقیاس و انیمیشن نرم اختصاصی هر نژاد */}
      <group ref={modelAnimGroupRef} scale={profile.scaleVec}>
        <SafeGLTFModel
          url={profile.modelUrl}
          rotation={[0, profile.modelRotationY, 0]}
          alignBottomToZero
          targetHeight={profile.targetHeight}
          cloneMaterials
          hiddenNodeNames={profile.hiddenNodeNames}
          castShadow
          receiveShadow
          onSceneReady={handleSceneReady}
          fallback={bodyFallbackNode}
        />
      </group>

      {/* اتصال خودکار سلاح اختصاصی نژاد به Weapon_Socket یا مختصات پیش‌فرض دست راست */}
      {weaponMount &&
        weaponConfig &&
        createPortal(
          <group
            name="Takvin_Weapon_Attachment"
            position={weaponMount.hasSocket ? [0, 0, 0] : FALLBACK_RIGHT_HAND_POSITION}
          >
            <SafeGLTFModel
              url={weaponConfig.url}
              castShadow
              receiveShadow
              fallback={
                <group scale={1.65}>
                  <RightHandWeaponMesh
                    kind={weaponConfig.fallbackKind}
                    glowColor={heroGlow}
                    isHero={isHero}
                  />
                </group>
              }
            />
          </group>,
          weaponMount.target,
        )}

      {/* پرچم اختصاصی مزدوران */}
      {isMercenary && (
        <group position={[0.16, 0.58, -0.2]} rotation={[0.08, 0, -0.05]}>
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.02, 0.96, 6]} />
            <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <octahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.1}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
          <group ref={mercBannerClothRef} position={[0, 0.58, 0]}>
            <mesh geometry={sharedGeos.mercBannerGeo} castShadow>
              <meshStandardMaterial
                color={bannerColor ?? accentColor}
                emissive={bannerColor ?? accentColor}
                emissiveIntensity={0.35}
                roughness={0.62}
                metalness={0.14}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh position={[0.15, 0, 0.012]}>
              <octahedronGeometry args={[0.052, 0]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#fbbf24"
                emissiveIntensity={1.25}
                metalness={0.85}
                roughness={0.2}
              />
            </mesh>
          </group>
        </group>
      )}

      {/* بار قابل حمل توسط شهروندان و کارگران */}
      <group
        ref={carryGroupRef}
        position={[0, 0.48, 0.32]}
        visible={
          (motionState?.activity ?? activityMode) === 'carry' &&
          (motionState?.carryProp ?? carryProp) !== 'none'
        }
      >
        {(motionState?.carryProp ?? carryProp) === 'ore' ? (
          <group>
            <mesh castShadow>
              <boxGeometry args={[0.26, 0.16, 0.22]} />
              <meshStandardMaterial color="#57534e" roughness={0.85} metalness={0.2} />
            </mesh>
            <mesh position={[-0.05, 0.12, 0]}>
              <octahedronGeometry args={[0.075, 0]} />
              <meshStandardMaterial
                color="#38bdf8"
                emissive="#22d3ee"
                emissiveIntensity={1.65}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0.06, 0.11, 0.02]}>
              <octahedronGeometry args={[0.065, 0]} />
              <meshStandardMaterial
                color="#fbbf24"
                emissive="#f59e0b"
                emissiveIntensity={1.35}
                toneMapped={false}
              />
            </mesh>
          </group>
        ) : (motionState?.carryProp ?? carryProp) === 'wheat' ? (
          <group rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.11, 0.11, 0.34, 8]} />
              <meshStandardMaterial color="#eab308" roughness={0.88} metalness={0.05} />
            </mesh>
            <mesh>
              <torusGeometry args={[0.115, 0.016, 6, 12]} />
              <meshStandardMaterial color="#92400e" roughness={0.85} />
            </mesh>
          </group>
        ) : (
          <mesh castShadow>
            <boxGeometry args={[0.26, 0.22, 0.24]} />
            <meshStandardMaterial color="#92400e" roughness={0.82} metalness={0.08} />
          </mesh>
        )}
      </group>
    </group>
  );
};

// Pre-allocated scratch math objects for ModularRaceAvatar (zero per-frame GC)
const _modularAvatarDir = new THREE.Vector3();
const _modularAvatarTargetQuat = new THREE.Quaternion();
const _modularAvatarEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _modularWorldPos = new THREE.Vector3();

// Module-level cached low-poly extruded shapes for distinctive non-humanoid silhouettes
interface ModularRigGeoCache {
  mantisScythe: THREE.ExtrudeGeometry;
  mantisElytra: THREE.ExtrudeGeometry;
  dragonWing: THREE.ExtrudeGeometry;
  angelWing: THREE.ExtrudeGeometry;
  cape: THREE.ExtrudeGeometry;
}

let _modularRigGeoCache: ModularRigGeoCache | null = null;

function getModularRigGeometries(): ModularRigGeoCache {
  if (_modularRigGeoCache) return _modularRigGeoCache;

  // Curved raptorial scythe blade for Mantis/Insectoid forelimbs
  const scytheShape = new THREE.Shape();
  scytheShape.moveTo(0, 0);
  scytheShape.quadraticCurveTo(0.06, -0.14, 0.03, -0.34);
  scytheShape.quadraticCurveTo(0.0, -0.48, -0.14, -0.58);
  scytheShape.quadraticCurveTo(-0.07, -0.44, -0.05, -0.31);
  scytheShape.lineTo(-0.08, -0.27);
  scytheShape.lineTo(-0.04, -0.21);
  scytheShape.lineTo(-0.07, -0.15);
  scytheShape.quadraticCurveTo(-0.04, -0.06, -0.04, 0);
  scytheShape.closePath();
  const mantisScythe = new THREE.ExtrudeGeometry(scytheShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 6,
  });
  mantisScythe.translate(0, 0, -0.013);

  // Leaf-shaped translucent insect wing-case (elytra)
  const elytraShape = new THREE.Shape();
  elytraShape.moveTo(0, 0);
  elytraShape.quadraticCurveTo(0.16, -0.08, 0.2, -0.38);
  elytraShape.quadraticCurveTo(0.16, -0.66, 0.03, -0.78);
  elytraShape.quadraticCurveTo(-0.05, -0.52, -0.03, -0.14);
  elytraShape.closePath();
  const mantisElytra = new THREE.ExtrudeGeometry(elytraShape, {
    depth: 0.016,
    bevelEnabled: false,
    curveSegments: 6,
  });
  mantisElytra.translate(0, 0, -0.008);

  // Swept bat-like dragon wing membrane
  const dragonWingShape = new THREE.Shape();
  dragonWingShape.moveTo(0, 0);
  dragonWingShape.lineTo(0.32, 0.28);
  dragonWingShape.lineTo(0.76, 0.36);
  dragonWingShape.quadraticCurveTo(0.66, 0.04, 0.56, -0.18);
  dragonWingShape.quadraticCurveTo(0.42, -0.04, 0.32, -0.24);
  dragonWingShape.quadraticCurveTo(0.18, -0.1, 0.08, -0.22);
  dragonWingShape.closePath();
  const dragonWing = new THREE.ExtrudeGeometry(dragonWingShape, {
    depth: 0.018,
    bevelEnabled: false,
    curveSegments: 5,
  });
  dragonWing.translate(0, 0, -0.009);

  // Graceful feathered angel wing silhouette
  const angelWingShape = new THREE.Shape();
  angelWingShape.moveTo(0, 0);
  angelWingShape.quadraticCurveTo(0.28, 0.34, 0.72, 0.44);
  angelWingShape.quadraticCurveTo(0.68, 0.14, 0.56, -0.06);
  angelWingShape.quadraticCurveTo(0.46, -0.28, 0.28, -0.44);
  angelWingShape.quadraticCurveTo(0.12, -0.34, 0.02, -0.16);
  angelWingShape.closePath();
  const angelWing = new THREE.ExtrudeGeometry(angelWingShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 6,
  });
  angelWing.translate(0, 0, -0.011);

  // Tapered hero/noble cloak
  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.22, 0);
  capeShape.lineTo(0.22, 0);
  capeShape.lineTo(0.32, -0.82);
  capeShape.quadraticCurveTo(0, -0.9, -0.32, -0.82);
  capeShape.closePath();
  const cape = new THREE.ExtrudeGeometry(capeShape, {
    depth: 0.018,
    bevelEnabled: false,
    curveSegments: 4,
  });
  cape.translate(0, 0, -0.009);

  _modularRigGeoCache = {
    mantisScythe,
    mantisElytra,
    dragonWing,
    angelWing,
    cape,
  };
  return _modularRigGeoCache;
}

function isInsectoidMantisRace(race?: string, archetype?: RaceArchetype): boolean {
  const norm = (race ?? '').trim().toLowerCase();
  if (
    norm.includes('مانتیس') ||
    norm.includes('حشره') ||
    norm.includes('کندو') ||
    norm.includes('mantis') ||
    norm.includes('insect') ||
    norm.includes('hive') ||
    norm.includes('beetle') ||
    norm.includes('زنبور') ||
    norm.includes('مورچه') ||
    norm.includes('عنکبوت')
  ) {
    return true;
  }
  return archetype === 'alien';
}

export function resolveShowcasePowerStyle(
  race?: string,
  archetype?: RaceArchetype,
  heroClassKey?: RaceAvatar3DProps['heroClassKey'],
): ShowcasePowerStyle {
  const resolvedArch = archetype ?? resolveRaceArchetype(race);
  if (isInsectoidMantisRace(race, resolvedArch)) {
    return 'insectoid';
  }
  const norm = (race ?? '').trim().toLowerCase();
  if (
    resolvedArch === 'cyborg' ||
    norm.includes('سایبورگ') ||
    norm.includes('سایبر') ||
    norm.includes('اندروید') ||
    norm.includes('آندروئید') ||
    norm.includes('نانو') ||
    norm.includes('مکانیکوس') ||
    norm.includes('ربات') ||
    norm.includes('ماتریکس') ||
    norm.includes('مدار') ||
    norm.includes('پلاسما') ||
    norm.includes('cyber') ||
    norm.includes('tech') ||
    norm.includes('android')
  ) {
    return 'tech';
  }
  if (
    resolvedArch === 'angel' ||
    resolvedArch === 'elf' ||
    heroClassKey === 'mage' ||
    norm.includes('جادو') ||
    norm.includes('آرکین') ||
    norm.includes('روح') ||
    norm.includes('فرشته') ||
    norm.includes('الف') ||
    norm.includes('سحابی') ||
    norm.includes('ستاره‌زاد') ||
    norm.includes('کوانتوم') ||
    norm.includes('سایونیک') ||
    norm.includes('بافندگان') ||
    norm.includes('ققنوس') ||
    norm.includes('تکینگی') ||
    norm.includes('دائو') ||
    norm.includes('mystic') ||
    norm.includes('arcane') ||
    norm.includes('elemental')
  ) {
    return 'arcane';
  }
  if (
    resolvedArch === 'orc' ||
    resolvedArch === 'dragon' ||
    heroClassKey === 'warrior' ||
    heroClassKey === 'guardian' ||
    norm.includes('تایتان') ||
    norm.includes('غول') ||
    norm.includes('گولم') ||
    norm.includes('دیو') ||
    norm.includes('اورک') ||
    norm.includes('اژدها') ||
    norm.includes('والکیری') ||
    norm.includes('گرگینه') ||
    norm.includes('انسان') ||
    norm.includes('جنگجو') ||
    norm.includes('شوالیه') ||
    norm.includes('warrior') ||
    norm.includes('titan')
  ) {
    return 'martial';
  }
  return 'tech';
}

// Module-level cached lightweight geometries for studio signature power VFX (zero per-frame GC)
interface ShowcaseVfxGeoCache {
  slashArcOuter: THREE.RingGeometry;
  slashArcCore: THREE.RingGeometry;
  shockwaveRing: THREE.RingGeometry;
  innerRing: THREE.RingGeometry;
  auraTorus: THREE.TorusGeometry;
  innerTorus: THREE.TorusGeometry;
  runeShard: THREE.OctahedronGeometry;
  chargeCore: THREE.IcosahedronGeometry;
  scanTick: THREE.BoxGeometry;
}

let _showcaseVfxGeoCache: ShowcaseVfxGeoCache | null = null;

function getShowcaseVfxGeometries(): ShowcaseVfxGeoCache {
  if (_showcaseVfxGeoCache) return _showcaseVfxGeoCache;
  _showcaseVfxGeoCache = {
    slashArcOuter: new THREE.RingGeometry(0.42, 0.66, 24, 1, -Math.PI * 0.44, Math.PI * 0.88),
    slashArcCore: new THREE.RingGeometry(0.49, 0.58, 24, 1, -Math.PI * 0.38, Math.PI * 0.76),
    shockwaveRing: new THREE.RingGeometry(0.56, 0.74, 32),
    innerRing: new THREE.RingGeometry(0.32, 0.42, 28),
    auraTorus: new THREE.TorusGeometry(0.56, 0.018, 8, 32),
    innerTorus: new THREE.TorusGeometry(0.4, 0.014, 8, 28),
    runeShard: new THREE.OctahedronGeometry(0.042, 0),
    chargeCore: new THREE.IcosahedronGeometry(0.11, 1),
    scanTick: new THREE.BoxGeometry(0.075, 0.018, 0.024),
  };
  return _showcaseVfxGeoCache;
}

const SHOWCASE_CYCLE_SECONDS = 3.0;
const SHOWCASE_SPARK_COUNT = 6;
const SHOWCASE_SPARK_ANGLES = [0, 1, 2, 3, 4, 5].map(
  (i) => (i / SHOWCASE_SPARK_COUNT) * Math.PI * 2,
);

interface ShowcaseVfxRefs {
  root: React.MutableRefObject<THREE.Group | null>;
  slashGroupA: React.MutableRefObject<THREE.Group | null>;
  slashGroupB: React.MutableRefObject<THREE.Group | null>;
  slashMatA: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  slashMatB: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  runeRingOuter: React.MutableRefObject<THREE.Group | null>;
  runeRingInner: React.MutableRefObject<THREE.Mesh | null>;
  runeMat: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  auraHalo: React.MutableRefObject<THREE.Mesh | null>;
  auraHaloMat: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  shockRingOuter: React.MutableRefObject<THREE.Mesh | null>;
  shockRingInner: React.MutableRefObject<THREE.Mesh | null>;
  shockMatOuter: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  shockMatInner: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  chargeGroup: React.MutableRefObject<THREE.Group | null>;
  chargeMat: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  scanGroup: React.MutableRefObject<THREE.Group | null>;
  scanMat: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  thrusterRing: React.MutableRefObject<THREE.Mesh | null>;
  thrusterMat: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
  sparksGroup: React.MutableRefObject<THREE.Group | null>;
  sparkMats: React.MutableRefObject<THREE.MeshBasicMaterial | null>;
}

const ShowcasePowerVfx: React.FC<{
  style: ShowcasePowerStyle;
  primaryColor: string;
  accentColor: string;
  scale: number;
  vfxRefs: ShowcaseVfxRefs;
}> = ({ style, primaryColor, accentColor, scale, vfxRefs }) => {
  const geos = useMemo(() => getShowcaseVfxGeometries(), []);

  const palette = useMemo(() => {
    if (style === 'insectoid') {
      return { main: '#34d399', hot: '#bef264' };
    }
    if (style === 'arcane') {
      return { main: accentColor || '#fde047', hot: primaryColor || '#38bdf8' };
    }
    if (style === 'martial') {
      return { main: primaryColor || '#f97316', hot: accentColor || '#fde047' };
    }
    return { main: '#22d3ee', hot: accentColor || '#38bdf8' };
  }, [style, primaryColor, accentColor]);

  return (
    <group ref={vfxRefs.root} scale={scale}>
      {/* 1) INSECTOID / MANTIS: Twin Crossed Emerald Energy Slash Arcs + Ground Pulse */}
      {style === 'insectoid' && (
        <>
          <group ref={vfxRefs.slashGroupA} position={[0, 1.06, 0.32]} rotation={[0.25, 0, -0.58]}>
            <mesh geometry={geos.slashArcOuter}>
              <meshBasicMaterial
                ref={vfxRefs.slashMatA}
                color={palette.main}
                transparent
                opacity={0}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh geometry={geos.slashArcCore} position={[0, 0, 0.01]}>
              <meshBasicMaterial
                color={palette.hot}
                transparent
                opacity={0.75}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
          <group ref={vfxRefs.slashGroupB} position={[0, 1.04, 0.35]} rotation={[-0.22, 0, 0.58]}>
            <mesh geometry={geos.slashArcOuter}>
              <meshBasicMaterial
                ref={vfxRefs.slashMatB}
                color={palette.hot}
                transparent
                opacity={0}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
          <mesh
            ref={vfxRefs.shockRingOuter}
            geometry={geos.shockwaveRing}
            position={[0, 0.04, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshBasicMaterial
              ref={vfxRefs.shockMatOuter}
              color={palette.main}
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* 2) ARCANE / MYSTIC / ELEMENTAL: Spinning Glowing Rune Ring + Pulsing Aura */}
      {style === 'arcane' && (
        <>
          <group ref={vfxRefs.runeRingOuter} position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh geometry={geos.auraTorus}>
              <meshBasicMaterial
                ref={vfxRefs.runeMat}
                color={palette.main}
                transparent
                opacity={0.28}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            {SHOWCASE_SPARK_ANGLES.map((ang, idx) => (
              <mesh
                key={`rune_${idx}`}
                geometry={geos.runeShard}
                position={[Math.cos(ang) * 0.56, Math.sin(ang) * 0.56, 0.02]}
                rotation={[0, 0, ang]}
              >
                <meshBasicMaterial
                  color={palette.hot}
                  transparent
                  opacity={0.85}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
          <mesh
            ref={vfxRefs.runeRingInner}
            geometry={geos.innerTorus}
            position={[0, 0.16, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshBasicMaterial
              color={palette.hot}
              transparent
              opacity={0.45}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh ref={vfxRefs.auraHalo} geometry={geos.auraTorus} position={[0, 0.98, 0]}>
            <meshBasicMaterial
              ref={vfxRefs.auraHaloMat}
              color={palette.main}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* 3) MARTIAL / WARRIOR / TITAN: Expanding Ground Shockwave Ring + Weapon/Fist Charge Glow */}
      {style === 'martial' && (
        <>
          <mesh
            ref={vfxRefs.shockRingOuter}
            geometry={geos.shockwaveRing}
            position={[0, 0.03, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshBasicMaterial
              ref={vfxRefs.shockMatOuter}
              color={palette.main}
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh
            ref={vfxRefs.shockRingInner}
            geometry={geos.innerRing}
            position={[0, 0.035, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshBasicMaterial
              ref={vfxRefs.shockMatInner}
              color={palette.hot}
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <group ref={vfxRefs.chargeGroup} position={[0.34, 1.08, 0.24]}>
            <mesh geometry={geos.chargeCore}>
              <meshBasicMaterial
                ref={vfxRefs.chargeMat}
                color={palette.hot}
                transparent
                opacity={0}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh geometry={geos.innerTorus} scale={0.44} rotation={[Math.PI * 0.3, 0.4, 0]}>
              <meshBasicMaterial
                color={palette.main}
                transparent
                opacity={0.65}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        </>
      )}

      {/* 4) TECH / CYBERNETIC / DEFAULT: Holographic Scanner Ring Sweep + Thruster Pulse */}
      {style === 'tech' && (
        <>
          <group ref={vfxRefs.scanGroup} position={[0, 0.15, 0]}>
            <mesh geometry={geos.auraTorus} rotation={[Math.PI / 2, 0, 0]}>
              <meshBasicMaterial
                ref={vfxRefs.scanMat}
                color={palette.main}
                transparent
                opacity={0}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            {SHOWCASE_SPARK_ANGLES.map((ang, idx) => (
              <mesh
                key={`holo_tick_${idx}`}
                geometry={geos.scanTick}
                position={[Math.cos(ang) * 0.56, 0, Math.sin(ang) * 0.56]}
                rotation={[0, -ang, 0]}
              >
                <meshBasicMaterial
                  color={palette.hot}
                  transparent
                  opacity={0.75}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>
          <mesh
            ref={vfxRefs.thrusterRing}
            geometry={geos.innerTorus}
            position={[0, 0.96, -0.24]}
          >
            <meshBasicMaterial
              ref={vfxRefs.thrusterMat}
              color={palette.hot}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <mesh
            ref={vfxRefs.shockRingOuter}
            geometry={geos.shockwaveRing}
            position={[0, 0.035, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshBasicMaterial
              ref={vfxRefs.shockMatOuter}
              color={palette.main}
              transparent
              opacity={0}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* Shared lightweight rising/orbiting energy sparks (6 low-poly octahedra) */}
      <group ref={vfxRefs.sparksGroup}>
        {SHOWCASE_SPARK_ANGLES.map((ang, idx) => (
          <mesh
            key={`spark_${idx}`}
            geometry={geos.runeShard}
            position={[Math.cos(ang) * 0.48, 0.25 + idx * 0.16, Math.sin(ang) * 0.48]}
            scale={0.55}
          >
            <meshBasicMaterial
              ref={idx === 0 ? vfxRefs.sparkMats : undefined}
              color={idx % 2 === 0 ? palette.hot : palette.main}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
};

interface ModularRigLimbRefs {
  bodyRoot: React.MutableRefObject<THREE.Group | null>;
  torso: React.MutableRefObject<THREE.Group | null>;
  head: React.MutableRefObject<THREE.Group | null>;
  legL: React.MutableRefObject<THREE.Group | null>;
  legR: React.MutableRefObject<THREE.Group | null>;
  kneeL: React.MutableRefObject<THREE.Group | null>;
  kneeR: React.MutableRefObject<THREE.Group | null>;
  armL: React.MutableRefObject<THREE.Group | null>;
  armR: React.MutableRefObject<THREE.Group | null>;
  wingL: React.MutableRefObject<THREE.Group | null>;
  wingR: React.MutableRefObject<THREE.Group | null>;
  tail: React.MutableRefObject<THREE.Group | null>;
  antennaL: React.MutableRefObject<THREE.Group | null>;
  antennaR: React.MutableRefObject<THREE.Group | null>;
}

const ArticulatedModularRaceMesh: React.FC<{
  recipe: CharacterModularRecipe;
  archetype: RaceArchetype;
  isMantis: boolean;
  isHero: boolean;
  isMercenary: boolean;
  isEnemy: boolean;
  isHellLord: boolean;
  resolvedRole?: CitizenRoutineRole;
  graphicsQuality?: GraphicsQuality;
  heroClassKey?: 'warrior' | 'mage' | 'researcher' | 'guardian';
  primaryColor?: string;
  accentColor?: string;
  rarityColor?: string;
  scale: number;
  carryProp?: CarryPropKind;
  limbs: ModularRigLimbRefs;
}> = ({
  recipe,
  archetype,
  isMantis,
  isHero,
  isMercenary,
  isEnemy,
  isHellLord,
  resolvedRole,
  graphicsQuality = 'high',
  heroClassKey,
  primaryColor,
  accentColor,
  rarityColor,
  scale,
  carryProp,
  limbs,
}) => {
  const ageMod = useMemo(() => getAgeStageModifiers(recipe.ageStage), [recipe.ageStage]);
  const geos = useMemo(() => getModularRigGeometries(), []);

  const isCivilian = !isHero && !isMercenary && !isEnemy && !isHellLord;
  const citizenRole = isCivilian ? resolvedRole : undefined;
  const isChildStudent = citizenRole === 'child_student';
  const isBlacksmithRole = citizenRole === 'blacksmith' || citizenRole === 'craftsman';
  const isBakerRole = citizenRole === 'baker';
  const isHunterRole = citizenRole === 'hunter_guild';
  const isScholarRole = citizenRole === 'scholar';
  const isLowQuality = graphicsQuality === 'low';

  const skinColor = recipe.skinColor || '#e0b899';
  const outfitColor = primaryColor || recipe.outfitColor || '#3b5998';
  const accent = accentColor || recipe.emissiveColor || '#38bdf8';
  const emissiveIntensity = Math.max(0.45, recipe.emissiveIntensity || 0.75);
  // Keep child/student noticeably smaller (~0.62x adult) even if ageStage wasn't explicitly set
  const childBodyMult = isChildStudent
    ? recipe.ageStage === 'child'
      ? 0.62 / Math.max(0.1, ageMod.bodyScale)
      : 0.62
    : 1;
  const totalScale = scale * ageMod.bodyScale * childBodyMult;
  const effectiveHeadScale =
    isChildStudent && recipe.ageStage !== 'child' ? ageMod.headScale * 1.16 : ageMod.headScale;

  // Color derivation for secondary chitin / armor / trim
  const darkTrim = isHellLord ? '#1c1018' : archetype === 'cyborg' ? '#1e293b' : '#2c2623';
  const metalColor =
    archetype === 'angel'
      ? '#f5d061'
      : archetype === 'cyborg'
        ? '#94a3b8'
        : archetype === 'elf'
          ? '#d6b669'
          : '#cbd5e1';

  // --- 1) MANTIS / INSECTOID RIG ---
  if (isMantis) {
    const chitinPrimary = primaryColor || '#1e5e3f';
    const chitinDark = '#123828';
    const chitinLight = accentColor || '#84cc16';
    const eyeGlow = '#facc15';

    return (
      <group scale={totalScale}>
        <group ref={limbs.bodyRoot}>
          {/* Digitigrade Articulated Insect Legs (Left & Right) */}
          {([-1, 1] as const).map((side) => {
            const isLeft = side < 0;
            return (
              <group
                key={`m_leg_${side}`}
                ref={isLeft ? limbs.legL : limbs.legR}
                position={[side * 0.145, 0.72, 0.02]}
              >
                {/* Upper femur angled forward */}
                <mesh position={[side * 0.04, -0.17, 0.06]} rotation={[0.38, 0, side * -0.14]} castShadow>
                  <capsuleGeometry args={[0.048, 0.24, 4, 7]} />
                  <meshStandardMaterial color={chitinPrimary} roughness={0.34} metalness={0.38} />
                </mesh>
                {/* Knee joint + lower tibia & clawed foot */}
                <group ref={isLeft ? limbs.kneeL : limbs.kneeR} position={[side * 0.06, -0.34, 0.13]}>
                  <mesh castShadow>
                    <sphereGeometry args={[0.052, 7, 7]} />
                    <meshStandardMaterial color={chitinDark} roughness={0.3} metalness={0.45} />
                  </mesh>
                  <mesh position={[0, -0.18, -0.06]} rotation={[-0.3, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.036, 0.022, 0.36, 6]} />
                    <meshStandardMaterial color={chitinDark} roughness={0.35} metalness={0.4} />
                  </mesh>
                  {/* Tarsus claw */}
                  <mesh position={[0, -0.36, -0.05]} rotation={[0.25, 0, 0]} castShadow>
                    <coneGeometry args={[0.045, 0.11, 5]} />
                    <meshStandardMaterial color={chitinLight} roughness={0.4} metalness={0.3} />
                  </mesh>
                </group>
              </group>
            );
          })}

          {/* Pelvis & Elongated Segmented Chitin Abdomen */}
          <group position={[0, 0.78, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.14, 8, 7]} />
              <meshStandardMaterial color={chitinDark} roughness={0.32} metalness={0.42} />
            </mesh>
            <group ref={limbs.tail} position={[0, -0.02, -0.1]} rotation={[-0.45, 0, 0]}>
              {[0, 1, 2].map((seg) => (
                <group key={`abd_${seg}`} position={[0, -seg * 0.11, -seg * 0.18]}>
                  <mesh rotation={[Math.PI * 0.5, 0, 0]} scale={[1 - seg * 0.16, 1.25 - seg * 0.1, 0.85 - seg * 0.1]} castShadow>
                    <sphereGeometry args={[0.16, 8, 7]} />
                    <meshStandardMaterial
                      color={seg % 2 === 0 ? chitinPrimary : chitinDark}
                      roughness={0.28}
                      metalness={0.44}
                    />
                  </mesh>
                  {/* Bioluminescent chitin segment stripe */}
                  <mesh position={[0, 0.08 - seg * 0.015, 0]} rotation={[0.15, 0, 0]}>
                    <boxGeometry args={[0.18 - seg * 0.04, 0.028, 0.045]} />
                    <meshStandardMaterial
                      color={chitinLight}
                      emissive={chitinLight}
                      emissiveIntensity={emissiveIntensity * 1.1}
                      toneMapped={false}
                    />
                  </mesh>
                </group>
              ))}
              {/* Twin cerci tail spines */}
              {([-1, 1] as const).map((s) => (
                <mesh
                  key={`cercus_${s}`}
                  position={[s * 0.055, -0.26, -0.52]}
                  rotation={[-1.1, s * 0.25, 0]}
                >
                  <coneGeometry args={[0.022, 0.14, 5]} />
                  <meshStandardMaterial color={chitinLight} roughness={0.35} />
                </mesh>
              ))}
            </group>
          </group>

          {/* Segmented Chitin Thorax + Pronotum + Elytra + Scythe Forelimbs + Mantis Head */}
          <group ref={limbs.torso} position={[0, 0.84, 0]} rotation={[ageMod.postureTilt + 0.12, 0, 0]}>
            {/* Narrow lower waist & segmented upper carapace */}
            <mesh position={[0, 0.16, 0.02]} castShadow>
              <cylinderGeometry args={[0.145, 0.1, 0.28, 7]} />
              <meshStandardMaterial color={chitinDark} roughness={0.32} metalness={0.44} />
            </mesh>
            <mesh position={[0, 0.36, 0.03]} scale={[1.05, 1.15, 0.86]} castShadow>
              <dodecahedronGeometry args={[0.175, 0]} />
              <meshStandardMaterial color={chitinPrimary} roughness={0.26} metalness={0.48} />
            </mesh>
            {/* Armored dorsal crest & emissive chest core */}
            <mesh position={[0, 0.38, 0.155]}>
              <octahedronGeometry args={[0.058, 0]} />
              <meshStandardMaterial
                color={chitinLight}
                emissive={chitinLight}
                emissiveIntensity={emissiveIntensity * 1.25}
                toneMapped={false}
              />
            </mesh>
            {/* Narrow elongated pronotum neck */}
            <mesh position={[0, 0.56, 0.06]} rotation={[0.24, 0, 0]} castShadow>
              <cylinderGeometry args={[0.068, 0.095, 0.24, 7]} />
              <meshStandardMaterial color={chitinPrimary} roughness={0.28} metalness={0.44} />
            </mesh>

            {/* Folded translucent Elytra wing-cases on upper back */}
            {([-1, 1] as const).map((side) => {
              const isLeft = side < 0;
              return (
                <group
                  key={`elytra_${side}`}
                  ref={isLeft ? limbs.wingL : limbs.wingR}
                  position={[side * 0.08, 0.44, -0.1]}
                  rotation={[0.28, side * 0.28, side * -0.18]}
                >
                  <mesh geometry={geos.mantisElytra} scale={[side, 1, 1]} castShadow>
                    <meshStandardMaterial
                      color={chitinLight}
                      emissive={chitinPrimary}
                      emissiveIntensity={0.28}
                      roughness={0.22}
                      metalness={0.35}
                      transparent
                      opacity={0.78}
                    />
                  </mesh>
                </group>
              );
            })}

            {/* Iconic Curved Raptorial Scythe-Like Forelimbs */}
            {([-1, 1] as const).map((side) => {
              const isLeft = side < 0;
              return (
                <group
                  key={`scythe_arm_${side}`}
                  ref={isLeft ? limbs.armL : limbs.armR}
                  position={[side * 0.19, 0.44, 0.06]}
                >
                  {/* Shoulder carapace plate */}
                  <mesh castShadow>
                    <octahedronGeometry args={[0.085, 0]} />
                    <meshStandardMaterial color={chitinDark} roughness={0.28} metalness={0.5} />
                  </mesh>
                  {/* Upper raptorial arm reaching forward & up */}
                  <mesh position={[side * 0.05, -0.06, 0.14]} rotation={[1.15, 0, side * -0.22]} castShadow>
                    <capsuleGeometry args={[0.042, 0.22, 4, 6]} />
                    <meshStandardMaterial color={chitinPrimary} roughness={0.3} metalness={0.44} />
                  </mesh>
                  {/* Curved beveled Scythe Forelimb Blade */}
                  <group position={[side * 0.08, -0.1, 0.27]} rotation={[0.45, side * -0.22, side * 0.15]}>
                    <mesh geometry={geos.mantisScythe} scale={[1, 1.05, 1]} castShadow>
                      <meshStandardMaterial
                        color={chitinLight}
                        emissive={chitinLight}
                        emissiveIntensity={0.36}
                        roughness={0.22}
                        metalness={0.58}
                      />
                    </mesh>
                    {/* Glowing serrated edge accent */}
                    <mesh position={[-0.04, -0.28, 0]}>
                      <boxGeometry args={[0.018, 0.34, 0.032]} />
                      <meshStandardMaterial
                        color="#d9f99d"
                        emissive={chitinLight}
                        emissiveIntensity={emissiveIntensity * 1.15}
                        toneMapped={false}
                      />
                    </mesh>
                  </group>
                </group>
              );
            })}

            {/* Citizen Role Satchel / Scholar Tome on Mantis Rig */}
            {isChildStudent && (
              <group position={[0, 0.34, -0.17]}>
                <mesh castShadow>
                  <boxGeometry args={[0.2, 0.22, 0.11]} />
                  <meshStandardMaterial color="#92400e" roughness={0.78} />
                </mesh>
                <mesh position={[0, 0.08, -0.02]}>
                  <boxGeometry args={[0.21, 0.06, 0.12]} />
                  <meshStandardMaterial color="#b45309" roughness={0.72} />
                </mesh>
              </group>
            )}
            {isScholarRole && (
              <mesh position={[0.16, 0.24, 0.14]} rotation={[0.2, -0.3, 0]}>
                <boxGeometry args={[0.12, 0.16, 0.05]} />
                <meshStandardMaterial
                  color="#38bdf8"
                  emissive="#0ea5e9"
                  emissiveIntensity={1.15}
                  toneMapped={false}
                />
              </mesh>
            )}

            {/* Angled Triangular Mantis Head + Glowing Compound Eyes + Twin Antennae */}
            <group
              ref={limbs.head}
              position={[0, 0.72, 0.11]}
              scale={effectiveHeadScale}
              rotation={[0.24, 0, 0]}
            >
              {isBakerRole && (
                <group position={[0, 0.2, -0.02]}>
                  <mesh>
                    <cylinderGeometry args={[0.11, 0.1, 0.08, 8]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.65} />
                  </mesh>
                  <mesh position={[0, 0.08, 0]}>
                    <dodecahedronGeometry args={[0.12, 0]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.6} />
                  </mesh>
                </group>
              )}
              {/* Inverted triangular sculpted mantis head */}
              <mesh rotation={[Math.PI, 0, 0]} scale={[1.25, 1.0, 0.82]} castShadow>
                <coneGeometry args={[0.165, 0.28, 5]} />
                <meshStandardMaterial color={chitinPrimary} roughness={0.26} metalness={0.45} />
              </mesh>
              {/* Brow crest */}
              <mesh position={[0, 0.12, -0.02]} castShadow>
                <boxGeometry args={[0.24, 0.05, 0.14]} />
                <meshStandardMaterial color={chitinDark} roughness={0.3} metalness={0.48} />
              </mesh>
              {/* Twin large glowing faceted compound eyes */}
              {([-1, 1] as const).map((side) => (
                <mesh
                  key={`comp_eye_${side}`}
                  position={[side * 0.145, 0.055, 0.055]}
                  scale={[0.92, 1.25, 0.98]}
                >
                  <icosahedronGeometry args={[0.072, 1]} />
                  <meshStandardMaterial
                    color={eyeGlow}
                    emissive={eyeGlow}
                    emissiveIntensity={1.55}
                    roughness={0.14}
                    metalness={0.3}
                    toneMapped={false}
                  />
                </mesh>
              ))}
              {/* Sharp mandibles */}
              {([-1, 1] as const).map((side) => (
                <mesh
                  key={`mandible_${side}`}
                  position={[side * 0.042, -0.145, 0.06]}
                  rotation={[0.3, 0, side * 0.35]}
                >
                  <coneGeometry args={[0.024, 0.095, 4]} />
                  <meshStandardMaterial color={chitinDark} roughness={0.3} metalness={0.55} />
                </mesh>
              ))}
              {/* Twin articulated sweeping antennae with glowing tips */}
              {([-1, 1] as const).map((side) => {
                const isLeft = side < 0;
                return (
                  <group
                    key={`antenna_${side}`}
                    ref={isLeft ? limbs.antennaL : limbs.antennaR}
                    position={[side * 0.07, 0.13, 0.04]}
                    rotation={[-0.32, 0, side * -0.42]}
                  >
                    <mesh position={[0, 0.15, 0.02]} rotation={[0.18, 0, 0]}>
                      <cylinderGeometry args={[0.008, 0.014, 0.32, 5]} />
                      <meshStandardMaterial color={chitinDark} roughness={0.35} />
                    </mesh>
                    <mesh position={[side * 0.04, 0.34, 0.08]} rotation={[0.55, 0, side * -0.3]}>
                      <cylinderGeometry args={[0.005, 0.008, 0.24, 5]} />
                      <meshStandardMaterial color={chitinLight} roughness={0.3} />
                    </mesh>
                    <mesh position={[side * 0.08, 0.44, 0.15]}>
                      <sphereGeometry args={[0.022, 6, 6]} />
                      <meshStandardMaterial
                        color={chitinLight}
                        emissive={chitinLight}
                        emissiveIntensity={1.45}
                        toneMapped={false}
                      />
                    </mesh>
                  </group>
                );
              })}
            </group>
          </group>
        </group>
      </group>
    );
  }

  // --- 2) ARTICULATED HUMANOID & FANTASY ARCHETYPES (Dragon, Angel, Cyborg, Orc/Demon, Elf, Human) ---
  const isOrcOrDemon = archetype === 'orc' || isHellLord;
  const isDragon = archetype === 'dragon';
  const isAngel = archetype === 'angel';
  const isCyborg = archetype === 'cyborg';
  const isElf = archetype === 'elf';

  const shoulderWidth = isOrcOrDemon ? 0.33 : isDragon ? 0.29 : isElf ? 0.22 : 0.255;
  const hipSpacing = isOrcOrDemon ? 0.145 : isElf ? 0.105 : 0.12;
  const torsoWidthScale = isOrcOrDemon ? 1.24 : isDragon ? 1.12 : isElf ? 0.88 : 1.0;
  const legRadius = isOrcOrDemon ? 0.088 : isElf ? 0.058 : 0.068;
  const armRadius = isOrcOrDemon ? 0.072 : isElf ? 0.048 : 0.056;
  const armorRoughness = isCyborg ? 0.24 : isAngel ? 0.32 : 0.56;
  const armorMetalness = isCyborg ? 0.78 : isAngel ? 0.45 : isDragon ? 0.34 : 0.22;

  return (
    <group scale={totalScale}>
      <group ref={limbs.bodyRoot}>
        {/* Articulated Left & Right Legs with Knee Joint & Boots */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side < 0;
          return (
            <group
              key={`leg_${side}`}
              ref={isLeft ? limbs.legL : limbs.legR}
              position={[side * hipSpacing, 0.68, 0]}
            >
              {/* Thigh */}
              <mesh position={[0, -0.17, 0]} castShadow>
                <capsuleGeometry args={[legRadius, 0.22, 4, 7]} />
                <meshStandardMaterial
                  color={isDragon ? skinColor : outfitColor}
                  roughness={armorRoughness + 0.1}
                  metalness={armorMetalness * 0.7}
                />
              </mesh>
              {/* Knee + Shin + Boot */}
              <group ref={isLeft ? limbs.kneeL : limbs.kneeR} position={[0, -0.34, 0]}>
                {isCyborg && (
                  <mesh>
                    <sphereGeometry args={[legRadius * 0.95, 7, 7]} />
                    <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.7} />
                  </mesh>
                )}
                <mesh position={[0, -0.16, 0]} castShadow>
                  <cylinderGeometry args={[legRadius * 0.92, legRadius * 0.78, 0.32, 7]} />
                  <meshStandardMaterial
                    color={isDragon ? skinColor : darkTrim}
                    roughness={armorRoughness}
                    metalness={armorMetalness}
                  />
                </mesh>
                {/* Boot / Foot */}
                <mesh position={[0, -0.31, 0.045]} castShadow>
                  <boxGeometry args={[legRadius * 2.05, 0.1, legRadius * 3.1]} />
                  <meshStandardMaterial color={darkTrim} roughness={0.72} metalness={isCyborg ? 0.6 : 0.18} />
                </mesh>
              </group>
            </group>
          );
        })}

        {/* Pelvis / Waist Sash / Skirt */}
        <group position={[0, 0.72, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.17 * torsoWidthScale, 0.19 * torsoWidthScale, 0.18, 8]} />
            <meshStandardMaterial color={darkTrim} roughness={0.62} metalness={0.28} />
          </mesh>
          {/* Belt buckle */}
          <mesh position={[0, 0.02, 0.17]}>
            <boxGeometry args={[0.1, 0.075, 0.04]} />
            <meshStandardMaterial color={metalColor} roughness={0.3} metalness={0.72} />
          </mesh>
          {/* Angel / Mage / Elf / Scholar tunic or robe skirt */}
          {(isAngel || isElf || heroClassKey === 'mage' || isScholarRole) && (
            <group position={[0, -0.18, 0]}>
              <mesh castShadow>
                <cylinderGeometry
                  args={[
                    0.175 * torsoWidthScale,
                    (isScholarRole ? 0.28 : 0.25) * torsoWidthScale,
                    isScholarRole ? 0.4 : 0.34,
                    8,
                    1,
                    true,
                  ]}
                />
                <meshStandardMaterial
                  color={isScholarRole ? '#1e3a5f' : outfitColor}
                  roughness={0.58}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {isScholarRole && !isLowQuality && (
                <mesh position={[0, -0.19, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.275 * torsoWidthScale, 0.018, 6, 12]} />
                  <meshStandardMaterial
                    color="#fbbf24"
                    emissive="#f59e0b"
                    emissiveIntensity={0.45}
                    roughness={0.35}
                    metalness={0.65}
                  />
                </mesh>
              )}
            </group>
          )}
          {/* Blacksmith Dark Leather Apron Skirt / Baker Crisp White Apron Skirt */}
          {(isBlacksmithRole || isBakerRole) && (
            <mesh position={[0, -0.14, 0.165]} castShadow>
              <boxGeometry args={[0.26 * torsoWidthScale, 0.32, 0.035]} />
              <meshStandardMaterial
                color={isBakerRole ? '#f8fafc' : '#292524'}
                roughness={isBakerRole ? 0.72 : 0.88}
                metalness={isBakerRole ? 0.02 : 0.12}
              />
            </mesh>
          )}
          {/* Dragon Undulating Tail */}
          {isDragon && (
            <group ref={limbs.tail} position={[0, -0.04, -0.14]} rotation={[-0.28, 0, 0]}>
              {[0, 1, 2, 3].map((seg) => (
                <group key={`dtail_${seg}`} position={[0, -seg * 0.04, -seg * 0.18]}>
                  <mesh rotation={[Math.PI * 0.5, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.09 - seg * 0.018, 0.11 - seg * 0.018, 0.22, 7]} />
                    <meshStandardMaterial color={skinColor} roughness={0.44} metalness={0.22} />
                  </mesh>
                  <mesh position={[0, 0.08 - seg * 0.012, 0]}>
                    <coneGeometry args={[0.028, 0.08, 4]} />
                    <meshStandardMaterial
                      color={accent}
                      emissive={accent}
                      emissiveIntensity={0.65}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          )}
        </group>

        {/* Upper Torso + Shoulders + Wings/Cape + Arms + Head */}
        <group ref={limbs.torso} position={[0, 0.78, 0]} rotation={[ageMod.postureTilt, 0, 0]}>
          {/* Sculpted Chest / Cuirass */}
          <mesh position={[0, 0.26, 0]} scale={[torsoWidthScale, 1, 0.78]} castShadow>
            <cylinderGeometry args={[0.225, 0.165, 0.48, 8]} />
            <meshStandardMaterial
              color={outfitColor}
              roughness={armorRoughness}
              metalness={armorMetalness}
            />
          </mesh>

          {/* Archetype Chest Details */}
          {isCyborg && (
            <group>
              {/* Glowing Reactor Core */}
              <mesh position={[0, 0.3, 0.175]} rotation={[Math.PI * 0.5, 0, 0]}>
                <cylinderGeometry args={[0.072, 0.072, 0.04, 6]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={1.55}
                  toneMapped={false}
                />
              </mesh>
              {/* Back power pack */}
              <mesh position={[0, 0.28, -0.18]} castShadow>
                <boxGeometry args={[0.24, 0.3, 0.12]} />
                <meshStandardMaterial color="#334155" roughness={0.3} metalness={0.78} />
              </mesh>
            </group>
          )}

          {isDragon && (
            <group>
              {/* Contrasting dragon belly scales */}
              <mesh position={[0, 0.25, 0.145]}>
                <boxGeometry args={[0.2, 0.38, 0.05]} />
                <meshStandardMaterial color={accent} roughness={0.5} metalness={0.22} />
              </mesh>
              {/* Dorsal back spines */}
              {[0.14, 0.28, 0.42].map((sy, idx) => (
                <mesh key={`dspine_${idx}`} position={[0, sy, -0.17]} rotation={[-0.65, 0, 0]}>
                  <coneGeometry args={[0.036, 0.11, 4]} />
                  <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.55} />
                </mesh>
              ))}
            </group>
          )}

          {isAngel && (
            <mesh position={[0, 0.3, 0.165]}>
              <octahedronGeometry args={[0.075, 0]} />
              <meshStandardMaterial
                color="#fef08a"
                emissive="#fbbf24"
                emissiveIntensity={1.25}
                toneMapped={false}
              />
            </mesh>
          )}

          {(isOrcOrDemon || isHero || isMercenary) && !isCyborg && (
            /* Chest strap / pauldron collar trim */
            <mesh position={[0, 0.44, 0]} rotation={[0.1, 0, 0]}>
              <torusGeometry args={[0.18 * torsoWidthScale, 0.035, 6, 12]} />
              <meshStandardMaterial color={metalColor} roughness={0.35} metalness={0.65} />
            </mesh>
          )}

          {/* Wings for Angel & Dragon */}
          {(isAngel || isDragon) &&
            ([-1, 1] as const).map((side) => {
              const isLeft = side < 0;
              return (
                <group
                  key={`wing_${side}`}
                  ref={isLeft ? limbs.wingL : limbs.wingR}
                  position={[side * 0.12, 0.38, -0.15]}
                  rotation={[0.08, side * -0.45, side * 0.08]}
                >
                  <mesh
                    geometry={isAngel ? geos.angelWing : geos.dragonWing}
                    scale={[side * 1.1, 1.1, 1]}
                    castShadow
                  >
                    <meshStandardMaterial
                      color={isAngel ? '#f8fafc' : outfitColor}
                      emissive={isAngel ? '#fde68a' : accent}
                      emissiveIntensity={isAngel ? 0.38 : 0.22}
                      roughness={isAngel ? 0.35 : 0.55}
                      metalness={isAngel ? 0.15 : 0.2}
                    />
                  </mesh>
                </group>
              );
            })}

          {/* Profession Torso Overlays (Aprons, Scholar Stole, Hunter Quiver/Bow, Child Backpack) */}
          {(isBlacksmithRole || isBakerRole) && (
            <group>
              <mesh position={[0, 0.23, 0.158]} castShadow>
                <boxGeometry args={[0.24 * torsoWidthScale, 0.36, 0.034]} />
                <meshStandardMaterial
                  color={isBakerRole ? '#f8fafc' : '#292524'}
                  roughness={isBakerRole ? 0.72 : 0.88}
                  metalness={isBakerRole ? 0.02 : 0.14}
                />
              </mesh>
              {!isLowQuality && (
                <mesh position={[0, 0.43, 0.09]} rotation={[0.35, 0, 0]}>
                  <torusGeometry args={[0.11, 0.014, 5, 10, Math.PI]} />
                  <meshStandardMaterial
                    color={isBakerRole ? '#e2e8f0' : '#78350f'}
                    roughness={0.75}
                  />
                </mesh>
              )}
            </group>
          )}

          {isScholarRole && (
            <group>
              {/* Scholar indigo/gold front stole */}
              <mesh position={[-0.08, 0.25, 0.16]}>
                <boxGeometry args={[0.065, 0.42, 0.028]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.42} metalness={0.48} />
              </mesh>
              <mesh position={[0.08, 0.25, 0.16]}>
                <boxGeometry args={[0.065, 0.42, 0.028]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.42} metalness={0.48} />
              </mesh>
              <mesh position={[0, 0.44, 0.02]} rotation={[0.12, 0, 0]}>
                <torusGeometry args={[0.175 * torsoWidthScale, 0.028, 6, 12]} />
                <meshStandardMaterial color="#0e7490" roughness={0.45} metalness={0.35} />
              </mesh>
            </group>
          )}

          {isChildStudent && (
            /* Small warm leather student satchel / backpack */
            <group position={[0, 0.24, -0.17]}>
              <mesh castShadow>
                <boxGeometry args={[0.25, 0.27, 0.13]} />
                <meshStandardMaterial color="#92400e" roughness={0.78} metalness={0.08} />
              </mesh>
              <mesh position={[0, 0.1, -0.012]} rotation={[0.18, 0, 0]} castShadow>
                <boxGeometry args={[0.26, 0.09, 0.14]} />
                <meshStandardMaterial color="#b45309" roughness={0.72} />
              </mesh>
              <mesh position={[0, 0.05, -0.072]}>
                <boxGeometry args={[0.05, 0.045, 0.024]} />
                <meshStandardMaterial color="#fbbf24" roughness={0.35} metalness={0.72} />
              </mesh>
              {!isLowQuality && (
                <>
                  <mesh position={[-0.08, 0.14, 0.08]}>
                    <boxGeometry args={[0.032, 0.24, 0.028]} />
                    <meshStandardMaterial color="#78350f" roughness={0.82} />
                  </mesh>
                  <mesh position={[0.08, 0.14, 0.08]}>
                    <boxGeometry args={[0.032, 0.24, 0.028]} />
                    <meshStandardMaterial color="#78350f" roughness={0.82} />
                  </mesh>
                </>
              )}
            </group>
          )}

          {isHunterRole && !isLowQuality && (
            /* Hunting bow slung diagonally across back */
            <group position={[0.02, 0.29, -0.19]} rotation={[0, 0, -0.48]}>
              <mesh>
                <torusGeometry args={[0.26, 0.018, 5, 12, Math.PI * 1.15]} />
                <meshStandardMaterial color="#78350f" roughness={0.76} />
              </mesh>
              <mesh position={[0.08, 0.1, 0]} rotation={[0, 0, 0.15]}>
                <cylinderGeometry args={[0.005, 0.005, 0.44, 4]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
              </mesh>
            </group>
          )}

          {/* Hero / Noble / Elf / Hunter / Scholar Cape or Cloak */}
          {(isHero || isMercenary || isElf || isHunterRole || isScholarRole) && !isAngel && !isDragon && (
            <mesh
              geometry={geos.cape}
              position={[0, 0.46, -0.16]}
              rotation={[0.12, 0, 0]}
              castShadow
            >
              <meshStandardMaterial
                color={
                  isHunterRole
                    ? '#2f5233'
                    : isScholarRole
                      ? '#1e3a5f'
                      : rarityColor || accent
                }
                roughness={0.68}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}

          {/* Articulated Left & Right Arms */}
          {([-1, 1] as const).map((side) => {
            const isLeft = side < 0;
            return (
              <group
                key={`arm_${side}`}
                ref={isLeft ? limbs.armL : limbs.armR}
                position={[side * shoulderWidth, 0.44, 0]}
              >
                {/* Shoulder Pauldron */}
                <mesh castShadow>
                  <sphereGeometry args={[armRadius * (isOrcOrDemon || isCyborg ? 1.65 : 1.25), 7, 7]} />
                  <meshStandardMaterial
                    color={isOrcOrDemon || isCyborg || isHero ? metalColor : outfitColor}
                    roughness={armorRoughness}
                    metalness={armorMetalness + 0.15}
                  />
                </mesh>
                {isOrcOrDemon && (
                  <mesh position={[side * 0.06, 0.09, 0]} rotation={[0, 0, side * -0.5]}>
                    <coneGeometry args={[0.032, 0.12, 5]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.6} />
                  </mesh>
                )}
                {/* Upper arm */}
                <mesh position={[0, -0.15, 0]} castShadow>
                  <capsuleGeometry args={[armRadius, 0.18, 4, 7]} />
                  <meshStandardMaterial
                    color={isOrcOrDemon || isDragon ? skinColor : outfitColor}
                    roughness={0.62}
                  />
                </mesh>
                {/* Forearm & Hand */}
                <mesh position={[0, -0.34, 0.025]} rotation={[0.14, 0, 0]} castShadow>
                  <capsuleGeometry args={[armRadius * 0.88, 0.16, 4, 7]} />
                  <meshStandardMaterial
                    color={isCyborg ? '#475569' : skinColor}
                    roughness={isCyborg ? 0.25 : 0.65}
                    metalness={isCyborg ? 0.75 : 0.08}
                  />
                </mesh>
                {/* Hero / Warrior Right-Hand Stylized Weapon */}
                {!isLeft && (isHero || isMercenary || heroClassKey === 'warrior' || heroClassKey === 'mage') && (
                  <group position={[0, -0.42, 0.08]} rotation={[Math.PI * 0.38, 0, 0]}>
                    {heroClassKey === 'mage' || heroClassKey === 'researcher' ? (
                      <group>
                        <mesh position={[0, 0.25, 0]} castShadow>
                          <cylinderGeometry args={[0.02, 0.024, 0.85, 6]} />
                          <meshStandardMaterial color="#78350f" roughness={0.75} />
                        </mesh>
                        <mesh position={[0, 0.72, 0]}>
                          <octahedronGeometry args={[0.085, 0]} />
                          <meshStandardMaterial
                            color={accent}
                            emissive={accent}
                            emissiveIntensity={1.6}
                            toneMapped={false}
                          />
                        </mesh>
                      </group>
                    ) : (
                      <group>
                        <mesh position={[0, 0.05, 0]}>
                          <boxGeometry args={[0.16, 0.032, 0.04]} />
                          <meshStandardMaterial color={metalColor} roughness={0.3} metalness={0.8} />
                        </mesh>
                        <mesh position={[0, 0.34, 0]} castShadow>
                          <boxGeometry args={[0.055, 0.56, 0.022]} />
                          <meshStandardMaterial
                            color={isCyborg ? accent : '#e2e8f0'}
                            emissive={isCyborg || isHellLord ? accent : '#000000'}
                            emissiveIntensity={isCyborg || isHellLord ? 1.2 : 0}
                            roughness={0.2}
                            metalness={0.88}
                          />
                        </mesh>
                      </group>
                    )}
                  </group>
                )}
                {/* Profession Tools & Props Held in Hands */}
                {!isLeft && isBlacksmithRole && (!carryProp || carryProp === 'none') && (
                  /* Forged Iron Blacksmith Hammer */
                  <group position={[0, -0.41, 0.07]} rotation={[Math.PI * 0.44, 0, 0]}>
                    <mesh position={[0, 0.18, 0]} castShadow>
                      <cylinderGeometry args={[0.018, 0.022, 0.42, 6]} />
                      <meshStandardMaterial color="#78350f" roughness={0.82} />
                    </mesh>
                    <mesh position={[0, 0.39, 0]} castShadow>
                      <boxGeometry args={[0.085, 0.1, 0.17]} />
                      <meshStandardMaterial color="#334155" roughness={0.35} metalness={0.82} />
                    </mesh>
                  </group>
                )}

                {!isLeft && isBakerRole && !isLowQuality && (!carryProp || carryProp === 'none') && (
                  /* Baker wooden peel / tray with golden loaf */
                  <group position={[0, -0.4, 0.09]} rotation={[Math.PI * 0.48, 0, 0]}>
                    <mesh position={[0, 0.16, 0]}>
                      <boxGeometry args={[0.14, 0.24, 0.022]} />
                      <meshStandardMaterial color="#a16207" roughness={0.8} />
                    </mesh>
                    <mesh position={[0, 0.18, 0.036]} scale={[1.1, 1.35, 0.72]}>
                      <dodecahedronGeometry args={[0.055, 0]} />
                      <meshStandardMaterial color="#d97706" roughness={0.68} />
                    </mesh>
                  </group>
                )}

                {!isLeft && isHunterRole && (!carryProp || carryProp === 'none') && (
                  /* Hunter Wooden Spear */
                  <group position={[0, -0.4, 0.07]} rotation={[Math.PI * 0.36, 0, 0]}>
                    <mesh position={[0, 0.28, 0]} castShadow>
                      <cylinderGeometry args={[0.017, 0.02, 0.92, 6]} />
                      <meshStandardMaterial color="#78350f" roughness={0.8} />
                    </mesh>
                    <mesh position={[0, 0.78, 0]} castShadow>
                      <coneGeometry args={[0.042, 0.16, 4]} />
                      <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.84} />
                    </mesh>
                  </group>
                )}

                {!isLeft && isScholarRole && (!carryProp || carryProp === 'none') && (
                  /* Scholar Glowing Crystal Staff */
                  <group position={[0, -0.4, 0.08]} rotation={[Math.PI * 0.38, 0, 0]}>
                    <mesh position={[0, 0.25, 0]} castShadow>
                      <cylinderGeometry args={[0.018, 0.022, 0.84, 6]} />
                      <meshStandardMaterial color="#5c3a21" roughness={0.72} />
                    </mesh>
                    <mesh position={[0, 0.7, 0]}>
                      <octahedronGeometry args={[0.068, 0]} />
                      <meshStandardMaterial
                        color="#38bdf8"
                        emissive="#38bdf8"
                        emissiveIntensity={1.45}
                        toneMapped={false}
                      />
                    </mesh>
                  </group>
                )}

                {isLeft && isScholarRole && (!carryProp || carryProp === 'none') && (
                  /* Scholar Glowing Open Book */
                  <group position={[0.02, -0.39, 0.08]} rotation={[0.42, 0.25, -0.18]}>
                    <mesh castShadow>
                      <boxGeometry args={[0.17, 0.032, 0.21]} />
                      <meshStandardMaterial color="#1e3a8a" roughness={0.55} />
                    </mesh>
                    <mesh position={[0, 0.022, 0]}>
                      <boxGeometry args={[0.15, 0.02, 0.18]} />
                      <meshStandardMaterial
                        color="#fef3c7"
                        emissive="#38bdf8"
                        emissiveIntensity={0.85}
                        toneMapped={false}
                      />
                    </mesh>
                  </group>
                )}
              </group>
            );
          })}

          {/* Carry Prop when citizen carries crate/ore/wheat */}
          {carryProp && carryProp !== 'none' && (
            <group position={[0, 0.22, 0.28]}>
              <mesh castShadow>
                <boxGeometry args={[0.24, 0.2, 0.22]} />
                <meshStandardMaterial
                  color={carryProp === 'wheat' ? '#eab308' : carryProp === 'ore' ? '#38bdf8' : '#92400e'}
                  emissive={carryProp === 'ore' ? '#0ea5e9' : '#000000'}
                  emissiveIntensity={carryProp === 'ore' ? 0.9 : 0}
                  roughness={0.75}
                />
              </mesh>
            </group>
          )}

          {/* Neck + Archetype-Specific Sculpted Head */}
          <mesh position={[0, 0.52, 0]}>
            <cylinderGeometry args={[0.062, 0.075, 0.1, 7]} />
            <meshStandardMaterial color={isCyborg ? '#334155' : skinColor} roughness={0.6} />
          </mesh>

          <group ref={limbs.head} position={[0, 0.67, 0]} scale={effectiveHeadScale}>
            {/* Cranium */}
            <mesh scale={isDragon ? [0.95, 0.92, 1.15] : isOrcOrDemon ? [1.1, 1.05, 1.0] : [1, 1.05, 0.96]} castShadow>
              <dodecahedronGeometry args={[0.165, 1]} />
              <meshStandardMaterial
                color={isCyborg ? '#334155' : skinColor}
                roughness={isCyborg ? 0.24 : 0.62}
                metalness={isCyborg ? 0.78 : 0.08}
              />
            </mesh>

            {/* Dragon Snout + Swept Horns */}
            {isDragon && (
              <group>
                <mesh position={[0, -0.025, 0.17]} castShadow>
                  <boxGeometry args={[0.15, 0.11, 0.2]} />
                  <meshStandardMaterial color={skinColor} roughness={0.48} metalness={0.18} />
                </mesh>
                {([-1, 1] as const).map((side) => (
                  <mesh
                    key={`dhorn_${side}`}
                    position={[side * 0.095, 0.15, -0.06]}
                    rotation={[-0.75, side * 0.2, side * -0.28]}
                    castShadow
                  >
                    <coneGeometry args={[0.036, 0.24, 5]} />
                    <meshStandardMaterial color="#fef3c7" roughness={0.42} metalness={0.22} />
                  </mesh>
                ))}
              </group>
            )}

            {/* Cyborg Visor & Side Comm Fins */}
            {isCyborg && (
              <group>
                <mesh position={[0, 0.02, 0.125]}>
                  <boxGeometry args={[0.25, 0.072, 0.1]} />
                  <meshStandardMaterial
                    color={accent}
                    emissive={accent}
                    emissiveIntensity={1.6}
                    toneMapped={false}
                  />
                </mesh>
                {([-1, 1] as const).map((side) => (
                  <mesh key={`cfin_${side}`} position={[side * 0.17, 0.06, -0.02]} rotation={[-0.3, 0, 0]}>
                    <boxGeometry args={[0.025, 0.18, 0.06]} />
                    <meshStandardMaterial color="#94a3b8" roughness={0.25} metalness={0.85} />
                  </mesh>
                ))}
              </group>
            )}

            {/* Angel Radiant Floating Halo & Circlet */}
            {isAngel && (
              <group>
                <mesh position={[0, 0.28, -0.01]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.16, 0.022, 7, 18]} />
                  <meshStandardMaterial
                    color="#fef08a"
                    emissive="#fbbf24"
                    emissiveIntensity={1.7}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[0, 0.09, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.165, 0.014, 6, 14]} />
                  <meshStandardMaterial color="#f5d061" roughness={0.25} metalness={0.85} />
                </mesh>
              </group>
            )}

            {/* Elf Pointed Ears & Circlet */}
            {isElf && (
              <group>
                {([-1, 1] as const).map((side) => (
                  <mesh
                    key={`elf_ear_${side}`}
                    position={[side * 0.185, 0.02, -0.01]}
                    rotation={[0, side * -0.25, side * -1.15]}
                    castShadow
                  >
                    <coneGeometry args={[0.036, 0.16, 4]} />
                    <meshStandardMaterial color={skinColor} roughness={0.62} />
                  </mesh>
                ))}
                <mesh position={[0, 0.11, 0.01]} rotation={[Math.PI * 0.5, 0, 0]}>
                  <torusGeometry args={[0.16, 0.016, 6, 14]} />
                  <meshStandardMaterial
                    color={accent}
                    emissive={accent}
                    emissiveIntensity={0.85}
                  />
                </mesh>
              </group>
            )}

            {/* Orc Tusks / Demon Horns */}
            {isOrcOrDemon && (
              <group>
                {isHellLord ? (
                  ([-1, 1] as const).map((side) => (
                    <mesh
                      key={`demhorn_${side}`}
                      position={[side * 0.11, 0.17, 0.01]}
                      rotation={[-0.25, 0, side * -0.45]}
                      castShadow
                    >
                      <coneGeometry args={[0.042, 0.25, 5]} />
                      <meshStandardMaterial color="#1f1215" roughness={0.35} metalness={0.45} />
                    </mesh>
                  ))
                ) : (
                  ([-1, 1] as const).map((side) => (
                    <mesh
                      key={`tusk_${side}`}
                      position={[side * 0.068, -0.085, 0.155]}
                      rotation={[0.25, 0, side * -0.18]}
                    >
                      <coneGeometry args={[0.018, 0.075, 4]} />
                      <meshStandardMaterial color="#fef3c7" roughness={0.45} />
                    </mesh>
                  ))
                )}
              </group>
            )}

            {/* Baker Puffy White Toque Hat */}
            {isBakerRole && (
              <group position={[0, 0.175, -0.01]}>
                <mesh castShadow>
                  <cylinderGeometry args={[0.145, 0.14, 0.095, 9]} />
                  <meshStandardMaterial color="#f1f5f9" roughness={0.68} />
                </mesh>
                <mesh position={[0, 0.095, 0]} scale={[1.15, 0.88, 1.15]} castShadow>
                  <dodecahedronGeometry args={[0.135, 0]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.62} />
                </mesh>
              </group>
            )}

            {/* Hair / Helm Cap for Human, Elf, Angel */}
            {(archetype === 'human' || isElf || isAngel) && (
              <mesh position={[0, 0.055, -0.025]} castShadow>
                <sphereGeometry args={[0.172, 9, 8, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial
                  color={
                    recipe.ageStage === 'elder'
                      ? '#cbd5e1'
                      : isAngel
                        ? '#fde68a'
                        : isElf
                          ? '#f1f5f9'
                          : isHero
                            ? metalColor
                            : '#3b2618'
                  }
                  roughness={isHero ? 0.35 : 0.72}
                  metalness={isHero ? 0.55 : 0.08}
                />
              </mesh>
            )}

            {/* Eyes (all non-cyborg archetypes) */}
            {!isCyborg &&
              ([-1, 1] as const).map((side) => (
                <mesh
                  key={`eye_${side}`}
                  position={[side * 0.058, 0.015, isDragon ? 0.165 : 0.145]}
                >
                  <sphereGeometry args={[0.023, 6, 6]} />
                  <meshStandardMaterial
                    color={isDragon || isHellLord || isAngel || isElf ? accent : '#1e293b'}
                    emissive={isDragon || isHellLord || isAngel || isElf ? accent : '#000000'}
                    emissiveIntensity={isDragon || isHellLord ? 1.5 : isAngel || isElf ? 1.0 : 0}
                    toneMapped={!(isDragon || isHellLord || isAngel)}
                  />
                </mesh>
              ))}
          </group>
        </group>
      </group>
    </group>
  );
};

const ModularRaceAvatar: React.FC<RaceAvatar3DProps> = (props) => {
  const {
    race,
    role,
    ageStage,
    isHero = false,
    scale = 1,
    primaryColor,
    accentColor,
    visualProfile,
    rarityColor,
    heroClassKey,
    isEnemy = false,
    isHellLord = false,
    isShaking = false,
    prefersReducedMotion = false,
    phaseOffset = 0,
    activityMode,
    isMercenary = false,
    carryProp,
    underwaterForm,
    motionState,
    routineConfig,
    routineStateRef,
    graphicsQuality = 'high',
    showcaseAction,
    showcaseBurstRef,
  } = props;

  const animGroupRef = useRef<THREE.Group>(null);
  const bodyRootRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const legLRef = useRef<THREE.Group | null>(null);
  const legRRef = useRef<THREE.Group | null>(null);
  const kneeLRef = useRef<THREE.Group | null>(null);
  const kneeRRef = useRef<THREE.Group | null>(null);
  const armLRef = useRef<THREE.Group | null>(null);
  const armRRef = useRef<THREE.Group | null>(null);
  const wingLRef = useRef<THREE.Group | null>(null);
  const wingRRef = useRef<THREE.Group | null>(null);
  const tailRef = useRef<THREE.Group | null>(null);
  const antennaLRef = useRef<THREE.Group | null>(null);
  const antennaRRef = useRef<THREE.Group | null>(null);

  // Refs for optional studio showcase power VFX (zero React state updates per frame)
  const vfxRootRef = useRef<THREE.Group | null>(null);
  const vfxSlashGroupARef = useRef<THREE.Group | null>(null);
  const vfxSlashGroupBRef = useRef<THREE.Group | null>(null);
  const vfxSlashMatARef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxSlashMatBRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxRuneRingOuterRef = useRef<THREE.Group | null>(null);
  const vfxRuneRingInnerRef = useRef<THREE.Mesh | null>(null);
  const vfxRuneMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxAuraHaloRef = useRef<THREE.Mesh | null>(null);
  const vfxAuraHaloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxShockRingOuterRef = useRef<THREE.Mesh | null>(null);
  const vfxShockRingInnerRef = useRef<THREE.Mesh | null>(null);
  const vfxShockMatOuterRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxShockMatInnerRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxChargeGroupRef = useRef<THREE.Group | null>(null);
  const vfxChargeMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxScanGroupRef = useRef<THREE.Group | null>(null);
  const vfxScanMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxThrusterRingRef = useRef<THREE.Mesh | null>(null);
  const vfxThrusterMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const vfxSparksGroupRef = useRef<THREE.Group | null>(null);
  const vfxSparkMatsRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const vfxRefs = useMemo<ShowcaseVfxRefs>(
    () => ({
      root: vfxRootRef,
      slashGroupA: vfxSlashGroupARef,
      slashGroupB: vfxSlashGroupBRef,
      slashMatA: vfxSlashMatARef,
      slashMatB: vfxSlashMatBRef,
      runeRingOuter: vfxRuneRingOuterRef,
      runeRingInner: vfxRuneRingInnerRef,
      runeMat: vfxRuneMatRef,
      auraHalo: vfxAuraHaloRef,
      auraHaloMat: vfxAuraHaloMatRef,
      shockRingOuter: vfxShockRingOuterRef,
      shockRingInner: vfxShockRingInnerRef,
      shockMatOuter: vfxShockMatOuterRef,
      shockMatInner: vfxShockMatInnerRef,
      chargeGroup: vfxChargeGroupRef,
      chargeMat: vfxChargeMatRef,
      scanGroup: vfxScanGroupRef,
      scanMat: vfxScanMatRef,
      thrusterRing: vfxThrusterRingRef,
      thrusterMat: vfxThrusterMatRef,
      sparksGroup: vfxSparksGroupRef,
      sparkMats: vfxSparkMatsRef,
    }),
    [],
  );

  const limbs = useMemo<ModularRigLimbRefs>(
    () => ({
      bodyRoot: bodyRootRef,
      torso: torsoRef,
      head: headRef,
      legL: legLRef,
      legR: legRRef,
      kneeL: kneeLRef,
      kneeR: kneeRRef,
      armL: armLRef,
      armR: armRRef,
      wingL: wingLRef,
      wingR: wingRRef,
      tail: tailRef,
      antennaL: antennaLRef,
      antennaR: antennaRRef,
    }),
    [],
  );

  // Per-instance continuous animation state (zero React state updates)
  const animStateRef = useRef({
    stridePhase: phaseOffset,
    walkBlend: 0,
    smoothedSpeed: 0,
    hasPrevWorld: false,
    prevWorldX: 0,
    prevWorldZ: 0,
    showcaseClock: 0,
  });

  const localRoutineRef = useRef<CitizenRoutineAgentState | null>(null);
  const routineConfigRef = useRef(routineConfig);
  routineConfigRef.current = routineConfig;
  const liveActivity = motionState?.activity ?? activityMode;
  const resolvedRole = useMemo(
    () => normalizeCitizenRole(routineConfig?.role ?? motionState?.role ?? role),
    [routineConfig?.role, motionState?.role, role],
  );
  const archetype = useMemo(() => resolveRaceArchetype(race), [race]);
  const isMantis = useMemo(() => isInsectoidMantisRace(race, archetype), [race, archetype]);
  const showcaseStyle = useMemo<ShowcasePowerStyle | null>(() => {
    if (!showcaseAction) return null;
    if (showcaseAction === true) {
      return resolveShowcasePowerStyle(race, archetype, heroClassKey);
    }
    return showcaseAction;
  }, [showcaseAction, race, archetype, heroClassKey]);

  useEffect(() => {
    animStateRef.current.showcaseClock = 0;
    if (showcaseBurstRef) {
      showcaseBurstRef.current = 0;
    }
    return () => {
      if (showcaseBurstRef) {
        showcaseBurstRef.current = 0;
      }
    };
  }, [race, showcaseStyle, showcaseBurstRef]);

  useEffect(() => {
    const cfg = routineConfigRef.current;
    if (!cfg?.enabled) {
      localRoutineRef.current = null;
      return;
    }
    localRoutineRef.current = createCitizenRoutineState({
      id: cfg.agentId,
      role: cfg.role ?? role,
      anchors: cfg.anchors,
      speed: cfg.speed,
      phase: phaseOffset,
    });
  }, [routineConfig?.enabled, routineConfig?.agentId, routineConfig?.role, role, phaseOffset]);

  const recipe = useMemo(() => {
    const baseRecipe = mapRaceToCharacterRecipe({
        race,
        role,
        ageStage,
        scale,
        primaryColor,
        accentColor,
        rarityColor,
        heroClassKey,
        activityMode: liveActivity,
        isHero,
        isMercenary,
        isEnemy,
        isHellLord,
        underwaterForm,
      });
    if (!visualProfile) return baseRecipe;
    return {
      ...baseRecipe,
      skinColor: visualProfile.skinColor,
      outfitColor: visualProfile.armorColor,
      emissiveColor: visualProfile.accentColor,
    };
  },
    [
      race,
      role,
      ageStage,
      scale,
      primaryColor,
      accentColor,
      rarityColor,
      heroClassKey,
      liveActivity,
      isHero,
      isMercenary,
      isEnemy,
      isHellLord,
      underwaterForm,
      visualProfile?.identityKey,
      visualProfile?.skinColor,
      visualProfile?.armorColor,
      visualProfile?.accentColor,
    ],
  );

  useFrame((state, delta) => {
    const grp = animGroupRef.current;
    if (!grp) return;

    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const t = elapsed + phaseOffset;
    const anim = animStateRef.current;

    if (prefersReducedMotion) {
      grp.position.set(0, 0, 0);
      grp.quaternion.identity();
      if (bodyRootRef.current) {
        bodyRootRef.current.position.set(0, 0, 0);
        bodyRootRef.current.rotation.set(0, 0, 0);
      }
      if (legLRef.current) legLRef.current.rotation.set(0, 0, 0);
      if (legRRef.current) legRRef.current.rotation.set(0, 0, 0);
      if (armLRef.current) armLRef.current.rotation.set(0, 0, 0);
      if (armRRef.current) armRRef.current.rotation.set(0, 0, 0);
      if (headRef.current) headRef.current.rotation.set(isMantis ? 0.24 : 0, 0, 0);
      if (showcaseBurstRef) showcaseBurstRef.current = 0;
      return;
    }

    const shakeOffset = isShaking ? Math.sin(t * 36) * 0.08 * scale : 0;
    const slerpAlpha = 1 - Math.exp(-9.5 * dt);

    // Measure actual planar velocity from routine / motionState / world-space parent movement
    let measuredSpeed = 0;
    let currentActivity: AvatarActivityMode =
      motionState?.activity ??
      activityMode ??
      (motionState?.isResting ? 'idle' : 'walk');

    const cfg = routineConfigRef.current;
    const autonomousRoutine = localRoutineRef.current;

    if (cfg?.enabled && autonomousRoutine) {
      stepCitizenRoutineInPlace(autonomousRoutine, cfg.anchors, {
        dt,
        elapsed,
        timeOfDay: cfg.timeOfDayRef?.current,
        boundsRadius: cfg.boundsRadius,
        boundsMinRadius: cfg.boundsMinRadius,
        boundsCenter: cfg.boundsCenter,
      });

      const pose = computeCitizenAnimationPose(
        autonomousRoutine.state,
        autonomousRoutine.role,
        elapsed,
        autonomousRoutine.phase,
        scale,
        false,
      );

      _modularAvatarDir.set(
        autonomousRoutine.velocity.x,
        0,
        autonomousRoutine.velocity.z,
      );
      measuredSpeed = _modularAvatarDir.length();
      const facingYaw =
        measuredSpeed > 1e-2
          ? Math.atan2(_modularAvatarDir.x, _modularAvatarDir.z)
          : autonomousRoutine.facingYaw;

      grp.position.set(
        autonomousRoutine.position.x + shakeOffset,
        autonomousRoutine.position.y,
        autonomousRoutine.position.z,
      );
      _modularAvatarEuler.set(pose.leanX * 0.5, facingYaw + pose.actionTwist * 0.4, pose.swayZ * 0.5, 'YXZ');
      _modularAvatarTargetQuat.setFromEuler(_modularAvatarEuler);
      grp.quaternion.slerp(_modularAvatarTargetQuat, slerpAlpha);
      currentActivity =
        autonomousRoutine.state === 'working'
          ? 'work'
          : autonomousRoutine.state === 'home'
            ? 'idle'
            : measuredSpeed > 0.08
              ? 'walk'
              : 'idle';
    } else {
      const externalRoutine = routineStateRef?.current;
      const routineState = externalRoutine?.state ?? motionState?.routineState;

      // Resolve explicit velocity if supplied by parent (VillageCitizens / NativeCityWalkers / LivingWorld)
      const hasExplicitVel =
        (typeof motionState?.velocityX === 'number' && typeof motionState?.velocityZ === 'number') ||
        Boolean(externalRoutine?.velocity);

      if (showcaseStyle) {
        // Studio showcase stage is stationary on a pedestal; prevent turntable rotation from registering as walk
        measuredSpeed = 0;
        currentActivity = 'idle';
      } else if (typeof motionState?.velocityX === 'number' && typeof motionState?.velocityZ === 'number') {
        measuredSpeed = Math.hypot(motionState.velocityX, motionState.velocityZ);
      } else if (externalRoutine?.velocity) {
        measuredSpeed = Math.hypot(externalRoutine.velocity.x, externalRoutine.velocity.z);
      } else {
        // Fallback: track actual world-space planar displacement (zero GC) so stationary previews stay idle
        grp.getWorldPosition(_modularWorldPos);
        if (anim.hasPrevWorld && dt > 1e-4) {
          const dx = _modularWorldPos.x - anim.prevWorldX;
          const dz = _modularWorldPos.z - anim.prevWorldZ;
          const rawWorldSpeed = Math.hypot(dx, dz) / dt;
          // Ignore single-frame teleports
          if (rawWorldSpeed < 24) {
            measuredSpeed = rawWorldSpeed / Math.max(0.35, scale);
          }
        }
        anim.prevWorldX = _modularWorldPos.x;
        anim.prevWorldZ = _modularWorldPos.z;
        anim.hasPrevWorld = true;
      }

      if (routineState && motionState?.activity !== 'sleep' && !underwaterForm && !showcaseStyle) {
        const activeRole = externalRoutine?.role ?? motionState?.role ?? resolvedRole;
        const pose = computeCitizenAnimationPose(
          routineState,
          activeRole,
          elapsed,
          phaseOffset,
          scale,
          false,
        );
        grp.position.set(shakeOffset, 0, 0);
        _modularAvatarEuler.set(pose.leanX * 0.45, pose.actionTwist * 0.4, pose.swayZ * 0.4, 'YXZ');
        _modularAvatarTargetQuat.setFromEuler(_modularAvatarEuler);
        grp.quaternion.slerp(_modularAvatarTargetQuat, slerpAlpha);
        if (!hasExplicitVel && (routineState === 'commute_work' || routineState === 'commute_home')) {
          measuredSpeed = Math.max(measuredSpeed, 0.9);
        }
        currentActivity =
          routineState === 'working'
            ? 'work'
            : routineState === 'home'
              ? 'idle'
              : measuredSpeed > 0.08
                ? 'walk'
                : 'idle';
      } else {
        const isSleeping = currentActivity === 'sleep';
        const isSwimming = currentActivity === 'swim' || Boolean(underwaterForm);
        if (isSleeping) {
          grp.position.set(shakeOffset, 0.08 * scale, 0);
          _modularAvatarEuler.set(Math.PI * 0.44, 0, 0, 'YXZ');
          _modularAvatarTargetQuat.setFromEuler(_modularAvatarEuler);
          grp.quaternion.slerp(_modularAvatarTargetQuat, slerpAlpha);
          measuredSpeed = 0;
        } else if (isSwimming) {
          grp.position.set(shakeOffset, Math.sin(t * 2.4) * 0.05 * scale, 0);
          _modularAvatarEuler.set(0.28 + Math.sin(t * 2.4) * 0.05, 0, Math.sin(t * 1.8) * 0.06, 'YXZ');
          _modularAvatarTargetQuat.setFromEuler(_modularAvatarEuler);
          grp.quaternion.slerp(_modularAvatarTargetQuat, slerpAlpha);
        } else {
          grp.position.set(shakeOffset, 0, 0);
          _modularAvatarEuler.set(0, 0, 0, 'YXZ');
          _modularAvatarTargetQuat.setFromEuler(_modularAvatarEuler);
          grp.quaternion.slerp(_modularAvatarTargetQuat, slerpAlpha);
        }
      }
    }

    // Smoothly damp speed & walkBlend (ease-in/out between idle and walk)
    const isRestingFlag =
      motionState?.isResting === true ||
      currentActivity === 'sleep' ||
      currentActivity === 'idle';
    const targetSpeed = isRestingFlag ? 0 : measuredSpeed;
    anim.smoothedSpeed = THREE.MathUtils.damp(anim.smoothedSpeed, targetSpeed, 7.0, dt);

    const isActuallyWalking = anim.smoothedSpeed > 0.075 && currentActivity !== 'sleep';
    const targetWalkBlend = isActuallyWalking
      ? Math.min(1, THREE.MathUtils.smoothstep(anim.smoothedSpeed, 0.06, 0.72))
      : 0;
    anim.walkBlend = THREE.MathUtils.damp(anim.walkBlend, targetWalkBlend, 8.5, dt);

    const walkBlend = anim.walkBlend;
    const idleBlend = 1 - walkBlend;

    // Advance stride phase proportionally to actual velocity (children have a faster playful cadence)
    const isPlayfulChild =
      resolvedRole === 'child_student' && !isHero && !isMercenary && !isEnemy && !isHellLord;
    const strideRate = isPlayfulChild
      ? THREE.MathUtils.clamp(anim.smoothedSpeed * 7.8, 4.8, 13.8)
      : THREE.MathUtils.clamp(anim.smoothedSpeed * 5.6, 3.2, 10.5);
    if (walkBlend > 0.005) {
      anim.stridePhase += dt * strideRate * (0.45 + 0.55 * walkBlend);
    }

    const s = Math.sin(anim.stridePhase);
    const c = Math.cos(anim.stridePhase);
    const swingAmp =
      (isPlayfulChild ? 0.68 : 0.58) * walkBlend +
      Math.min(0.24, anim.smoothedSpeed * 0.14) * walkBlend;
    const strideBob = Math.abs(s) * (isPlayfulChild ? 0.064 : 0.045) * walkBlend;
    const breathWave = Math.sin(t * 2.15);

    // 1) Body Root: subtle vertical stride bob + gentle idle breathing
    if (bodyRootRef.current) {
      bodyRootRef.current.position.set(0, strideBob + breathWave * 0.012 * idleBlend, 0);
      bodyRootRef.current.rotation.set(0, 0, s * (isPlayfulChild ? 0.052 : 0.032) * walkBlend);
    }

    // 2) Torso: counter-twist during walk, gentle chest breathing & work/combat lean
    if (torsoRef.current) {
      const workLean =
        currentActivity === 'work'
          ? 0.14 + Math.sin(t * 5.0) * 0.1
          : currentActivity === 'sword_training'
            ? 0.06 + Math.sin(t * 5.4) * 0.08
            : 0;
      const basePitch = isMantis ? 0.12 : 0;
      torsoRef.current.rotation.set(
        basePitch + 0.07 * walkBlend + workLean,
        -s * 0.085 * walkBlend +
          (currentActivity === 'sword_training' ? Math.sin(t * 5.4) * 0.22 : 0),
        0,
      );
      const breathScale = 1 + breathWave * 0.018 * idleBlend;
      torsoRef.current.scale.set(breathScale, 1, breathScale);
    }

    // 3) Alternating Left & Right Leg Swing + Natural Knee Bend
    if (legLRef.current) {
      legLRef.current.rotation.set(s * swingAmp, 0, 0);
    }
    if (legRRef.current) {
      legRRef.current.rotation.set(-s * swingAmp, 0, 0);
    }
    if (kneeLRef.current) {
      kneeLRef.current.rotation.x = Math.max(0, -c) * (isPlayfulChild ? 0.64 : 0.52) * walkBlend;
    }
    if (kneeRRef.current) {
      kneeRRef.current.rotation.x = Math.max(0, c) * (isPlayfulChild ? 0.64 : 0.52) * walkBlend;
    }

    // 4) Opposite Arm Swing (or Mantis Raptorial Scythe Poise / Carry / Combat / Blacksmith Forge)
    const isCarrying = Boolean((motionState?.carryProp ?? carryProp) && (motionState?.carryProp ?? carryProp) !== 'none');
    if (armLRef.current && armRRef.current) {
      if (isCarrying) {
        armLRef.current.rotation.set(-0.78, 0.12, 0.06);
        armRRef.current.rotation.set(-0.78, -0.12, -0.06);
      } else if (isMantis) {
        const poise = Math.sin(t * 2.6) * 0.08 * idleBlend;
        armLRef.current.rotation.set(-0.12 - s * swingAmp * 0.35 + poise, 0, -0.06 - poise * 0.4);
        armRRef.current.rotation.set(-0.12 + s * swingAmp * 0.35 - poise, 0, 0.06 + poise * 0.4);
      } else if (currentActivity === 'sword_training') {
        armLRef.current.rotation.set(-0.25 + Math.sin(t * 5.4) * 0.25, 0, 0.08);
        armRRef.current.rotation.set(-0.85 + Math.sin(t * 5.4) * 0.65, 0, -0.15);
      } else if (currentActivity === 'work') {
        if (resolvedRole === 'blacksmith' || resolvedRole === 'craftsman') {
          const forgeStrike = Math.abs(Math.sin(t * 6.4)) * 0.72;
          armLRef.current.rotation.set(-0.48, 0.1, 0.08);
          armRRef.current.rotation.set(-0.32 - forgeStrike, 0, -0.08);
        } else {
          const workSwing = Math.sin(t * 5.2) * 0.36;
          armLRef.current.rotation.set(-0.45 + workSwing * 0.6, 0, 0.06);
          armRRef.current.rotation.set(-0.55 - workSwing, 0, -0.06);
        }
      } else {
        const idleArmSway = Math.sin(t * 1.9) * 0.035 * idleBlend;
        const armMul = isPlayfulChild ? 1.02 : 0.82;
        armLRef.current.rotation.set(-s * swingAmp * armMul + idleArmSway, 0, 0.05 * idleBlend);
        armRRef.current.rotation.set(s * swingAmp * armMul - idleArmSway, 0, -0.05 * idleBlend);
      }
    }

    // 5) Gentle Idle Head-Turn & Look-Around (stabilized when walking)
    if (headRef.current) {
      const lookCycle = Math.sin(t * 0.72) * 0.26 + Math.sin(t * 0.31 + 1.1) * 0.12;
      const headNod = Math.sin(t * 1.35 + 0.5) * 0.055;
      const baseHeadPitch = isMantis ? 0.24 : 0;
      headRef.current.rotation.y = lookCycle * idleBlend + s * 0.04 * walkBlend;
      headRef.current.rotation.x = baseHeadPitch + headNod * idleBlend - 0.03 * walkBlend;
    }

    // 6) Secondary Race Motion: Wings, Elytra, Dragon Tail, Mantis Antennae
    if (wingLRef.current && wingRRef.current) {
      if (isMantis) {
        const flutter = Math.sin(t * 4.2) * 0.04 + walkBlend * 0.06;
        wingLRef.current.rotation.set(0.28, -0.28 - flutter, 0.18);
        wingRRef.current.rotation.set(0.28, 0.28 + flutter, -0.18);
      } else {
        const flap = Math.sin(t * (2.2 + walkBlend * 1.6)) * (0.14 + walkBlend * 0.08);
        wingLRef.current.rotation.set(0.08, 0.45 + flap, -0.08);
        wingRRef.current.rotation.set(0.08, -0.45 - flap, 0.08);
      }
    }
    if (tailRef.current) {
      tailRef.current.rotation.set(
        isMantis ? -0.45 : -0.28,
        Math.sin(t * (2.1 + walkBlend * 2.4)) * (isMantis ? 0.06 : 0.18),
        0,
      );
    }
    if (antennaLRef.current && antennaRRef.current) {
      const twitch = Math.sin(t * 5.8) * 0.09 + Math.sin(t * 11.4) * 0.03;
      antennaLRef.current.rotation.x = -0.32 + twitch;
      antennaRRef.current.rotation.x = -0.32 - twitch * 0.85;
    }

    // 7) Optional Studio Showcase Signature Power Animation (~3s smooth ease-in/out cycle)
    if (showcaseStyle) {
      anim.showcaseClock += dt;
      // Start slightly ahead so the first signature power burst begins promptly after mount
      const cycleU = ((anim.showcaseClock + 0.25) % SHOWCASE_CYCLE_SECONDS) / SHOWCASE_CYCLE_SECONDS;
      const windup =
        THREE.MathUtils.smoothstep(cycleU, 0.16, 0.36) *
        (1 - THREE.MathUtils.smoothstep(cycleU, 0.42, 0.56));
      const power =
        THREE.MathUtils.smoothstep(cycleU, 0.3, 0.46) *
        (1 - THREE.MathUtils.smoothstep(cycleU, 0.68, 0.9));
      const strikeProgress = THREE.MathUtils.clamp((cycleU - 0.35) / 0.38, 0, 1);
      const burstLevel = THREE.MathUtils.clamp(Math.max(windup * 0.48, power), 0, 1);

      if (showcaseBurstRef) {
        showcaseBurstRef.current = burstLevel;
      }

      if (showcaseStyle === 'insectoid') {
        // Aggressive Mantis scythe-arm windup & cross-slash lunge + elytra wing flare
        const strikeSnap =
          THREE.MathUtils.smoothstep(cycleU, 0.36, 0.48) *
          (1 - THREE.MathUtils.smoothstep(cycleU, 0.68, 0.88));
        if (bodyRootRef.current) {
          bodyRootRef.current.position.y += 0.065 * strikeSnap - 0.03 * windup;
          bodyRootRef.current.position.z = 0.095 * strikeSnap - 0.04 * windup;
        }
        if (torsoRef.current) {
          torsoRef.current.rotation.x += -0.22 * windup + 0.36 * strikeSnap;
          torsoRef.current.rotation.y += Math.sin(strikeProgress * Math.PI * 2) * 0.16 * strikeSnap;
        }
        if (armLRef.current && armRRef.current) {
          armLRef.current.rotation.set(
            -0.12 - 1.15 * windup + 0.95 * strikeSnap,
            -0.25 * windup + 0.46 * strikeSnap,
            -0.55 * windup + 0.28 * strikeSnap,
          );
          armRRef.current.rotation.set(
            -0.12 - 1.25 * windup + 1.05 * strikeSnap,
            0.25 * windup - 0.46 * strikeSnap,
            0.55 * windup - 0.28 * strikeSnap,
          );
        }
        if (wingLRef.current && wingRRef.current) {
          const flare = Math.max(windup * 0.6, strikeSnap);
          const buzz = Math.sin(t * 36) * 0.07 * flare;
          wingLRef.current.rotation.set(0.28 + 0.24 * flare, -0.28 - 0.98 * flare - buzz, 0.18 + 0.5 * flare);
          wingRRef.current.rotation.set(0.28 + 0.24 * flare, 0.28 + 0.98 * flare + buzz, -0.18 - 0.5 * flare);
        }
        if (tailRef.current) {
          tailRef.current.rotation.x = -0.45 + 0.32 * strikeSnap;
        }
        if (antennaLRef.current && antennaRRef.current) {
          const alertVibe = Math.sin(t * 24) * 0.14 * burstLevel;
          antennaLRef.current.rotation.x = -0.32 - 0.38 * burstLevel + alertVibe;
          antennaRRef.current.rotation.x = -0.32 - 0.38 * burstLevel - alertVibe;
        }

        // Emerald crossed energy slash arcs VFX
        const slashVis = Math.sin(strikeProgress * Math.PI);
        if (vfxSlashGroupARef.current && vfxSlashMatARef.current) {
          vfxSlashGroupARef.current.visible = slashVis > 0.02;
          vfxSlashGroupARef.current.rotation.set(
            0.25,
            -0.55 + strikeProgress * 1.15,
            -0.62 - strikeProgress * 0.45,
          );
          vfxSlashGroupARef.current.scale.setScalar(0.68 + strikeProgress * 0.58);
          vfxSlashMatARef.current.opacity = slashVis * 0.92;
        }
        if (vfxSlashGroupBRef.current && vfxSlashMatBRef.current) {
          const delayed = THREE.MathUtils.clamp((strikeProgress - 0.12) / 0.88, 0, 1);
          const slashVisB = Math.sin(delayed * Math.PI);
          vfxSlashGroupBRef.current.visible = slashVisB > 0.02;
          vfxSlashGroupBRef.current.rotation.set(
            -0.22,
            0.55 - delayed * 1.15,
            0.62 + delayed * 0.45,
          );
          vfxSlashGroupBRef.current.scale.setScalar(0.65 + delayed * 0.56);
          vfxSlashMatBRef.current.opacity = slashVisB * 0.85;
        }
        if (vfxShockRingOuterRef.current && vfxShockMatOuterRef.current) {
          vfxShockRingOuterRef.current.scale.setScalar(0.55 + strikeProgress * 0.9);
          vfxShockMatOuterRef.current.opacity = (1 - strikeProgress) * slashVis * 0.55;
        }
      } else if (showcaseStyle === 'arcane') {
        // Levitation hover + spinning glowing rune ring + pulsing mystic aura
        const hoverLift = 0.24 * power + Math.sin(t * 5.0) * 0.028 * power;
        if (bodyRootRef.current) {
          bodyRootRef.current.position.y += hoverLift;
        }
        if (torsoRef.current) {
          torsoRef.current.rotation.x -= 0.12 * power;
        }
        if (headRef.current) {
          headRef.current.rotation.x -= 0.14 * power;
          headRef.current.rotation.y *= 1 - power * 0.7;
        }
        if (armLRef.current && armRRef.current) {
          armLRef.current.rotation.set(-0.78 * power, 0.15 * power, 0.68 * power + 0.05);
          armRRef.current.rotation.set(-1.18 * power, -0.15 * power, -0.52 * power - 0.05);
        }
        if (legLRef.current && legRRef.current) {
          legLRef.current.rotation.set(0.14 * power, 0, -0.06 * power);
          legRRef.current.rotation.set(-0.1 * power, 0, 0.06 * power);
        }
        if (kneeLRef.current && kneeRRef.current) {
          kneeLRef.current.rotation.x = 0.24 * power;
          kneeRRef.current.rotation.x = 0.34 * power;
        }
        if (wingLRef.current && wingRRef.current) {
          const celestialSpread = 0.58 * power + Math.sin(t * 4.4) * 0.12 * power;
          wingLRef.current.rotation.y = 0.45 + celestialSpread;
          wingRRef.current.rotation.y = -0.45 - celestialSpread;
        }

        // Spinning rune rings & pulsing aura halo VFX
        if (vfxRuneRingOuterRef.current && vfxRuneMatRef.current) {
          vfxRuneRingOuterRef.current.position.y = 0.16 + hoverLift * 0.75;
          vfxRuneRingOuterRef.current.rotation.z += dt * (1.1 + 3.6 * power);
          vfxRuneRingOuterRef.current.scale.setScalar(0.88 + 0.24 * power);
          vfxRuneMatRef.current.opacity = 0.22 + 0.68 * power;
        }
        if (vfxRuneRingInnerRef.current) {
          vfxRuneRingInnerRef.current.position.y = 0.22 + hoverLift * 1.15;
          vfxRuneRingInnerRef.current.rotation.z -= dt * (1.6 + 4.4 * power);
          vfxRuneRingInnerRef.current.scale.setScalar(0.82 + 0.3 * power);
        }
        if (vfxAuraHaloRef.current && vfxAuraHaloMatRef.current) {
          const haloPulse = 0.75 + strikeProgress * 0.65;
          vfxAuraHaloRef.current.position.y = 0.96 + hoverLift;
          vfxAuraHaloRef.current.scale.setScalar(haloPulse);
          vfxAuraHaloRef.current.rotation.y = t * 1.6;
          vfxAuraHaloMatRef.current.opacity = Math.sin(strikeProgress * Math.PI) * 0.72 * power;
        }
      } else if (showcaseStyle === 'martial') {
        // Power stance + ground shockwave ring + weapon/fist charge glow
        if (bodyRootRef.current) {
          bodyRootRef.current.position.y += 0.04 * windup - 0.065 * power;
        }
        if (torsoRef.current) {
          torsoRef.current.rotation.x += -0.1 * windup + 0.16 * power;
          torsoRef.current.rotation.y += -0.34 * windup + 0.36 * power;
        }
        if (legLRef.current && legRRef.current) {
          legLRef.current.rotation.set(-0.24 * power, 0, -0.15 * power);
          legRRef.current.rotation.set(0.24 * power, 0, 0.15 * power);
        }
        if (kneeLRef.current && kneeRRef.current) {
          kneeLRef.current.rotation.x = 0.3 * power;
          kneeRRef.current.rotation.x = 0.24 * power;
        }
        if (armLRef.current && armRRef.current) {
          armLRef.current.rotation.set(-0.68 * power, 0.22 * power, 0.32 * power);
          armRRef.current.rotation.set(
            -1.45 * windup - 0.82 * power,
            -0.25 * power,
            -0.28 * windup - 0.18 * power,
          );
        }
        if (wingLRef.current && wingRRef.current) {
          wingLRef.current.rotation.y = 0.45 + 0.62 * power;
          wingRRef.current.rotation.y = -0.45 - 0.62 * power;
        }
        if (tailRef.current) {
          tailRef.current.rotation.y += Math.sin(t * 7.5) * 0.26 * power;
        }

        // Ground shockwave ring + weapon/fist charge glow VFX
        const waveFade = Math.sin(strikeProgress * Math.PI);
        if (vfxShockRingOuterRef.current && vfxShockMatOuterRef.current) {
          vfxShockRingOuterRef.current.scale.setScalar(0.42 + strikeProgress * 1.25);
          vfxShockMatOuterRef.current.opacity = (1 - strikeProgress * 0.85) * waveFade * 0.9;
        }
        if (vfxShockRingInnerRef.current && vfxShockMatInnerRef.current) {
          vfxShockRingInnerRef.current.scale.setScalar(0.35 + strikeProgress * 0.95);
          vfxShockMatInnerRef.current.opacity = (1 - strikeProgress * 0.7) * waveFade * 0.78;
        }
        if (vfxChargeGroupRef.current && vfxChargeMatRef.current) {
          const chargePower = Math.max(windup * 0.85, power);
          vfxChargeGroupRef.current.visible = chargePower > 0.03;
          vfxChargeGroupRef.current.position.set(
            0.34,
            1.02 + 0.26 * windup + 0.06 * power,
            0.22 + 0.18 * power,
          );
          vfxChargeGroupRef.current.rotation.y += dt * 4.8;
          vfxChargeGroupRef.current.rotation.z += dt * 3.1;
          vfxChargeGroupRef.current.scale.setScalar(0.55 + chargePower * 0.85 + Math.sin(t * 18) * 0.08 * chargePower);
          vfxChargeMatRef.current.opacity = chargePower * 0.88;
        }
      } else {
        // TECH / CYBERNETIC / DEFAULT: Holographic scanner ring sweep + thruster/energy pulse
        if (bodyRootRef.current) {
          bodyRootRef.current.position.y += 0.085 * power + Math.sin(t * 6.5) * 0.015 * power;
        }
        if (headRef.current) {
          headRef.current.rotation.y *= 1 - power * 0.9;
          headRef.current.rotation.x = -0.05 * power;
        }
        if (armLRef.current && armRRef.current) {
          armLRef.current.rotation.set(-0.78 * power, 0.36 * power, 0.12 * power);
          armRRef.current.rotation.set(-1.28 * power, -0.12 * power, -0.1 * power);
        }

        // Holographic vertical scanner sweep ring + rear thruster pulse VFX
        const scanVis = Math.sin(strikeProgress * Math.PI);
        if (vfxScanGroupRef.current && vfxScanMatRef.current) {
          // Sweeps up from 0.08 -> 1.58 and slightly settles
          const scanWave = Math.sin(strikeProgress * Math.PI);
          vfxScanGroupRef.current.visible = scanVis > 0.02;
          vfxScanGroupRef.current.position.y = 0.08 + scanWave * 1.48;
          vfxScanGroupRef.current.rotation.y += dt * 2.8;
          vfxScanGroupRef.current.scale.setScalar(0.86 + 0.16 * power);
          vfxScanMatRef.current.opacity = scanVis * 0.88;
        }
        if (vfxThrusterRingRef.current && vfxThrusterMatRef.current) {
          vfxThrusterRingRef.current.visible = power > 0.02;
          vfxThrusterRingRef.current.rotation.z += dt * 5.2;
          vfxThrusterRingRef.current.scale.setScalar(0.52 + power * 0.45 + Math.sin(t * 16) * 0.05 * power);
          vfxThrusterMatRef.current.opacity = power * 0.78;
        }
        if (vfxShockRingOuterRef.current && vfxShockMatOuterRef.current) {
          vfxShockRingOuterRef.current.scale.setScalar(0.58 + strikeProgress * 0.82);
          vfxShockMatOuterRef.current.opacity = (1 - strikeProgress) * scanVis * 0.65;
        }
      }

      // Shared lightweight orbiting/rising energy sparks synced to burstLevel
      if (vfxSparksGroupRef.current) {
        const sparkGroup = vfxSparksGroupRef.current;
        sparkGroup.visible = burstLevel > 0.04;
        sparkGroup.rotation.y += dt * (1.2 + burstLevel * 2.8);
        const children = sparkGroup.children;
        for (let i = 0; i < children.length; i += 1) {
          const child = children[i] as THREE.Mesh;
          const angle = SHOWCASE_SPARK_ANGLES[i] ?? 0;
          const radial = 0.42 + burstLevel * (0.22 + (i % 3) * 0.08);
          const rise = ((anim.showcaseClock * 0.75 + i * 0.19) % 1) * 1.45;
          child.position.set(
            Math.cos(angle) * radial,
            0.12 + rise,
            Math.sin(angle) * radial,
          );
          const sScale = (0.35 + burstLevel * 0.65) * Math.sin((rise / 1.45) * Math.PI);
          child.scale.setScalar(Math.max(0.01, sScale));
          const mat = child.material as THREE.MeshBasicMaterial | undefined;
          if (mat) {
            mat.opacity = burstLevel * 0.85 * Math.sin((rise / 1.45) * Math.PI);
          }
        }
      }
    }
  });

  return (
    <group ref={animGroupRef}>
      <ArticulatedModularRaceMesh
        recipe={recipe}
        archetype={archetype}
        isMantis={isMantis}
        isHero={isHero}
        isMercenary={isMercenary}
        isEnemy={isEnemy}
        isHellLord={isHellLord}
        resolvedRole={resolvedRole}
        graphicsQuality={graphicsQuality}
        heroClassKey={heroClassKey}
        primaryColor={primaryColor}
        accentColor={accentColor}
        rarityColor={rarityColor}
        scale={scale}
        carryProp={motionState?.carryProp ?? carryProp}
        limbs={limbs}
      />
      {showcaseStyle && (
        <ShowcasePowerVfx
          style={showcaseStyle}
          primaryColor={primaryColor || recipe.outfitColor}
          accentColor={accentColor || recipe.emissiveColor}
          scale={scale}
          vfxRefs={vfxRefs}
        />
      )}
    </group>
  );
};

const HeroProfileEquipment3D: React.FC<{ profile: HeroVisualProfile; scale: number }> = ({
  profile,
  scale,
}) => (
  <group scale={scale} userData={{ heroVisualProfile: profile.identityKey, concept: profile.concept }}>
    <mesh position={[0, 0.96, -0.2]} scale={
      profile.cloakStyle === 'starfall_cape'
        ? [1.32, 1.28, 1]
        : profile.cloakStyle === 'royal_mantle'
          ? [1.2, 1.18, 1]
          : profile.cloakStyle === 'split_cape'
            ? [0.9, 1.08, 1]
            : profile.cloakStyle === 'arcane_cloak'
              ? [1.1, 1.12, 1]
              : [1, 1, 1]
    }>
      <planeGeometry args={[0.78, 1.24]} />
      <meshStandardMaterial color={profile.cloakColor} roughness={0.82} side={THREE.DoubleSide} />
    </mesh>
    <mesh position={[0, 0.78, 0.22]}>
      {profile.armorStyle === 'arcane_robes' ? (
        <coneGeometry args={[0.34, 0.58, 6]} />
      ) : profile.armorStyle === 'celestial_armor' ? (
        <octahedronGeometry args={[0.36, 0]} />
      ) : (
        <boxGeometry args={[0.5, profile.armorStyle === 'relic_armor' ? 0.62 : 0.52, 0.13]} />
      )}
      <meshStandardMaterial color={profile.armorColor} metalness={0.62} roughness={0.34} />
    </mesh>
    <mesh position={[0, 0.54, 0.3]}>
      <boxGeometry args={[0.34, 0.045, 0.035]} />
      <meshStandardMaterial color={profile.armorTrimColor} metalness={0.52} roughness={0.3} />
    </mesh>
    <group position={[0, 1.56, 0]}>
      {profile.headgear === 'hood' && (
        <mesh scale={[1, 0.82, 0.9]}>
          <sphereGeometry args={[0.25, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color={profile.headgearColor} roughness={0.65} />
        </mesh>
      )}
      {(profile.headgear === 'circlet' || profile.headgear === 'arcane_circlet') && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.2, 0.025, 6, 18]} />
          <meshStandardMaterial color={profile.headgearColor} metalness={0.55} roughness={0.3} />
        </mesh>
      )}
      {profile.headgear === 'visor' && (
        <mesh position={[0, -0.04, 0.14]}>
          <boxGeometry args={[0.38, 0.08, 0.2]} />
          <meshStandardMaterial color={profile.headgearColor} metalness={0.55} roughness={0.3} />
        </mesh>
      )}
      {(profile.headgear === 'horned_helm' || profile.headgear === 'crested_helm' || profile.headgear === 'knight_helm' || profile.headgear === 'rune_helm' || profile.headgear === 'legendary_crest' || profile.headgear === 'mythic_crown') && (
        <>
          <mesh scale={[1.06, 0.62, 0.9]}>
            <sphereGeometry args={[0.24, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
            <meshStandardMaterial color={profile.headgearColor} metalness={0.5} roughness={0.34} />
          </mesh>
          {profile.headgear === 'horned_helm' || profile.headgear === 'rune_helm' ? (
            [-1, 1].map((side) => (
              <mesh key={side} position={[side * 0.22, 0.08, -0.01]} rotation={[0, 0, side * -0.45]}>
                <coneGeometry args={[0.055, 0.28, 6]} />
                <meshStandardMaterial color={profile.accentColor} metalness={0.38} roughness={0.3} />
              </mesh>
            ))
          ) : profile.headgear === 'knight_helm' ? null : (
            <mesh position={[0, 0.18, 0]}>
              <coneGeometry args={[0.06, 0.22, 6]} />
              <meshStandardMaterial color={profile.accentColor} metalness={0.38} roughness={0.3} />
            </mesh>
          )}
          {(profile.headgear === 'legendary_crest' || profile.headgear === 'mythic_crown') && (
            [-1, 1].map((side) => (
              <mesh key={`crest-${side}`} position={[side * 0.18, 0.22, 0]} rotation={[0, 0, side * -0.24]}>
                <coneGeometry args={[0.05, profile.headgear === 'mythic_crown' ? 0.34 : 0.24, 5]} />
                <meshStandardMaterial color={profile.auraColor} metalness={0.58} roughness={0.26} emissive={profile.rarity === 'mythic' ? profile.auraColor : '#000000'} emissiveIntensity={0.35} />
              </mesh>
            ))
          )}
        </>
      )}
    </group>
    {profile.auraStyle !== 'none' && (
      <mesh position={[0, profile.auraStyle === 'celestial_halo' ? 1.9 : 1.52, -0.08]} rotation={[profile.auraStyle === 'arcane_orbit' ? 0.78 : Math.PI / 2, 0, 0]}>
        <torusGeometry args={[profile.auraStyle === 'celestial_halo' ? 0.54 : 0.48, profile.rarity === 'mythic' ? 0.022 : 0.014, 6, 40]} />
        <meshBasicMaterial color={profile.auraColor} transparent opacity={profile.rarity === 'mythic' ? 0.72 : 0.52} depthWrite={false} />
      </mesh>
    )}
    {profile.rarity === 'common' && (
      <mesh position={[-0.42, 0.64, 0.2]} rotation={[0, 0, -0.12]}>
        <capsuleGeometry args={[0.13, 0.24, 3, 6]} />
        <meshStandardMaterial color={profile.shieldColor} metalness={0.38} roughness={0.42} />
      </mesh>
    )}
    <group position={[0.34, 0.72, 0.12]} rotation={[0, 0, -0.18]}>
      {profile.weapon === 'staff' && (
        <>
          <mesh>
            <cylinderGeometry args={[0.022, 0.03, 0.9, 7]} />
            <meshStandardMaterial color={profile.weaponColor} metalness={0.4} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.48, 0]}>
            <sphereGeometry args={[0.075, 8, 6]} />
            <meshStandardMaterial color={profile.accentColor} emissive={profile.accentColor} emissiveIntensity={0.5} />
          </mesh>
        </>
      )}
      {profile.weapon === 'blade' && (
        <mesh rotation={[0, 0, -0.12]}>
          <boxGeometry args={[0.045, 0.82, 0.035]} />
          <meshStandardMaterial color={profile.weaponColor} metalness={0.7} roughness={0.25} />
        </mesh>
      )}
      {profile.weapon === 'bow' && (
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.25, 0.025, 6, 16, Math.PI]} />
          <meshStandardMaterial color={profile.weaponColor} roughness={0.4} />
        </mesh>
      )}
      {profile.weapon === 'plasma' && (
        <mesh>
          <boxGeometry args={[0.12, 0.52, 0.12]} />
          <meshStandardMaterial color={profile.weaponColor} emissive={profile.weaponColor} emissiveIntensity={0.32} />
        </mesh>
      )}
      {profile.weapon === 'hammer' && (
        <>
          <mesh>
            <cylinderGeometry args={[0.025, 0.025, 0.72, 6]} />
            <meshStandardMaterial color={profile.cloakColor} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <boxGeometry args={[0.3, 0.2, 0.18]} />
            <meshStandardMaterial color={profile.weaponColor} metalness={0.6} roughness={0.32} />
          </mesh>
        </>
      )}
      {profile.weapon === 'scythe' && (
        <>
          <mesh>
            <cylinderGeometry args={[0.022, 0.03, 0.9, 7]} />
            <meshStandardMaterial color={profile.cloakColor} />
          </mesh>
          <mesh position={[0.13, 0.42, 0]} rotation={[0, 0, 0.8]}>
            <torusGeometry args={[0.16, 0.035, 6, 14, Math.PI * 0.7]} />
            <meshStandardMaterial color={profile.weaponColor} metalness={0.7} roughness={0.25} />
          </mesh>
        </>
      )}
    </group>
  </group>
);

export const RaceAvatar3D: React.FC<RaceAvatar3DProps> = (props) => {
  const visualProps = props.visualProfile
    ? {
        ...props,
        race: 'انسان',
        primaryColor: props.visualProfile.armorColor,
        accentColor: props.visualProfile.accentColor,
        rarityColor: props.visualProfile.accentColor,
      }
    : props;
  const tailConfig: AquaticTailConfig = resolveAquaticTailConfig(
    visualProps.race,
    visualProps.underwaterForm,
  );
  const effectiveUnderwaterForm: UnderwaterAvatarForm | undefined =
    visualProps.underwaterForm ?? (tailConfig.useMermaidTail ? 'mermaid' : undefined);
  const shouldUseModular = visualProps.useModularAssembler ?? USE_MODULAR_CHARACTER_ASSEMBLER;
  let avatar: React.ReactNode;
  if (effectiveUnderwaterForm) {
    avatar = (
      <ProceduralRaceAvatarFallback
        {...visualProps}
        underwaterForm={effectiveUnderwaterForm}
      />
    );
  } else if (shouldUseModular) {
    avatar = <ModularRaceAvatar {...visualProps} />;
  } else {
    avatar = <GLBRaceAvatar {...visualProps} />;
  }

  if (!visualProps.visualProfile || !visualProps.isHero) return avatar;
  return (
    <group userData={{ heroVisualProfile: visualProps.visualProfile.identityKey }}>
      {avatar}
      <HeroProfileEquipment3D profile={visualProps.visualProfile} scale={visualProps.scale ?? 1} />
    </group>
  );
};

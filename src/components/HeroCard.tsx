import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { getSeedSkin } from '../config/seedSkins';
import {
  formatCountdownClock,
  formatUpgradeDurationLabelFa,
  getHeroCompanionDisplay,
  getHeroEffectiveCombatStats,
  getHeroLevel,
  getHeroMaxLevel,
  getHeroRemainingUpgradeMs,
  getHeroRoleContribution,
  getHeroUpgradeDurationMs,
  getInstantUpgradeDiamondCost,
  HERO_LEVEL_UP_ENERGY_COST,
  HERO_LEVEL_UP_WISDOM_COST,
  isHeroUpgrading,
} from '../data/heroes';
import {
  getHeroIdentityProfile,
  type HeroProgressionPath,
} from '../utils/heroIdentity';
import { getXpRequiredForLevel } from '../utils/rpgProgression';
import { createHeroVisualProfile } from '../utils/heroVisualProfile';
import type { HeroDaoAlignmentBonus } from '../data/daoLaws';
import type { Hero, HeroRarity, TamedBeastItem, TamedCompanionRecord } from '../types/game';
import {
  HERO_CLASS_RENDERERS,
  HeroAvatar,
  inferHeroGender,
  resolveHeroClassKey,
} from './HeroAvatar';

export type HeroModalTab = 'story' | 'training';

interface HeroCardProps {
  hero: Hero;
  companions?: TamedBeastItem[];
  tamedCompanions?: TamedCompanionRecord[];
  onSelect?: (hero: Hero, tab?: HeroModalTab) => void;
  onLevelUp?: (hero: Hero) => void;
  onInstantFinishUpgrade?: (hero: Hero) => void;
  canAffordLevelUp?: boolean;
  diamonds?: number;
  daoAlignmentBonus?: HeroDaoAlignmentBonus | null;
}

interface RaceVisualTheme {
  id: string;
  background: string;
  comicBorderGradient: string;
  baseGlow: string;
  hoverGlow: string;
  accent: string;
  secondaryAccent: string;
}

interface RarityStyle {
  label: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  glowColor: string;
}

interface TiltState {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
  foilAngle: number;
  isActive: boolean;
}

const DEFAULT_TILT: TiltState = {
  rotateX: 0,
  rotateY: 0,
  glareX: 50,
  glareY: 50,
  foilAngle: 125,
  isActive: false,
};

const MAX_TILT_DEG = 12;

const LEGENDARY_PARTICLES = [
  { left: '14%', bottom: '14%', size: 5, driftX: '-10px', dur: '3.2s', delay: '0s' },
  { left: '28%', bottom: '22%', size: 4, driftX: '12px', dur: '3.9s', delay: '0.6s' },
  { left: '44%', bottom: '10%', size: 6, driftX: '-6px', dur: '3.4s', delay: '1.1s' },
  { left: '62%', bottom: '18%', size: 4, driftX: '14px', dur: '4.1s', delay: '0.3s' },
  { left: '78%', bottom: '12%', size: 5, driftX: '-12px', dur: '3.5s', delay: '1.5s' },
  { left: '86%', bottom: '28%', size: 4, driftX: '-8px', dur: '3.8s', delay: '0.9s' },
  { left: '20%', bottom: '40%', size: 3, driftX: '9px', dur: '3.3s', delay: '1.9s' },
  { left: '72%', bottom: '42%', size: 5, driftX: '7px', dur: '4.0s', delay: '2.2s' },
] as const;

const COMIC_NOISE_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='1 0 0 0 0  0 0.7 0 0 0  0 0.3 0 0 0  0 0 0 0.14 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const COMIC_HALFTONE_PATTERN =
  'radial-gradient(rgba(251, 191, 36, 0.16) 1.15px, transparent 1.25px)';
const COMIC_CROSSHATCH_PATTERN =
  'repeating-linear-gradient(135deg, rgba(249, 115, 22, 0.08) 0px, rgba(249, 115, 22, 0.08) 1.5px, transparent 1.5px, transparent 8px), repeating-linear-gradient(45deg, rgba(0, 0, 0, 0.45) 0px, rgba(0, 0, 0, 0.45) 2px, transparent 2px, transparent 9px)';

const RACE_THEMES: Record<string, RaceVisualTheme> = {
  shadow: {
    id: 'shadow',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 30%, rgba(234, 88, 12, 0.25) 0%, rgba(38, 14, 54, 0.85) 48%, #060409 100%)',
      'linear-gradient(165deg, #1f0e08 0%, #160724 46%, #241109 78%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fbbf24 0%, #ea580c 28%, #050308 52%, #b45309 76%, #f97316 100%)',
    baseGlow: 'rgba(234, 88, 12, 0.45)',
    hoverGlow: 'rgba(251, 191, 36, 0.82)',
    accent: '#fbbf24',
    secondaryAccent: '#fb923c',
  },
  celestial: {
    id: 'celestial',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.28) 0%, rgba(41, 19, 11, 0.86) 50%, #060409 100%)',
      'linear-gradient(165deg, #2b150a 0%, #1b092b 48%, #291309 78%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fef08a 0%, #f59e0b 30%, #241008 56%, #ea580c 82%, #fbbf24 100%)',
    baseGlow: 'rgba(245, 158, 11, 0.48)',
    hoverGlow: 'rgba(253, 224, 71, 0.86)',
    accent: '#fef08a',
    secondaryAccent: '#f97316',
  },
  cyber: {
    id: 'cyber',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 32%, rgba(249, 115, 22, 0.24) 0%, rgba(24, 9, 40, 0.86) 52%, #060409 100%)',
      'linear-gradient(165deg, #211009 0%, #150826 50%, #24120a 80%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fbbf24 0%, #f97316 32%, #1e0b30 62%, #d97706 85%, #38bdf8 100%)',
    baseGlow: 'rgba(249, 115, 22, 0.42)',
    hoverGlow: 'rgba(251, 191, 36, 0.8)',
    accent: '#fbbf24',
    secondaryAccent: '#38bdf8',
  },
  aquatic: {
    id: 'aquatic',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 32%, rgba(217, 119, 6, 0.25) 0%, rgba(25, 10, 42, 0.86) 52%, #060409 100%)',
      'linear-gradient(165deg, #241209 0%, #170829 50%, #1f0f08 80%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fbbf24 0%, #ea580c 34%, #1e0933 65%, #fbbf24 100%)',
    baseGlow: 'rgba(217, 119, 6, 0.45)',
    hoverGlow: 'rgba(251, 191, 36, 0.82)',
    accent: '#fde047',
    secondaryAccent: '#fb923c',
  },
  forge: {
    id: 'forge',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 32%, rgba(234, 88, 12, 0.34) 0%, rgba(39, 17, 10, 0.88) 52%, #060409 100%)',
      'linear-gradient(165deg, #2e150b 0%, #1a0826 48%, #261108 80%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fbbf24 0%, #f97316 32%, #291209 62%, #ea580c 85%, #fde047 100%)',
    baseGlow: 'rgba(249, 115, 22, 0.5)',
    hoverGlow: 'rgba(251, 191, 36, 0.88)',
    accent: '#fbbf24',
    secondaryAccent: '#fb923c',
  },
  astral: {
    id: 'astral',
    background: [
      COMIC_NOISE_SVG_DATA_URI,
      COMIC_HALFTONE_PATTERN,
      COMIC_CROSSHATCH_PATTERN,
      'radial-gradient(circle at 50% 30%, rgba(245, 158, 11, 0.28) 0%, rgba(29, 10, 48, 0.86) 52%, #060409 100%)',
      'linear-gradient(165deg, #261209 0%, #19082b 48%, #210f08 80%, #050308 100%)',
    ].join(', '),
    comicBorderGradient:
      'linear-gradient(130deg, #fbbf24 0%, #ea580c 35%, #050308 55%, #d97706 80%, #fbbf24 100%)',
    baseGlow: 'rgba(234, 88, 12, 0.48)',
    hoverGlow: 'rgba(251, 191, 36, 0.85)',
    accent: '#fde047',
    secondaryAccent: '#fb923c',
  },
};

const RARITY_STYLES: Record<HeroRarity, RarityStyle> = {
  common: {
    label: 'معمولی',
    textColor: '#e2e8f0',
    bgColor: '#1e1b2e',
    borderColor: '#64748b',
    glowColor: 'rgba(148, 163, 184, 0.3)',
  },
  rare: {
    label: 'کمیاب',
    textColor: '#bae6fd',
    bgColor: '#172554',
    borderColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.45)',
  },
  epic: {
    label: 'حماسی',
    textColor: '#f3e8ff',
    bgColor: '#3b0764',
    borderColor: '#c084fc',
    glowColor: 'rgba(192, 132, 252, 0.58)',
  },
  legendary: {
    label: 'افسانه‌ای',
    textColor: '#fef08a',
    bgColor: '#451a03',
    borderColor: '#fbbf24',
    glowColor: 'rgba(251, 191, 36, 0.8)',
  },
  mythic: {
    label: 'اسطوره‌ای',
    textColor: '#fed7aa',
    bgColor: '#4c0519',
    borderColor: '#f97316',
    glowColor: 'rgba(249, 115, 22, 0.78)',
  },
};

const PATH_BADGE_STYLES: Record<HeroProgressionPath, string> = {
  vanguard: 'bg-sky-950/85 border-sky-400/55 text-sky-200',
  striker: 'bg-rose-950/85 border-rose-400/55 text-rose-200',
  arcanist: 'bg-fuchsia-950/85 border-fuchsia-400/55 text-fuchsia-200',
  tactician: 'bg-emerald-950/85 border-emerald-400/55 text-emerald-200',
};

function getRaceTheme(race: string): RaceVisualTheme {
  if (
    race.includes('سایه') ||
    race.includes('ومپایر') ||
    race.includes('شبح شب') ||
    race.includes('ژرفا') ||
    race.includes('طلسم') ||
    race.includes('هیبرید') ||
    race.includes('آنوبیس')
  ) {
    return RACE_THEMES.shadow;
  }

  if (
    race.includes('ستاره') ||
    race.includes('فرشته') ||
    race.includes('نوران') ||
    race.includes('متبرک') ||
    race.includes('خورشیدی') ||
    race.includes('اشراف')
  ) {
    return RACE_THEMES.celestial;
  }

  if (
    race.includes('اندروید') ||
    race.includes('سایبورگ') ||
    race.includes('رپلیکانت') ||
    race.includes('سینتتیک') ||
    race.includes('هکر') ||
    race.includes('ترابشری') ||
    race.includes('تقویت')
  ) {
    return RACE_THEMES.cyber;
  }

  if (
    race.includes('آتلانتی') ||
    race.includes('دریامرد') ||
    race.includes('سیرن') ||
    race.includes('عارف') ||
    race.includes('متعالی') ||
    race.includes('باد') ||
    race.includes('گالم')
  ) {
    return RACE_THEMES.aquatic;
  }

  if (
    race.includes('نورس') ||
    race.includes('یخی') ||
    race.includes('والکیری') ||
    race.includes('دورف') ||
    race.includes('کوره') ||
    race.includes('ساعت') ||
    race.includes('اتوماتون') ||
    race.includes('اژدها') ||
    race.includes('برهوت') ||
    race.includes('جهش') ||
    race.includes('زرهی') ||
    race.includes('شن') ||
    race.includes('پهلوان') ||
    race.includes('نیمه‌خدا') ||
    race.includes('سنتور')
  ) {
    return RACE_THEMES.forge;
  }

  return RACE_THEMES.astral;
}

const RarityCrestIcon: React.FC<{ rarity: HeroRarity; color: string }> = ({
  rarity,
  color,
}) => {
  if (rarity === 'legendary' || rarity === 'mythic') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M2.5 12L3.8 5.2L6.6 8.1L8 3.2L9.4 8.1L12.2 5.2L13.5 12H2.5Z"
          fill={color}
          stroke="#05030a"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (rarity === 'epic') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M8 1.8L9.8 6.1L14.2 6.5L10.9 9.5L11.9 14L8 11.6L4.1 14L5.1 9.5L1.8 6.5L6.2 6.1L8 1.8Z"
          fill={color}
          stroke="#05030a"
          strokeWidth="0.9"
        />
      </svg>
    );
  }

  if (rarity === 'rare') {
    return (
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
        <path
          d="M8 2L13 8L8 14L3 8L8 2Z"
          stroke={color}
          strokeWidth="1.6"
          fill={color}
          fillOpacity="0.35"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="4" stroke={color} strokeWidth="1.8" />
    </svg>
  );
};

export const HeroCard: React.FC<HeroCardProps> = ({
  hero,
  companions = [],
  tamedCompanions = [],
  onSelect,
  onLevelUp,
  onInstantFinishUpgrade,
  canAffordLevelUp = false,
  diamonds = 0,
  daoAlignmentBonus = null,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<TiltState>(DEFAULT_TILT);
  const [isFlashing, setIsFlashing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const theme = getRaceTheme(hero.race);
  const seedSkin = getSeedSkin(hero.seedId);
  const visualProfile = useMemo(
    () => createHeroVisualProfile(hero),
    [hero.id, hero.race, hero.heroClass, hero.role, hero.rarity],
  );
  const rarityStyle = RARITY_STYLES[hero.rarity];
  const heroGender = inferHeroGender(hero.name, hero.id);
  const resolvedClassKey = resolveHeroClassKey(hero.heroClass);
  const archetypeLabel = HERO_CLASS_RENDERERS[resolvedClassKey]?.labelFa ?? 'جادوگر';
  const roleContribution = getHeroRoleContribution(hero);
  const heroLevel = getHeroLevel(hero);
  const heroMaxLevel = getHeroMaxLevel(hero);
  const identityProfile = getHeroIdentityProfile({ ...hero, level: heroLevel });
  const effectiveCombatStats = getHeroEffectiveCombatStats(hero, tamedCompanions);
  const companionDisplay = getHeroCompanionDisplay(hero, tamedCompanions);
  const pathPowerBonus = Math.max(0, effectiveCombatStats.effectivePower - effectiveCombatStats.basePower);
  const isMaxLevel = heroLevel >= heroMaxLevel;
  const xpRequired = getXpRequiredForLevel(heroLevel);
  const currentXp = isMaxLevel ? xpRequired : Math.min(xpRequired, Math.max(0, hero.xp ?? 0));
  const xpPercent = isMaxLevel
    ? 100
    : Math.min(100, Math.round((currentXp / Math.max(1, xpRequired)) * 100));

  const remainingUpgradeMs = getHeroRemainingUpgradeMs(hero, nowMs);
  const isUpgrading = isHeroUpgrading(hero, nowMs);
  const nextUpgradeDurationMs = getHeroUpgradeDurationMs(heroLevel);
  const totalCurrentTimerMs =
    typeof hero.upgradeStartedAt === 'number' &&
    typeof hero.upgradeEndsAt === 'number' &&
    hero.upgradeEndsAt > hero.upgradeStartedAt
      ? hero.upgradeEndsAt - hero.upgradeStartedAt
      : nextUpgradeDurationMs;
  const upgradeProgressPercent = isUpgrading
    ? Math.min(
        99,
        Math.max(
          2,
          Math.round(
            ((totalCurrentTimerMs - remainingUpgradeMs) / Math.max(1, totalCurrentTimerMs)) * 100,
          ),
        ),
      )
    : 0;
  const instantDiamondCost = getInstantUpgradeDiamondCost(hero, nowMs);
  const canAffordDiamonds = diamonds >= instantDiamondCost;

  useEffect(() => {
    if (typeof hero.upgradeEndsAt !== 'number' || hero.upgradeEndsAt <= Date.now()) {
      return undefined;
    }
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [hero.upgradeEndsAt]);

  const prevLevelRef = useRef(heroLevel);
  useEffect(() => {
    if (heroLevel > prevLevelRef.current) {
      setIsFlashing(true);
      const timer = window.setTimeout(() => setIsFlashing(false), 750);
      prevLevelRef.current = heroLevel;
      return () => window.clearTimeout(timer);
    }
    prevLevelRef.current = heroLevel;
    return undefined;
  }, [heroLevel]);

  const handleManualLevelUp = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!onLevelUp || isMaxLevel || isUpgrading || !canAffordLevelUp) return;
    onLevelUp(hero);
  };

  const handleInstantFinishClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!onInstantFinishUpgrade || !isUpgrading || !canAffordDiamonds) return;
    setIsFlashing(true);
    window.setTimeout(() => setIsFlashing(false), 750);
    onInstantFinishUpgrade(hero);
  };

  const isLegendary = hero.rarity === 'legendary';
  const isMythic = hero.rarity === 'mythic';
  const hasHighRarityGlow = isLegendary || isMythic;

  const updateTiltFromPoint = useCallback((clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));

    const rotateX = Number((-ny * MAX_TILT_DEG).toFixed(2));
    const rotateY = Number((nx * MAX_TILT_DEG).toFixed(2));
    const glareX = Math.round(((nx + 1) / 2) * 100);
    const glareY = Math.round(((ny + 1) / 2) * 100);
    const foilAngle = Math.round(125 + nx * 55 + ny * 35);

    setTilt({
      rotateX,
      rotateY,
      glareX,
      glareY,
      foilAngle,
      isActive: true,
    });
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    updateTiltFromPoint(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    setTilt(DEFAULT_TILT);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length > 0) {
      updateTiltFromPoint(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchEnd = () => {
    setTilt(DEFAULT_TILT);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onSelect) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(hero);
    }
  };

  return (
    <div
      ref={cardRef}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={onSelect ? `مشاهده سرگذشت و قدرت‌های ${hero.name}` : undefined}
      onClick={onSelect ? () => onSelect(hero) : undefined}
      onKeyDown={onSelect ? handleKeyDown : undefined}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`group relative rounded-2xl touch-pan-y select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        onSelect ? 'cursor-pointer' : ''
      }`}
      style={{
        perspective: '900px',
      }}
    >
      <div
        className="animate-hero-neon relative p-[3.5px] border-[3.5px] border-[#040207] will-change-transform"
        style={{
          clipPath:
            'polygon(1.4% 0.4%, 97.8% 0%, 100% 2.6%, 99.2% 97.6%, 97.2% 100%, 2.2% 99.4%, 0% 96.8%, 0.6% 2.4%)',
          backgroundImage: isLegendary
            ? 'linear-gradient(125deg, #fde047, #f97316, #291209, #fbbf24, #ea580c)'
            : theme.comicBorderGradient,
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale3d(${
            tilt.isActive ? '1.025, 1.025, 1.025' : '1, 1, 1'
          })`,
          transformStyle: 'preserve-3d',
          transition: tilt.isActive
            ? 'transform 70ms ease-out, box-shadow 200ms ease'
            : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 240ms ease',
          boxShadow: isLegendary
            ? '0 0 0 2px #040207, 6px 7px 0px #040207, -3px 4px 0px #2b1208, 9px 10px 0px #f97316, 0 18px 40px -6px rgba(249, 115, 22, 0.78)'
            : tilt.isActive
              ? `0 0 0 2px #040207, 7px 8px 0px #040207, -3px 4px 0px #261008, 10px 11px 0px #ea580c, 0 18px 36px -6px ${theme.hoverGlow}`
              : `0 0 0 2px #040207, 5px 6px 0px #040207, -2px 3px 0px #241008, 7px 8px 0px #b45309, 0 14px 28px -8px ${theme.baseGlow}`,
        }}
      >
        <article
          className="relative overflow-hidden border-[2.5px] border-[#040207] p-3 sm:p-3.5 flex flex-col justify-between gap-2.5"
          style={{
            clipPath:
              'polygon(1.2% 0.3%, 98.2% 0%, 100% 2.2%, 99.4% 98%, 97.6% 100%, 1.8% 99.5%, 0% 97.2%, 0.4% 2%)',
            backgroundImage: theme.background,
            backgroundSize: '120px 120px, 8px 8px, 12px 12px, 100% 100%, 100% 100%',
            boxShadow:
              'inset 0 0 38px rgba(0, 0, 0, 0.92), inset 0 -22px 32px rgba(4, 2, 7, 0.96), inset 0 2px 0 rgba(251, 191, 36, 0.22)',
          }}
        >
          {/* خطوط هاشور جوهری گوشه‌های کارت به سبک کمیک دست‌ساز */}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-10 opacity-55"
          >
            <path
              d="M 0 8 L 8 0 M 0 13 L 13 0 M 92 0 L 100 8 M 87 0 L 100 13 M 0 92 L 8 100 M 92 100 L 100 92"
              stroke="#fbbf24"
              strokeWidth="0.7"
            />
          </svg>
          {hasHighRarityGlow && (
            <div
              aria-hidden="true"
              className="animate-hero-legendary-pulse pointer-events-none absolute inset-0"
              style={{
                background: isLegendary
                  ? 'radial-gradient(circle at 50% 28%, rgba(251, 191, 36, 0.32), transparent 68%)'
                  : 'radial-gradient(circle at 50% 28%, rgba(249, 115, 22, 0.30), transparent 68%)',
              }}
            />
          )}

          {isLegendary && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden z-20"
            >
              {LEGENDARY_PARTICLES.map((particle, idx) => (
                <span
                  key={idx}
                  className="animate-hero-particle absolute rounded-[1px] bg-amber-300"
                  style={
                    {
                      left: particle.left,
                      bottom: particle.bottom,
                      width: `${particle.size}px`,
                      height: `${particle.size}px`,
                      boxShadow: '0 0 8px rgba(251, 191, 36, 0.95)',
                      animationDelay: particle.delay,
                      '--dur': particle.dur,
                      '--drift-x': particle.driftX,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 mix-blend-screen transition-opacity duration-200"
            style={{
              opacity: tilt.isActive ? 0.72 : isLegendary ? 0.36 : 0.22,
              backgroundImage: [
                `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255, 255, 255, 0.32) 0%, rgba(251, 191, 36, 0.08) 28%, transparent 62%)`,
                `linear-gradient(${tilt.foilAngle}deg, rgba(168, 85, 247, 0.24) 0%, rgba(251, 191, 36, 0.22) 24%, rgba(249, 115, 22, 0.22) 50%, rgba(192, 132, 252, 0.24) 78%, rgba(244, 63, 94, 0.20) 100%)`,
              ].join(', '),
              backgroundPosition: `${tilt.glareX}% ${tilt.glareY}%`,
            }}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05030a]/94 via-[#0b0416]/32 to-[#05030a]/58"
          />

          {/* افکت فلاش ارتقای سطح (Level Up Flash) */}
          {isFlashing && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center rounded-[11px] animate-pulse"
              style={{
                background:
                  'radial-gradient(circle at 50% 45%, rgba(254, 240, 138, 0.92) 0%, rgba(251, 191, 36, 0.68) 42%, rgba(16, 185, 129, 0.45) 75%, transparent 100%)',
                boxShadow: 'inset 0 0 45px rgba(255, 255, 255, 0.95)',
              }}
            >
              <span className="px-3 py-1 rounded-full bg-[#05030a]/90 border-2 border-amber-300 text-xs sm:text-sm font-black text-amber-300 shadow-[0_0_24px_rgba(251,191,36,1)]">
                ⚡ LEVEL UP! +15% POWER ⚡
              </span>
            </div>
          )}

          <div className="relative z-20 flex flex-col items-center pt-0.5">
            <div className="w-full flex items-center justify-between gap-1.5 mb-1.5">
              <div className="flex items-center gap-1 min-w-0">
                <span
                  dir="ltr"
                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-400 text-[#05030a] border border-[#05030a] text-[10px] sm:text-[11px] font-black tabular-nums shrink-0 shadow-[2px_2px_0px_#05030a]"
                >
                  Lv.{heroLevel}
                </span>
                <span className="text-[10px] font-bold tracking-wide text-amber-300 truncate drop-shadow-[1px_1px_0_#05030a]">
                  {archetypeLabel}
                </span>
              </div>

              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border-2 text-[10px] sm:text-[11px] font-extrabold whitespace-nowrap shrink-0 shadow-[2px_2px_0px_#05030a]"
                style={{
                  color: rarityStyle.textColor,
                  backgroundColor: rarityStyle.bgColor,
                  borderColor: rarityStyle.borderColor,
                }}
              >
                <RarityCrestIcon rarity={hero.rarity} color={rarityStyle.textColor} />
                <span>{rarityStyle.label}</span>
              </span>
            </div>

            <div
              className={`relative flex items-center justify-center rounded-full p-1 bg-[#05030a]/85 border-2 transition-transform duration-300 group-hover:scale-105 ${
                isUpgrading ? 'border-cyan-400/90' : 'border-amber-400/75'
              }`}
              style={{
                boxShadow: isUpgrading
                  ? '0 0 24px -2px rgba(6, 182, 212, 0.85), inset 0 0 14px rgba(249, 115, 22, 0.35)'
                  : '0 0 22px -2px rgba(147, 51, 234, 0.72), inset 0 0 12px rgba(251, 191, 36, 0.25)',
              }}
            >
              <HeroAvatar
                gender={heroGender}
                heroClass={hero.heroClass}
                raceColor={visualProfile.armorColor}
                accentColor={visualProfile.accentColor}
                visualProfile={visualProfile}
                className={`w-24 h-24 sm:w-28 sm:h-28 drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)] ${
                  isUpgrading ? 'opacity-65 saturate-75' : ''
                }`}
                title={`${hero.name} - ${hero.heroClass}`}
              />
              {isUpgrading && (
                <div className="absolute inset-0 rounded-full bg-[#040207]/65 flex flex-col items-center justify-center p-1 text-center border border-cyan-300/60">
                  <span className="text-base leading-none" aria-hidden="true">
                    🔒
                  </span>
                  <span className="mt-0.5 text-[9px] sm:text-[10px] font-black text-amber-300 drop-shadow-[1px_1px_0_#040207]">
                    در حال ارتقا
                  </span>
                  <span
                    dir="ltr"
                    className="mt-0.5 px-1.5 py-0.5 rounded bg-[#040207]/90 border border-cyan-400/70 text-[10px] font-mono font-black text-cyan-300 tabular-nums"
                  >
                    {formatCountdownClock(remainingUpgradeMs)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-2 text-center w-full min-w-0 space-y-0.5">
              <h3 className="text-sm sm:text-base font-extrabold text-amber-100 truncate drop-shadow-[1px_2px_0_#05030a]">
                {hero.name}
              </h3>
              <p className="text-[11px] sm:text-xs font-medium text-purple-200/90 truncate">
                {hero.title}
              </p>
            </div>
          </div>

          <div className="relative z-20 space-y-1.5 pt-2 border-t-2 border-amber-400/35 text-[11px] sm:text-xs">
            {/* سطح و نوار پیشرفت XP */}
            <div className="rounded-lg bg-[#090314]/90 border border-amber-400/35 p-2 space-y-1">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold">
                <span className="text-amber-300 tabular-nums">
                  سطح Lv.{heroLevel} / {heroMaxLevel}
                </span>
                <span dir="ltr" className="text-purple-200 tabular-nums">
                  {isMaxLevel ? 'MAX XP' : `XP ${currentXp} / ${xpRequired}`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label={`تجربه ${hero.name}`}
                aria-valuenow={currentXp}
                aria-valuemin={0}
                aria-valuemax={xpRequired}
                className="h-2 w-full rounded-full bg-[#05030a] border border-purple-500/45 overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
              <div className="pt-1 border-t border-purple-500/25 space-y-1">
                <div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-bold">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${PATH_BADGE_STYLES[identityProfile.path]}`}
                    title={`${identityProfile.pathLabelFa} (${identityProfile.pathLabelEn})`}
                  >
                    <span aria-hidden="true">{identityProfile.pathBadgeIcon}</span>
                    <span>{identityProfile.pathLabelFa}</span>
                  </span>
                  <span
                    className="text-amber-200 truncate"
                    title={`${identityProfile.rank.titleFa} (${identityProfile.rank.titleEn})`}
                  >
                    رتبه: {identityProfile.rank.titleFa}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1.5 text-[9px] sm:text-[10px]">
                  <span
                    className={`truncate min-w-0 ${
                      identityProfile.bonuses.unlockedPerks.length > 0
                        ? 'text-emerald-300 font-semibold'
                        : 'text-purple-200/70'
                    }`}
                    title={
                      identityProfile.bonuses.unlockedPerks.length > 0
                        ? identityProfile.bonuses.unlockedPerks.join(' · ')
                        : identityProfile.activePerkSummaryFa
                    }
                  >
                    {identityProfile.activePerkSummaryFa}
                  </span>
                  <span className="shrink-0 text-amber-300/90 font-bold tabular-nums">
                    {identityProfile.nextMilestoneLevel !== null
                      ? `بعدی: Lv.${identityProfile.nextMilestoneLevel}`
                      : 'تکمیل مسیر'}
                  </span>
                </div>
              </div>
            </div>

            {isUpgrading && (
              <div className="rounded-lg bg-[#160804]/95 border-2 border-orange-500/80 p-2 space-y-1.5 shadow-[2px_2px_0px_#040207]">
                <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold">
                  <span className="text-orange-300 truncate">
                    🔒 قفل ارتقا به Lv.{heroLevel + 1}
                  </span>
                  <span
                    dir="ltr"
                    className="font-mono font-black text-cyan-300 tabular-nums shrink-0"
                  >
                    ⏳ {formatCountdownClock(remainingUpgradeMs)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#040207] border border-orange-400/50 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-cyan-400 transition-all duration-500"
                    style={{ width: `${upgradeProgressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-purple-200/75 shrink-0">نژاد</span>
              <span className="font-semibold text-amber-50 truncate">{hero.race}</span>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-purple-200/75 shrink-0">کلاس</span>
              <span className="font-semibold text-purple-100 truncate">{hero.heroClass}</span>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <span className="text-purple-200/75 shrink-0">سن</span>
              <span className="font-semibold text-purple-100 tabular-nums">{hero.age ?? 20} سال</span>
            </div>

            {hero.ability && (
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-purple-200/75 shrink-0">توانایی</span>
                <span className="font-semibold text-amber-200 truncate" title={hero.ability}>
                  {hero.ability}
                </span>
              </div>
            )}

            <div className="rounded-lg bg-[#140826]/95 border border-emerald-400/45 px-2 py-1.5 text-[10px] sm:text-[11px] font-bold text-emerald-300 shadow-[2px_2px_0px_#05030a]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-emerald-200/80 shrink-0">شغل:</span>
                <span className="truncate text-emerald-300" title={roleContribution.summaryText}>
                  {roleContribution.summaryText}
                </span>
              </div>
            </div>

            {companions.length > 0 && (
              <div className="rounded-lg bg-[#0d1c17]/95 border border-amber-400/45 px-2 py-1 text-[10px] font-bold text-amber-200 flex flex-wrap items-center gap-1">
                <span className="shrink-0 text-emerald-300">🐾 همراه:</span>
                {companions.map((beast) => (
                  <span
                    key={beast.id}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-black/50 border border-amber-400/35 text-amber-100"
                  >
                    <span>{beast.emoji}</span>
                    <span className="truncate max-w-[95px]">{beast.name}</span>
                    <span className="text-emerald-300 tabular-nums">
                      (+{beast.powerBonus.toLocaleString('fa-IR')})
                    </span>
                  </span>
                ))}
              </div>
            )}

            {companionDisplay && (
              <div
                className="rounded-lg bg-[#0d1c17]/95 border border-cyan-400/45 px-2 py-1 text-[10px] font-bold text-cyan-100 flex items-center gap-1.5"
                title={companionDisplay.bonuses.summaryFa}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: companionDisplay.profile.accentColorHex }}
                />
                <span className="truncate">{companionDisplay.bonuses.summaryFa}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-purple-500/30">
              <span className="text-purple-200/80 shrink-0">قدرت رزمی</span>
              <span className="font-black text-xs sm:text-sm tabular-nums text-amber-300 drop-shadow-[1px_1px_0_#05030a]">
                {hero.power}
                {pathPowerBonus > 0 && (
                  <span
                    className="mr-1 text-[10px] font-extrabold text-amber-200"
                    title={`پاداش مسیر ${identityProfile.pathLabelFa} (${identityProfile.rank.titleFa})`}
                  >
                    (+{pathPowerBonus.toLocaleString('fa-IR')})
                  </span>
                )}
                {daoAlignmentBonus?.hasRaceMultiplier2x && (
                  <span
                    className="mr-1 px-1 py-0.2 rounded bg-emerald-400/20 border border-emerald-300/45 text-[9px] font-black text-emerald-200"
                    title={`تخصص نژادی ${hero.race}: ۲× قدرت در نبرد`}
                  >
                    ۲×
                  </span>
                )}
                {daoAlignmentBonus && daoAlignmentBonus.addedPower > 0 && (
                  <span
                    className="mr-1 text-[10px] font-extrabold text-cyan-300"
                    title={`قوی‌ترین قانون دائوی فعال: ${daoAlignmentBonus.law.name} (${daoAlignmentBonus.affinityLabelFa})`}
                  >
                    (+{daoAlignmentBonus.addedPower.toLocaleString('fa-IR')} ☯️)
                  </span>
                )}
              </span>
            </div>

            {daoAlignmentBonus && (
              <div
                className="rounded-lg bg-[#0d142c]/95 border border-cyan-400/40 px-2 py-1 text-[9px] sm:text-[10px] font-bold text-cyan-200 flex items-center justify-between gap-1.5 shadow-[2px_2px_0px_#05030a]"
                title={daoAlignmentBonus.affinityLabelFa}
              >
                <span className="truncate min-w-0">
                  ☯️ {daoAlignmentBonus.law.name}
                </span>
                {(daoAlignmentBonus.empoweringLawsCount ?? 1) > 1 && (
                  <span className="shrink-0 text-[9px] font-black text-amber-300 tabular-nums">
                    +{((daoAlignmentBonus.empoweringLawsCount ?? 1) - 1).toLocaleString('fa-IR')}
                  </span>
                )}
              </div>
            )}

            {isUpgrading ? (
              <div className="pt-1">
                <button
                  type="button"
                  disabled={!canAffordDiamonds || !onInstantFinishUpgrade}
                  onClick={handleInstantFinishClick}
                  className={`w-full py-1.5 px-2 rounded-lg border-2 text-[10px] sm:text-[11px] font-extrabold transition-all shadow-[2px_2px_0px_#040207] flex flex-col items-center justify-center gap-0.5 ${
                    canAffordDiamonds && onInstantFinishUpgrade
                      ? 'bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300 hover:from-cyan-300 hover:to-amber-200 text-[#040207] border-[#040207] cursor-pointer active:translate-y-0.5'
                      : 'bg-[#170b2c] border-cyan-500/35 text-cyan-200/60 cursor-not-allowed'
                  }`}
                >
                  <span>⚡ تکمیل فوری تایمر ارتقا (+۱۵٪ قدرت)</span>
                  <span className="text-[9px] sm:text-[10px] font-black tabular-nums">
                    هزینه فوری: 💎 {instantDiamondCost} الماس (موجودی: {diamonds})
                  </span>
                </button>
              </div>
            ) : (
              onLevelUp && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isMaxLevel || !canAffordLevelUp}
                    onClick={handleManualLevelUp}
                    className={`w-full py-1.5 px-2 rounded-lg border-2 text-[10px] sm:text-[11px] font-extrabold transition-all shadow-[2px_2px_0px_#05030a] flex flex-col items-center justify-center gap-0.5 ${
                      isMaxLevel
                        ? 'bg-purple-950/50 border-purple-500/30 text-purple-300/60 cursor-not-allowed'
                        : canAffordLevelUp
                          ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-[#05030a] border-[#05030a] cursor-pointer active:translate-y-0.5'
                          : 'bg-[#170b2c] border-rose-400/35 text-rose-200/75 cursor-not-allowed'
                    }`}
                  >
                    <span>
                      {isMaxLevel
                        ? `حداکثر سطح (Lv.${heroMaxLevel})`
                        : `ارتقا به Lv.${heroLevel + 1} · ⏱ ${formatUpgradeDurationLabelFa(nextUpgradeDurationMs)}`}
                    </span>
                    {!isMaxLevel && (
                      <span className="text-[9px] sm:text-[10px] font-bold opacity-90 tabular-nums">
                        هزینه: {HERO_LEVEL_UP_ENERGY_COST} {seedSkin.variables.energy.name} +{' '}
                        {HERO_LEVEL_UP_WISDOM_COST} {seedSkin.variables.wisdom.name}
                      </span>
                    )}
                  </button>
                </div>
              )
            )}

            {onSelect && (
              <div className="pt-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(hero, 'story');
                  }}
                  aria-label={`مشاهده داستان و سرگذشت ${hero.name}`}
                  className="min-h-[44px] min-w-[44px] py-2 px-2 text-center rounded-lg bg-[#1a0b33] hover:bg-amber-400 text-amber-300 hover:text-[#05030a] border border-amber-400/60 text-xs font-extrabold transition-colors shadow-[2px_2px_0px_#05030a] flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>داستان</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(hero, 'training');
                  }}
                  aria-label={`آموزش و ارتقای ${hero.name}`}
                  className="min-h-[44px] min-w-[44px] py-2 px-2 text-center rounded-lg bg-[#0d1f33] hover:bg-cyan-400 text-cyan-200 hover:text-[#05030a] border border-cyan-400/60 text-xs font-extrabold transition-colors shadow-[2px_2px_0px_#05030a] flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 motion-reduce:transition-none motion-reduce:transform-none"
                >
                  <span aria-hidden="true">🎓</span>
                  <span>آموزش</span>
                </button>
              </div>
            )}
          </div>
        </article>
      </div>
    </div>
  );
};

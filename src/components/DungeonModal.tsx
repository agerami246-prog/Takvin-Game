import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Flame,
  Gem,
  Layers,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Unlock,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { SEED_SKINS } from '../config/seedSkins';
import { getHeroLevel } from '../data/heroes';
import { getPlanetDungeons, type DungeonSpec } from '../data/planetLore';
import { getDungeonFloorHeroXp } from '../utils/rpgProgression';
import { evaluateDungeonEncounterBalance } from '../utils/economyCombatBalanceEngine';
import {
  buildTenRoomDungeonProgress,
  computeBalancedEnemyStats,
} from '../utils/heroHunterDungeonBalanceEngine';
import type {
  DungeonDeploymentConfig,
  DungeonDeploymentMode,
  Hero,
  SeedId,
} from '../types/game';
import { HeroAvatar, inferHeroGender } from './HeroAvatar';
import { createHeroVisualProfile } from '../utils/heroVisualProfile';

import {
  getDungeonChestRarityOdds,
  rollDungeonTreasureChest,
  type DungeonChestItemReward,
  type DungeonChestOutcome,
  type DungeonChestRarity,
  type DungeonFloorClearOutcome,
} from '../utils/dungeonTreasureEngine';

export {
  getDungeonChestRarityOdds,
  rollDungeonTreasureChest,
  type DungeonChestItemReward,
  type DungeonChestOutcome,
  type DungeonChestRarity,
  type DungeonFloorClearOutcome,
};

export interface DungeonModalProps {
  dungeon: DungeonSpec;
  playerLevel: number;
  heroes: Hero[];
  /** سطح دانش فعلی سیاره برای پیشنهاد هوشمند */
  knowledgeLevel?: number;
  /** مقدار فعلی منبع دانش سیاره */
  wisdom?: number;
  /** قدرت فعلی ارتش و سیاره بازیکن */
  planetPower?: number;
  /** موجودی سکه طلا برای استخدام مزدوران */
  gold?: number;
  /** تعداد کل سربازان در دسترس لشکر سیاره */
  availableSoldiers?: number;
  /** تعداد طبقات نگهبان پاکسازی‌شده در این دانجن (۰ تا dungeon.floors - 1) */
  clearedFloorsCount?: number;
  /** درصد نوار خطر فعلی این دانجن روی نقشه (۰ تا ۱۰۰) */
  threatPercent?: number;
  /** تعداد هیولاهای فعال خارج‌شده از این دانجن روی نقشه */
  activeRaidMonstersCount?: number;
  /** شناسه بذر سیاره فعلی برای تحلیل و مقایسه تمام دانجن‌های سیاره */
  seedId?: SeedId;
  isCleared?: boolean;
  /** حالت نمایش: پیش‌نمایش قبل از ورود یا باز کردن صندوقچه گنج بعد از پیروزی */
  mode?: 'preview' | 'victory_chest';
  /** پاکسازی یک طبقه نگهبان قبل از رسیدن به تالار باس */
  onClearDungeonFloor?: (
    dungeon: DungeonSpec,
    floorNumber: number,
    deployment: DungeonDeploymentConfig,
  ) => DungeonFloorClearOutcome;
  /** ورود به نبرد سه‌بعدی تالار باس نهایی پس از باز شدن درِ تالار باس */
  onEnterDungeon?: (dungeon: DungeonSpec, deployment?: DungeonDeploymentConfig) => void;
  /** ثبت پاداش صندوقچه گنج (طلا، الماس، دانش و آیتم‌های تصادفی) در موجودی بازیکن */
  onClaimChestReward?: (outcome: DungeonChestOutcome) => void;
  onClose: () => void;
}



const CHEST_RARITY_THEME: Record<
  DungeonChestRarity,
  {
    label: string;
    shortLabel: string;
    cardClass: string;
    accentTextClass: string;
    chestShellClass: string;
    chestTrimClass: string;
    glowHex: string;
  }
> = {
  common: {
    label: 'صندوقچه معمولی (خاکستری)',
    shortLabel: 'معمولی',
    cardClass: 'border-slate-400/55 bg-slate-900/85',
    accentTextClass: 'text-slate-200',
    chestShellClass: 'from-slate-500 via-slate-600 to-slate-800 border-slate-300/70',
    chestTrimClass: 'bg-slate-300',
    glowHex: 'rgba(148,163,184,0.35)',
  },
  rare: {
    label: 'صندوقچه کمیاب (آبی)',
    shortLabel: 'کمیاب',
    cardClass: 'border-sky-400/70 bg-sky-950/75',
    accentTextClass: 'text-sky-300',
    chestShellClass: 'from-sky-500 via-blue-600 to-indigo-900 border-sky-300/80',
    chestTrimClass: 'bg-cyan-300',
    glowHex: 'rgba(56,189,248,0.45)',
  },
  legendary: {
    label: 'صندوقچه افسانه‌ای (طلایی)',
    shortLabel: 'افسانه‌ای',
    cardClass: 'border-amber-400/85 bg-amber-950/65',
    accentTextClass: 'text-amber-300',
    chestShellClass: 'from-amber-400 via-yellow-500 to-orange-700 border-amber-200/90',
    chestTrimClass: 'bg-amber-200',
    glowHex: 'rgba(251,191,36,0.58)',
  },
};



export function getMercenaryHireCost(dungeon: DungeonSpec, isBossFight: boolean): number {
  const base = 75 + dungeon.recommendedLevel * 40;
  return isBossFight ? Math.round(base * 1.4) : base;
}

export function getFloorGuardianPower(dungeon: DungeonSpec, floorNumber: number): number {
  const wave = dungeon.floorWaves[Math.max(0, Math.min(dungeon.floorWaves.length - 1, floorNumber - 1))];
  const isBoss = floorNumber >= dungeon.floors;
  if (isBoss) return Math.round(dungeon.baseEnemyPower * 1.0);
  const mult = wave ? wave.hpMultiplier : 0.58 + floorNumber * 0.12;
  return Math.max(22, Math.round(dungeon.baseEnemyPower * mult * 0.82));
}

function playDungeonTone(notes: number[], type: OscillatorType = 'triangle'): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);
      gain.gain.setValueAtTime(0.001, now + idx * 0.085);
      gain.gain.linearRampToValueAtTime(0.085, now + idx * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.35);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Web Audio unavailable or blocked
  }
}

function playChestRevealChime(rarity: DungeonChestRarity): void {
  const notes =
    rarity === 'legendary'
      ? [523.25, 659.25, 783.99, 1046.5]
      : rarity === 'rare'
        ? [440, 554.37, 659.25]
        : [392, 493.88];
  playDungeonTone(notes, rarity === 'legendary' ? 'triangle' : 'sine');
}

type DungeonSafetyRating = 'safe' | 'balanced' | 'risky' | 'dangerous';

interface DungeonEvaluation {
  dungeon: DungeonSpec;
  rating: DungeonSafetyRating;
  readinessRatio: number;
}

interface FloorRaidFeedback {
  status: 'raiding' | 'victory' | 'defeat';
  floorNumber: number;
  floorName: string;
  progress: number;
  message: string;
  xpAwarded?: number;
  goldGain?: number;
  wisdomGain?: number;
  unlockedBossGate?: boolean;
}

export const DungeonModal: React.FC<DungeonModalProps> = ({
  dungeon,
  playerLevel,
  heroes,
  knowledgeLevel,
  wisdom = 0,
  planetPower = 0,
  gold = 0,
  availableSoldiers = 0,
  clearedFloorsCount = 0,
  threatPercent = 0,
  activeRaidMonstersCount = 0,
  seedId = 'science',
  isCleared = false,
  mode = 'preview',
  onClearDungeonFloor,
  onEnterDungeon,
  onClaimChestReward,
  onClose,
}) => {
  const [chestStage, setChestStage] = useState<'sealed' | 'opening' | 'opened'>('sealed');
  const [chestOutcome, setChestOutcome] = useState<DungeonChestOutcome | null>(null);
  const [deploymentMode, setDeploymentMode] = useState<DungeonDeploymentMode>('hero_army');
  const [selectedSoloHeroId, setSelectedSoloHeroId] = useState<string>('');
  const [lockedBossNotice, setLockedBossNotice] = useState<string | null>(null);
  const [raidFeedback, setRaidFeedback] = useState<FloorRaidFeedback | null>(null);

  const chestTimerRef = useRef<number | null>(null);
  const raidIntervalRef = useRef<number | null>(null);
  const raidCompleteTimerRef = useRef<number | null>(null);
  const hasClaimedRef = useRef(false);

  const guardianFloorsTotal = Math.max(1, dungeon.floors - 1);
  const safeClearedGuardianFloors = Math.max(
    0,
    Math.min(guardianFloorsTotal, Math.floor(clearedFloorsCount)),
  );
  const isBossUnlocked = safeClearedGuardianFloors >= guardianFloorsTotal;
  const activeTargetFloor = isBossUnlocked ? dungeon.floors : safeClearedGuardianFloors + 1;

  useEffect(() => {
    return () => {
      if (chestTimerRef.current !== null) window.clearTimeout(chestTimerRef.current);
      if (raidIntervalRef.current !== null) window.clearInterval(raidIntervalRef.current);
      if (raidCompleteTimerRef.current !== null) window.clearTimeout(raidCompleteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const sortedHeroes = useMemo(
    () => heroes.slice().sort((a, b) => b.power - a.power),
    [heroes],
  );

  const squadHeroes = useMemo(() => sortedHeroes.slice(0, 5), [sortedHeroes]);

  useEffect(() => {
    if (sortedHeroes.length === 0) {
      setSelectedSoloHeroId('');
      return;
    }
    if (!sortedHeroes.some((h) => h.id === selectedSoloHeroId)) {
      setSelectedSoloHeroId(sortedHeroes[0].id);
    }
  }, [sortedHeroes, selectedSoloHeroId]);

  const selectedSoloHero = useMemo(
    () => sortedHeroes.find((h) => h.id === selectedSoloHeroId) ?? sortedHeroes[0] ?? null,
    [sortedHeroes, selectedSoloHeroId],
  );

  const isFiery = dungeon.portalTheme === 'fiery';
  const recommendedMet = playerLevel >= dungeon.recommendedLevel;
  const resolvedKnowledgeLevel = Math.max(
    1,
    knowledgeLevel ?? 1 + Math.floor(Math.max(0, wisdom) / 25),
  );

  const squadTotalPower = useMemo(
    () => squadHeroes.reduce((sum, h) => sum + h.power, 0),
    [squadHeroes],
  );

  const effectivePlanetPower = useMemo(
    () => Math.max(planetPower, squadTotalPower),
    [planetPower, squadTotalPower],
  );

  const effectiveSoldiers = Math.max(
    availableSoldiers,
    Math.max(6, Math.round(effectivePlanetPower / 8)),
  );

  const mercenaryCost = useMemo(
    () => getMercenaryHireCost(dungeon, isBossUnlocked),
    [dungeon, isBossUnlocked],
  );
  const mercenaryCount = 22 + dungeon.recommendedLevel * 8;
  const mercenaryPowerBonus = Math.round(dungeon.baseEnemyPower * 0.65) + 32;
  const canAffordMercenaries = gold >= mercenaryCost;

  const armyBonusPower = useMemo(
    () => Math.round(effectiveSoldiers * 2.4 + effectivePlanetPower * 0.38),
    [effectiveSoldiers, effectivePlanetPower],
  );

  // محاسبه مشخصات تاکتیکی نیروی انتخاب‌شده برای طبقه فعلی یا تالار باس
  const activeDeployment = useMemo<DungeonDeploymentConfig>(() => {
    if (deploymentMode === 'solo_hero') {
      const heroId = selectedSoloHero?.id ?? squadHeroes[0]?.id;
      return {
        mode: 'solo_hero',
        heroIds: heroId ? [heroId] : [],
        armySoldiersSent: 0,
        mercenaryCount: 0,
        mercenaryGoldCost: 0,
        xpMultiplier: 3.0,
        bonusPower: Math.round((selectedSoloHero?.power ?? 0) * 0.15),
        targetFloor: activeTargetFloor,
      };
    }

    if (deploymentMode === 'mercenaries') {
      return {
        mode: 'mercenaries',
        heroIds: squadHeroes.map((h) => h.id),
        armySoldiersSent: Math.round(effectiveSoldiers * 0.4),
        mercenaryCount,
        mercenaryGoldCost: mercenaryCost,
        xpMultiplier: 1.25,
        bonusPower: mercenaryPowerBonus + Math.round(armyBonusPower * 0.4),
        targetFloor: activeTargetFloor,
      };
    }

    return {
      mode: 'hero_army',
      heroIds: squadHeroes.map((h) => h.id),
      armySoldiersSent: effectiveSoldiers,
      mercenaryCount: 0,
      mercenaryGoldCost: 0,
      xpMultiplier: 1.0,
      bonusPower: armyBonusPower,
      targetFloor: activeTargetFloor,
    };
  }, [
    activeTargetFloor,
    armyBonusPower,
    deploymentMode,
    effectiveSoldiers,
    mercenaryCost,
    mercenaryCount,
    mercenaryPowerBonus,
    selectedSoloHero,
    squadHeroes,
  ]);

  const effectiveDeploymentPower = useMemo(() => {
    if (deploymentMode === 'solo_hero') {
      return Math.round((selectedSoloHero?.power ?? 0) * 1.15);
    }
    return squadTotalPower + activeDeployment.bonusPower;
  }, [activeDeployment.bonusPower, deploymentMode, selectedSoloHero, squadTotalPower]);

  const currentTargetFloorPower = useMemo(
    () => getFloorGuardianPower(dungeon, activeTargetFloor),
    [dungeon, activeTargetFloor],
  );

  const estimatedWinPercent = useMemo(() => {
    if (activeDeployment.heroIds.length === 0) return 0;
    const ratio = effectiveDeploymentPower / Math.max(1, currentTargetFloorPower);
    if (ratio >= 1.25) return 99;
    if (ratio >= 0.95) return Math.round(86 + ((ratio - 0.95) / 0.3) * 13);
    if (ratio >= 0.65) return Math.round(48 + ((ratio - 0.65) / 0.3) * 38);
    return Math.max(18, Math.round(ratio * 72));
  }, [activeDeployment.heroIds.length, currentTargetFloorPower, effectiveDeploymentPower]);

  const expectedFloorXp = useMemo(
    () => getDungeonFloorHeroXp(activeTargetFloor, activeDeployment.xpMultiplier),
    [activeDeployment.xpMultiplier, activeTargetFloor],
  );

  const roomBalancePreview = useMemo(
    () =>
      evaluateDungeonEncounterBalance({
        roomDepth: activeTargetFloor,
        playerPower: effectiveDeploymentPower,
        isBossRoom: isBossUnlocked,
      }),
    [activeTargetFloor, effectiveDeploymentPower, isBossUnlocked],
  );

  const balancedEncounterStats = useMemo(() => {
    const squadHpEstimate = Math.max(
      240,
      squadHeroes.reduce((sum, h) => sum + 240 + h.power * 2, 0),
    );
    return computeBalancedEnemyStats({
      playerPower: Math.max(40, effectiveDeploymentPower),
      playerHp: squadHpEstimate,
      stageLevel: Math.max(1, dungeon.recommendedLevel + activeTargetFloor - 1),
      difficultyTier: isBossUnlocked ? 'boss' : 'normal',
    });
  }, [activeTargetFloor, dungeon.recommendedLevel, effectiveDeploymentPower, isBossUnlocked, squadHeroes]);

  const tenRoomProgress = useMemo(() => {
    const mappedRoom = isBossUnlocked
      ? 10
      : Math.max(1, Math.min(9, Math.round((activeTargetFloor / Math.max(1, dungeon.floors)) * 10)));
    return buildTenRoomDungeonProgress(mappedRoom, dungeon.recommendedLevel);
  }, [activeTargetFloor, dungeon.floors, dungeon.recommendedLevel, isBossUnlocked]);

  // تحلیل هوشمند تمام دانجن‌های سیاره
  const smartAdvisor = useMemo(() => {
    const allDungeons = getPlanetDungeons(seedId);
    const knowledgePowerFactor =
      resolvedKnowledgeLevel * 14 + Math.min(80, Math.round(wisdom * 0.12));
    const combinedReadiness =
      squadTotalPower + Math.round(effectivePlanetPower * 0.35) + knowledgePowerFactor;

    const evaluations: DungeonEvaluation[] = allDungeons.map((item) => {
      const readinessRatio = combinedReadiness / Math.max(1, item.baseEnemyPower);
      const levelGap = playerLevel - item.recommendedLevel;
      const knowledgeGap = resolvedKnowledgeLevel - item.recommendedLevel;

      let rating: DungeonSafetyRating;
      if (
        squadHeroes.length === 0 ||
        readinessRatio < 0.72 ||
        (levelGap <= -2 && knowledgeGap < 0)
      ) {
        rating = 'dangerous';
      } else if (readinessRatio < 0.95 || levelGap < -1) {
        rating = 'risky';
      } else if (readinessRatio <= 1.65) {
        rating = 'balanced';
      } else {
        rating = 'safe';
      }

      return { dungeon: item, rating, readinessRatio };
    });

    const balancedCandidate =
      evaluations.find((ev) => ev.rating === 'balanced') ??
      evaluations.filter((ev) => ev.rating === 'safe').slice(-1)[0] ??
      evaluations[0];

    const dangerousList = evaluations
      .filter((ev) => ev.rating === 'dangerous')
      .map((ev) => ev.dungeon);

    const currentEvaluation =
      evaluations.find((ev) => ev.dungeon.id === dungeon.id) ?? evaluations[0];

    return {
      combinedReadiness,
      balancedDungeon: balancedCandidate.dungeon,
      dangerousDungeons: dangerousList,
      currentEvaluation,
    };
  }, [
    dungeon.id,
    effectivePlanetPower,
    playerLevel,
    resolvedKnowledgeLevel,
    seedId,
    squadHeroes.length,
    squadTotalPower,
    wisdom,
  ]);

  const chestOdds = useMemo(
    () => getDungeonChestRarityOdds(dungeon.recommendedLevel),
    [dungeon.recommendedLevel],
  );

  const handleTriggerOpenChest = useCallback(() => {
    if (chestStage !== 'sealed') return;
    const outcome = rollDungeonTreasureChest(dungeon, isCleared);
    setChestOutcome(outcome);
    setChestStage('opening');

    chestTimerRef.current = window.setTimeout(() => {
      setChestStage('opened');
      playChestRevealChime(outcome.rarity);
      if (!hasClaimedRef.current) {
        hasClaimedRef.current = true;
        onClaimChestReward?.(outcome);
      }
    }, 820);
  }, [chestStage, dungeon, isCleared, onClaimChestReward]);

  const isRaidingFloor = raidFeedback?.status === 'raiding';

  const handleAssaultGuardianFloor = useCallback(() => {
    if (isRaidingFloor || isBossUnlocked) return;
    if (activeDeployment.heroIds.length === 0) return;
    if (deploymentMode === 'mercenaries' && !canAffordMercenaries) {
      setLockedBossNotice(
        `برای استخدام مزدوران حداقل به ${mercenaryCost.toLocaleString('fa-IR')} سکه طلا نیاز دارید.`,
      );
      return;
    }

    setLockedBossNotice(null);
    const floorNumber = activeTargetFloor;
    const wave = dungeon.floorWaves[floorNumber - 1];
    const floorName = wave?.name ?? `نگهبانان طبقه ${floorNumber}`;
    const durationMs =
      deploymentMode === 'hero_army'
        ? 720
        : deploymentMode === 'mercenaries'
          ? 1000
          : 1280;

    const modeActionMsg =
      deploymentMode === 'solo_hero'
        ? `${selectedSoloHero?.name ?? 'قهرمان'} به تنهایی وارد اتاق نگهبانان شد...`
        : deploymentMode === 'mercenaries'
          ? `قهرمانان و ${mercenaryCount.toLocaleString('fa-IR')} جنگجوی مزدور به صف نگهبانان یورش بردند...`
          : `لشکر ${effectiveSoldiers.toLocaleString('fa-IR')} سرباز با سرعت بالا در حال پاکسازی طبقه است...`;

    setRaidFeedback({
      status: 'raiding',
      floorNumber,
      floorName,
      progress: 10,
      message: modeActionMsg,
    });

    const startedAt = Date.now();
    if (raidIntervalRef.current !== null) window.clearInterval(raidIntervalRef.current);
    raidIntervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(96, Math.round((elapsed / durationMs) * 100));
      setRaidFeedback((prev) => (prev && prev.status === 'raiding' ? { ...prev, progress: pct } : prev));
    }, 65);

    if (raidCompleteTimerRef.current !== null) window.clearTimeout(raidCompleteTimerRef.current);
    raidCompleteTimerRef.current = window.setTimeout(() => {
      if (raidIntervalRef.current !== null) {
        window.clearInterval(raidIntervalRef.current);
        raidIntervalRef.current = null;
      }

      const roll = Math.random() * 100;
      const won = estimatedWinPercent >= 90 || roll <= estimatedWinPercent;

      if (!won) {
        playDungeonTone([220, 185], 'sawtooth');
        setRaidFeedback({
          status: 'defeat',
          floorNumber,
          floorName,
          progress: 100,
          message:
            deploymentMode === 'solo_hero'
              ? `ریسک قهرمان تکی بیش از حد بالا بود! نگهبانان «${floorName}» مقاومت کردند. لشکر سربازان یا مزدوران را امتحان کنید.`
              : `نگهبانان طبقه ${floorNumber.toLocaleString('fa-IR')} عقب‌نشینی نکردند. با استخدام مزدوران یا تقویت قهرمانان دوباره حمله کنید.`,
        });
        return;
      }

      const result = onClearDungeonFloor?.(dungeon, floorNumber, activeDeployment);
      if (result && !result.ok) {
        setRaidFeedback({
          status: 'defeat',
          floorNumber,
          floorName,
          progress: 100,
          message: result.error || 'امکان تکمیل عملیات پاکسازی وجود نداشت.',
        });
        return;
      }

      const unlockedNow = floorNumber >= guardianFloorsTotal;
      playDungeonTone(
        unlockedNow ? [440, 554.37, 659.25, 880] : [392, 523.25, 659.25],
        'triangle',
      );
      setRaidFeedback({
        status: 'victory',
        floorNumber,
        floorName,
        progress: 100,
        xpAwarded: result?.xpAwarded ?? expectedFloorXp,
        goldGain: result?.goldGain ?? Math.round(dungeon.rewards.gold * 0.2),
        wisdomGain: result?.wisdomGain ?? 10 + dungeon.recommendedLevel * 4,
        unlockedBossGate: unlockedNow,
        message: unlockedNow
          ? `تمام طبقات نگهبان پاکسازی شدند! مهر تالار باس شکست و درِ نبرد با «${dungeon.bossName}» باز شد.`
          : `طبقه ${floorNumber.toLocaleString('fa-IR')} (${floorName}) پاکسازی شد و راه به طبقه بعدی باز شد.`,
      });
    }, durationMs);
  }, [
    activeDeployment,
    activeTargetFloor,
    canAffordMercenaries,
    deploymentMode,
    dungeon,
    effectiveSoldiers,
    estimatedWinPercent,
    expectedFloorXp,
    guardianFloorsTotal,
    isBossUnlocked,
    isRaidingFloor,
    mercenaryCost,
    mercenaryCount,
    onClearDungeonFloor,
    selectedSoloHero?.name,
  ]);

  const handleEnterBossChamber = useCallback(() => {
    if (activeDeployment.heroIds.length === 0) return;
    if (deploymentMode === 'mercenaries' && !canAffordMercenaries) {
      setLockedBossNotice(
        `برای استخدام مزدوران در نبرد سیاهچال به ${mercenaryCost.toLocaleString('fa-IR')} سکه طلا نیاز دارید.`,
      );
      return;
    }
    setLockedBossNotice(null);
    onEnterDungeon?.(dungeon, activeDeployment);
  }, [
    activeDeployment,
    canAffordMercenaries,
    deploymentMode,
    dungeon,
    mercenaryCost,
    onEnterDungeon,
  ]);

  const currentRating = smartAdvisor.currentEvaluation.rating;
  const ratingMeta =
    currentRating === 'balanced'
      ? {
          title: 'این دانجن با سطح دانش و قدرت فعلی شما متعادل و مناسب است',
          containerClass: 'border-emerald-400/50 bg-emerald-950/35',
          titleClass: 'text-emerald-200',
        }
      : currentRating === 'safe'
        ? {
            title: 'قدرت و دانش سیاره شما از سطح این دانجن بالاتر است (فتح مطمئن)',
            containerClass: 'border-cyan-400/45 bg-cyan-950/35',
            titleClass: 'text-cyan-200',
          }
        : currentRating === 'risky'
          ? {
              title: 'چالش‌برانگیز: همراهی لشکر یا استخدام مزدوران شانس پیروزی را بالا می‌برد',
              containerClass: 'border-amber-400/50 bg-amber-950/40',
              titleClass: 'text-amber-200',
            }
          : {
              title: 'هشدار: این دانجن بسیار سخت است — استخدام مزدوران یا تقویت ارتش پیشنهاد می‌شود',
              containerClass: 'border-rose-500/60 bg-rose-950/45',
              titleClass: 'text-rose-200',
            };

  const activeTheme = chestOutcome
    ? CHEST_RARITY_THEME[chestOutcome.rarity]
    : CHEST_RARITY_THEME.rare;

  const canExecutePrimaryAction =
    activeDeployment.heroIds.length > 0 &&
    !isRaidingFloor &&
    (deploymentMode !== 'mercenaries' || canAffordMercenaries);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'victory_chest'
          ? `صندوقچه گنج ${dungeon.name}`
          : `ورودی دانجن ${dungeon.name}`
      }
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl border bg-[#0b1120] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.9)] ${
          mode === 'victory_chest' && chestStage === 'opened'
            ? activeTheme.cardClass
            : isFiery
              ? 'border-orange-500/50'
              : 'border-purple-500/50'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* سرصفحه پنجره دانجن */}
        <div
          className={`sticky top-0 z-20 flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 ${
            isFiery
              ? 'bg-gradient-to-l from-[#24110b] to-[#10182d]'
              : 'bg-gradient-to-l from-[#1c1033] to-[#10182d]'
          }`}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xl shrink-0 ${
                  isFiery
                    ? 'bg-orange-500/15 border-orange-400/50'
                    : 'bg-purple-500/15 border-purple-400/50'
                }`}
                aria-hidden="true"
              >
                {mode === 'victory_chest' ? '🧰' : dungeon.icon}
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {mode === 'victory_chest'
                    ? `صندوقچه گنج ${dungeon.name}`
                    : dungeon.name}
                </h2>
                <p className="text-xs text-slate-300 truncate">
                  {mode === 'victory_chest'
                    ? 'با شکست باس نهایی، قفل گنجینه باستانی باز شد'
                    : dungeon.subtitle}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره دانجن"
            className="relative z-50 w-10 h-10 min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* بدنه پنجره: حالت صندوقچه گنج بعد از پیروزی یا حالت پیش‌نمایش و فتح طبقات */}
        {mode === 'victory_chest' ? (
          <div className="p-5 space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0e1629] p-4 sm:p-5 text-center space-y-4">
              {chestStage !== 'opened' ? (
                <>
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-amber-200">
                      {chestStage === 'opening'
                        ? 'در حال شکستن مهر جادویی صندوقچه...'
                        : 'برای دریافت غنایم تصادفی، صندوقچه را باز کنید'}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      احتمال گنجینه بر اساس سطح {dungeon.recommendedLevel.toLocaleString('fa-IR')}: معمولی {chestOdds.common.toLocaleString('fa-IR')}٪ · کمیاب {chestOdds.rare.toLocaleString('fa-IR')}٪ · افسانه‌ای {chestOdds.legendary.toLocaleString('fa-IR')}٪
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleTriggerOpenChest}
                    disabled={chestStage === 'opening'}
                    aria-label="باز کردن صندوقچه گنج"
                    className={`mx-auto relative w-36 h-32 flex flex-col items-center justify-center rounded-2xl border border-amber-400/45 bg-gradient-to-b from-slate-900 to-slate-950 transition-transform duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                      chestStage === 'opening'
                        ? 'scale-110 animate-bounce cursor-wait shadow-[0_0_45px_rgba(251,191,36,0.65)]'
                        : 'hover:scale-105 cursor-pointer shadow-[0_12px_34px_rgba(245,158,11,0.28)]'
                    }`}
                  >
                    <div
                      className={`w-24 h-7 rounded-t-xl border-2 bg-gradient-to-b from-amber-500 to-amber-700 border-amber-200/80 transition-transform duration-500 origin-bottom ${
                        chestStage === 'opening' ? '-translate-y-4 -rotate-12 scale-105' : ''
                      }`}
                    />
                    <div className="relative w-24 h-12 rounded-b-xl border-2 border-t-0 border-amber-300/75 bg-gradient-to-b from-amber-800 to-stone-900 flex items-center justify-center">
                      <span className="w-5 h-6 rounded-md bg-amber-300 border border-amber-100 flex items-center justify-center text-[11px] font-black text-slate-950 shadow">
                        ✦
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleTriggerOpenChest}
                    disabled={chestStage === 'opening'}
                    className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-sm shadow-[0_10px_28px_rgba(245,158,11,0.38)] transition-transform active:scale-[0.99] cursor-pointer disabled:opacity-70"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {chestStage === 'opening' ? 'در حال باز شدن...' : 'باز کردن صندوقچه گنج'}
                    </span>
                  </button>
                </>
              ) : (
                chestOutcome && (
                  <div className="space-y-4 text-right">
                    <div
                      className="rounded-xl border p-4 text-center space-y-2 transition-all duration-300"
                      style={{
                        boxShadow: `0 0 36px ${activeTheme.glowHex}`,
                      }}
                    >
                      <div
                        className={`mx-auto w-20 h-16 rounded-xl border-2 bg-gradient-to-b ${activeTheme.chestShellClass} flex flex-col items-center justify-center shadow-lg`}
                      >
                        <div className={`w-full h-2 ${activeTheme.chestTrimClass} opacity-85`} />
                        <span className="text-xl mt-0.5" aria-hidden="true">
                          {chestOutcome.rarity === 'legendary'
                            ? '👑'
                            : chestOutcome.rarity === 'rare'
                              ? '💠'
                              : '🧰'}
                        </span>
                      </div>
                      <div className={`text-base sm:text-lg font-black ${activeTheme.accentTextClass}`}>
                        {activeTheme.label}
                      </div>
                      <p className="text-xs text-slate-300">
                        منابع و آیتم‌های کشف‌شده به‌طور خودکار به موجودی سیاره و قهرمانان اضافه شدند.
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                      <div className="rounded-xl bg-[#0b1120] border border-amber-500/40 px-3 py-2.5 text-center">
                        <div className="text-[11px] text-slate-400">سکه طلا</div>
                        <div className="text-sm sm:text-base font-black text-amber-300 mt-1">
                          +{chestOutcome.gold.toLocaleString('fa-IR')} 🪙
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0b1120] border border-cyan-500/40 px-3 py-2.5 text-center">
                        <div className="text-[11px] text-slate-400">الماس</div>
                        <div className="text-sm sm:text-base font-black text-cyan-300 mt-1">
                          +{chestOutcome.diamonds.toLocaleString('fa-IR')} 💎
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#0b1120] border border-indigo-400/45 px-3 py-2.5 text-center">
                        <div className="text-[11px] text-slate-400">دانش سیاره</div>
                        <div className="text-sm sm:text-base font-black text-indigo-300 mt-1">
                          +{chestOutcome.wisdom.toLocaleString('fa-IR')} 📘
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-extrabold text-slate-200">
                        <span>آیتم‌های به‌دست‌آمده</span>
                        <span className="text-emerald-300 tabular-nums">
                          مجموع پاداش تیم: +{chestOutcome.totalHeroPowerBonus.toLocaleString('fa-IR')} ⚔️
                        </span>
                      </div>
                      {chestOutcome.items.map((item) => {
                        const itemTheme = CHEST_RARITY_THEME[item.rarity];
                        return (
                          <div
                            key={item.id}
                            className={`rounded-xl border p-3 flex items-start gap-3 ${itemTheme.cardClass}`}
                          >
                            <div className="w-10 h-10 rounded-xl bg-slate-950/80 border border-white/15 flex items-center justify-center text-xl shrink-0">
                              {item.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`text-xs sm:text-sm font-extrabold ${itemTheme.accentTextClass}`}>
                                  {item.name} · {itemTheme.shortLabel}
                                </span>
                                <span className="text-xs font-black text-emerald-300 tabular-nums">
                                  +{item.powerBonus.toLocaleString('fa-IR')} ⚔️ قدرت
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-relaxed mt-1">
                                {item.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={onClose}
                      className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm shadow-lg transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>تایید و ادامه</span>
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {/* هشدار نوار خطر و یورش فعال هیولاها روی نقشه (در صورت فتح نشدن) */}
            {!isCleared && (threatPercent >= 60 || activeRaidMonstersCount > 0) && (
              <div className="rounded-xl border border-rose-500/60 bg-rose-950/50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
                  <span className="font-bold text-rose-100 leading-relaxed">
                    {activeRaidMonstersCount > 0
                      ? `یورش فعال: ${activeRaidMonstersCount.toLocaleString('fa-IR')} هیولا از این پورتال خارج شده‌اند و به سیاره حمله می‌کنند! فتح این دانجن پورتال را مهار می‌کند.`
                      : `خطر خروج هیولاها (${Math.round(threatPercent).toLocaleString('fa-IR')}٪): اگر این دانجن به‌موقع فتح نشود، هیولاها وارد نقشه سیاره می‌شوند.`}
                  </span>
                </div>
              </div>
            )}

            {/* خلاصه کلیدی دانجن و پیشنهاد هوشمند */}
            <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
              <div className="rounded-xl bg-[#131c33] border border-slate-800 px-3 py-2.5">
                <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
                  <Layers className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                  <span>پیشرفت طبقات</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white mt-1">
                  {safeClearedGuardianFloors.toLocaleString('fa-IR')} / {guardianFloorsTotal.toLocaleString('fa-IR')} نگهبان
                </div>
              </div>

              <div className="rounded-xl bg-[#131c33] border border-slate-800 px-3 py-2.5">
                <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
                  <Shield className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>سطح پیشنهادی</span>
                </div>
                <div
                  className={`text-sm sm:text-base font-extrabold mt-1 ${
                    recommendedMet ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  سطح {dungeon.recommendedLevel.toLocaleString('fa-IR')}
                </div>
              </div>

              <div className="rounded-xl bg-[#131c33] border border-slate-800 px-3 py-2.5">
                <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
                  <Flame className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                  <span>قدرت باس</span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-rose-300 mt-1">
                  {dungeon.baseEnemyPower.toLocaleString('fa-IR')} ⚔️
                </div>
              </div>
            </div>

            {/* نشانگرهای متعادل‌سازی اتاق فعلی دانجن */}
            <div
              dir="rtl"
              className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums"
            >
              <span
                className={`px-2.5 py-1 rounded-full border leading-none ${
                  balancedEncounterStats.difficultyLabelFa === 'مناسب'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : balancedEncounterStats.difficultyLabelFa === 'چالش‌برانگیز'
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : balancedEncounterStats.difficultyLabelFa === 'خطرناک'
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        : 'bg-rose-500/20 border-rose-400/55 text-rose-200'
                }`}
              >
                سختی متعادل: {balancedEncounterStats.difficultyLabelFa} (شانس {Math.round(balancedEncounterStats.winChanceEstimate * 100).toLocaleString('fa-IR')}٪)
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-200 leading-none">
                ⚔️ قدرت پیشنهادی: {balancedEncounterStats.recommendedPower.toLocaleString('fa-IR')}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-rose-950/75 border border-rose-500/45 text-rose-200 leading-none">
                ❤️ جان دشمن: {balancedEncounterStats.enemyHp.toLocaleString('fa-IR')}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-amber-950/75 border border-amber-500/45 text-amber-200 leading-none">
                🪙 غارت طلا: {roomBalancePreview.lootGold.toLocaleString('fa-IR')}
              </span>
            </div>

            {/* نوار پیشرفت ۱۰ اتاقه دانجن (فاز ۲۵) */}
            <section
              aria-label="نوار پیشرفت ۱۰ اتاق سیاهچال"
              className="rounded-xl bg-[#0d1426] border border-amber-400/30 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span className="text-amber-200">{tenRoomProgress.summaryFa}</span>
                <span className="text-cyan-300 tabular-nums">
                  {tenRoomProgress.progressPercent.toLocaleString('fa-IR')}٪
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {tenRoomProgress.rooms.map((rNode) => {
                  const roomIcon =
                    rNode.kind === 'boss' ? (
                      <Crown className="w-3.5 h-3.5 mx-auto" />
                    ) : rNode.kind === 'mini_boss' ? (
                      <Skull className="w-3.5 h-3.5 mx-auto" />
                    ) : rNode.kind === 'elite' ? (
                      <Shield className="w-3.5 h-3.5 mx-auto" />
                    ) : rNode.kind === 'treasure' ? (
                      <Coins className="w-3.5 h-3.5 mx-auto" />
                    ) : rNode.kind === 'shrine' ? (
                      <Sparkles className="w-3.5 h-3.5 mx-auto" />
                    ) : rNode.kind === 'trap' ? (
                      <AlertTriangle className="w-3.5 h-3.5 mx-auto" />
                    ) : (
                      <Swords className="w-3.5 h-3.5 mx-auto" />
                    );
                  return (
                    <div
                      key={`modal_10r_${rNode.roomNumber}`}
                      title={`اتاق ${rNode.roomNumber}: ${rNode.labelFa}`}
                      className={`rounded-lg border px-1 py-1.5 text-center transition-colors ${
                        rNode.status === 'current'
                          ? 'bg-amber-400 text-slate-950 border-amber-200 font-black shadow-md'
                          : rNode.status === 'cleared'
                            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50 font-bold'
                            : 'bg-slate-900/90 text-slate-400 border-slate-800 font-semibold'
                      }`}
                    >
                      <div className="text-xs leading-none">{roomIcon}</div>
                      <div className="text-[10px] tabular-nums mt-0.5">
                        {rNode.roomNumber.toLocaleString('fa-IR')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* ۱. بخش فتح طبقات نگهبان قبل از رسیدن به تالار باس */}
            <section
              aria-label="نقشه طبقات دانجن و قفل تالار باس"
              className="rounded-xl bg-[#0e1629] border border-slate-800 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                  <Skull className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  <span>پاکسازی طبقات دانجن قبل از تالار باس</span>
                </div>
                <div className="text-[11px] font-bold tabular-nums text-slate-300">
                  {isBossUnlocked
                    ? 'درِ تالار باس باز شد'
                    : `باقی‌مانده تا باز شدن تالار باس: ${(guardianFloorsTotal - safeClearedGuardianFloors).toLocaleString('fa-IR')} طبقه`}
                </div>
              </div>

              {/* نوار پیشرفت کلی طبقات نگهبان */}
              <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    isBossUnlocked
                      ? 'bg-gradient-to-l from-amber-400 to-rose-500'
                      : 'bg-gradient-to-l from-cyan-400 to-purple-500'
                  }`}
                  style={{
                    width: `${Math.round((safeClearedGuardianFloors / guardianFloorsTotal) * 100)}%`,
                  }}
                />
              </div>

              {/* فهرست طبقات یکی‌یکی + درِ قفل‌شده تالار باس */}
              <div className="space-y-1.5">
                {dungeon.floorWaves.map((wave, idx) => {
                  const floorNumber = idx + 1;
                  const isBossFloor = floorNumber === dungeon.floors;
                  const isFloorCleared = !isBossFloor && floorNumber <= safeClearedGuardianFloors;
                  const isActiveFloor = floorNumber === activeTargetFloor;
                  const isLockedFloor = isBossFloor ? !isBossUnlocked : floorNumber > activeTargetFloor;
                  const floorPower = getFloorGuardianPower(dungeon, floorNumber);

                  return (
                    <div
                      key={`${dungeon.id}_wave_${floorNumber}`}
                      onClick={
                        isBossFloor
                          ? handleEnterBossChamber
                          : isActiveFloor && canExecutePrimaryAction
                            ? handleAssaultGuardianFloor
                            : undefined
                      }
                      className={`flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs border transition-colors ${
                        isBossFloor
                          ? 'bg-rose-950/55 border-rose-400/75 text-rose-50 shadow-[0_0_18px_rgba(244,63,94,0.2)] cursor-pointer hover:border-amber-300'
                          : isFloorCleared
                            ? 'bg-emerald-950/35 border-emerald-500/45 text-emerald-100'
                            : isActiveFloor
                              ? 'bg-indigo-950/55 border-cyan-400/70 text-white cursor-pointer hover:border-cyan-300'
                              : 'bg-[#121c33]/55 border-slate-800/80 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            isFloorCleared
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : isBossFloor
                                ? 'bg-rose-500/25 text-amber-300'
                                : isActiveFloor
                                  ? 'bg-cyan-500/25 text-cyan-200'
                                  : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          {isFloorCleared ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : isBossFloor ? (
                            <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : isLockedFloor ? (
                            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-amber-300 tabular-nums shrink-0">
                              {isBossFloor
                                ? 'باس انتهای تالار:'
                                : `موج ${floorNumber.toLocaleString('fa-IR')}:`}
                            </span>
                            <span className="font-bold truncate">{wave.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-300 tabular-nums">
                            {isBossFloor
                              ? `مستقر روی سکوی جادویی تالار · قدرت ${floorPower.toLocaleString('fa-IR')} (ورود مستقیم سه‌بعدی)`
                              : isFloorCleared
                                ? 'نگهبانان این بخش تضعیف شده‌اند'
                                : `${wave.armyCount.toLocaleString('fa-IR')} نگهبان · قدرت تخمینی ${floorPower.toLocaleString('fa-IR')}`}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] font-bold shrink-0 tabular-nums">
                        {isFloorCleared ? (
                          <span className="text-emerald-300">پاکسازی‌شده</span>
                        ) : isBossFloor ? (
                          <span className="text-amber-300">آماده نبرد سه‌بعدی</span>
                        ) : (
                          <span className="text-cyan-300">نگهبان تالار</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* نمایش وضعیت نبرد زنده پاکسازی طبقه */}
              {raidFeedback && (
                <div
                  className={`rounded-xl border p-3 space-y-2 text-xs ${
                    raidFeedback.status === 'victory'
                      ? 'border-emerald-400/60 bg-emerald-950/45 text-emerald-100'
                      : raidFeedback.status === 'defeat'
                        ? 'border-rose-500/60 bg-rose-950/50 text-rose-100'
                        : 'border-cyan-400/60 bg-cyan-950/45 text-cyan-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-extrabold">
                    <span>
                      {raidFeedback.status === 'raiding'
                        ? `در حال پاکسازی طبقه ${raidFeedback.floorNumber.toLocaleString('fa-IR')}...`
                        : raidFeedback.status === 'victory'
                          ? raidFeedback.unlockedBossGate
                            ? 'درِ تالار باس گشوده شد!'
                            : `طبقه ${raidFeedback.floorNumber.toLocaleString('fa-IR')} فتح شد`
                          : 'عقب‌نشینی از طبقه'}
                    </span>
                    <span className="tabular-nums">{raidFeedback.progress.toLocaleString('fa-IR')}٪</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${
                        raidFeedback.status === 'victory'
                          ? 'bg-emerald-400'
                          : raidFeedback.status === 'defeat'
                            ? 'bg-rose-500'
                            : 'bg-cyan-400'
                      }`}
                      style={{ width: `${raidFeedback.progress}%` }}
                    />
                  </div>
                  <p className="leading-relaxed">{raidFeedback.message}</p>
                  {raidFeedback.status === 'victory' && (
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-bold text-amber-200 tabular-nums">
                      <span>+{raidFeedback.xpAwarded?.toLocaleString('fa-IR')} XP قهرمان</span>
                      <span>·</span>
                      <span>+{raidFeedback.goldGain?.toLocaleString('fa-IR')} طلا</span>
                      <span>·</span>
                      <span>+{raidFeedback.wisdomGain?.toLocaleString('fa-IR')} دانش</span>
                    </div>
                  )}
                </div>
              )}

              {lockedBossNotice && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-400/55 bg-amber-950/50 px-3 py-2 text-xs font-bold text-amber-100"
                >
                  {lockedBossNotice}
                </div>
              )}
            </section>

            {/* ۲. انتخاب نوع نیرو برای فتح دانجن (قهرمان تکی / لشکر سربازان / مزدوران) */}
            <section
              aria-label="انتخاب نوع نیروی اعزامی"
              className="rounded-xl bg-[#0e1629] border border-slate-800 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-white">
                  <Swords className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>انتخاب ترکیب نیروی اعزامی</span>
                </div>
                <span className="text-[11px] text-slate-300 tabular-nums">
                  موجودی طلا: {gold.toLocaleString('fa-IR')} 🪙 · سربازان: {effectiveSoldiers.toLocaleString('fa-IR')}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="گزینه‌های اعزام نیرو به دانجن"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              >
                {/* گزینه ۱: اعزام قهرمان تکی */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={deploymentMode === 'solo_hero'}
                  disabled={isRaidingFloor}
                  onClick={() => {
                    setDeploymentMode('solo_hero');
                    setLockedBossNotice(null);
                  }}
                  className={`text-right rounded-xl border p-3 space-y-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    deploymentMode === 'solo_hero'
                      ? 'border-fuchsia-400 bg-fuchsia-950/45 shadow-[0_0_20px_rgba(217,70,239,0.22)]'
                      : 'border-slate-700/80 bg-[#131c33] hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                      <User className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" aria-hidden="true" />
                      <span>اعزام قهرمان تکی</span>
                    </span>
                    <span className="text-[11px] font-black text-fuchsia-300 tabular-nums">
                      ۳× XP
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    ریسک بالا بدون سرباز؛ تمام تجربه با ضریب ۳۰۰٪ به یک قهرمان منتخب می‌رسد.
                  </p>
                  <div className="text-[11px] font-bold text-slate-400 tabular-nums pt-0.5">
                    قدرت: {Math.round((selectedSoloHero?.power ?? 0) * 1.15).toLocaleString('fa-IR')} · ریسک بالا
                  </div>
                </button>

                {/* گزینه ۲: اعزام قهرمان به همراه لشکر سربازان */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={deploymentMode === 'hero_army'}
                  disabled={isRaidingFloor}
                  onClick={() => {
                    setDeploymentMode('hero_army');
                    setLockedBossNotice(null);
                  }}
                  className={`text-right rounded-xl border p-3 space-y-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    deploymentMode === 'hero_army'
                      ? 'border-cyan-400 bg-cyan-950/45 shadow-[0_0_20px_rgba(34,211,238,0.22)]'
                      : 'border-slate-700/80 bg-[#131c33] hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                      <Users className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                      <span>قهرمان + لشکر</span>
                    </span>
                    <span className="text-[11px] font-black text-cyan-300">سریع</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    قدرت بالا با پشتیبانی {effectiveSoldiers.toLocaleString('fa-IR')} سرباز برای پاکسازی سریع طبقات.
                  </p>
                  <div className="text-[11px] font-bold text-slate-400 tabular-nums pt-0.5">
                    قدرت: {(squadTotalPower + armyBonusPower).toLocaleString('fa-IR')} · ۱× XP
                  </div>
                </button>

                {/* گزینه ۳: استخدام مزدوران */}
                <button
                  type="button"
                  role="radio"
                  aria-checked={deploymentMode === 'mercenaries'}
                  disabled={isRaidingFloor}
                  onClick={() => {
                    setDeploymentMode('mercenaries');
                    setLockedBossNotice(null);
                  }}
                  className={`text-right rounded-xl border p-3 space-y-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                    deploymentMode === 'mercenaries'
                      ? 'border-amber-400 bg-amber-950/45 shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                      : 'border-slate-700/80 bg-[#131c33] hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                      <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                      <span>استخدام مزدوران</span>
                    </span>
                    <span
                      className={`text-[11px] font-black tabular-nums ${
                        canAffordMercenaries ? 'text-amber-300' : 'text-rose-300'
                      }`}
                    >
                      {mercenaryCost.toLocaleString('fa-IR')} 🪙
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    اجاره {mercenaryCount.toLocaleString('fa-IR')} مزدور کهنه‌کار (+{mercenaryPowerBonus.toLocaleString('fa-IR')} قدرت) برای دانجن‌های سخت.
                  </p>
                  <div className="text-[11px] font-bold text-slate-400 tabular-nums pt-0.5">
                    قدرت: {(squadTotalPower + mercenaryPowerBonus + Math.round(armyBonusPower * 0.4)).toLocaleString('fa-IR')} · ۱٫۲۵× XP
                  </div>
                </button>
              </div>

              {/* انتخاب قهرمان در حالت اعزام تکی یا نمایش تیم قهرمانان */}
              {sortedHeroes.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span className="font-bold">
                      {deploymentMode === 'solo_hero'
                        ? 'قهرمان منتخب برای اعزام تکی (پاداش ۳× XP):'
                        : `تیم قهرمانان اعزامی (${squadHeroes.length.toLocaleString('fa-IR')} قهرمان برتر):`}
                    </span>
                    <span className="tabular-nums text-amber-300 font-bold">
                      تخمین تجربه: +{expectedFloorXp.toLocaleString('fa-IR')} XP
                    </span>
                  </div>

                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {(deploymentMode === 'solo_hero' ? sortedHeroes : squadHeroes).map((hero) => {
                      const heroSkin = SEED_SKINS[hero.seedId];
                      const visualProfile = createHeroVisualProfile(hero);
                      const gender = inferHeroGender(hero.name, hero.id);
                      const isSoloPicked =
                        deploymentMode === 'solo_hero' && hero.id === selectedSoloHero?.id;
                      const WrapperTag = deploymentMode === 'solo_hero' ? 'button' : 'div';
                      return (
                        <WrapperTag
                          key={hero.id}
                          type={deploymentMode === 'solo_hero' ? 'button' : undefined}
                          onClick={
                            deploymentMode === 'solo_hero'
                              ? () => setSelectedSoloHeroId(hero.id)
                              : undefined
                          }
                          className={`shrink-0 w-[132px] rounded-xl border p-2 flex items-center gap-2 text-right transition-colors ${
                            isSoloPicked
                              ? 'bg-fuchsia-950/65 border-fuchsia-400 ring-1 ring-fuchsia-300/60 cursor-pointer'
                              : deploymentMode === 'solo_hero'
                                ? 'bg-[#131c33] border-slate-700/80 hover:border-fuchsia-400/50 cursor-pointer'
                                : 'bg-[#131c33] border-slate-700/80'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-slate-950 border border-amber-400/50 flex items-center justify-center shrink-0">
                            <HeroAvatar
                              gender={gender}
                              heroClass={hero.heroClass}
                              raceColor={visualProfile.armorColor || heroSkin.primaryColor}
                              accentColor={visualProfile.accentColor}
                              visualProfile={visualProfile}
                              className="w-7 h-7"
                              title={hero.name}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white truncate">
                              {hero.name}
                            </div>
                            <div className="text-[10px] text-amber-300 font-bold tabular-nums">
                              Lv.{getHeroLevel(hero)} · ⚔️ {hero.power}
                            </div>
                          </div>
                        </WrapperTag>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg bg-rose-950/60 border border-rose-500/45 px-3 py-2 text-xs text-rose-200 font-bold">
                  هنوز هیچ قهرمانی در ارتش ندارید! ابتدا از بخش «قهرمانان» یک قهرمان جذب کنید.
                </div>
              )}

              {/* نوار مقایسه تاکتیکی نیروی انتخابی در برابر طبقه هدف */}
              <div className="rounded-lg bg-[#0b1120] border border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex items-center gap-2 text-slate-300">
                  <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>
                    قدرت نیروی شما:{' '}
                    <strong className="text-white">
                      {effectiveDeploymentPower.toLocaleString('fa-IR')}
                    </strong>{' '}
                    در برابر{' '}
                    <strong className="text-rose-300">
                      {currentTargetFloorPower.toLocaleString('fa-IR')}
                    </strong>
                  </span>
                </div>
                <div
                  className={`font-black ${
                    estimatedWinPercent >= 80
                      ? 'text-emerald-300'
                      : estimatedWinPercent >= 55
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }`}
                >
                  شانس پیروزی: {estimatedWinPercent.toLocaleString('fa-IR')}٪
                </div>
              </div>
            </section>

            {/* دکمه اصلی اقدام: ورود مستقیم به محیط سه‌بعدی داخل سیاهچال و نبرد زنده */}
            <button
              type="button"
              disabled={!canExecutePrimaryAction}
              onClick={handleEnterBossChamber}
              className={`min-h-[50px] w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm sm:text-base font-black transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                canExecutePrimaryAction
                  ? isFiery
                    ? 'bg-gradient-to-r from-orange-500 via-amber-400 to-rose-500 hover:from-orange-400 hover:to-amber-300 text-slate-950 shadow-[0_10px_28px_rgba(249,115,22,0.42)] cursor-pointer active:scale-[0.99]'
                    : 'bg-gradient-to-r from-purple-500 via-fuchsia-400 to-cyan-300 hover:from-purple-400 hover:to-cyan-200 text-slate-950 shadow-[0_10px_28px_rgba(168,85,247,0.42)] cursor-pointer active:scale-[0.99]'
                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Swords className="w-5 h-5" aria-hidden="true" />
              <span>
                {sortedHeroes.length === 0
                  ? 'نیاز به حداقل ۱ قهرمان برای ورود'
                  : deploymentMode === 'mercenaries' && !canAffordMercenaries
                    ? `طلای کافی برای استخدام مزدوران ندارید (${mercenaryCost.toLocaleString('fa-IR')} 🪙)`
                    : `ورود به تالار سه‌بعدی و نبرد با ${dungeon.bossName}`}
              </span>
            </button>

            {/* راهنمای هوشمند انتخاب دانجن + صندوقچه گنج (فشرده) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={`rounded-xl border p-3 space-y-1.5 ${ratingMeta.containerClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-white">
                    <Compass className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                    <span>تحلیل هوشمند (آماده‌سازی برای جهنم)</span>
                  </div>
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    دانش Lv.{resolvedKnowledgeLevel.toLocaleString('fa-IR')}
                  </span>
                </div>
                <p className={`text-[11px] font-bold leading-relaxed ${ratingMeta.titleClass}`}>
                  {ratingMeta.title}
                </p>
                <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                  <Brain className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    پیشنهاد متعادل: {smartAdvisor.balancedDungeon.name}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-gradient-to-b from-[#17122c] to-[#0f172a] border border-amber-400/40 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-amber-200">
                  <div className="flex items-center gap-1.5">
                    <Gem className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span>غنایم صندوقچه‌های تالار</span>
                  </div>
                  <span className="text-[11px] text-amber-300/85 tabular-nums">
                    افسانه‌ای {chestOdds.legendary.toLocaleString('fa-IR')}٪
                  </span>
                </div>
                <div className="text-[11px] text-slate-200 tabular-nums leading-relaxed">
                  ~{dungeon.rewards.gold.toLocaleString('fa-IR')} 🪙 طلا · ~{dungeon.rewards.diamonds.toLocaleString('fa-IR')} 💎 الماس · +{dungeon.rewards.daoEnergy.toLocaleString('fa-IR')} ⚡ انرژی دائو · +{dungeon.rewards.wisdom.toLocaleString('fa-IR')} 📚 دانش · یادگار {dungeon.rewards.heroItem.name} (+{dungeon.rewards.heroItem.powerBonus.toLocaleString('fa-IR')} ⚔️)
                </div>
                {isCleared && (
                  <div className="text-[11px] text-emerald-300 font-bold">
                    👑 قبلاً فتح شده — فتح مجدد تجربه، انرژی دائو و صندوقچه گنج جدید می‌دهد
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

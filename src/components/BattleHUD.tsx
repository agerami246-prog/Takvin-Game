import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import {
  HeroAvatar,
  getSeedRaceColor,
  inferHeroGender,
  resolveHeroClassKey,
} from './HeroAvatar';
import { SEED_SKINS } from '../config/seedSkins';
import type { HeroRarity } from '../types/game';
import { createHeroVisualProfile } from '../utils/heroVisualProfile';
import { BATTLE_ACTION_DESCRIPTORS } from '../utils/battleTacticsEngine';

export interface BattleHudHero {
  id: string;
  name?: string;
  title?: string;
  heroClass?: string;
  role?: string;
  race?: string;
  rarity?: HeroRarity;
  seedId?: string;
  level?: number;
  power?: number;
  hp?: number;
  maxHp?: number;
  raceColor?: string;
  accentColor?: string;
}

export interface BattleLogItem {
  id: string;
  message: string;
  tone?: 'attack' | 'skill' | 'enemy' | 'defense' | 'info';
  createdAt: number;
}

export interface BattleHUDProps {
  playerHp: number;
  playerMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  heroes: BattleHudHero[];
  selectedHeroId: string | null;
  selectedSquadIds?: string[];
  isPreparing?: boolean;
  onSelectHero: (id: string) => void;
  onAutoSelectBestTeam?: () => void;
  onAttack: () => void;
  onSpecialSkill: () => void;
  onDefend: () => void;
  onRetreat: () => void;
  onOpenGuide: () => void;
  playerLabel?: string;
  enemyLabel?: string;
  disabledActions?: boolean;
  heroHpMap?: Record<string, { hp: number; maxHp: number }>;
  lastHitTimestamp?: number | null;
  isHit?: boolean;
  battleLogs?: BattleLogItem[];
  activeDaoLawName?: string | null;
  daoCombatBonusPercent?: number;
  daoRaceMultiplier?: number;
  heroMultipliers?: Record<string, number>;
  battleEnergy?: number;
  battleMaxEnergy?: number;
  skillCooldownTurns?: number;
  skillEnergyCost?: number;
  isDefendActive?: boolean;
}

function clampHpPercent(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
}

function formatHpValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function resolveHeroRaceColor(hero: BattleHudHero): string {
  if (typeof hero.raceColor === 'string' && hero.raceColor.trim().length > 0) {
    return hero.raceColor;
  }
  if (typeof hero.seedId === 'string' && hero.seedId in SEED_SKINS) {
    return getSeedRaceColor(hero.seedId as keyof typeof SEED_SKINS);
  }
  return '#38bdf8';
}

function getBattleLogToneClass(tone?: BattleLogItem['tone']): string {
  switch (tone) {
    case 'skill':
      return 'text-amber-200 border-r-2 border-amber-400/80 pr-2';
    case 'attack':
      return 'text-emerald-200 border-r-2 border-emerald-400/75 pr-2';
    case 'enemy':
      return 'text-rose-200 border-r-2 border-rose-400/80 pr-2';
    case 'defense':
      return 'text-sky-200 border-r-2 border-sky-400/80 pr-2';
    default:
      return 'text-slate-200 border-r-2 border-white/35 pr-2';
  }
}

export const BattleHUD: React.FC<BattleHUDProps> = ({
  playerHp,
  playerMaxHp,
  enemyHp,
  enemyMaxHp,
  heroes,
  selectedHeroId,
  selectedSquadIds,
  isPreparing = false,
  onSelectHero,
  onAutoSelectBestTeam,
  onAttack,
  onSpecialSkill,
  onDefend,
  onRetreat,
  onOpenGuide,
  playerLabel = 'تیم خودی',
  enemyLabel = 'نیروی دشمن',
  disabledActions = false,
  heroHpMap,
  lastHitTimestamp = null,
  isHit = false,
  battleLogs = [],
  activeDaoLawName = null,
  daoCombatBonusPercent = 0,
  daoRaceMultiplier = 1,
  heroMultipliers,
  battleEnergy = 70,
  battleMaxEnergy = 100,
  skillCooldownTurns = 0,
  skillEnergyCost = 35,
  isDefendActive = false,
}) => {
  const [isHudShaking, setIsHudShaking] = useState(false);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);
  const prevHitTimestampRef = useRef<number | null>(lastHitTimestamp);
  const prevIsHitRef = useRef<boolean>(isHit);

  const triggerHudShake = useCallback(() => {
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
      shakeRafRef.current = null;
    }

    setIsHudShaking(false);
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setIsHudShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setIsHudShaking(false);
        shakeTimerRef.current = null;
      }, 280);
    });
  }, []);

  useEffect(() => {
    if (
      typeof lastHitTimestamp === 'number' &&
      lastHitTimestamp > 0 &&
      lastHitTimestamp !== prevHitTimestampRef.current
    ) {
      prevHitTimestampRef.current = lastHitTimestamp;
      triggerHudShake();
    }
  }, [lastHitTimestamp, triggerHudShake]);

  useEffect(() => {
    if (isHit && !prevIsHitRef.current) {
      triggerHudShake();
    }
    prevIsHitRef.current = isHit;
  }, [isHit, triggerHudShake]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (shakeRafRef.current !== null) {
        window.cancelAnimationFrame(shakeRafRef.current);
      }
    };
  }, []);

  const safePlayerHp = formatHpValue(playerHp);
  const safePlayerMaxHp = Math.max(1, formatHpValue(playerMaxHp));
  const safeEnemyHp = formatHpValue(enemyHp);
  const safeEnemyMaxHp = Math.max(1, formatHpValue(enemyMaxHp));

  const playerPct = clampHpPercent(safePlayerHp, safePlayerMaxHp);
  const enemyPct = clampHpPercent(safeEnemyHp, safeEnemyMaxHp);
  const recentLogs = battleLogs.slice(-5);

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 pb-14 select-none ${
        isHudShaking ? 'animate-shake' : ''
      }`}
    >
      {/* نوار سلامت فشرده بالا + دکمه راهنما + نشان قلمرو دائو */}
      <div className="w-full max-w-4xl mx-auto pointer-events-none flex flex-col gap-1.5 shrink-0">
        <div className="w-full flex justify-between items-center gap-2">
          <div className="pointer-events-auto flex-1 min-w-0 grid grid-cols-2 gap-2 sm:gap-3 rounded-2xl bg-slate-950/75 border border-white/15 px-2.5 py-2 shadow-lg">
            {/* سلامت تیم خودی */}
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-semibold text-emerald-200">
                <span className="truncate min-w-0">{playerLabel}</span>
                <span className="tabular-nums text-sky-200 shrink-0">
                  {safePlayerHp}/{safePlayerMaxHp}
                </span>
              </div>
              <div className="h-2 sm:h-2.5 w-full rounded-full bg-slate-900/90 border border-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-emerald-400 via-teal-400 to-sky-400 transition-all duration-200"
                  style={{ width: `${playerPct}%` }}
                />
              </div>
            </div>

            {/* سلامت تیم دشمن */}
            <div className="min-w-0 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs font-semibold text-rose-200">
                <span className="truncate min-w-0">{enemyLabel}</span>
                <span className="tabular-nums text-rose-100 shrink-0">
                  {safeEnemyHp}/{safeEnemyMaxHp}
                </span>
              </div>
              <div className="h-2 sm:h-2.5 w-full rounded-full bg-slate-900/90 border border-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-l from-rose-500 via-red-500 to-orange-400 transition-all duration-200"
                  style={{ width: `${enemyPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* دکمه دایره‌ای راهنمای میدان نبرد */}
          <button
            type="button"
            onClick={onOpenGuide}
            aria-label="راهنمای میدان نبرد"
            title="راهنمای میدان نبرد"
            className="pointer-events-auto shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-slate-950/80 border border-amber-300/50 text-amber-200 hover:text-white hover:border-amber-300 hover:bg-slate-900/90 active:scale-95 transition-all duration-150 flex items-center justify-center text-base font-black shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer"
          >
            ؟
          </button>
        </div>

        {activeDaoLawName && (
          <div className="flex justify-end">
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 max-w-[92vw] sm:max-w-2xl rounded-xl bg-slate-950/85 border border-amber-400/45 px-2.5 py-1 text-[10px] sm:text-[11px] font-bold text-amber-200 shadow-lg backdrop-blur-md">
              <span className="leading-snug">
                ☯️ قانون فعال:{' '}
                <span className="text-white font-extrabold">{activeDaoLawName}</span>
              </span>
              {daoRaceMultiplier >= 2 && (
                <span className="shrink-0 rounded-md bg-emerald-400/20 border border-emerald-300/50 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black text-emerald-200 tabular-nums">
                  ۲× قدرت نژادی ☯️
                </span>
              )}
              {daoCombatBonusPercent > 0 && (
                <span className="shrink-0 rounded-md bg-amber-400/20 border border-amber-300/45 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black text-amber-200 tabular-nums">
                  +{daoCombatBonusPercent.toLocaleString('fa-IR')}٪ ⚔️
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* فضای میانی کاملاً آزاد برای لمس زمین سه‌بعدی نبرد + لاگ زنده بدون همپوشانی */}
      <div className="flex-1 min-h-0 pointer-events-none flex flex-col justify-end items-start py-1.5 overflow-hidden">
        {recentLogs.length > 0 && (
          <div
            aria-live="polite"
            className="pointer-events-none w-48 sm:w-64 max-w-[62vw] sm:max-w-[260px] max-h-24 sm:max-h-36 overflow-hidden rounded-xl bg-slate-950/65 border border-white/15 px-2.5 py-1.5 shadow-xl"
          >
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-300/90 border-b border-white/10 pb-1">
              <span>گزارش زنده نبرد</span>
              <span className="tabular-nums text-[9px] text-amber-300/85">
                {recentLogs.length.toLocaleString('fa-IR')}/۵
              </span>
            </div>
            <ul className="flex flex-col gap-1">
              {recentLogs.map((entry) => (
                <li
                  key={entry.id}
                  className={`animate-fade-in text-[10px] sm:text-[11px] leading-snug font-medium truncate ${getBattleLogToneClass(
                    entry.tone,
                  )}`}
                >
                  {entry.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* بخش پایین: چینش دو ردیف مجزای عمودی برای آیکون‌های قهرمانان و دکمه‌های اکشن */}
      <div className="w-full max-w-xl mx-auto pointer-events-none flex flex-col gap-2 items-center shrink-0">
        {/* دکمه آیکونی چینش خودکار بهترین تیم */}
        {onAutoSelectBestTeam && heroes.length > 0 && (
          <button
            type="button"
            onClick={onAutoSelectBestTeam}
            disabled={disabledActions && !isPreparing}
            aria-label="چینش خودکار بهترین تیم"
            className="pointer-events-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-l from-amber-500/30 via-yellow-500/25 to-orange-500/30 hover:from-amber-500/45 hover:to-orange-500/45 border border-amber-300/60 text-amber-100 text-[11px] sm:text-xs font-extrabold shadow-lg active:scale-95 transition-all duration-150 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0 fill-amber-300/80" />
            <span>چینش خودکار بهترین تیم ⚡</span>
          </button>
        )}

        {/* ردیف اسکرول افقی آواتار قهرمانان */}
        {heroes.length > 0 && (
          <div className="pointer-events-auto w-fit max-w-full rounded-2xl bg-slate-950/70 border border-white/15 px-2.5 sm:px-3 py-1.5 shadow-xl">
            <div className="flex overflow-x-auto gap-1.5 sm:gap-2 no-scrollbar items-center py-0.5 px-0.5">
              {heroes.map((hero, index) => {
                const heroId = String(hero?.id ?? `hero-${index}`);
                const heroName =
                  typeof hero?.name === 'string' && hero.name.trim().length > 0
                    ? hero.name
                    : `قهرمان ${index + 1}`;
                const heroClass =
                  typeof hero?.heroClass === 'string' && hero.heroClass.trim().length > 0
                    ? hero.heroClass
                    : typeof hero?.role === 'string' && hero.role.trim().length > 0
                      ? hero.role
                      : 'warrior';
                const visualProfile = createHeroVisualProfile({
                  id: heroId,
                  race: hero.race ?? '',
                  heroClass,
                  role: hero.role,
                  rarity: hero.rarity ?? 'common',
                });
                const isSelected = selectedHeroId === heroId;
                const isInSquad =
                  !selectedSquadIds || selectedSquadIds.includes(heroId);

                const mappedHp = heroHpMap?.[heroId];
                const rawHp = mappedHp?.hp ?? hero?.hp;
                const rawMaxHp = mappedHp?.maxHp ?? hero?.maxHp;
                const hasHpInfo =
                  typeof rawHp === 'number' && typeof rawMaxHp === 'number' && rawMaxHp > 0;
                const isFallen = hasHpInfo && rawHp <= 0;
                const heroHpPct = hasHpInfo ? clampHpPercent(rawHp, rawMaxHp) : 100;

                return (
                  <button
                    key={heroId}
                    type="button"
                    onClick={() => onSelectHero(heroId)}
                    aria-label={`انتخاب ${heroName}`}
                    aria-pressed={isSelected}
                    title={`${heroName}${typeof hero.power === 'number' ? ` • قدرت ${hero.power}` : ''}`}
                    className={`relative shrink-0 flex flex-col items-center gap-0.5 rounded-xl px-1 py-0.5 transition-all duration-150 focus-visible:outline-none cursor-pointer ${
                      isFallen
                        ? 'opacity-45 grayscale cursor-not-allowed'
                        : isPreparing && !isInSquad
                          ? 'opacity-70 hover:opacity-100 active:scale-95'
                          : 'active:scale-95'
                    }`}
                  >
                    <div className="relative flex items-center justify-center p-0.5">
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full animate-pulse shadow-[0_0_16px_3px_rgba(251,191,36,0.85),0_0_26px_6px_rgba(245,158,11,0.45)]"
                        />
                      )}
                      <div
                        className={`relative w-10 h-10 sm:w-12 sm:h-12 rounded-full overflow-hidden bg-slate-900/85 transition-transform duration-150 ${
                          isSelected
                            ? 'scale-105 shadow-[0_0_12px_rgba(251,191,36,0.7)]'
                            : isPreparing && isInSquad
                              ? 'border border-emerald-400/60 hover:border-amber-200/80'
                              : 'border border-white/20 hover:border-amber-200/70'
                        }`}
                      >
                        <HeroAvatar
                          gender={inferHeroGender(heroName, heroId)}
                          heroClass={resolveHeroClassKey(heroClass)}
                          raceColor={visualProfile.armorColor || resolveHeroRaceColor(hero)}
                          accentColor={visualProfile.accentColor}
                          visualProfile={visualProfile}
                          className="w-full h-full"
                          title={heroName}
                        />
                      </div>
                      {typeof hero.level === 'number' && hero.level > 0 && (
                        <span className="pointer-events-none absolute -top-0.5 -left-0.5 rounded-full bg-slate-950/90 border border-amber-300/45 px-1 text-[9px] font-bold text-amber-200 tabular-nums leading-tight">
                          {hero.level}
                        </span>
                      )}
                      {(heroMultipliers?.[heroId] ?? 1) >= 2 && (
                        <span
                          title="تقویت ۲× قانون دائو"
                          className="pointer-events-none absolute -bottom-0.5 -right-0.5 rounded-full bg-emerald-950/95 border border-emerald-300/75 px-1 text-[8px] font-black text-emerald-200 tabular-nums leading-tight shadow"
                        >
                          ۲×
                        </span>
                      )}
                    </div>

                    <span
                      className={`max-w-[56px] truncate text-[9px] sm:text-[10px] font-semibold leading-tight ${
                        isSelected ? 'text-amber-200' : 'text-slate-200/85'
                      }`}
                    >
                      {heroName}
                    </span>

                    {hasHpInfo && (
                      <div className="w-10 h-1 rounded-full bg-slate-900/90 overflow-hidden border border-white/10">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            heroHpPct > 40 ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                          style={{ width: `${heroHpPct}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ردیف ۴ دکمه عملیات نبرد با شرح ۱ خطی فارسی، انرژی و زمان بازیابی مهارت */}
        {(() => {
          const safeMaxEnergy = Math.max(1, Number.isFinite(battleMaxEnergy) ? battleMaxEnergy : 100);
          const safeEnergy = Math.max(0, Math.min(safeMaxEnergy, Number.isFinite(battleEnergy) ? Math.round(battleEnergy) : 0));
          const safeCost = Math.max(1, Number.isFinite(skillEnergyCost) ? Math.round(skillEnergyCost) : 35);
          const safeCd = Math.max(0, Number.isFinite(skillCooldownTurns) ? Math.round(skillCooldownTurns) : 0);
          const skillBlocked = !isPreparing && (safeCd > 0 || safeEnergy < safeCost);
          const energyPct = Math.round((safeEnergy / safeMaxEnergy) * 100);
          const attackMeta = BATTLE_ACTION_DESCRIPTORS.attack;
          const skillMeta = BATTLE_ACTION_DESCRIPTORS.skill;
          const defendMeta = BATTLE_ACTION_DESCRIPTORS.defend;
          const retreatMeta = BATTLE_ACTION_DESCRIPTORS.retreat;

          return (
            <div className="pointer-events-auto w-full max-w-[96vw] sm:max-w-xl flex flex-col items-center gap-1">
              {!isPreparing && (
                <div className="w-full max-w-xs flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-slate-950/75 border border-amber-400/25 text-[9px] sm:text-[10px] font-bold text-amber-200">
                  <span className="shrink-0 whitespace-nowrap">انرژی مهارت</span>
                  <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        safeEnergy >= safeCost ? 'bg-amber-400' : 'bg-rose-400'
                      }`}
                      style={{ width: `${energyPct}%` }}
                    />
                  </div>
                  <span dir="ltr" className="tabular-nums shrink-0 text-[9px]">
                    {safeEnergy}/{safeMaxEnergy}
                  </span>
                </div>
              )}

              <div className="w-full grid grid-cols-4 gap-1.5 sm:gap-2 px-2 py-1.5 sm:px-3 rounded-2xl bg-slate-950/75 border border-white/15 shadow-xl">
                <button
                  type="button"
                  onClick={onAttack}
                  disabled={disabledActions}
                  aria-label={attackMeta.labelFa}
                  title={attackMeta.tooltipFa}
                  className="group min-w-[44px] min-h-[44px] flex flex-col items-center justify-start gap-0.5 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none cursor-pointer"
                >
                  <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-rose-500/25 border border-rose-300/45 group-hover:bg-rose-500/40 group-hover:border-rose-200 group-active:scale-95 transition-all duration-150 flex items-center justify-center text-lg sm:text-xl shadow-md">
                    ⚔️
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-rose-100 whitespace-nowrap leading-tight">
                    {attackMeta.labelFa}
                  </span>
                  <span className="text-[8px] sm:text-[9px] text-rose-200/80 text-center leading-tight line-clamp-1">
                    {attackMeta.shortHintFa}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onSpecialSkill}
                  disabled={disabledActions || skillBlocked}
                  aria-label={skillMeta.labelFa}
                  title={
                    safeCd > 0
                      ? `${skillMeta.tooltipFa} (بازیابی: ${safeCd} نوبت)`
                      : `${skillMeta.tooltipFa} (مصرف: ${safeCost} انرژی)`
                  }
                  className="group relative min-w-[44px] min-h-[44px] flex flex-col items-center justify-start gap-0.5 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none cursor-pointer"
                >
                  <span className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-amber-500/25 border border-amber-300/45 group-hover:bg-amber-500/40 group-hover:border-amber-200 group-active:scale-95 transition-all duration-150 flex items-center justify-center text-lg sm:text-xl shadow-md">
                    ✨
                    {!isPreparing && safeCd > 0 && (
                      <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] rounded-full bg-slate-950 border border-amber-300/70 px-1 text-[9px] font-black text-amber-200 flex items-center justify-center tabular-nums">
                        {safeCd.toLocaleString('fa-IR')}
                      </span>
                    )}
                    {!isPreparing && safeCd === 0 && (
                      <span className="absolute -bottom-1 -left-1 rounded-full bg-amber-950/95 border border-amber-300/60 px-1 text-[8px] font-black text-amber-200 tabular-nums leading-tight">
                        {safeCost.toLocaleString('fa-IR')}⚡
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-amber-100 whitespace-nowrap leading-tight">
                    {skillMeta.labelFa}
                  </span>
                  <span className="text-[8px] sm:text-[9px] text-amber-200/80 text-center leading-tight line-clamp-1">
                    {safeCd > 0
                      ? `بازیابی ${safeCd.toLocaleString('fa-IR')} نوبت`
                      : skillMeta.shortHintFa}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onDefend}
                  disabled={disabledActions}
                  aria-label={defendMeta.labelFa}
                  title={defendMeta.tooltipFa}
                  className="group min-w-[44px] min-h-[44px] flex flex-col items-center justify-start gap-0.5 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none cursor-pointer"
                >
                  <span
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border group-active:scale-95 transition-all duration-150 flex items-center justify-center text-lg sm:text-xl shadow-md ${
                      isDefendActive
                        ? 'bg-sky-400/45 border-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.6)]'
                        : 'bg-sky-500/25 border-sky-300/45 group-hover:bg-sky-500/40 group-hover:border-sky-200'
                    }`}
                  >
                    🛡️
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-sky-100 whitespace-nowrap leading-tight">
                    {defendMeta.labelFa}
                  </span>
                  <span className="text-[8px] sm:text-[9px] text-sky-200/80 text-center leading-tight line-clamp-1">
                    {defendMeta.shortHintFa}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onRetreat}
                  aria-label={retreatMeta.labelFa}
                  title={retreatMeta.tooltipFa}
                  className="group min-w-[44px] min-h-[44px] flex flex-col items-center justify-start gap-0.5 focus-visible:outline-none cursor-pointer"
                >
                  <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-700/55 border border-white/25 group-hover:bg-slate-600/70 group-hover:border-white/50 group-active:scale-95 transition-all duration-150 flex items-center justify-center text-lg sm:text-xl shadow-md">
                    🏳️
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-bold text-slate-200 whitespace-nowrap leading-tight">
                    {retreatMeta.labelFa}
                  </span>
                  <span className="text-[8px] sm:text-[9px] text-slate-300/85 text-center leading-tight line-clamp-1">
                    {retreatMeta.shortHintFa}
                  </span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

export default BattleHUD;


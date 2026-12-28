import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownWideNarrow, ArrowRight, ArrowUpNarrowWide, BookOpen, Briefcase, Lock, ScrollText, Sparkles, Swords, X } from 'lucide-react';
import { auth } from '../../firebase';
import {
  loadHeroSkillsStateFromSave,
  unlockHeroSkillInSave,
} from '../services/gameService';
import {
  buildHeroBirthStory,
  calculateArmyRoleContributions,
  formatCountdownClock,
  formatUpgradeDurationLabelFa,
  getDefaultHeroAbility,
  getHeroLevel,
  getHeroMaxLevel,
  getHeroRemainingUpgradeMs,
  getHeroRoleContribution,
  getHeroUpgradeDurationMs,
  getInstantUpgradeDiamondCost,
  HERO_LEVEL_UP_ENERGY_COST,
  HERO_LEVEL_UP_WISDOM_COST,
  isHeroUpgrading,
  resolveHeroRole,
} from '../data/heroes';
import type {
  Hero,
  HeroRarity,
  HeroRole,
  NativeCityRelationStatus,
  PlanetState,
  SeedSkin,
  TamedBeastItem,
} from '../types/game';
import {
  getNativeHeroRecruitCost,
  getPlanetEcosystem,
  type NativeCitySpec,
} from '../data/planetLore';
import {
  HERO_CLASS_RENDERERS,
  HeroAvatar,
  inferHeroGender,
  resolveHeroClassKey,
} from './HeroAvatar';
import { HeroCard, type HeroModalTab } from './HeroCard';
import { HeroSkillTree } from './HeroSkillTree';
import { HeroStoryModal } from './HeroStoryModal';

const HeroTraining3DModal = React.lazy(() =>
  import('./HeroTraining3DModal').then((m) => ({ default: m.HeroTraining3DModal })),
);
import { resolveHeroDisplayRaceProfile } from '../utils/heroRaceSyncEngine';
import { buildHeroStoryProfile } from '../utils/heroStoryAndTrainingEngine';
import { formatHeroStoryModalViewModel } from '../utils/heroStoryModalViewModel';
import { createHeroVisualProfile } from '../utils/heroVisualProfile';
import {
  isDirectBackdropClick,
  resolveHeroDashboardModalState,
} from './heroDashboardModalState';
import {
  DAO_BUFF_LABELS,
  DAO_CATEGORY_LABELS,
  DAO_TIER_LABELS,
  getBattleDaoDomainSummary,
  getHeroDaoAlignmentBonus,
  getHeroEmpoweringDaoLaws,
} from '../data/daoLaws';

type HeroWithSkills = Hero & { unlockedSkills?: string[] };
type HeroDetailsTab = HeroModalTab | 'skills';

interface HeroDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenBattle?: () => void;
  onLevelUpHero?: (hero: Hero) => void;
  onInstantFinishUpgrade?: (hero: Hero) => void;
  onRecruitNativeHero?: (city: NativeCitySpec) => { ok: boolean; error?: string };
  onHeroSkillsSynced?: (patch: {
    heroes: Hero[];
    wisdom?: number;
    saveRevision?: number;
    updatedAt?: string;
  }) => void;
  onStoryModalOpenChange?: (isOpen: boolean) => void;
  heroes: Hero[];
  planet: PlanetState;
  seedSkin: SeedSkin;
  gold?: number;
  diamonds?: number;
  maxHeroes?: number;
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  nativeRaceSoldiers?: Record<string, number>;
  tamedBeasts?: TamedBeastItem[];
  comprehendedDaos?: Record<string, number>;
  iranShahrMythicSummary?: {
    readonly deployedCount: number;
    readonly totalAttackBonus: number;
    readonly totalDefenseBonus: number;
    readonly totalWisdomBonus: number;
    readonly combatPowerMultiplierPercent: number;
    readonly deployedNamesFa: readonly string[];
  } | null;
  onOpenIranShahrMythicHeroes?: () => void;
}

const RARITY_LABELS: Record<HeroRarity, string> = {
  common: 'معمولی',
  rare: 'کمیاب',
  epic: 'حماسی',
  legendary: 'افسانه‌ای',
  mythic: 'اسطوره‌ای',
};

const ROLE_FILTER_OPTIONS: Array<{ key: 'all' | HeroRole; label: string }> = [
  { key: 'all', label: 'همه نقش‌ها' },
  { key: 'warrior', label: 'جنگجو (قدرت)' },
  { key: 'researcher', label: 'محقق (دانش)' },
  { key: 'mage', label: 'جادوگر (انرژی)' },
  { key: 'guardian', label: 'محافظ (جمعیت)' },
];

export const HeroDashboard: React.FC<HeroDashboardProps> = ({
  isOpen,
  onClose,
  onOpenBattle,
  onLevelUpHero,
  onInstantFinishUpgrade,
  onRecruitNativeHero,
  onHeroSkillsSynced,
  onStoryModalOpenChange,
  heroes,
  planet,
  seedSkin,
  gold = 0,
  diamonds = 0,
  maxHeroes = 100,
  nativeCityStatuses = {},
  nativeRaceSoldiers = {},
  tamedBeasts = [],
  comprehendedDaos,
  iranShahrMythicSummary = null,
  onOpenIranShahrMythicHeroes,
}) => {
  const [selectedHero, setSelectedHero] = useState<Hero | null>(null);
  const [modalTab, setModalTab] = useState<HeroDetailsTab>('story');
  const [isTraining3DOpen, setIsTraining3DOpen] = useState(false);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [storyModalHero, setStoryModalHero] = useState<Hero | null>(null);
  const [roleFilter, setRoleFilter] = useState<'all' | HeroRole>('all');
  const [sortOrder, setSortOrder] = useState<'power_desc' | 'power_asc'>('power_desc');
  const [recruitFeedback, setRecruitFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [heroSkillOverrides, setHeroSkillOverrides] = useState<
    Record<string, { xp?: number; unlockedSkills?: string[] }>
  >({});
  const [fetchedComprehendedDaos, setFetchedComprehendedDaos] = useState<Record<string, number>>({});
  const [wisdomSpent, setWisdomSpent] = useState<number>(0);
  const [isUnlockingSkill, setIsUnlockingSkill] = useState<boolean>(false);
  const [skillFeedback, setSkillFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const heroesRef = useRef<Hero[]>(heroes);
  heroesRef.current = heroes;
  const onHeroSkillsSyncedRef = useRef(onHeroSkillsSynced);
  onHeroSkillsSyncedRef.current = onHeroSkillsSynced;

  const handleOpenHeroStory = useCallback(
    (hero: Hero) => {
      setStoryModalHero(hero);
      setIsStoryModalOpen(true);
      onStoryModalOpenChange?.(true);
    },
    [onStoryModalOpenChange],
  );

  const handleCloseHeroStory = useCallback(() => {
    setIsStoryModalOpen(false);
    setStoryModalHero(null);
    onStoryModalOpenChange?.(false);
  }, [onStoryModalOpenChange]);

  const ecosystemCities = useMemo(
    () => getPlanetEcosystem(planet.seedId).nativeCities,
    [planet.seedId],
  );

  useEffect(() => {
    if (!isOpen) {
      setSelectedHero(null);
      setIsTraining3DOpen(false);
      setIsStoryModalOpen(false);
      setStoryModalHero(null);
      onStoryModalOpenChange?.(false);
      setRecruitFeedback(null);
      setSkillFeedback(null);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isStoryModalOpen) {
          handleCloseHeroStory();
        } else if (isTraining3DOpen) {
          setIsTraining3DOpen(false);
          setSelectedHero(null);
        } else if (selectedHero) {
          setSelectedHero(null);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedHero, isTraining3DOpen, isStoryModalOpen, handleCloseHeroStory, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    let isCancelled = false;
    const saveId = `save_${currentUser.uid}`;

    const syncSkillsFromFirestore = async () => {
      try {
        const remoteState = await loadHeroSkillsStateFromSave(saveId);
        if (isCancelled || !remoteState) return;
        if (remoteState.comprehendedDaos) {
          setFetchedComprehendedDaos(remoteState.comprehendedDaos);
        }

        const remoteById = new Map<string, HeroWithSkills>();
        for (const item of remoteState.heroes as HeroWithSkills[]) {
          if (item?.id) {
            remoteById.set(item.id, item);
          }
        }

        let hasNewerSkillsFromRemote = false;
        const nextOverrides: Record<string, { xp?: number; unlockedSkills?: string[] }> = {};
        const mergedHeroes: Hero[] = heroesRef.current.map((localHero) => {
          const remoteHero = remoteById.get(localHero.id);
          if (!remoteHero) return localHero;
          const localSkills = Array.isArray(localHero.unlockedSkills)
            ? localHero.unlockedSkills
            : [];
          const remoteSkills = Array.isArray(remoteHero.unlockedSkills)
            ? remoteHero.unlockedSkills
            : [];
          const mergedSkills = Array.from(new Set([...localSkills, ...remoteSkills]));
          if (mergedSkills.length > localSkills.length) {
            hasNewerSkillsFromRemote = true;
            nextOverrides[localHero.id] = {
              unlockedSkills: mergedSkills,
            };
            return {
              ...localHero,
              unlockedSkills: mergedSkills,
            };
          }
          return localHero;
        });

        setHeroSkillOverrides(nextOverrides);
        if (hasNewerSkillsFromRemote) {
          onHeroSkillsSyncedRef.current?.({
            heroes: mergedHeroes,
            saveRevision: remoteState.saveRevision,
            updatedAt: remoteState.updatedAt,
          });
        }
      } catch (error) {
        console.warn('[HeroDashboard] Background hero skills sync failed:', {
          saveId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    };

    void syncSkillsFromFirestore();
    return () => {
      isCancelled = true;
    };
  }, [isOpen]);

  const roleCounts = useMemo(() => {
    const counts: Record<'all' | HeroRole, number> = {
      all: heroes.length,
      warrior: 0,
      researcher: 0,
      mage: 0,
      guardian: 0,
    };
    for (const hero of heroes) {
      const role = resolveHeroRole(hero.heroClass, hero.role);
      counts[role] += 1;
    }
    return counts;
  }, [heroes]);

  const filteredAndSortedHeroes = useMemo(() => {
    const filtered =
      roleFilter === 'all'
        ? heroes
        : heroes.filter((hero) => resolveHeroRole(hero.heroClass, hero.role) === roleFilter);

    return [...filtered].sort((a, b) =>
      sortOrder === 'power_desc' ? b.power - a.power : a.power - b.power,
    );
  }, [heroes, roleFilter, sortOrder]);

  const armyContributions = useMemo(
    () => calculateArmyRoleContributions(heroes),
    [heroes],
  );

  const resolvedHeroes = useMemo<HeroWithSkills[]>(
    () =>
      heroes.map((hero) => {
        const base = hero as HeroWithSkills;
        const override = heroSkillOverrides[hero.id];
        if (!override) return base;
        return {
          ...base,
          xp: override.xp !== undefined ? override.xp : base.xp,
          unlockedSkills:
            override.unlockedSkills !== undefined ? override.unlockedSkills : base.unlockedSkills,
        };
      }),
    [heroes, heroSkillOverrides],
  );

  const totalArmyPower = heroes.reduce((sum, hero) => sum + hero.power, 0);
  const populationVariable = seedSkin.variables.population;
  const availableWisdom = Math.max(0, planet.resources.wisdom - wisdomSpent);
  const canAffordLevelUp =
    planet.resources.energy >= HERO_LEVEL_UP_ENERGY_COST &&
    availableWisdom >= HERO_LEVEL_UP_WISDOM_COST;

  const activeSelectedHero: HeroWithSkills | null = selectedHero
    ? resolvedHeroes.find((h) => h.id === selectedHero.id) ?? (selectedHero as HeroWithSkills)
    : null;
  const activeHeroVisualProfile = useMemo(
    () => activeSelectedHero ? createHeroVisualProfile(activeSelectedHero) : null,
    [
      activeSelectedHero?.id,
      activeSelectedHero?.race,
      activeSelectedHero?.heroClass,
      activeSelectedHero?.role,
      activeSelectedHero?.rarity,
    ],
  );
  const selectedAbility = activeSelectedHero
    ? activeSelectedHero.ability || getDefaultHeroAbility(activeSelectedHero.seedId)
    : '';
  const selectedClassKey = activeSelectedHero
    ? resolveHeroClassKey(activeSelectedHero.heroClass)
    : 'mage';
  const selectedArchetype = HERO_CLASS_RENDERERS[selectedClassKey]?.labelFa ?? 'جادوگر';
  const effectiveComprehendedDaos = comprehendedDaos ?? fetchedComprehendedDaos;
  const daoDomainSummary = useMemo(
    () => getBattleDaoDomainSummary(effectiveComprehendedDaos),
    [effectiveComprehendedDaos],
  );

  const selectedRoleContribution = activeSelectedHero
    ? getHeroRoleContribution(activeSelectedHero)
    : null;

  const selectedHeroEmpoweringDaos = useMemo(() => {
    if (!activeSelectedHero) return null;
    const heroRole = resolveHeroRole(activeSelectedHero.heroClass, activeSelectedHero.role);
    return getHeroEmpoweringDaoLaws({
      heroClassKey: heroRole,
      heroPower: activeSelectedHero.power,
      heroRace: activeSelectedHero.race,
      heroSeedId: activeSelectedHero.seedId,
      comprehendedDaos: effectiveComprehendedDaos,
    });
  }, [activeSelectedHero, effectiveComprehendedDaos]);

  const handleUnlockSkill = async (
    skillId: string,
    cost: number,
    costType: 'xp' | 'wisdom',
  ) => {
    if (!activeSelectedHero || isUnlockingSkill) return;

    const currentUnlocked = Array.isArray(activeSelectedHero.unlockedSkills)
      ? activeSelectedHero.unlockedSkills
      : [];
    if (currentUnlocked.includes(skillId)) return;

    const currentHeroXp = activeSelectedHero.xp ?? 0;
    if (costType === 'xp' && currentHeroXp < cost) {
      setSkillFeedback({
        ok: false,
        text: 'تجربه (XP) این قهرمان برای آزادسازی مهارت کافی نیست.',
      });
      return;
    }
    if (costType === 'wisdom' && availableWisdom < cost) {
      setSkillFeedback({
        ok: false,
        text: 'خرد سیاره برای آزادسازی این مهارت کافی نیست.',
      });
      return;
    }

    const currentUser = auth.currentUser;
    const isOfflineNow =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!currentUser || isOfflineNow) {
      const nextHeroXp =
        costType === 'xp' ? Math.max(0, currentHeroXp - cost) : currentHeroXp;
      const nextUnlockedSkills = Array.from(new Set([...currentUnlocked, skillId]));
      const nextWisdom =
        costType === 'wisdom' ? Math.max(0, availableWisdom - cost) : availableWisdom;
      const updatedHeroes = resolvedHeroes.map((heroItem) =>
        heroItem.id === activeSelectedHero.id
          ? {
              ...heroItem,
              xp: nextHeroXp,
              unlockedSkills: nextUnlockedSkills,
            }
          : heroItem,
      );

      setHeroSkillOverrides((prev) => ({
        ...prev,
        [activeSelectedHero.id]: {
          xp: nextHeroXp,
          unlockedSkills: nextUnlockedSkills,
        },
      }));

      if (onHeroSkillsSynced) {
        onHeroSkillsSynced({
          heroes: updatedHeroes,
          wisdom: nextWisdom,
          saveRevision: Date.now(),
          updatedAt: new Date().toISOString(),
        });
        setWisdomSpent(0);
      } else if (costType === 'wisdom') {
        setWisdomSpent((prev) => prev + cost);
      }

      setSkillFeedback({
        ok: true,
        text: 'مهارت با موفقیت آزاد شد و به‌صورت محلی ذخیره گردید.',
      });
      return;
    }

    const saveId = `save_${currentUser.uid}`;

    setIsUnlockingSkill(true);
    setSkillFeedback(null);

    try {
      const result = await unlockHeroSkillInSave({
        saveId,
        heroId: activeSelectedHero.id,
        skillId,
        cost,
        costType,
        fallbackHeroes: resolvedHeroes,
        currentHeroXp,
        currentUnlockedSkills: currentUnlocked,
        availableWisdom,
      });

      setHeroSkillOverrides((prev) => ({
        ...prev,
        [activeSelectedHero.id]: {
          xp: result.nextHeroXp,
          unlockedSkills: result.nextUnlockedSkills,
        },
      }));

      if (onHeroSkillsSynced) {
        onHeroSkillsSynced({
          heroes: result.updatedHeroes,
          wisdom: result.nextWisdom,
          saveRevision: result.saveRevision,
          updatedAt: result.updatedAt,
        });
        setWisdomSpent(0);
      } else if (costType === 'wisdom') {
        setWisdomSpent((prev) => prev + cost);
      }

      setSkillFeedback({
        ok: true,
        text: 'مهارت با موفقیت آزاد شد و در Firestore ذخیره گردید.',
      });
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : '';
      const friendlyMessage =
        rawMessage && !rawMessage.startsWith('{')
          ? rawMessage
          : 'خطا در ذخیره مهارت در سرور. لطفاً دوباره تلاش کنید.';
      setSkillFeedback({
        ok: false,
        text: friendlyMessage,
      });
    } finally {
      setIsUnlockingSkill(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="hero-dashboard-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="fixed inset-0 z-50 min-h-[100dvh] w-full overflow-y-auto overscroll-contain flex flex-col items-start justify-start p-2 sm:p-4 pb-20 landscape:pb-16 bg-[#05030a]/85 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hero-dashboard-title"
          onClick={(event) => {
            if (isDirectBackdropClick(event)) onClose();
          }}
        >
          <motion.div
            key="hero-dashboard-panel"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-4xl mx-auto mt-3 mb-20 landscape:mb-16 flex flex-col bg-[#0e061b] border-[3px] border-[#05030a] ring-2 ring-amber-400/55 rounded-2xl shadow-[8px_8px_0px_#05030a,0_24px_60px_rgba(88,28,135,0.65)]"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="px-4 sm:px-6 pt-6 pb-4 bg-gradient-to-l from-[#240e47] via-[#130726] to-[#0b0414] border-b-2 border-amber-400/35 rounded-t-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 id="hero-dashboard-title" className="text-lg sm:text-xl font-extrabold text-amber-200 drop-shadow-[1px_2px_0_#05030a]">
              ارتش و شورای متخصصان {planet.name}
            </h2>
            <p className="text-xs text-purple-200/80">
              قهرمانان زنده علاوه بر رزم، بر اساس نقش شغلی خود در هر سال (هر ۱۵ ثانیه) به رشد سیاره کمک می‌کنند
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenBattle && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBattle();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-[#05030a] bg-amber-400 hover:bg-amber-300 border-2 border-[#05030a] rounded-lg shadow-[3px_3px_0px_#05030a] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>حمله به حریف</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="بازگشت به سیاره"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-amber-100 bg-[#1f0e3d] hover:bg-[#2d1657] border-2 border-purple-400/50 rounded-lg shadow-[3px_3px_0px_#05030a] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
              <span>بازگشت به سیاره</span>
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 bg-[#150929] border-b-2 border-purple-500/25 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-0.5">
              <div className="text-[11px] sm:text-xs text-purple-200/75">
                جمعیت ({populationVariable.name})
              </div>
              <div className="text-base sm:text-lg font-extrabold text-amber-100 tabular-nums">
                {planet.resources.population}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[11px] sm:text-xs text-purple-200/75">قدرت کل ارتش</div>
              <div className="text-base sm:text-lg font-extrabold text-amber-400 tabular-nums">
                {totalArmyPower}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[11px] sm:text-xs text-purple-200/75">ظرفیت قهرمانان</div>
              <div className="text-base sm:text-lg font-extrabold text-purple-100 tabular-nums">
                {heroes.length} / {maxHeroes}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="text-[11px] sm:text-xs text-cyan-200/80">موجودی الماس</div>
              <div className="text-base sm:text-lg font-extrabold text-cyan-300 tabular-nums">
                💎 {diamonds}
              </div>
            </div>
          </div>

          {iranShahrMythicSummary && (
            <div
              data-testid="hero-dashboard-iranshahr-mythic-banner"
              className="p-2.5 rounded-xl bg-[#071929] border border-amber-400/45 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-extrabold text-amber-200 flex flex-wrap items-center gap-1.5">
                  <span>قهرمانان اسطوره‌ای ایران‌شهر فعال:</span>
                  <span className="text-teal-200 tabular-nums">
                    {iranShahrMythicSummary.deployedCount.toLocaleString('fa-IR')} / ۳
                  </span>
                  {iranShahrMythicSummary.combatPowerMultiplierPercent > 0 && (
                    <span className="text-emerald-300 tabular-nums">
                      (+{iranShahrMythicSummary.combatPowerMultiplierPercent.toLocaleString('fa-IR')}٪ قدرت نبرد)
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 tabular-nums">
                  {iranShahrMythicSummary.deployedNamesFa.length > 0
                    ? `${iranShahrMythicSummary.deployedNamesFa.join(' · ')} — `
                    : ''}
                  حمله +{iranShahrMythicSummary.totalAttackBonus.toLocaleString('fa-IR')} · دفاع +
                  {iranShahrMythicSummary.totalDefenseBonus.toLocaleString('fa-IR')} · خرد +
                  {iranShahrMythicSummary.totalWisdomBonus.toLocaleString('fa-IR')}
                </div>
              </div>
              {onOpenIranShahrMythicHeroes && (
                <button
                  type="button"
                  onClick={onOpenIranShahrMythicHeroes}
                  className="min-h-[44px] min-w-[44px] px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-100 hover:bg-amber-500/30 font-bold whitespace-nowrap cursor-pointer"
                >
                  کارت اسطوره‌ها
                </button>
              )}
            </div>
          )}

          {/* بازده سالانه نقش‌های شغلی قهرمانان */}
          <div className="p-2.5 rounded-xl bg-[#0b0416]/90 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-extrabold text-emerald-300">
              <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>مجموع کمک شغلی قهرمانان در هر سال:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-bold tabular-nums">
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-400/30 text-amber-200">
                جادوگران: +{armyContributions.energy} {seedSkin.variables.energy.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-400/30 text-emerald-300">
                محافظان: +{armyContributions.population} {seedSkin.variables.population.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-400/30 text-rose-300">
                جنگجویان: +{armyContributions.power} {seedSkin.variables.power.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-purple-950/80 border border-purple-400/30 text-cyan-300">
                محققان: +{armyContributions.wisdom} {seedSkin.variables.wisdom.name}
              </span>
            </div>
          </div>

          {/* نوار فیلتر دسته‌بندی شغلی و مرتب‌سازی قدرت */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {ROLE_FILTER_OPTIONS.map((option) => {
                const isActive = roleFilter === option.key;
                const count = roleCounts[option.key];
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setRoleFilter(option.key)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold border transition-colors ${
                      isActive
                        ? 'bg-amber-400 text-[#05030a] border-[#05030a] shadow-[2px_2px_0px_#05030a]'
                        : 'bg-[#1a0b33] text-purple-100 border-purple-400/40 hover:border-amber-300/60'
                    }`}
                  >
                    {option.label} ({count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === 'power_desc' ? 'power_asc' : 'power_desc'))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold bg-[#1f0e3d] hover:bg-[#2d1657] text-amber-200 border border-amber-400/50 shadow-[2px_2px_0px_#05030a] transition-colors"
            >
              {sortOrder === 'power_desc' ? (
                <>
                  <ArrowDownWideNarrow className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>مرتب‌سازی قدرت: بیشترین به کمترین</span>
                </>
              ) : (
                <>
                  <ArrowUpNarrowWide className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>مرتب‌سازی قدرت: کمترین به بیشترین</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="p-3 sm:p-6 pb-28 w-full flex-1 bg-[#0a0414] rounded-b-2xl space-y-5">
          {/* بخش استخدام قهرمان از نژادهای جذب‌شده (متحد یا فتح‌شده) */}
          <section className="rounded-xl bg-[#120822] border-2 border-cyan-400/40 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-cyan-200">
                  🤝 نیروها و قهرمانان نژادهای جذب‌شده سیاره
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  با اتحاد یا فتح شهرهای بومی، نام نژاد آن‌ها در ارتش شما باز می‌شود و می‌توانید قهرمانان اختصاصی آن‌ها را استخدام کنید.
                </p>
              </div>
              <div className="text-[11px] font-bold text-amber-300 tabular-nums">
                🪙 {gold.toLocaleString('fa-IR')} طلا · 📚 {planet.resources.wisdom.toLocaleString('fa-IR')} {seedSkin.variables.wisdom.name}
              </div>
            </div>

            {recruitFeedback && (
              <div
                className={`px-3 py-2 rounded-lg border text-xs font-bold ${
                  recruitFeedback.ok
                    ? 'bg-emerald-950/75 border-emerald-400/55 text-emerald-200'
                    : 'bg-rose-950/75 border-rose-400/55 text-rose-200'
                }`}
              >
                {recruitFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ecosystemCities.map((city) => {
                const relation = nativeCityStatuses[city.id];
                const isUnlocked = relation === 'allied' || relation === 'conquered';
                const cost = getNativeHeroRecruitCost(city);
                const soldiersCount = nativeRaceSoldiers[city.id] ?? 0;
                const canAfford =
                  isUnlocked &&
                  heroes.length < maxHeroes &&
                  gold >= cost.goldCost &&
                  planet.resources.wisdom >= cost.wisdomCost;

                return (
                  <div
                    key={city.id}
                    className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                      isUnlocked
                        ? 'bg-[#091426] border-cyan-400/45'
                        : 'bg-[#0b0614]/80 border-slate-700/60 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm" aria-hidden="true">
                            {city.icon}
                          </span>
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {city.raceName}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {city.name} · {city.specialty}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border shrink-0 ${
                          relation === 'allied'
                            ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-200'
                            : relation === 'conquered'
                              ? 'bg-amber-950/90 border-amber-400/50 text-amber-200'
                              : 'bg-slate-900 border-slate-600 text-slate-400'
                        }`}
                      >
                        {relation === 'allied'
                          ? 'متحد 🤝'
                          : relation === 'conquered'
                            ? 'فتح‌شده ⚔️'
                            : 'قفل 🔒'}
                      </span>
                    </div>

                    {isUnlocked ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <div className="text-[10px] text-slate-300 tabular-nums space-y-0.5">
                          <div>
                            هزینه قهرمان: {cost.goldCost.toLocaleString('fa-IR')} 🪙 + {cost.wisdomCost.toLocaleString('fa-IR')} 📚
                          </div>
                          {soldiersCount > 0 && (
                            <div className="text-emerald-300 font-bold">
                              سربازان فعال: {soldiersCount.toLocaleString('fa-IR')} نفر
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford || !onRecruitNativeHero}
                          onClick={() => {
                            if (!onRecruitNativeHero) return;
                            const res = onRecruitNativeHero(city);
                            if (res.ok) {
                              setRecruitFeedback({
                                ok: true,
                                text: `قهرمان جدید از نژاد «${city.raceName}» به ارتش شما پیوست و در نبردها آماده رزم است.`,
                              });
                            } else {
                              setRecruitFeedback({
                                ok: false,
                                text: res.error || 'امکان استخدام در این لحظه وجود ندارد.',
                              });
                            }
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors ${
                            canAfford && onRecruitNativeHero
                              ? 'bg-cyan-400 hover:bg-cyan-300 text-[#05030a] border-[#05030a] shadow-[2px_2px_0px_#05030a] cursor-pointer'
                              : 'bg-slate-800 text-slate-400 border-slate-700 cursor-not-allowed'
                          }`}
                        >
                          استخدام قهرمان {city.raceName}
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 pt-1 border-t border-white/5">
                        با فتح یا امضای تفاهمنامه با «{city.name}» باز می‌شود.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {heroes.length === 0 ? (
            <div className="py-12 text-center space-y-2 border-2 border-dashed border-purple-500/40 rounded-xl bg-[#140826]">
              <p className="text-base font-bold text-amber-200">
                هنوز قهرمانی در ارتش شما حضور ندارد
              </p>
              <p className="text-xs text-purple-200/80 max-w-md mx-auto leading-relaxed">
                از طریق کارت‌های رویداد، «{seedSkin.variables.power.name}» یا «{seedSkin.variables.wisdom.name}» سیاره را از ۵۰ عبور دهید تا نخستین قهرمان آزاد شود.
              </p>
            </div>
          ) : filteredAndSortedHeroes.length === 0 ? (
            <div className="py-10 text-center space-y-2 border-2 border-dashed border-purple-500/40 rounded-xl bg-[#140826]">
              <p className="text-sm font-bold text-amber-200">
                قهرمانی با این نقش شغلی در ارتش شما یافت نشد
              </p>
              <button
                type="button"
                onClick={() => setRoleFilter('all')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-400 text-[#05030a]"
              >
                نمایش همه قهرمانان
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 pb-28">
              {filteredAndSortedHeroes.map((hero) => {
                const heroRole = resolveHeroRole(hero.heroClass, hero.role);
                const heroDaoBonus = getHeroDaoAlignmentBonus(
                  heroRole,
                  hero.power,
                  effectiveComprehendedDaos,
                  hero.race,
                  hero.seedId,
                );
                return (
                  <HeroCard
                    key={hero.id}
                    hero={hero}
                    companions={tamedBeasts.filter((b) => b.heroId === hero.id)}
                    onSelect={(targetHero, initialTab) => {
                      if (initialTab === 'story') {
                        handleOpenHeroStory(targetHero);
                        return;
                      }
                      if (initialTab === 'training') {
                        setSelectedHero(targetHero);
                        setIsTraining3DOpen(true);
                        setSkillFeedback(null);
                        return;
                      }
                      const route = resolveHeroDashboardModalState(initialTab ?? 'story');
                      setSelectedHero(targetHero);
                      setModalTab(route.modalTab);
                      setIsTraining3DOpen(route.isTraining3DOpen);
                      setSkillFeedback(null);
                    }}
                    onLevelUp={onLevelUpHero}
                    onInstantFinishUpgrade={onInstantFinishUpgrade}
                    canAffordLevelUp={canAffordLevelUp}
                    diamonds={diamonds}
                    daoAlignmentBonus={heroDaoBonus}
                  />
                );
              })}
            </div>
          )}
        </div>
          </motion.div>

      {/* مودال سرگذشت (داستان) و آموزش ارتقای قدرت‌های قهرمان */}
      <AnimatePresence>
        {!isTraining3DOpen && activeSelectedHero && (() => {
          const heroLvl = getHeroLevel(activeSelectedHero);
          const heroMaxLvl = getHeroMaxLevel(activeSelectedHero);
          const isMaxLvl = heroLvl >= heroMaxLvl;
          const upgradingNow = isHeroUpgrading(activeSelectedHero);
          const remainingMs = getHeroRemainingUpgradeMs(activeSelectedHero);
          const nextDurationMs = getHeroUpgradeDurationMs(heroLvl);
          const instantCost = getInstantUpgradeDiamondCost(activeSelectedHero);
          const nextLevelPower = Math.max(
            activeSelectedHero.power + 1,
            Math.round(activeSelectedHero.power * 1.15),
          );
          const currentRoleContribution =
            selectedRoleContribution ?? getHeroRoleContribution(activeSelectedHero);

          return (
            <motion.div
              key={`hero-detail-${activeSelectedHero.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="fixed inset-0 z-[60] min-h-[100dvh] w-full overflow-y-auto overscroll-contain flex flex-col items-start justify-start p-3 sm:p-5 pb-20 landscape:pb-16 bg-[#05030a]/85 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="hero-backstory-title"
              onClick={(e) => {
                if (isDirectBackdropClick(e)) setSelectedHero(null);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                transition={{ duration: 0.23, ease: [0.22, 1, 0.36, 1] }}
                className="w-full max-w-2xl mx-auto mt-3 mb-20 landscape:mb-16 overflow-y-auto overscroll-contain bg-[#120724] border-[3px] border-[#05030a] ring-2 ring-amber-400/75 rounded-2xl shadow-[8px_8px_0px_#05030a,0_24px_60px_rgba(147,51,234,0.68)]"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(251, 191, 36, 0.08) 1px, transparent 1px), linear-gradient(160deg, #1b0a36 0%, #090312 100%)',
                  backgroundSize: '10px 10px, 100% 100%',
                }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 sm:px-6 py-4 bg-[#1a0b33] border-b-2 border-amber-400/40 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-300">
                    پرونده قهرمان · {RARITY_LABELS[activeSelectedHero.rarity]} · سطح Lv.
                    {heroLvl}/{heroMaxLvl}
                  </div>
                  <h3
                    id="hero-backstory-title"
                    className="text-lg sm:text-xl font-extrabold text-white truncate"
                  >
                    {activeSelectedHero.name} — {activeSelectedHero.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedHero(null)}
                  aria-label="بستن پرونده قهرمان"
                  className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg bg-[#05030a] hover:bg-amber-400 text-amber-300 hover:text-[#05030a] border-2 border-amber-400/60 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* تب‌های سوییچ بین داستان (زندگینامه)، آموزش (ارتقای قدرت‌ها) و درخت مهارت */}
              <div className="px-4 sm:px-6 pt-3 bg-[#140828] border-b border-purple-500/30 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('story');
                    setSkillFeedback(null);
                  }}
                  className={`min-h-[44px] flex-1 py-2 px-3 rounded-t-xl border-t-2 border-x-2 text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    modalTab === 'story'
                      ? 'bg-[#120724] text-amber-300 border-amber-400/80'
                      : 'bg-[#0b0416]/60 text-purple-200/75 border-transparent hover:text-white'
                  }`}
                >
                  <span aria-hidden="true">📖</span>
                  <span>داستان و زندگینامه</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('training');
                    setSkillFeedback(null);
                  }}
                  className={`min-h-[44px] flex-1 py-2 px-3 rounded-t-xl border-t-2 border-x-2 text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    modalTab === 'training'
                      ? 'bg-[#120724] text-cyan-300 border-cyan-400/80'
                      : 'bg-[#0b0416]/60 text-purple-200/75 border-transparent hover:text-white'
                  }`}
                >
                  <span aria-hidden="true">🎓</span>
                  <span>آموزش و ارتقای قدرت‌ها</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalTab('skills');
                    setSkillFeedback(null);
                  }}
                  className={`min-h-[44px] flex-1 py-2 px-3 rounded-t-xl border-t-2 border-x-2 text-xs sm:text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    modalTab === 'skills'
                      ? 'bg-[#120724] text-emerald-300 border-emerald-400/80'
                      : 'bg-[#0b0416]/60 text-purple-200/75 border-transparent hover:text-white'
                  }`}
                >
                  <span>درخت مهارت 🌳</span>
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-[#090312]/90 border-2 border-purple-500/45 rounded-xl p-4 shadow-[4px_4px_0px_#05030a]">
                  <div className="shrink-0 rounded-full p-1 border-2 border-amber-400/80 bg-[#05030a] shadow-[0_0_24px_rgba(147,51,234,0.65)]">
                    <HeroAvatar
                      gender={inferHeroGender(activeSelectedHero.name, activeSelectedHero.id)}
                      heroClass={activeSelectedHero.heroClass}
                      raceColor={activeHeroVisualProfile?.armorColor ?? seedSkin.primaryColor}
                      accentColor={activeHeroVisualProfile?.accentColor ?? seedSkin.accentColor}
                      visualProfile={activeHeroVisualProfile ?? undefined}
                      className="w-24 h-24 sm:w-28 sm:h-28"
                      title={activeSelectedHero.name}
                    />
                  </div>

                  <div className="flex-1 w-full grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-lg bg-[#160a2b] border border-purple-400/30">
                      <div className="text-purple-300/75 text-[11px]">نژاد</div>
                      <div className="font-bold text-amber-100 mt-0.5 truncate">
                        {activeSelectedHero.race}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#160a2b] border border-purple-400/30">
                      <div className="text-purple-300/75 text-[11px]">کلاس و نقش</div>
                      <div className="font-bold text-amber-100 mt-0.5 truncate">
                        {activeSelectedHero.heroClass} ({currentRoleContribution.roleLabelFa})
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#160a2b] border border-purple-400/30">
                      <div className="text-purple-300/75 text-[11px]">سن کنونی</div>
                      <div className="font-extrabold text-amber-300 mt-0.5 tabular-nums">
                        {activeSelectedHero.age ?? 20} سال
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#160a2b] border border-purple-400/30">
                      <div className="text-purple-300/75 text-[11px]">قدرت رزمی</div>
                      <div className="font-extrabold text-amber-300 mt-0.5 tabular-nums flex flex-wrap items-center gap-1.5">
                        <span>⚔️ {activeSelectedHero.power}</span>
                        {selectedHeroEmpoweringDaos?.hasRaceMultiplier2x && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 border border-emerald-300/50 text-[10px] font-black text-emerald-200">
                            ۲× نژاد ☯️
                          </span>
                        )}
                        {selectedHeroEmpoweringDaos && selectedHeroEmpoweringDaos.addedClassPower > 0 && (
                          <span className="text-[11px] font-black text-cyan-300">
                            (+{selectedHeroEmpoweringDaos.addedClassPower.toLocaleString('fa-IR')} ☯️)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="col-span-2 p-2.5 rounded-lg bg-[#0d122b] border border-cyan-400/35 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-bold text-cyan-200">
                        ☯️ قوانین دائوی تقویت‌کننده (نژاد {activeSelectedHero.race} · {currentRoleContribution.roleLabelFa}):
                      </span>
                      {selectedHeroEmpoweringDaos && selectedHeroEmpoweringDaos.empoweringLaws.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1">
                          {selectedHeroEmpoweringDaos.empoweringLaws.slice(0, 3).map((item) => (
                            <span
                              key={item.law.id}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${
                                item.matchesRace
                                  ? 'bg-emerald-950/70 border-emerald-400/55 text-emerald-200'
                                  : 'bg-cyan-950/70 border-cyan-400/45 text-cyan-200'
                              }`}
                            >
                              {item.law.name}
                              {item.matchesRace ? ' (۲×)' : ''}
                            </span>
                          ))}
                          {selectedHeroEmpoweringDaos.empoweringLaws.length > 3 && (
                            <span className="text-[10px] font-bold text-amber-300 tabular-nums">
                              +{(selectedHeroEmpoweringDaos.empoweringLaws.length - 3).toLocaleString('fa-IR')} قانون دیگر
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">
                          هنوز قانون هم‌سویی به ۵۰٪ درک نرسیده است
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {modalTab === 'story' ? (
                  <>
                    {/* دکمه ورود به مودال تمام‌صفحه داستان */}
                    <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-400/20 via-[#1b0a36] to-purple-900/40 border border-amber-300/40 flex flex-wrap items-center justify-between gap-3 shadow-[0_4px_16px_rgba(0,0,0,0.4)]">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-amber-200 flex items-center gap-1.5">
                          <ScrollText className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span>طومار کامل سرگذشت و فصل‌های حماسی</span>
                        </div>
                        <p className="text-[11px] text-amber-100/75 leading-relaxed">
                          مشاهده داستان تولد، آزمون‌های کیهانی و عروج به اسطوره به همراه وضعیت گشایش فصل‌ها
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenHeroStory(activeSelectedHero);
                        }}
                        className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-[#090412] text-xs font-black transition-all shadow-[2px_2px_0px_#05030a] cursor-pointer flex items-center justify-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 motion-reduce:transition-none motion-reduce:transform-none"
                      >
                        <BookOpen className="w-4 h-4" aria-hidden="true" />
                        <span>مطالعه طومار کامل سرگذشت</span>
                      </button>
                    </div>

                    {(() => {
                      const activeRaceProfile = resolveHeroDisplayRaceProfile(activeSelectedHero);
                      const resolvedRaceInput = activeRaceProfile.isCanonical
                        ? activeRaceProfile.raceId
                        : activeSelectedHero.raceId?.trim() || activeSelectedHero.race;
                      const resolvedRole = resolveHeroRole(activeSelectedHero.heroClass, activeSelectedHero.role);
                      const heroStoryProfile = buildHeroStoryProfile({
                        id: activeSelectedHero.id,
                        name: activeSelectedHero.name,
                        raceId: resolvedRaceInput,
                        level: heroLvl,
                        role: resolvedRole,
                      });
                      const heroStoryViewModel = formatHeroStoryModalViewModel(heroStoryProfile, heroLvl);

                      return (
                        <>
                          {/* طومار تبار و سرآغاز */}
                          <section className="space-y-2">
                            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
                              <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <h4>طومار تبار و سرآغاز ({heroStoryViewModel.raceNameFa})</h4>
                            </div>
                            <div className="p-4 rounded-xl bg-gradient-to-br from-[#1d1228] via-[#140b22] to-[#0c0617] border border-amber-300/30 shadow-[4px_4px_0px_#05030a] text-xs sm:text-sm text-amber-100/95 leading-7">
                              {heroStoryViewModel.originSummaryFa}
                            </div>
                          </section>

                          {/* ۳ فصل سرگذشت */}
                          <section className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-200">
                                <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <h4>فصل‌های سرگذشت ({heroStoryProfile.heroName})</h4>
                              </div>
                              <span className="text-xs font-bold text-amber-300/90 tabular-nums">
                                {heroStoryViewModel.progressSummaryFa}
                              </span>
                            </div>

                            <div className="space-y-2.5">
                              {heroStoryViewModel.chapters.map((chapter) =>
                                chapter.isUnlocked ? (
                                  <article
                                    key={chapter.id}
                                    className="rounded-xl border border-amber-300/30 bg-[#160e28]/95 p-3.5 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-xs font-black text-amber-300 tabular-nums">
                                          {chapter.chapterNumberLabelFa}
                                        </span>
                                        <span className="text-slate-500" aria-hidden="true">·</span>
                                        <h5 className="text-xs sm:text-sm font-extrabold text-amber-50 truncate">
                                          {chapter.titleFa}
                                        </h5>
                                      </div>
                                      <span className="text-[11px] font-bold text-emerald-300">
                                        {chapter.statusLabelFa}
                                      </span>
                                    </div>
                                    <p className="text-xs sm:text-sm leading-7 text-slate-200/95">
                                      {chapter.bodyFa || 'در حال حاضر محتوای این فصل آماده نگارش است.'}
                                    </p>
                                  </article>
                                ) : (
                                  <article
                                    key={chapter.id}
                                    aria-label={`${chapter.chapterNumberLabelFa} قفل‌شده`}
                                    className="rounded-xl border border-slate-700/70 bg-[#0b0814]/90 p-3.5 flex items-start justify-between gap-3 opacity-85"
                                  >
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <span className="font-extrabold text-slate-400 tabular-nums">
                                          {chapter.chapterNumberLabelFa}
                                        </span>
                                        <span className="text-slate-600" aria-hidden="true">·</span>
                                        <h5 className="font-bold text-slate-300 truncate">
                                          {chapter.titleFa}
                                        </h5>
                                      </div>
                                      <p className="text-xs font-semibold text-amber-300/85 tabular-nums">
                                        {chapter.lockRequirementFa}
                                      </p>
                                    </div>
                                    <span
                                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-400"
                                      aria-hidden="true"
                                    >
                                      <Lock className="w-3.5 h-3.5" />
                                    </span>
                                  </article>
                                ),
                              )}
                            </div>
                          </section>
                        </>
                      );
                    })()}

                    {/* شغل و بازده سالانه در سیاره */}
                    <div className="p-3.5 rounded-xl bg-[#0d1f1c] border-2 border-emerald-400/55 shadow-[4px_4px_0px_#05030a] flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-bold text-emerald-300">
                          منصب شغلی فعال در سیاره
                        </div>
                        <div className="text-sm sm:text-base font-extrabold text-white">
                          {currentRoleContribution.summaryText}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-400/20 border border-emerald-300/50 text-xs font-extrabold text-emerald-200 shrink-0">
                        فعال در هر تیک زمانی
                      </span>
                    </div>

                    {/* قوانین دائوی تقویت‌کننده بر اساس نژاد و کلاس قهرمان */}
                    <div className="p-3.5 rounded-xl bg-[#10132e] border-2 border-cyan-400/50 shadow-[4px_4px_0px_#05030a] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-xs font-extrabold text-cyan-300 flex items-center gap-1.5">
                            <span>☯️</span>
                            <span>قوانین دائوی تقویت‌کننده (بر اساس نژاد و کلاس)</span>
                          </div>
                          <div className="text-[11px] text-purple-200/80">
                            نژاد:{' '}
                            <span className="text-amber-200 font-bold">
                              {activeSelectedHero.race}
                              {selectedHeroEmpoweringDaos?.heroRaceCategory
                                ? ` (${selectedHeroEmpoweringDaos.heroRaceCategory})`
                                : ''}
                            </span>
                            {' · '}
                            کلاس:{' '}
                            <span className="text-cyan-200 font-bold">
                              {currentRoleContribution.roleLabelFa}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {selectedHeroEmpoweringDaos?.hasRaceMultiplier2x && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-400/20 border border-emerald-300/55 text-[11px] font-black text-emerald-200">
                              ضریب ۲× نژادی در نبرد
                            </span>
                          )}
                          {selectedHeroEmpoweringDaos &&
                          selectedHeroEmpoweringDaos.empoweringLaws.length > 0 ? (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-400/15 border border-cyan-300/45 text-[11px] font-black text-cyan-200 tabular-nums">
                              {selectedHeroEmpoweringDaos.empoweringLaws.length.toLocaleString(
                                'fa-IR',
                              )}{' '}
                              قانون فعال
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-800/80 border border-white/15 text-[11px] font-bold text-slate-300">
                              در انتظار درک ۵۰٪
                            </span>
                          )}
                        </div>
                      </div>

                      {selectedHeroEmpoweringDaos &&
                      selectedHeroEmpoweringDaos.empoweringLaws.length > 0 ? (
                        <div className="space-y-2.5">
                          <div className="rounded-lg bg-[#070b1d] border border-amber-400/45 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                            <div className="text-slate-200 font-bold">
                              قدرت مؤثر در میدان نبرد:{' '}
                              <span className="text-amber-300 font-black text-sm">
                                {selectedHeroEmpoweringDaos.effectiveBattlePower.toLocaleString(
                                  'fa-IR',
                                )}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              {selectedHeroEmpoweringDaos.addedClassPower > 0 && (
                                <span className="text-cyan-300 font-black">
                                  +{selectedHeroEmpoweringDaos.addedClassPower.toLocaleString('fa-IR')}{' '}
                                  هم‌سویی کلاسی (+
                                  {selectedHeroEmpoweringDaos.totalClassBonusPercent.toLocaleString(
                                    'fa-IR',
                                  )}
                                  ٪)
                                </span>
                              )}
                              {selectedHeroEmpoweringDaos.hasRaceMultiplier2x && (
                                <span className="text-emerald-300 font-black">
                                  ×۲ هم‌سویی نژادی
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="max-h-52 overflow-y-auto space-y-2 pr-0.5">
                            {selectedHeroEmpoweringDaos.empoweringLaws.map((item) => (
                              <div
                                key={item.law.id}
                                className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                                  item.matchesRace && item.matchesClass
                                    ? 'bg-emerald-950/35 border-emerald-400/55'
                                    : item.matchesRace
                                      ? 'bg-amber-950/30 border-amber-400/50'
                                      : 'bg-[#090d22] border-cyan-400/35'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="font-extrabold text-white flex items-center gap-1.5 min-w-0">
                                    <span className="truncate">{item.law.name}</span>
                                    <span className="text-[10px] font-bold text-amber-300 shrink-0 tabular-nums">
                                      ({item.comprehension.toLocaleString('fa-IR')}٪ درک)
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-bold text-slate-300 shrink-0">
                                    {DAO_TIER_LABELS[item.law.tier]} ·{' '}
                                    {DAO_CATEGORY_LABELS[item.law.category]}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] sm:text-[11px]">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {item.matchesRace && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-400/20 border border-emerald-300/45 text-emerald-200 font-extrabold">
                                        🧬 هم‌سو با نژاد {activeSelectedHero.race} (۲× نبرد)
                                      </span>
                                    )}
                                    {item.matchesClass && (
                                      <span className="px-1.5 py-0.5 rounded bg-cyan-400/15 border border-cyan-300/45 text-cyan-200 font-extrabold">
                                        ⚔️ {item.classAffinityLabelFa}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-amber-200 font-bold tabular-nums">
                                    +{item.effectiveBonusPercent.toLocaleString('fa-IR')}٪{' '}
                                    {DAO_BUFF_LABELS[item.law.buffType]}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-purple-200/85 leading-relaxed">
                          {daoDomainSummary.strongestInProgressLaw
                            ? `قوی‌ترین قانون در حال درک تمدن «${daoDomainSummary.strongestInProgressLaw.law.name}» (${daoDomainSummary.strongestInProgressLaw.comprehension.toLocaleString('fa-IR')}٪) است. با درک حداقل ۵۰٪ از قوانین هم‌سو با نژاد «${selectedHeroEmpoweringDaos?.heroRaceCategory ?? activeSelectedHero.race}» (ضریب ۲× نبرد) یا کلاس «${currentRoleContribution.roleLabelFa}»، قدرت این قهرمان تقویت می‌شود.`
                            : `هنوز هیچ قانون دائویی هم‌سو با نژاد «${selectedHeroEmpoweringDaos?.heroRaceCategory ?? activeSelectedHero.race}» یا کلاس «${currentRoleContribution.roleLabelFa}» به حداقل ۵۰٪ درک نرسیده است. از بخش قوانین دائو ☯️ یکی از قوانین هم‌سو را حداقل تا ۵۰٪ درک کنید.`}
                        </p>
                      )}
                    </div>

                    {/* داستان تولد */}
                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
                        <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <h4>داستان پیدایش و زندگینامه قهرمان</h4>
                      </div>
                      <div className="p-4 rounded-xl bg-[#090412] border-2 border-purple-500/45 shadow-[4px_4px_0px_#05030a] text-xs sm:text-sm text-purple-100/95 leading-7">
                        {buildHeroBirthStory(activeSelectedHero, planet.name, planet.era)}
                      </div>
                    </section>

                    {/* قدرت‌های ویژه */}
                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-amber-300">
                        <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <h4>قدرت‌های ذاتی و میراث تبار</h4>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-xl bg-[#1a0b33] border-2 border-amber-400/55 shadow-[4px_4px_0px_#05030a] space-y-1">
                          <div className="text-[11px] font-bold text-amber-300">
                            مهارت ذاتی قهرمان
                          </div>
                          <div className="text-sm font-extrabold text-white">
                            {selectedAbility}
                          </div>
                          <p className="text-[11px] text-purple-200/80 leading-relaxed">
                            فعال‌سازی در میدان نبرد و هم‌افزایی مستقیم با {seedSkin.variables.power.name}.
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#140826] border-2 border-purple-500/45 shadow-[4px_4px_0px_#05030a] space-y-1">
                          <div className="text-[11px] font-bold text-purple-300">
                            میراث تبار و دانش پیدایش
                          </div>
                          <div className="text-sm font-extrabold text-white tabular-nums">
                            ظهور در سطح دانش {activeSelectedHero.knowledgeLevelAtCreation}
                          </div>
                          <p className="text-[11px] text-purple-200/80 leading-relaxed">
                            تخصص رزمی در نقش {selectedArchetype} از سرزمین {seedSkin.title}.
                          </p>
                        </div>
                      </div>
                    </section>
                  </>
                ) : modalTab === 'training' ? (
                  <>
                    {/* بخش آموزش و ارتقای قدرت‌ها */}
                    <section className="space-y-3">
                      <div className="p-4 rounded-xl bg-[#0b192c] border-2 border-cyan-400/60 shadow-[4px_4px_0px_#05030a] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-extrabold text-cyan-300">
                            🎓 تالار آموزش و ارتقای قدرت‌های {activeSelectedHero.name}
                          </h4>
                          <span className="text-xs font-black text-amber-300 tabular-nums">
                            سطح فعلی: Lv.{heroLvl} از {heroMaxLvl}
                          </span>
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          با هر بار آموزش و ارتقای سطح این قهرمان، <strong>قدرت رزمی او ۱۵٪ افزایش می‌یابد</strong>، مهارت ویژه «{selectedAbility}» در نبرد کلسیوم و PvP کهکشانی مرگبارتر می‌شود و بازده شغلی او در سیاره ({currentRoleContribution.roleLabelFa}) بیشتر می‌گردد.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs tabular-nums">
                          <div className="p-3 rounded-lg bg-[#060d18] border border-amber-400/40 space-y-1">
                            <div className="text-amber-300 font-bold">هزینه منابع برای هر مرتبه آموزش:</div>
                            <div className="font-extrabold text-white">
                              ⚡ {HERO_LEVEL_UP_ENERGY_COST} {seedSkin.variables.energy.name} + 📚 {HERO_LEVEL_UP_WISDOM_COST} {seedSkin.variables.wisdom.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              موجودی سیاره: {planet.resources.energy} {seedSkin.variables.energy.name} · {availableWisdom} {seedSkin.variables.wisdom.name}
                            </div>
                          </div>

                          <div className="p-3 rounded-lg bg-[#060d18] border border-cyan-400/40 space-y-1">
                            <div className="text-cyan-300 font-bold">نتیجه ارتقا به سطح بعدی:</div>
                            <div className="font-extrabold text-white">
                              {isMaxLvl
                                ? 'به حداکثر سطح رسیده است'
                                : `قدرت رزمی: ${activeSelectedHero.power} ⬅ ${nextLevelPower} (+۱۵٪)`}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {isMaxLvl
                                ? 'تمامی دوره‌های آموزشی تکمیل شده‌اند'
                                : `مدت تمرین: ${formatUpgradeDurationLabelFa(nextDurationMs)} (یا تکمیل فوری با 💎 الماس)`}
                            </div>
                          </div>
                        </div>

                        {/* دکمه مستقیم شروع آموزش یا تکمیل فوری در داخل مودال */}
                        <div className="pt-2">
                          {upgradingNow ? (
                            <button
                              type="button"
                              disabled={diamonds < instantCost || !onInstantFinishUpgrade}
                              onClick={() => {
                                if (onInstantFinishUpgrade && diamonds >= instantCost) {
                                  onInstantFinishUpgrade(activeSelectedHero);
                                }
                              }}
                              className={`min-h-[48px] w-full py-2.5 px-4 rounded-xl border-2 text-xs sm:text-sm font-black transition-all shadow-[3px_3px_0px_#040207] flex items-center justify-center gap-2 ${
                                diamonds >= instantCost && onInstantFinishUpgrade
                                  ? 'bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-300 hover:from-cyan-300 hover:to-amber-200 text-[#040207] border-[#040207] cursor-pointer'
                                  : 'bg-slate-900 border-slate-700 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <span>
                                ⚡ تکمیل فوری آموزش به Lv.{heroLvl + 1} با 💎 {instantCost} الماس (زمان باقی‌مانده: {formatCountdownClock(remainingMs)})
                              </span>
                            </button>
                          ) : (
                            onLevelUpHero && (
                              <button
                                type="button"
                                disabled={isMaxLvl || !canAffordLevelUp}
                                onClick={() => onLevelUpHero(activeSelectedHero)}
                                className={`min-h-[48px] w-full py-2.5 px-4 rounded-xl border-2 text-xs sm:text-sm font-black transition-all shadow-[3px_3px_0px_#040207] flex items-center justify-center gap-2 ${
                                  isMaxLvl
                                    ? 'bg-purple-950/60 border-purple-500/40 text-purple-300/60 cursor-not-allowed'
                                    : canAffordLevelUp
                                      ? 'bg-gradient-to-r from-amber-400 via-amber-300 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-[#05030a] border-[#05030a] cursor-pointer'
                                      : 'bg-slate-900 border-rose-500/40 text-rose-200/80 cursor-not-allowed'
                                }`}
                              >
                                <span>
                                  {isMaxLvl
                                    ? `🎓 به حداکثر سطح آموزش (Lv.${heroMaxLvl}) رسیده است`
                                    : canAffordLevelUp
                                      ? `🎓 شروع آموزش سطح Lv.${heroLvl + 1} (${HERO_LEVEL_UP_ENERGY_COST} ${seedSkin.variables.energy.name} + ${HERO_LEVEL_UP_WISDOM_COST} ${seedSkin.variables.wisdom.name})`
                                      : `منابع کافی نیست (نیاز به ${HERO_LEVEL_UP_ENERGY_COST} ${seedSkin.variables.energy.name} و ${HERO_LEVEL_UP_WISDOM_COST} ${seedSkin.variables.wisdom.name})`}
                                </span>
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* جدول برنامه آموزشی و هزینه‌های سطوح ۱ تا ۱۰ */}
                      <div className="space-y-2">
                        <h5 className="text-xs sm:text-sm font-extrabold text-amber-300">
                          جدول سطوح آموزش، هزینه‌ها و رشد قدرت‌ها (Lv.1 تا Lv.{heroMaxLvl})
                        </h5>
                        <div className="rounded-xl border-2 border-purple-500/40 bg-[#090312] overflow-hidden">
                          <div className="max-h-52 overflow-y-auto divide-y divide-purple-500/20 text-xs tabular-nums">
                            {Array.from({ length: heroMaxLvl - 1 }, (_, idx) => {
                              const fromLvl = idx + 1;
                              const toLvl = idx + 2;
                              const durMs = getHeroUpgradeDurationMs(fromLvl);
                              const levelDiff = toLvl - heroLvl;
                              const projectedPower =
                                levelDiff <= 0
                                  ? activeSelectedHero.power
                                  : Math.round(activeSelectedHero.power * Math.pow(1.15, levelDiff));
                              const isCompleted = heroLvl >= toLvl;
                              const isCurrentTarget = heroLvl === fromLvl;

                              return (
                                <div
                                  key={toLvl}
                                  className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                                    isCurrentTarget
                                      ? 'bg-amber-400/15 text-amber-100 font-bold'
                                      : isCompleted
                                        ? 'bg-emerald-950/30 text-emerald-300/80'
                                        : 'text-purple-200/80'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="px-1.5 py-0.5 rounded bg-black/40 border border-white/15 font-mono text-[11px]">
                                      Lv.{fromLvl} → Lv.{toLvl}
                                    </span>
                                    <span>
                                      {isCompleted
                                        ? '✅ آموزش دیده'
                                        : isCurrentTarget
                                          ? '🎯 مرحله فعلی'
                                          : '🔒 مرحله بعدی'}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                                    <span>
                                      هزینه: {HERO_LEVEL_UP_ENERGY_COST}⚡ + {HERO_LEVEL_UP_WISDOM_COST}📚
                                    </span>
                                    <span>زمان: {formatUpgradeDurationLabelFa(durMs)}</span>
                                    {!isCompleted && (
                                      <span className="text-amber-300 font-extrabold">
                                        قدرت: ~{projectedPower}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </section>
                  </>
                ) : (
                  <section className="space-y-3">
                    {skillFeedback && (
                      <div
                        className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                          skillFeedback.ok
                            ? 'bg-emerald-950/75 border-emerald-400/55 text-emerald-200'
                            : 'bg-rose-950/75 border-rose-400/55 text-rose-200'
                        }`}
                      >
                        {skillFeedback.text}
                      </div>
                    )}
                    {isUnlockingSkill && (
                      <div className="px-3 py-2 rounded-xl border border-amber-400/40 bg-amber-950/40 text-xs font-bold text-amber-200">
                        در حال ثبت و ذخیره‌سازی مهارت در Firestore...
                      </div>
                    )}
                    <HeroSkillTree
                      hero={activeSelectedHero}
                      availableWisdom={availableWisdom}
                      onUnlockSkill={(skillId, cost, costType) => {
                        void handleUnlockSkill(skillId, cost, costType);
                      }}
                    />
                  </section>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedHero(null)}
                    className="min-h-[48px] px-5 py-2 text-xs font-extrabold text-[#05030a] bg-amber-400 hover:bg-amber-300 border-2 border-[#05030a] rounded-lg shadow-[3px_3px_0px_#05030a] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    بستن پرونده
                  </button>
                </div>
              </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
      {isTraining3DOpen && activeSelectedHero && (
        <Suspense
          fallback={
            <div
              dir="rtl"
              className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#060812]/90 text-amber-200 backdrop-blur-sm"
            >
              <div className="h-8 w-8 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
              <span className="text-xs font-bold">در حال بارگذاری میدان تمرین سه‌بعدی…</span>
            </div>
          }
        >
          <HeroTraining3DModal
            hero={activeSelectedHero}
            availableWisdom={availableWisdom}
            isSaving={isUnlockingSkill}
            feedback={skillFeedback}
            onClose={() => {
              setIsTraining3DOpen(false);
              setSelectedHero(null);
            }}
            onUnlockSkill={(skillId, cost, costType) => {
              void handleUnlockSkill(skillId, cost, costType);
            }}
          />
        </Suspense>
      )}
      <HeroStoryModal
        isOpen={isStoryModalOpen}
        hero={storyModalHero}
        onClose={handleCloseHeroStory}
      />
        </motion.div>
      )}
    </AnimatePresence>
  );
};


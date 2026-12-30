import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import {
  isCapacitorNativeApp,
  mapFirebaseAuthErrorToFa,
  validateEmailPasswordInput,
} from './utils/apkAuthModeHelper';
import { CosmicIntroShowcase3D } from './components/CosmicIntroShowcase3D';
import {
  applyReducedMotionDocumentFlag,
  readEffectiveReducedMotion,
} from './utils/reducedMotionAndCacheUtils';

const GamePage = lazy(() =>
  import('./components/GamePage').then((m) => ({ default: m.GamePage })),
);
const OnboardingView = lazy(() =>
  import('./components/OnboardingView').then((m) => ({ default: m.OnboardingView })),
);
const PlanetGenesisSequence = lazy(() =>
  import('./components/PlanetGenesisSequence').then((m) => ({
    default: m.PlanetGenesisSequence,
  })),
);

function ScreenLoadingFallback({
  label,
  sublabel = 'لطفاً چند لحظه شکیبا باشید…',
}: {
  label: string;
  sublabel?: string;
}) {
  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-label={label}
      className="min-h-[100dvh] w-full bg-[#050814] text-amber-100 flex flex-col items-center justify-center gap-4 p-6 safe-area-top safe-area-bottom safe-area-x"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 40%, rgba(251,191,36,0.14), transparent 58%), linear-gradient(180deg, #040610 0%, #091024 55%, #040610 100%)',
      }}
    >
      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/40 bg-amber-500/10">
        <div className="h-11 w-11 rounded-full border-2 border-amber-400/25 border-t-amber-300 animate-spin" />
        <span
          aria-hidden="true"
          className="absolute text-lg font-black text-amber-200 select-none"
        >
          ✦
        </span>
      </div>
      <div className="text-center space-y-1 max-w-xs">
        <div className="text-base sm:text-lg font-black tracking-tight text-amber-200">
          تکوین: معمار سیارات
        </div>
        <div className="text-sm font-bold text-slate-100">{label}</div>
        <p className="text-xs text-slate-300/85">{sublabel}</p>
      </div>
      <div
        aria-hidden="true"
        className="w-44 h-1.5 rounded-full bg-slate-900 border border-amber-400/25 overflow-hidden"
      >
        <div className="h-full w-2/3 rounded-full bg-gradient-to-l from-amber-300 via-amber-400 to-amber-500 animate-pulse" />
      </div>
    </div>
  );
}
import { getSeedSkin } from './config/seedSkins';
import {
  BATTLE_WIN_GOLD_REWARD_BASE,
  INITIAL_GOLD,
} from './data/dailyQuests';
import { recordDailyQuestAction } from './utils/dailyQuestEngine';
import { INTRO_DURATION_SEC } from './utils/gameModesIntroEngine';
import { addHeroXp, generateHero, HERO_BATTLE_XP_GAIN } from './data/heroes';
import { BATTLE_ENERGY_CONFIG, resolveBattleEnergyState } from './utils/rpgProgression';
import { applyPlayerXpGain, PLAYER_XP_REWARDS } from './data/playerLevel';
import {
  HOME_PLANET_ID,
  isStandalonePlanetId,
  sanitizeConqueredPlanets,
  type GalaxyPlanetNode,
} from './data/galaxyConquest';
import {
  buildHomeOwnedPlanet,
  createOwnedPlanetForWorld,
  loadGameState,
  loadUserProfile,
  reconcileOwnedPlanetsForSave,
  saveGameState,
  savePlanetState,
  saveUserProfileAndSyncSave,
  startFreshWorldSave,
} from './services/gameService';
import { syncMemberInClan } from './services/clanService';
import type {
  ActivityLogEntry,
  GameSave,
  HistoryEntry,
  OwnedPlanetState,
  PlanetResources,
  ResourceKey,
  UserProfile,
} from './types/game';

const RESOURCE_KEYS: ResourceKey[] = ['energy', 'population', 'power', 'wisdom'];
const MAX_HEROES = 100;
const HERO_UNLOCK_THRESHOLD = 50;

function hasCrossedThreshold(prevValue: number, nextValue: number): boolean {
  if (nextValue <= HERO_UNLOCK_THRESHOLD) return false;
  const prevTier = Math.floor((Math.max(1, prevValue) - 1) / HERO_UNLOCK_THRESHOLD);
  const nextTier = Math.floor((nextValue - 1) / HERO_UNLOCK_THRESHOLD);
  return nextTier > prevTier;
}

const LOCAL_GUEST_UID_STORAGE_KEY = 'takvin_local_guest_uid_v1';
const LOCAL_GUEST_ACTIVE_STORAGE_KEY = 'takvin_local_guest_active_v1';
const VALID_UID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function getOrCreateLocalGuestUid(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(LOCAL_GUEST_UID_STORAGE_KEY);
      if (existing && VALID_UID_REGEX.test(existing) && existing.length >= 6) {
        return existing;
      }
      const generated = `local_guest_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      window.localStorage.setItem(LOCAL_GUEST_UID_STORAGE_KEY, generated);
      return generated;
    }
  } catch {
    // Ignore storage access errors
  }
  return `local_guest_${Date.now().toString(36)}`;
}

function isLocalGuestActiveInStorage(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(LOCAL_GUEST_ACTIVE_STORAGE_KEY) === '1';
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

function setLocalGuestActiveInStorage(active: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (active) {
        window.localStorage.setItem(LOCAL_GUEST_ACTIVE_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(LOCAL_GUEST_ACTIVE_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

function extractAuthErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const raw = (error as { code?: unknown }).code;
    return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
  }
  return null;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [localGuestUid, setLocalGuestUid] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [gameSave, setGameSave] = useState<GameSave | null>(null);
  const [existingSave, setExistingSave] = useState<GameSave | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoadingSave, setIsLoadingSave] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'onboarding' | 'game'>('onboarding');
  const [creatingPlanet, setCreatingPlanet] = useState<{
    active: boolean;
    raceName?: string;
    planetName?: string;
  }>({ active: false });
  const [showInitialIntro, setShowInitialIntro] = useState(true);
  const [startupIntroSeen, setStartupIntroSeen] = useState(false);
  const [isEnteringWorld, setIsEnteringWorld] = useState(false);
  const [showPlanetGenesis, setShowPlanetGenesis] = useState(false);
  const worldEntryTimerRef = useRef<number | null>(null);

  const scheduleWorldEntryFinish = useCallback((delayMs: number) => {
    if (worldEntryTimerRef.current !== null) {
      window.clearTimeout(worldEntryTimerRef.current);
    }
    worldEntryTimerRef.current = window.setTimeout(() => {
      setIsEnteringWorld(false);
      setStartupIntroSeen(true);
      worldEntryTimerRef.current = null;
    }, delayMs);
  }, []);

  const beginWorldEntry = useCallback(
    (delayMs = INTRO_DURATION_SEC * 1000) => {
      setIsEnteringWorld(true);
      scheduleWorldEntryFinish(delayMs);
    },
    [scheduleWorldEntryFinish],
  );

  useEffect(() => {
    applyReducedMotionDocumentFlag(readEffectiveReducedMotion());
    return () => {
      if (worldEntryTimerRef.current !== null) {
        window.clearTimeout(worldEntryTimerRef.current);
      }
    };
  }, []);

  const fetchUserSave = async (uid: string, currentUser: User | null) => {
    setIsLoadingSave(true);
    setLoadError(null);
    try {
      const [loaded, profile] = await Promise.all([
        loadGameState(`save_${uid}`),
        currentUser ? loadUserProfile(uid).catch(() => null) : Promise.resolve(null),
      ]);
      setUserProfile(profile);
      if (loaded) {
        const mergedLoaded: GameSave = profile
          ? {
              ...loaded,
              displayName: profile.displayName || loaded.displayName,
              title: profile.title || loaded.title,
              clanId:
                profile.clanId !== undefined
                  ? profile.clanId
                  : (loaded.clanId ?? null),
            }
          : loaded;
        setExistingSave(mergedLoaded);
        setGameSave(mergedLoaded);
        setViewMode('game');
      } else {
        setExistingSave(null);
        setGameSave(null);
        setViewMode('onboarding');
      }
    } catch {
      setLoadError('اتصال به پایگاه داده برقرار نشد. لطفاً وضعیت اینترنت خود را بررسی کرده و دوباره تلاش کنید.');
    } finally {
      setIsLoadingSave(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        setUser(currentUser);
        setAuthLoading(false);

        if (currentUser) {
          setLocalGuestActiveInStorage(false);
          setLocalGuestUid(null);
          await fetchUserSave(currentUser.uid, currentUser);
        } else if (isLocalGuestActiveInStorage()) {
          const guestUid = getOrCreateLocalGuestUid();
          setLocalGuestUid(guestUid);
          await fetchUserSave(guestUid, null);
        } else {
          setLocalGuestUid(null);
          setExistingSave(null);
          setGameSave(null);
          setUserProfile(null);
          setLoadError(null);
          setCreatingPlanet({ active: false });
          setIsEnteringWorld(false);
          setShowPlanetGenesis(false);
          setViewMode('onboarding');
        }
      },
      () => {
        setAuthLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  // بررسی و همگام‌سازی خودکار شارژ انرژی نبرد (۱ واحد در هر ۳۰ دقیقه) در پس‌زمینه و هنگام بازگشت کاربر به تب بازی
  useEffect(() => {
    if (!gameSave) return;

    const syncBackgroundBattleEnergy = () => {
      const nowMs = Date.now();
      const resolved = resolveBattleEnergyState(
        gameSave.battleEnergy,
        gameSave.battleEnergyUpdatedAt,
        nowMs,
      );
      const currentEnergy = gameSave.battleEnergy ?? BATTLE_ENERGY_CONFIG.maxEnergy;
      const currentUpdatedAt = gameSave.battleEnergyUpdatedAt ?? nowMs;

      if (
        resolved.battleEnergy !== currentEnergy ||
        (resolved.battleEnergy < BATTLE_ENERGY_CONFIG.maxEnergy &&
          resolved.battleEnergyUpdatedAt !== currentUpdatedAt)
      ) {
        const updatedSave: GameSave = {
          ...gameSave,
          battleEnergy: resolved.battleEnergy,
          battleEnergyUpdatedAt: resolved.battleEnergyUpdatedAt,
        };
        setGameSave(updatedSave);
        setExistingSave(updatedSave);
        void saveGameState(updatedSave)
          .then((persisted) => {
            setGameSave((prev) =>
              prev && prev.id === persisted.id
                ? {
                    ...prev,
                    saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
                    updatedAt: persisted.updatedAt,
                  }
                : prev,
            );
            setExistingSave((prev) =>
              prev && prev.id === persisted.id
                ? {
                    ...prev,
                    saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
                    updatedAt: persisted.updatedAt,
                  }
                : prev,
            );
          })
          .catch((error) => {
            console.warn('[App] syncBackgroundBattleEnergy save failed:', {
              saveId: updatedSave.id,
              saveRevision: updatedSave.saveRevision,
              error: error instanceof Error ? error.message : String(error),
            });
          });
      }
    };

    syncBackgroundBattleEnergy();
    const intervalId = window.setInterval(syncBackgroundBattleEnergy, 15000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncBackgroundBattleEnergy();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [gameSave]);

  const handleSignIn = async () => {
    setAuthError(null);
    if (isCapacitorNativeApp()) {
      setAuthError('در نسخه اندروید، لطفاً از ورود با ایمیل یا حالت مهمان استفاده کنید.');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAuthError('اتصال اینترنت برقرار نیست. لطفاً شبکه خود را بررسی کرده و دوباره تلاش کنید.');
      return;
    }
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    } catch (error: unknown) {
      const code = extractAuthErrorCode(error);
      setAuthError(mapFirebaseAuthErrorToFa(code));
    }
  };

  const handleEmailPasswordAuth = async (params: {
    email: string;
    password: string;
    mode: 'login' | 'register';
  }): Promise<boolean> => {
    setAuthError(null);
    const validation = validateEmailPasswordInput(params.email, params.password, params.mode);
    if (!validation.ok) {
      setAuthError(validation.errorFa);
      return false;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setAuthError(
        'اتصال اینترنت برقرار نیست. برای بازی بدون اینترنت از «ورود سریع مهمان» استفاده کنید.',
      );
      return false;
    }
    const trimmedEmail = params.email.trim();
    try {
      if (params.mode === 'register') {
        await createUserWithEmailAndPassword(auth, trimmedEmail, params.password);
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, params.password);
      }
      return true;
    } catch (error: unknown) {
      const code = extractAuthErrorCode(error);
      setAuthError(mapFirebaseAuthErrorToFa(code));
      return false;
    }
  };

  const handleGuestSignIn = async () => {
    setAuthError(null);
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (!isOffline) {
      try {
        await signInAnonymously(auth);
        return;
      } catch (error: unknown) {
        const code = extractAuthErrorCode(error);
        if (
          code !== 'auth/operation-not-allowed' &&
          code !== 'auth/network-request-failed' &&
          code !== 'auth/admin-restricted-operation'
        ) {
          console.warn('[App] signInAnonymously fallback to local guest mode:', code);
        }
      }
    }

    const guestUid = getOrCreateLocalGuestUid();
    setLocalGuestActiveInStorage(true);
    setLocalGuestUid(guestUid);
    await fetchUserSave(guestUid, null);
  };

  const handleSignOut = async () => {
    setAuthError(null);
    try {
      setLocalGuestActiveInStorage(false);
      setLocalGuestUid(null);
      if (auth.currentUser) {
        await signOut(auth);
      } else {
        setExistingSave(null);
        setGameSave(null);
        setUserProfile(null);
        setLoadError(null);
        setCreatingPlanet({ active: false });
        setIsEnteringWorld(false);
        setShowPlanetGenesis(false);
        setViewMode('onboarding');
      }
    } catch {
      setAuthError('خروج از حساب با خطا مواجه شد.');
    }
  };

  const handleResetWorld = () => {
    setExistingSave(null);
    setGameSave(null);
    setLoadError(null);
    setShowPlanetGenesis(false);
    setViewMode('onboarding');
  };

  const handleBattleXp = (squadHeroIds: string[], xpGain: number) => {
    if (!gameSave || squadHeroIds.length === 0) return;
    const squadSet = new Set(squadHeroIds);
    const updatedHeroes = gameSave.heroes.map((hero) =>
      squadSet.has(hero.id) ? addHeroXp(hero, xpGain).hero : hero,
    );
    const nowDate = new Date();
    const questSyncedSave = recordDailyQuestAction(gameSave, 'battle_defeat', 1, nowDate, {
      resources: gameSave.planet.resources,
    });
    const playerXpResult = applyPlayerXpGain(
      gameSave.playerLevel,
      gameSave.playerXp,
      'BATTLE_PARTICIPATION',
    );
    const battleLog: ActivityLogEntry = {
      id: `log_battle_defeat_${Date.now()}`,
      kind: 'battle',
      title: 'بازگشت از نبرد کلسیوم',
      detail: 'قهرمانان شما در میدان نبرد تجربه کسب کردند.',
      year: gameSave.planet.year ?? 1,
      xpDelta: playerXpResult.gainedXp,
      createdAt: nowDate.toISOString(),
    };
    const nextSave: GameSave = {
      ...gameSave,
      playerXp: playerXpResult.currentXp,
      dailyQuests: questSyncedSave.dailyQuests,
      dailyQuestsProgress: questSyncedSave.dailyQuestsProgress,
      heroes: updatedHeroes,
      activityLogs: [battleLog, ...(gameSave.activityLogs ?? [])].slice(0, 20),
    };
    setGameSave(nextSave);
    setExistingSave(nextSave);
    void saveGameState(nextSave)
      .then((persisted) => {
        setGameSave((prev) =>
          prev && prev.id === persisted.id
            ? {
                ...prev,
                saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
                updatedAt: persisted.updatedAt,
              }
            : prev,
        );
        setExistingSave((prev) =>
          prev && prev.id === persisted.id
            ? {
                ...prev,
                saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
                updatedAt: persisted.updatedAt,
              }
            : prev,
        );
      })
      .catch((error) => {
        console.warn('[App] handleBattleXp save failed:', {
          saveId: nextSave.id,
          saveRevision: nextSave.saveRevision,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  };

  const handleVictoryLoot = async (
    loot: PlanetResources,
    squadHeroIds?: string[],
    diamondLoot = 0,
  ) => {
    if (!gameSave) return;

    const { planet } = gameSave;
    const prevPop = planet.resources.population;
    const prevPower = planet.resources.power;
    const prevWisdom = planet.resources.wisdom;

    const nextResources: PlanetResources = { ...planet.resources };
    const nextCaps: PlanetResources = { ...planet.resourceCaps };

    for (const key of RESOURCE_KEYS) {
      nextResources[key] = planet.resources[key] + loot[key];
      nextCaps[key] = Math.max(planet.resourceCaps[key], nextResources[key]);
    }

    const nextKnowledgeLevel = Math.max(
      planet.knowledgeLevel,
      1 + Math.floor(nextResources.wisdom / 25),
    );

    const squadSet = new Set(
      squadHeroIds && squadHeroIds.length > 0
        ? squadHeroIds
        : gameSave.heroes.slice(0, 3).map((h) => h.id),
    );
    let nextHeroes = gameSave.heroes.map((hero) =>
      squadSet.has(hero.id) ? addHeroXp(hero, HERO_BATTLE_XP_GAIN).hero : hero,
    );

    if (
      nextHeroes.length < MAX_HEROES &&
      (hasCrossedThreshold(prevPower, nextResources.power) ||
        hasCrossedThreshold(prevWisdom, nextResources.wisdom))
    ) {
      nextHeroes = [
        ...nextHeroes,
        generateHero(planet.seedId, nextKnowledgeLevel, {
          existingHeroes: nextHeroes,
          era: planet.era,
          planetName: planet.name,
          year: planet.year,
          civilizationRace: planet.race,
          civilizationRaceId: planet.race,
        }),
      ];
    }

    const nowDate = new Date();
    const popGain = Math.max(0, nextResources.population - prevPop);
    const questUpdatedSave = recordDailyQuestAction(gameSave, 'battle_victory', 1, nowDate, {
      resources: nextResources,
      populationDelta: popGain,
    });

    const currentDiamonds = gameSave.diamonds ?? 50;
    const diamondDelta = Math.max(0, Math.round(diamondLoot));
    const nextDiamonds = currentDiamonds + diamondDelta;
    const currentGold = gameSave.gold ?? INITIAL_GOLD;
    const nextGold = currentGold + BATTLE_WIN_GOLD_REWARD_BASE;
    const playerXpResult = applyPlayerXpGain(
      gameSave.playerLevel,
      gameSave.playerXp,
      'BATTLE_VICTORY',
    );
    const victoryLog: ActivityLogEntry = {
      id: `log_victory_${Date.now()}`,
      kind: 'battle',
      title: 'پیروزی در نبرد کلسیوم',
      detail: 'غنایم نبرد و امتیاز تجربه فرمانده دریافت شد.',
      year: planet.year ?? 1,
      xpDelta: PLAYER_XP_REWARDS.BATTLE_VICTORY,
      goldDelta: BATTLE_WIN_GOLD_REWARD_BASE,
      diamondDelta: diamondDelta > 0 ? diamondDelta : undefined,
      resourceDeltas: loot,
      createdAt: nowDate.toISOString(),
    };

    const nextSaveBase: GameSave = {
      ...gameSave,
      playerXp: playerXpResult.currentXp,
      gold: nextGold,
      diamonds: nextDiamonds,
      dailyQuests: questUpdatedSave.dailyQuests,
      dailyQuestsProgress: questUpdatedSave.dailyQuestsProgress,
      planet: {
        ...planet,
        knowledgeLevel: nextKnowledgeLevel,
        resources: nextResources,
        resourceCaps: nextCaps,
      },
      heroes: nextHeroes,
      activityLogs: [victoryLog, ...(gameSave.activityLogs ?? [])].slice(0, 20),
      totalActions: gameSave.totalActions + 1,
    };
    const nextSave: GameSave = {
      ...nextSaveBase,
      ownedPlanets: reconcileOwnedPlanetsForSave(nextSaveBase),
    };

    setGameSave(nextSave);
    setExistingSave(nextSave);

    try {
      const persisted = await saveGameState(nextSave);
      setGameSave((prev) =>
        prev && prev.id === persisted.id
          ? {
              ...persisted,
              saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
            }
          : persisted,
      );
      setExistingSave((prev) =>
        prev && prev.id === persisted.id
          ? {
              ...persisted,
              saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
            }
          : persisted,
      );
    } catch (error) {
      console.warn('[App] handleVictoryLoot save failed:', {
        saveId: nextSave.id,
        saveRevision: nextSave.saveRevision,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handleConquestVictory = async (
    targetPlanet: GalaxyPlanetNode,
    squadHeroIds: string[],
  ) => {
    if (!gameSave) return;

    const currentConquered = sanitizeConqueredPlanets(gameSave.conqueredPlanets);
    const alreadyConquered = currentConquered.includes(targetPlanet.id);
    const nextConquered = alreadyConquered
      ? currentConquered
      : sanitizeConqueredPlanets([...currentConquered, targetPlanet.id]);

    const { planet } = gameSave;
    const prevPop = planet.resources.population;
    const popGain = alreadyConquered ? 0 : targetPlanet.rewards.population;
    const energyGain = alreadyConquered ? 0 : targetPlanet.rewards.energy;
    const goldGain = alreadyConquered
      ? BATTLE_WIN_GOLD_REWARD_BASE
      : targetPlanet.rewards.gold;
    const diamondGain = alreadyConquered ? 0 : targetPlanet.rewards.diamonds;

    const nextPopulation = prevPop + popGain;
    const nextEnergy = planet.resources.energy + energyGain;
    const nextResources: PlanetResources = {
      ...planet.resources,
      population: nextPopulation,
      energy: nextEnergy,
    };
    const nextCaps: PlanetResources = {
      ...planet.resourceCaps,
      population: Math.max(planet.resourceCaps.population, nextPopulation),
      energy: Math.max(planet.resourceCaps.energy, nextEnergy),
    };

    const squadSet = new Set(
      squadHeroIds.length > 0
        ? squadHeroIds
        : gameSave.heroes.slice(0, 3).map((h) => h.id),
    );
    const nextHeroes = gameSave.heroes.map((hero) =>
      squadSet.has(hero.id) ? addHeroXp(hero, HERO_BATTLE_XP_GAIN).hero : hero,
    );

    const nowDate = new Date();
    const questUpdatedSave = recordDailyQuestAction(gameSave, 'battle_victory', 1, nowDate, {
      resources: nextResources,
      populationDelta: popGain,
    });

    const conquestEntry: HistoryEntry | null = alreadyConquered
      ? null
      : {
          id: `hist_conquest_${targetPlanet.id}_${Date.now()}`,
          year: planet.year ?? 1,
          category: 'colonization',
          title: `فتح کهکشانی ${targetPlanet.name}`,
          message: `سال ${planet.year ?? 1}: ناوگان ${planet.name} بر «${targetPlanet.enemy.guardianName}» پیروز شد و «${targetPlanet.name}» فتح گردید (+${popGain.toLocaleString('fa-IR')} جمعیت و +${energyGain.toLocaleString('fa-IR')} انرژی).`,
          isMajor: true,
          createdAt: nowDate.toISOString(),
        };

    const nextHistory = conquestEntry
      ? [conquestEntry, ...(gameSave.history ?? [])].slice(0, 50)
      : gameSave.history;

    const conquestLog: ActivityLogEntry = {
      id: `log_conquest_${targetPlanet.id}_${Date.now()}`,
      kind: 'battle',
      title: `فتح سیاره ${targetPlanet.name}`,
      detail: alreadyConquered
        ? 'نبرد فتح با پیروزی به پایان رسید.'
        : `سیاره ${targetPlanet.name} به قلمرو شما افزوده شد.`,
      year: planet.year ?? 1,
      xpDelta: PLAYER_XP_REWARDS.BATTLE_VICTORY,
      goldDelta: goldGain,
      diamondDelta: diamondGain > 0 ? diamondGain : undefined,
      resourceDeltas:
        popGain > 0 || energyGain > 0
          ? { population: popGain, energy: energyGain }
          : undefined,
      createdAt: nowDate.toISOString(),
    };

    const currentOwnedPlanets: Record<string, OwnedPlanetState> = {
      ...(gameSave.ownedPlanets ?? {}),
    };
    let newlyCreatedPlanet: OwnedPlanetState | null = null;
    if (isStandalonePlanetId(targetPlanet.id) && !currentOwnedPlanets[targetPlanet.id]) {
      newlyCreatedPlanet = createOwnedPlanetForWorld(targetPlanet.id, {
        ...gameSave,
        ownedPlanets: currentOwnedPlanets,
      });
      currentOwnedPlanets[targetPlanet.id] = newlyCreatedPlanet;
    }

    const nextSaveBase: GameSave = {
      ...gameSave,
      playerXp: (gameSave.playerXp ?? 0) + PLAYER_XP_REWARDS.BATTLE_VICTORY,
      gold: (gameSave.gold ?? INITIAL_GOLD) + goldGain,
      diamonds: (gameSave.diamonds ?? 50) + diamondGain,
      conqueredPlanets: nextConquered,
      dailyQuests: questUpdatedSave.dailyQuests,
      dailyQuestsProgress: questUpdatedSave.dailyQuestsProgress,
      ownedPlanets: currentOwnedPlanets,
      planet: {
        ...planet,
        resources: nextResources,
        resourceCaps: nextCaps,
      },
      heroes: nextHeroes,
      history: nextHistory,
      activityLogs: [conquestLog, ...(gameSave.activityLogs ?? [])].slice(0, 20),
      totalActions: gameSave.totalActions + 1,
    };
    const nextSave: GameSave = {
      ...nextSaveBase,
      ownedPlanets: reconcileOwnedPlanetsForSave(nextSaveBase),
    };

    setGameSave(nextSave);
    setExistingSave(nextSave);

    try {
      const persisted = await saveGameState(nextSave);
      if (newlyCreatedPlanet) {
        await savePlanetState(persisted.id, newlyCreatedPlanet);
      }
      setGameSave((prev) =>
        prev && prev.id === persisted.id
          ? {
              ...persisted,
              saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
            }
          : persisted,
      );
      setExistingSave((prev) =>
        prev && prev.id === persisted.id
          ? {
              ...persisted,
              saveRevision: Math.max(prev.saveRevision ?? 0, persisted.saveRevision ?? 0),
            }
          : persisted,
      );
    } catch (error) {
      console.warn('[App] handleConquestVictory save failed:', {
        saveId: nextSave.id,
        targetPlanetId: targetPlanet.id,
        saveRevision: nextSave.saveRevision,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const renderContent = () => {
    if (authLoading || isLoadingSave) {
      return (
        <ScreenLoadingFallback
          label={authLoading ? 'در حال بررسی نشست و حافظه دستگاه…' : 'در حال بارگذاری و همگام‌سازی سیاره…'}
          sublabel="تنظیم دنیای سه‌بعدی و ذخیره محلی"
        />
      );
    }

    const activeUid = user?.uid ?? localGuestUid;
    if (loadError && activeUid && !gameSave) {
      return (
        <div className="min-h-[100dvh] overflow-y-auto pb-20 landscape:pb-16 bg-[#0b1120] text-slate-200 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#131c31] border border-slate-800 rounded-2xl p-6 text-center space-y-4">
            <div className="text-lg font-bold text-white">خطا در اتصال به پایگاه داده</div>
            <p className="text-sm text-slate-300 leading-relaxed">{loadError}</p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void fetchUserSave(activeUid, user)}
                className="min-h-[48px] px-5 py-2.5 text-sm font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors whitespace-nowrap"
              >
                تلاش مجدد برای اتصال
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoadError(null);
                  setViewMode('onboarding');
                }}
                className="min-h-[48px] px-4 py-2.5 text-sm font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                ورود به ساخت سیاره
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (viewMode === 'game' && gameSave) {
      return (
        <Suspense fallback={<ScreenLoadingFallback label="در حال ورود به سیاره…" />}>
          <GamePage
            gameSave={gameSave}
            onGameSaveChange={(updated) => {
              setGameSave(updated);
              setExistingSave(updated);
              setUserProfile((prev) =>
                prev || updated.displayName || updated.title || updated.clanId
                  ? {
                      uid: updated.ownerId,
                      displayName:
                        updated.displayName ||
                        prev?.displayName ||
                        user?.displayName ||
                        'معمار کیهانی',
                      title: updated.title || prev?.title || 'فرمانده ستاره‌ساز',
                      clanId:
                        updated.clanId !== undefined
                          ? updated.clanId
                          : (prev?.clanId ?? null),
                      planetName: updated.planet.name,
                      totalPower: prev?.totalPower ?? 0,
                      createdAt: prev?.createdAt,
                      updatedAt: new Date().toISOString(),
                    }
                  : prev,
              );
            }}
            onStartNewPlanet={() => {
              setShowPlanetGenesis(false);
              setViewMode('onboarding');
            }}
            onResetWorld={handleResetWorld}
            onVictoryLoot={handleVictoryLoot}
            onConquestVictory={handleConquestVictory}
            onBattleXp={handleBattleXp}
            isGenesisPlaying={showPlanetGenesis}
            startupIntroSeen={startupIntroSeen}
            suspendWebGL={showCosmicIntro}
          />
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<ScreenLoadingFallback label="در حال آماده‌سازی آفرینش سیاره…" />}>
      <OnboardingView
        user={user}
        localGuestUid={localGuestUid}
        authLoading={authLoading}
        authError={authError}
        onSignIn={handleSignIn}
        onEmailPasswordAuth={handleEmailPasswordAuth}
        onGuestSignIn={handleGuestSignIn}
        onSignOut={handleSignOut}
        onClearAuthError={() => setAuthError(null)}
        hasExistingSave={Boolean(existingSave)}
        suspendWebGL={showCosmicIntro}
        onCreatingPlanetChange={setCreatingPlanet}
        onResumeExisting={() => {
          if (existingSave) {
            setShowPlanetGenesis(false);
            setGameSave(existingSave);
            setViewMode('game');
            beginWorldEntry(INTRO_DURATION_SEC * 1000);
          }
        }}
        onComplete={async (savedGame) => {
          const homePlanetDoc = buildHomeOwnedPlanet(savedGame);
          const preservedDisplayName =
            savedGame.displayName || userProfile?.displayName || user?.displayName || undefined;
          const preservedTitle = savedGame.title || userProfile?.title || undefined;
          const preservedClanId =
            savedGame.clanId !== undefined ? savedGame.clanId : (userProfile?.clanId ?? null);

          const enriched: GameSave = {
            ...savedGame,
            ...(preservedDisplayName ? { displayName: preservedDisplayName } : {}),
            ...(preservedTitle ? { title: preservedTitle } : {}),
            clanId: preservedClanId,
            dailyQuestsProgress: undefined,
            dungeonProgress: {},
            activePlanetId: HOME_PLANET_ID,
            ownedPlanets: {
              [HOME_PLANET_ID]: homePlanetDoc,
            },
          };

          const persisted = await startFreshWorldSave(enriched);

          setCreatingPlanet({ active: false });
          if (worldEntryTimerRef.current !== null) {
            window.clearTimeout(worldEntryTimerRef.current);
            worldEntryTimerRef.current = null;
          }
          setIsEnteringWorld(false);
          setGameSave(persisted);
          setExistingSave(persisted);
          setViewMode('game');
          setShowPlanetGenesis(true);

          if (user && (preservedDisplayName || preservedTitle || preservedClanId)) {
            const finalDisplayName = preservedDisplayName || 'معمار کیهانی';
            const finalTitle = preservedTitle || 'فرمانده ستاره‌ساز';
            try {
              const { profile, updatedSave } = await saveUserProfileAndSyncSave({
                uid: user.uid,
                displayName: finalDisplayName,
                title: finalTitle,
                gameSave: persisted,
              });
              setUserProfile(profile);
              setGameSave((prev) =>
                prev && prev.id === updatedSave.id
                  ? {
                      ...prev,
                      displayName: updatedSave.displayName,
                      title: updatedSave.title,
                      clanId: updatedSave.clanId,
                      saveRevision: Math.max(prev.saveRevision ?? 0, updatedSave.saveRevision ?? 0),
                      updatedAt: updatedSave.updatedAt,
                    }
                  : prev,
              );
              setExistingSave((prev) =>
                prev && prev.id === updatedSave.id
                  ? {
                      ...prev,
                      displayName: updatedSave.displayName,
                      title: updatedSave.title,
                      clanId: updatedSave.clanId,
                      saveRevision: Math.max(prev.saveRevision ?? 0, updatedSave.saveRevision ?? 0),
                      updatedAt: updatedSave.updatedAt,
                    }
                  : prev,
              );

              if (preservedClanId) {
                await syncMemberInClan({
                  uid: user.uid,
                  clanId: preservedClanId,
                  displayName: finalDisplayName,
                  title: finalTitle,
                  gameSave: updatedSave,
                });
              }
            } catch (profileSyncError) {
              console.warn('[App] Post-onboarding profile/clan sync failed:', {
                saveId: persisted.id,
                clanId: preservedClanId,
                error:
                  profileSyncError instanceof Error
                    ? profileSyncError.message
                    : String(profileSyncError),
              });
            }
          }
        }}
      />
      </Suspense>
    );
  };

  const hasActiveSession = Boolean(user || localGuestUid);

  const activeScreenKey =
    authLoading || isLoadingSave
      ? 'loading'
      : loadError && hasActiveSession && !gameSave
        ? 'error'
        : viewMode === 'game' && gameSave
          ? `game_${gameSave.id}`
          : 'onboarding';

  const hasBlockingLoadError = Boolean(loadError && hasActiveSession && !gameSave);

  const showCosmicIntro =
    !hasBlockingLoadError &&
    !showPlanetGenesis &&
    (showInitialIntro ||
      authLoading ||
      isLoadingSave ||
      creatingPlanet.active ||
      isEnteringWorld);

  const canEnterNow = !authLoading && !isLoadingSave && !creatingPlanet.active;

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeScreenKey}
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full min-h-[100dvh]"
        >
          {renderContent()}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {showCosmicIntro && (
          <motion.div
            key="cosmic-intro-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[80]"
          >
            <CosmicIntroShowcase3D
              isReadyToEnter={canEnterNow}
              onEnter={() => {
                if (worldEntryTimerRef.current !== null) {
                  window.clearTimeout(worldEntryTimerRef.current);
                  worldEntryTimerRef.current = null;
                }
                setShowInitialIntro(false);
                setIsEnteringWorld(false);
                setStartupIntroSeen(true);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {showPlanetGenesis && viewMode === 'game' && gameSave && (
        <Suspense fallback={<ScreenLoadingFallback label="در حال آغاز تکوین سیاره…" />}>
          <PlanetGenesisSequence
            seedSkin={getSeedSkin(gameSave.planet.seedId)}
            planetName={gameSave.planet.name}
            raceName={gameSave.planet.race}
            onComplete={() => setShowPlanetGenesis(false)}
          />
        </Suspense>
      )}
    </>
  );
}

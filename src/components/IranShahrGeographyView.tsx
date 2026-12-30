/**
 * @file IranShahrGeographyView.tsx
 * @description Visual geography interactive view, Shushtar hydraulic control center,
 * and offline save manager for Iran-Shahr.
 * Fully offline-first, Persian RTL, mobile ergonomic touch targets (>= 44px), and hardware back dismiss.
 */

'use client';

import React, { Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { getIranShahrGeographyConfig, IranShahrZone } from '../utils/iranShahrGeographyEngine';
import {
  getIranShahrMonuments,
  getIranShahrLiteraryPieces,
  getIranShahrMonumentById,
  IranShahrMonument,
  IranShahrLiteraryPiece,
} from '../utils/iranplanetRegistry';
import {
  IRANSHAHR_STATE_CHANGE_EVENT,
  loadIranShahrSaveFromStorage,
  persistIranShahrSaveToStorage,
  unlockIranShahrMonumentInSave,
  solveIranShahrLiteraryInSave,
  updateSevenLaborsInSave,
  addPlunderInSave,
  IranShahrSaveData,
} from '../utils/iranShahrSaveEngine';
import { isIranShahrMonumentLocked } from '../utils/iranShahrBundleEngine';
import {
  SHUSHTAR_BASE_IRRIGATION_RADIUS,
  SHUSHTAR_MONUMENT_ID,
  SHUSHTAR_SLUICE_PRESETS,
  clearShushtarCanalSilt,
  computeShushtarHydrologySnapshot,
  constructShushtarWatermills,
  loadShushtarOperationalState,
  saveShushtarOperationalState,
  type ShushtarOperationalState,
  type ShushtarSluiceMode,
} from '../utils/iranShahrShushtarEngine';
import {
  QANAT_EXTRACTION_PRESETS,
  QANAT_MONUMENT_ID,
  computeQanatSnapshot,
  constructIranShahrQanat,
  loadQanatOperationalState,
  saveQanatOperationalState,
  type QanatExtractionMode,
  type QanatOperationalState,
} from '../utils/iranShahrQanatEngine';
import {
  PASARGADAE_GARDEN_PRESETS,
  PASARGADAE_MONUMENT_ID,
  computePasargadaeSnapshot,
  constructPasargadaeGarden,
  loadPasargadaeOperationalState,
  savePasargadaeOperationalState,
  tendPasargadaeGarden,
  type PasargadaeGardenMode,
  type PasargadaeOperationalState,
} from '../utils/iranShahrPasargadaeEngine';
import {
  WINDCATCHER_AIRFLOW_PRESETS,
  WINDCATCHERS_MONUMENT_ID,
  cleanWindcatcherVents,
  computeWindcatchersSnapshot,
  constructYazdWindcatchers,
  loadWindcatchersOperationalState,
  saveWindcatchersOperationalState,
  type WindcatcherAirflowMode,
  type WindcatchersOperationalState,
} from '../utils/iranShahrWindcatchersEngine';
import {
  ICEHOUSE_MONUMENT_ID,
  ICEHOUSE_STORAGE_PRESETS,
  computeIcehouseSnapshot,
  constructTraditionalIcehouse,
  loadIcehouseOperationalState,
  repairIcehousePlaster,
  saveIcehouseOperationalState,
  type IcehouseSnapshot,
  type IcehouseStorageMode,
  type IcehouseOperationalState,
} from '../utils/iranShahrIcehouseEngine';
import {
  MARAGHEH_MONUMENT_ID,
  MARAGHEH_OBSERVATION_PRESETS,
  calibrateMaraghehAstrolabe,
  computeMaraghehSnapshot,
  constructMaraghehObservatory,
  loadMaraghehOperationalState,
  saveMaraghehOperationalState,
  type MaraghehObservationMode,
  type MaraghehOperationalState,
} from '../utils/iranShahrMaraghehEngine';
import {
  GUNDISHAPUR_MONUMENT_ID,
  GUNDISHAPUR_ACADEMY_PRESETS,
  computeGundishapurSnapshot,
  constructGundishapurAcademy,
  loadGundishapurOperationalState,
  restockGundishapurHerbarium,
  saveGundishapurOperationalState,
  type GundishapurAcademyMode,
  type GundishapurOperationalState,
} from '../utils/iranShahrGundishapurEngine';
import {
  PERSEPOLIS_MONUMENT_ID,
  PERSEPOLIS_CEREMONY_PRESETS,
  computePersepolisSnapshot,
  constructPersepolis,
  loadPersepolisOperationalState,
  renewPersepolisProtocols,
  savePersepolisOperationalState,
  type PersepolisCeremonyMode,
  type PersepolisOperationalState,
} from '../utils/iranShahrPersepolisEngine';
import {
  CHOGHA_ZANBIL_MONUMENT_ID,
  CHOGHA_ZANBIL_MODE_PRESETS,
  computeChoghaZanbilSnapshot,
  constructChoghaZanbil,
  loadChoghaZanbilOperationalState,
  restoreChoghaZanbilBricks,
  saveChoghaZanbilOperationalState,
  type ChoghaZanbilMode,
  type ChoghaZanbilOperationalState,
} from '../utils/iranShahrChoghaZanbilEngine';
import {
  ARG_BAM_MONUMENT_ID,
  ARG_BAM_MODE_PRESETS,
  computeArgBamSnapshot,
  constructArgBam,
  loadArgBamOperationalState,
  repairArgBamKahgel,
  saveArgBamOperationalState,
  type ArgBamCitadelMode,
  type ArgBamOperationalState,
} from '../utils/iranShahrArgBamEngine';
import {
  ALAMUT_MONUMENT_ID,
  ALAMUT_MODE_PRESETS,
  computeAlamutSnapshot,
  constructAlamutCastle,
  loadAlamutOperationalState,
  resupplyAlamutConvoy,
  saveAlamutOperationalState,
  type AlamutCastleMode,
  type AlamutOperationalState,
} from '../utils/iranShahrAlamutEngine';
import {
  BAZAAR_TIMCHEH_MONUMENT_ID,
  BAZAAR_TIMCHEH_MODE_PRESETS,
  computeBazaarTimchehSnapshot,
  constructBazaarTimcheh,
  loadBazaarTimchehOperationalState,
  reorganizeBazaarGuilds,
  saveBazaarTimchehOperationalState,
  type BazaarTimchehMode,
  type BazaarTimchehOperationalState,
} from '../utils/iranShahrBazaarTimchehEngine';
import {
  CARAVANSERAI_MONUMENT_ID,
  CARAVANSERAI_MODE_PRESETS,
  computeCaravanseraiSnapshot,
  constructShahAbbasiCaravanserai,
  loadCaravanseraiOperationalState,
  restockCaravanseraiProvisions,
  saveCaravanseraiOperationalState,
  type CaravanseraiMode,
  type CaravanseraiOperationalState,
} from '../utils/iranShahrCaravanseraiEngine';
import {
  KHAJU_BRIDGE_MONUMENT_ID,
  KHAJU_BRIDGE_MODE_PRESETS,
  computeKhajuBridgeSnapshot,
  constructKhajuBridge,
  dredgeKhajuSluices,
  loadKhajuBridgeOperationalState,
  saveKhajuBridgeOperationalState,
  type KhajuBridgeMode,
  type KhajuBridgeOperationalState,
} from '../utils/iranShahrKhajuBridgeEngine';
import {
  ADUR_GUSHNASP_MONUMENT_ID,
  ADUR_GUSHNASP_MODE_PRESETS,
  computeAdurGushnaspSnapshot,
  constructAdurGushnasp,
  loadAdurGushnaspOperationalState,
  saveAdurGushnaspOperationalState,
  tendAdurGushnaspFlame,
  type AdurGushnaspMode,
  type AdurGushnaspOperationalState,
} from '../utils/iranShahrAdurGushnaspEngine';
import {
  CTESIPHON_ARCH_MONUMENT_ID,
  CTESIPHON_ARCH_MODE_PRESETS,
  computeCtesiphonSnapshot,
  constructCtesiphonArch,
  loadCtesiphonOperationalState,
  reinforceCtesiphonVault,
  saveCtesiphonOperationalState,
  type CtesiphonArchMode,
  type CtesiphonArchOperationalState,
} from '../utils/iranShahrCtesiphonEngine';
import {
  BISTOON_MONUMENT_ID,
  BISTOON_MODE_PRESETS,
  computeBistoonSnapshot,
  conserveBistoonRelief,
  constructBistoonInscription,
  loadBistoonOperationalState,
  saveBistoonOperationalState,
  type BistoonInscriptionMode,
  type BistoonOperationalState,
} from '../utils/iranShahrBistoonEngine';
import {
  SOLTANIYEH_DOME_MONUMENT_ID,
  SOLTANIYEH_MODE_PRESETS,
  computeSoltaniyehSnapshot,
  constructSoltaniyehDome,
  loadSoltaniyehOperationalState,
  restoreSoltaniyehTiles,
  saveSoltaniyehOperationalState,
  type SoltaniyehDomeMode,
  type SoltaniyehOperationalState,
} from '../utils/iranShahrSoltaniyehEngine';
import {
  HISTORIC_WATCHTOWERS_MONUMENT_ID,
  HISTORIC_WATCHTOWERS_MODE_PRESETS,
  computeHistoricWatchtowersSnapshot,
  constructHistoricWatchtowers,
  loadHistoricWatchtowersOperationalState,
  restoreHistoricWatchtowersMasonry,
  saveHistoricWatchtowersOperationalState,
  type HistoricWatchtowersMode,
  type HistoricWatchtowersOperationalState,
} from '../utils/iranShahrHistoricWatchtowersEngine';
import {
  ANCESTRAL_MAUSOLEUM_MONUMENT_ID,
  ANCESTRAL_MAUSOLEUM_MODE_PRESETS,
  computeAncestralMausoleumSnapshot,
  constructAncestralMausoleum,
  loadAncestralMausoleumOperationalState,
  restoreAncestralMausoleumLanterns,
  saveAncestralMausoleumOperationalState,
  type AncestralMausoleumMode,
  type AncestralMausoleumOperationalState,
} from '../utils/iranShahrAncestralMausoleumEngine';
import {
  createLiterarySealPayload,
  pushRecentSealCoupletId,
  type LiterarySealPayload,
  type LiterarySealTrigger,
} from '../utils/iranShahrLiterarySealEngine';
import {
  loadLiteraryOperationalState,
  resolveLiteraryChoice,
  saveLiteraryOperationalState,
  type LiteraryOperationalState,
} from '../utils/iranShahrLiteraryEngine';
import {
  loadMythicHeroesState,
  saveMythicHeroesState,
  unlockMythicHero,
  upgradeMythicHero,
  toggleDeployMythicHero,
  type MythicHeroId,
  type MythicHeroesOperationalState,
} from '../utils/iranShahrMythicHeroesEngine';
import { IranShahrLiterarySealToast } from './IranShahrLiterarySealToast';
import { IranShahrPortraitBadge } from './IranShahrPortraitBadge';
import { playIranShahrSfx } from '../utils/gameAudioAndFeelEngine';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';

const IranShahrLiteraryView = React.lazy(() =>
  import('./IranShahrLiteraryView').then((m) => ({ default: m.IranShahrLiteraryView })),
);

const IranShahrHeroCardsView = React.lazy(() =>
  import('./IranShahrHeroCardsView').then((m) => ({ default: m.IranShahrHeroCardsView })),
);

class HeroCardsTabErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidUpdate(prevProps: { resetKey?: string }): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        dir="rtl"
        className="rounded-2xl border border-amber-500/40 bg-slate-950/90 p-5 text-center text-xs text-slate-200 space-y-2"
      >
        <p className="font-bold text-amber-200">بارگذاری کارت قهرمانان با وقفه روبه‌رو شد.</p>
        <button
          type="button"
          onClick={() => this.setState({ hasError: false })}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-amber-500/20 border border-amber-400/50 px-4 py-2 text-xs font-bold text-amber-100 cursor-pointer"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }
}

class LiteraryTabErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidUpdate(prevProps: { resetKey?: string }): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        dir="rtl"
        className="rounded-2xl border border-amber-500/40 bg-slate-950/90 p-5 text-center text-xs text-slate-200 space-y-2"
      >
        <p className="font-bold text-amber-200">بارگذاری دفتر حکمت با وقفه روبه‌رو شد.</p>
        <button
          type="button"
          onClick={() => this.setState({ hasError: false })}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-amber-500/20 border border-amber-400/50 px-4 py-2 text-xs font-bold text-amber-100 cursor-pointer"
        >
          تلاش دوباره
        </button>
      </div>
    );
  }
}
import {
  Mountain,
  Compass,
  Droplet,
  Sparkles,
  Shield,
  X,
  Save,
  CheckCircle2,
  Award,
  Scroll,
  Coins,
  Waves,
  Wrench,
  Users,
  Zap,
  AlertTriangle,
  Wind,
  Snowflake,
  Orbit,
  Star,
  BookOpen,
  HeartPulse,
  GraduationCap,
  Landmark,
  Crown,
  Flame,
  Eye,
} from 'lucide-react';

interface IranShahrGeographyViewProps {
  onClose: () => void;
  saveId?: string;
  isIranShahrActive?: boolean;
  prefersReducedMotion?: boolean;
  initialTab?: 'geography' | 'persistence' | 'literary' | 'heroes';
  onFocusMonument3D?: (monumentId: string, labelFa?: string) => void;
  onTriggerLiterarySeal?: (trigger: LiterarySealTrigger, contextLabel?: string) => void;
  onLiterarySoulEssenceGranted?: (delta: number) => void;
  onLiteraryNowruzMoraleBoost?: (moraleDelta: number) => void;
  onReplayPrologue?: () => void;
}

const ZONE_TYPE_LABELS_FA: Readonly<Record<IranShahrZone['type'], string>> = {
  snow_peak: 'قله برفی و سرچشمه',
  central_plateau: 'فلات حاصلخیز مرکزی',
  main_river: 'رودخانه و شریان آبی',
  rocky_margin: 'حاشیه کوهستانی و دفاعی',
  turquoise_halo: 'هاله فیروزه‌ای تمدن',
  monument_slot: 'عرصه بنای تاریخی',
};

const SLUICE_MODE_ORDER: readonly ShushtarSluiceMode[] = [
  'balanced',
  'irrigation_surge',
  'mill_overdrive',
];

const QANAT_EXTRACTION_MODE_ORDER: readonly QanatExtractionMode[] = [
  'sustainable',
  'oasis_expansion',
  'recharge_conservation',
];

const PASARGADAE_GARDEN_MODE_ORDER: readonly PasargadaeGardenMode[] = [
  'harmony_sanctuary',
  'royal_banquet',
  'cypress_nursery',
];

const WINDCATCHER_AIRFLOW_MODE_ORDER: readonly WindcatcherAirflowMode[] = [
  'passive_breeze',
  'desert_cyclone',
  'qanat_cool_cellar',
];

const ICEHOUSE_STORAGE_MODE_ORDER: readonly IcehouseStorageMode[] = [
  'balanced_preserve',
  'summer_harvest_max',
  'winter_emergency_vault',
];

const MARAGHEH_OBSERVATION_MODE_ORDER: readonly MaraghehObservationMode[] = [
  'zij_ilkhani',
  'deep_cosmos_scan',
  'celestial_calendar',
];

const GUNDISHAPUR_ACADEMY_MODE_ORDER: readonly GundishapurAcademyMode[] = [
  'bimaristan_care',
  'grand_symposium',
  'plague_quarantine',
];

const PERSEPOLIS_CEREMONY_MODE_ORDER: readonly PersepolisCeremonyMode[] = [
  'nowruz_tribute',
  'imperial_congress',
  'sacred_hearth_focus',
];

const CHOGHA_ZANBIL_MODE_ORDER: readonly ChoghaZanbilMode[] = [
  'ziggurat_bastion',
  'sacred_ward',
  'elamite_archive',
];

const ARG_BAM_MODE_ORDER: readonly ArgBamCitadelMode[] = [
  'clay_ramparts',
  'garrison_bastion',
  'caravan_citadel',
];

const ALAMUT_MODE_ORDER: readonly AlamutCastleMode[] = [
  'eagle_nest_watch',
  'elite_vanguard',
  'mountain_intelligence',
];

const BAZAAR_TIMCHEH_MODE_ORDER: readonly BazaarTimchehMode[] = [
  'guild_balance',
  'silk_caravan_boom',
  'artisan_reserve',
];

const CARAVANSERAI_MODE_ORDER: readonly CaravanseraiMode[] = [
  'silk_road_inn',
  'merchant_caravan_hub',
  'travelers_rumor_court',
];

const KHAJU_BRIDGE_MODE_ORDER: readonly KhajuBridgeMode[] = [
  'sluice_balance',
  'floodgate_barrier',
  'lantern_promenade',
];

const ADUR_GUSHNASP_MODE_ORDER: readonly AdurGushnaspMode[] = [
  'eternal_flame_balance',
  'war_hearth_forge',
  'lakeside_sanctuary',
];

const CTESIPHON_MODE_ORDER: readonly CtesiphonArchMode[] = [
  'chain_of_justice',
  'imperial_council_decree',
  'covenant_of_wisdom',
];

const BISTOON_MODE_ORDER: readonly BistoonInscriptionMode[] = [
  'trilingual_chronicle',
  'royal_proclamation',
  'eternal_stone_archive',
];

const SOLTANIYEH_MODE_ORDER: readonly SoltaniyehDomeMode[] = [
  'imperial_turquoise_dome',
  'ascended_era_beacon',
  'geometric_muqarnas_sanctuary',
];

const WATCHTOWERS_MODE_ORDER: readonly HistoricWatchtowersMode[] = [
  'beacon_patrol',
  'high_alert_signal_chain',
  'night_lantern_ward',
];

const MAUSOLEUM_MODE_ORDER: readonly AncestralMausoleumMode[] = [
  'memorial_cypress_sanctuary',
  'grand_soul_extraction_vigil',
  'serene_ancestral_pilgrimage',
];

export const IranShahrGeographyView: React.FC<IranShahrGeographyViewProps> = ({
  onClose,
  saveId,
  isIranShahrActive = true,
  prefersReducedMotion,
  initialTab,
  onFocusMonument3D,
  onTriggerLiterarySeal,
  onLiterarySoulEssenceGranted,
  onLiteraryNowruzMoraleBoost,
  onReplayPrologue,
}) => {
  const config = useMemo(() => getIranShahrGeographyConfig(), []);
  const monuments = useMemo(() => getIranShahrMonuments(), []);
  const literaryPieces = useMemo(() => getIranShahrLiteraryPieces(), []);
  const shushtarSpec = useMemo(() => getIranShahrMonumentById(SHUSHTAR_MONUMENT_ID), []);
  const shushtarCost = shushtarSpec?.baseCost ?? { gold: 120, energy: 50, stone: 200 };
  const qanatSpec = useMemo(() => getIranShahrMonumentById(QANAT_MONUMENT_ID), []);
  const qanatCost = qanatSpec?.baseCost ?? { gold: 90, energy: 30, stone: 150 };
  const pasargadaeSpec = useMemo(() => getIranShahrMonumentById(PASARGADAE_MONUMENT_ID), []);
  const pasargadaeCost = pasargadaeSpec?.baseCost ?? { gold: 200, energy: 80, stone: 250 };
  const windcatchersSpec = useMemo(() => getIranShahrMonumentById(WINDCATCHERS_MONUMENT_ID), []);
  const windcatchersCost = windcatchersSpec?.baseCost ?? { gold: 100, energy: 40, stone: 120 };
  const icehouseSpec = useMemo(() => getIranShahrMonumentById(ICEHOUSE_MONUMENT_ID), []);
  const icehouseCost = icehouseSpec?.baseCost ?? { gold: 110, energy: 50, stone: 140 };
  const maraghehSpec = useMemo(() => getIranShahrMonumentById(MARAGHEH_MONUMENT_ID), []);
  const maraghehCost = maraghehSpec?.baseCost ?? { gold: 250, energy: 150, stone: 300 };
  const gundishapurSpec = useMemo(() => getIranShahrMonumentById(GUNDISHAPUR_MONUMENT_ID), []);
  const gundishapurCost = gundishapurSpec?.baseCost ?? { gold: 280, energy: 120, stone: 250 };
  const persepolisSpec = useMemo(() => getIranShahrMonumentById(PERSEPOLIS_MONUMENT_ID), []);
  const persepolisCost = persepolisSpec?.baseCost ?? { gold: 500, energy: 250, stone: 800 };
  const choghaZanbilSpec = useMemo(() => getIranShahrMonumentById(CHOGHA_ZANBIL_MONUMENT_ID), []);
  const choghaZanbilCost = choghaZanbilSpec?.baseCost ?? { gold: 400, energy: 200, stone: 700 };
  const argBamSpec = useMemo(() => getIranShahrMonumentById(ARG_BAM_MONUMENT_ID), []);
  const argBamCost = argBamSpec?.baseCost ?? { gold: 300, energy: 100, stone: 600 };
  const alamutSpec = useMemo(() => getIranShahrMonumentById(ALAMUT_MONUMENT_ID), []);
  const alamutCost = alamutSpec?.baseCost ?? { gold: 320, energy: 180, stone: 500 };
  const bazaarSpec = useMemo(() => getIranShahrMonumentById(BAZAAR_TIMCHEH_MONUMENT_ID), []);
  const bazaarCost = bazaarSpec?.baseCost ?? { gold: 220, energy: 70, stone: 350 };
  const caravanseraiSpec = useMemo(() => getIranShahrMonumentById(CARAVANSERAI_MONUMENT_ID), []);
  const caravanseraiCost = caravanseraiSpec?.baseCost ?? { gold: 180, energy: 60, stone: 300 };
  const khajuBridgeSpec = useMemo(() => getIranShahrMonumentById(KHAJU_BRIDGE_MONUMENT_ID), []);
  const khajuBridgeCost = khajuBridgeSpec?.baseCost ?? { gold: 240, energy: 90, stone: 400 };
  const adurGushnaspSpec = useMemo(() => getIranShahrMonumentById(ADUR_GUSHNASP_MONUMENT_ID), []);
  const adurGushnaspCost = adurGushnaspSpec?.baseCost ?? { gold: 350, energy: 300, stone: 450 };
  const ctesiphonSpec = useMemo(() => getIranShahrMonumentById(CTESIPHON_ARCH_MONUMENT_ID), []);
  const ctesiphonCost = ctesiphonSpec?.baseCost ?? { gold: 450, energy: 220, stone: 750 };
  const bistoonSpec = useMemo(() => getIranShahrMonumentById(BISTOON_MONUMENT_ID), []);
  const bistoonCost = bistoonSpec?.baseCost ?? { gold: 160, energy: 80, stone: 300 };
  const soltaniyehSpec = useMemo(() => getIranShahrMonumentById(SOLTANIYEH_DOME_MONUMENT_ID), []);
  const soltaniyehCost = soltaniyehSpec?.baseCost ?? { gold: 380, energy: 190, stone: 650 };
  const watchtowersSpec = useMemo(
    () => getIranShahrMonumentById(HISTORIC_WATCHTOWERS_MONUMENT_ID),
    [],
  );
  const watchtowersCost = watchtowersSpec?.baseCost ?? { gold: 130, energy: 60, stone: 220 };
  const mausoleumSpec = useMemo(
    () => getIranShahrMonumentById(ANCESTRAL_MAUSOLEUM_MONUMENT_ID),
    [],
  );
  const mausoleumCost = mausoleumSpec?.baseCost ?? { gold: 150, energy: 70, stone: 280 };

  const [activeTab, setActiveTab] = useState<'geography' | 'persistence' | 'literary' | 'heroes'>(
    initialTab ?? 'geography',
  );
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [waveFilter, setWaveFilter] = useState<
    'all' | 'water_knowledge' | 'glory_defense' | 'ritual_culture'
  >('all');
  const [selectedZone, setSelectedZone] = useState<IranShahrZone | null>(config.zones[0] || null);
  const [localLiterarySeal, setLocalLiterarySeal] = useState<LiterarySealPayload | null>(null);
  const recentCoupletIdsRef = useRef<readonly string[]>([]);
  const sealSeedRef = useRef<number>(0);

  const [saveData, setSaveData] = useState<IranShahrSaveData>(() =>
    loadIranShahrSaveFromStorage(saveId),
  );
  const [shushtarOp, setShushtarOp] = useState<ShushtarOperationalState>(() =>
    loadShushtarOperationalState(saveId),
  );
  const [qanatOp, setQanatOp] = useState<QanatOperationalState>(() =>
    loadQanatOperationalState(saveId),
  );
  const [pasargadaeOp, setPasargadaeOp] = useState<PasargadaeOperationalState>(() =>
    loadPasargadaeOperationalState(saveId),
  );
  const [windcatchersOp, setWindcatchersOp] = useState<WindcatchersOperationalState>(() =>
    loadWindcatchersOperationalState(saveId),
  );
  const [icehouseOp, setIcehouseOp] = useState<IcehouseOperationalState>(() =>
    loadIcehouseOperationalState(saveId),
  );
  const [maraghehOp, setMaraghehOp] = useState<MaraghehOperationalState>(() =>
    loadMaraghehOperationalState(saveId),
  );
  const [gundishapurOp, setGundishapurOp] = useState<GundishapurOperationalState>(() =>
    loadGundishapurOperationalState(saveId),
  );
  const [persepolisOp, setPersepolisOp] = useState<PersepolisOperationalState>(() =>
    loadPersepolisOperationalState(saveId),
  );
  const [choghaZanbilOp, setChoghaZanbilOp] = useState<ChoghaZanbilOperationalState>(() =>
    loadChoghaZanbilOperationalState(saveId),
  );
  const [argBamOp, setArgBamOp] = useState<ArgBamOperationalState>(() =>
    loadArgBamOperationalState(saveId),
  );
  const [alamutOp, setAlamutOp] = useState<AlamutOperationalState>(() =>
    loadAlamutOperationalState(saveId),
  );
  const [bazaarOp, setBazaarOp] = useState<BazaarTimchehOperationalState>(() =>
    loadBazaarTimchehOperationalState(saveId),
  );
  const [caravanseraiOp, setCaravanseraiOp] = useState<CaravanseraiOperationalState>(() =>
    loadCaravanseraiOperationalState(saveId),
  );
  const [khajuBridgeOp, setKhajuBridgeOp] = useState<KhajuBridgeOperationalState>(() =>
    loadKhajuBridgeOperationalState(saveId),
  );
  const [adurGushnaspOp, setAdurGushnaspOp] = useState<AdurGushnaspOperationalState>(() =>
    loadAdurGushnaspOperationalState(saveId),
  );
  const [ctesiphonOp, setCtesiphonOp] = useState<CtesiphonArchOperationalState>(() =>
    loadCtesiphonOperationalState(saveId),
  );
  const [bistoonOp, setBistoonOp] = useState<BistoonOperationalState>(() =>
    loadBistoonOperationalState(saveId),
  );
  const [soltaniyehOp, setSoltaniyehOp] = useState<SoltaniyehOperationalState>(() =>
    loadSoltaniyehOperationalState(saveId),
  );
  const [watchtowersOp, setWatchtowersOp] = useState<HistoricWatchtowersOperationalState>(() =>
    loadHistoricWatchtowersOperationalState(saveId),
  );
  const [mausoleumOp, setMausoleumOp] = useState<AncestralMausoleumOperationalState>(() =>
    loadAncestralMausoleumOperationalState(saveId),
  );
  const [literaryOp, setLiteraryOp] = useState<LiteraryOperationalState>(() =>
    loadLiteraryOperationalState(saveId),
  );
  const [mythicOp, setMythicOp] = useState<MythicHeroesOperationalState>(() =>
    loadMythicHeroesState(saveId),
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const shushtarSnapshot = useMemo(
    () => computeShushtarHydrologySnapshot(saveData, shushtarOp),
    [saveData, shushtarOp],
  );

  const qanatSnapshot = useMemo(
    () => computeQanatSnapshot(saveData, qanatOp),
    [saveData, qanatOp],
  );

  const pasargadaeSnapshot = useMemo(
    () => computePasargadaeSnapshot(saveData, pasargadaeOp),
    [saveData, pasargadaeOp],
  );

  const windcatchersSnapshot = useMemo(
    () => computeWindcatchersSnapshot(saveData, windcatchersOp),
    [saveData, windcatchersOp],
  );

  const icehouseSnapshot = useMemo(
    () => computeIcehouseSnapshot(saveData, icehouseOp),
    [saveData, icehouseOp],
  );

  const maraghehSnapshot = useMemo(
    () => computeMaraghehSnapshot(saveData, maraghehOp),
    [saveData, maraghehOp],
  );

  const gundishapurSnapshot = useMemo(
    () => computeGundishapurSnapshot(saveData, gundishapurOp),
    [saveData, gundishapurOp],
  );

  const persepolisSnapshot = useMemo(
    () => computePersepolisSnapshot(saveData, persepolisOp),
    [saveData, persepolisOp],
  );

  const choghaZanbilSnapshot = useMemo(
    () => computeChoghaZanbilSnapshot(saveData, choghaZanbilOp),
    [saveData, choghaZanbilOp],
  );

  const argBamSnapshot = useMemo(
    () => computeArgBamSnapshot(saveData, argBamOp),
    [saveData, argBamOp],
  );

  const alamutSnapshot = useMemo(
    () => computeAlamutSnapshot(saveData, alamutOp),
    [saveData, alamutOp],
  );

  const bazaarSnapshot = useMemo(
    () => computeBazaarTimchehSnapshot(saveData, bazaarOp),
    [saveData, bazaarOp],
  );

  const caravanseraiSnapshot = useMemo(
    () => computeCaravanseraiSnapshot(saveData, caravanseraiOp),
    [saveData, caravanseraiOp],
  );

  const khajuBridgeSnapshot = useMemo(
    () => computeKhajuBridgeSnapshot(saveData, khajuBridgeOp),
    [saveData, khajuBridgeOp],
  );

  const adurGushnaspSnapshot = useMemo(
    () => computeAdurGushnaspSnapshot(saveData, adurGushnaspOp),
    [saveData, adurGushnaspOp],
  );

  const ctesiphonSnapshot = useMemo(
    () => computeCtesiphonSnapshot(saveData, ctesiphonOp),
    [saveData, ctesiphonOp],
  );

  const bistoonSnapshot = useMemo(
    () => computeBistoonSnapshot(saveData, bistoonOp),
    [saveData, bistoonOp],
  );

  const soltaniyehSnapshot = useMemo(
    () => computeSoltaniyehSnapshot(saveData, soltaniyehOp),
    [saveData, soltaniyehOp],
  );

  const watchtowersSnapshot = useMemo(
    () => computeHistoricWatchtowersSnapshot(saveData, watchtowersOp),
    [saveData, watchtowersOp],
  );

  const mausoleumSnapshot = useMemo(
    () => computeAncestralMausoleumSnapshot(saveData, mausoleumOp),
    [saveData, mausoleumOp],
  );

  const monumentsNeedingMaintenanceCount = useMemo(() => {
    let count = 0;
    if (shushtarSnapshot.isConstructed && shushtarSnapshot.needsDesilting) count += 1;
    if (pasargadaeSnapshot.isConstructed && pasargadaeSnapshot.isVitalityLow) count += 1;
    if (windcatchersSnapshot.isConstructed && windcatchersSnapshot.needsVentCleaning) count += 1;
    if (icehouseSnapshot.isConstructed && icehouseSnapshot.needsPlasterMaintenance) count += 1;
    if (maraghehSnapshot.isConstructed && maraghehSnapshot.needsCalibration) count += 1;
    if (gundishapurSnapshot.isConstructed && gundishapurSnapshot.needsRestock) count += 1;
    if (persepolisSnapshot.isConstructed && persepolisSnapshot.needsProtocolRenewal) count += 1;
    if (choghaZanbilSnapshot.isConstructed && choghaZanbilSnapshot.needsBrickRestoration) count += 1;
    if (argBamSnapshot.isConstructed && argBamSnapshot.needsKahgelRepair) count += 1;
    if (alamutSnapshot.isConstructed && alamutSnapshot.needsSupplyConvoy) count += 1;
    if (bazaarSnapshot.isConstructed && bazaarSnapshot.needsGuildAudit) count += 1;
    if (caravanseraiSnapshot.isConstructed && caravanseraiSnapshot.needsProvisionsRestock) count += 1;
    if (khajuBridgeSnapshot.isConstructed && khajuBridgeSnapshot.needsSluiceDredging) count += 1;
    if (adurGushnaspSnapshot.isConstructed && adurGushnaspSnapshot.needsFlameTending) count += 1;
    if (ctesiphonSnapshot.isConstructed && ctesiphonSnapshot.needsVaultReinforcement) count += 1;
    if (bistoonSnapshot.isConstructed && bistoonSnapshot.needsReliefConservation) count += 1;
    if (soltaniyehSnapshot.isConstructed && soltaniyehSnapshot.needsTileRestoration) count += 1;
    if (watchtowersSnapshot.isConstructed && watchtowersSnapshot.needsMasonryRestoration) count += 1;
    if (mausoleumSnapshot.isConstructed && mausoleumSnapshot.needsLanternRestoration) count += 1;
    return count;
  }, [
    shushtarSnapshot.isConstructed,
    shushtarSnapshot.needsDesilting,
    pasargadaeSnapshot.isConstructed,
    pasargadaeSnapshot.isVitalityLow,
    windcatchersSnapshot.isConstructed,
    windcatchersSnapshot.needsVentCleaning,
    icehouseSnapshot.isConstructed,
    icehouseSnapshot.needsPlasterMaintenance,
    maraghehSnapshot.isConstructed,
    maraghehSnapshot.needsCalibration,
    gundishapurSnapshot.isConstructed,
    gundishapurSnapshot.needsRestock,
    persepolisSnapshot.isConstructed,
    persepolisSnapshot.needsProtocolRenewal,
    choghaZanbilSnapshot.isConstructed,
    choghaZanbilSnapshot.needsBrickRestoration,
    argBamSnapshot.isConstructed,
    argBamSnapshot.needsKahgelRepair,
    alamutSnapshot.isConstructed,
    alamutSnapshot.needsSupplyConvoy,
    bazaarSnapshot.isConstructed,
    bazaarSnapshot.needsGuildAudit,
    caravanseraiSnapshot.isConstructed,
    caravanseraiSnapshot.needsProvisionsRestock,
    khajuBridgeSnapshot.isConstructed,
    khajuBridgeSnapshot.needsSluiceDredging,
    adurGushnaspSnapshot.isConstructed,
    adurGushnaspSnapshot.needsFlameTending,
    ctesiphonSnapshot.isConstructed,
    ctesiphonSnapshot.needsVaultReinforcement,
    bistoonSnapshot.isConstructed,
    bistoonSnapshot.needsReliefConservation,
    soltaniyehSnapshot.isConstructed,
    soltaniyehSnapshot.needsTileRestoration,
    watchtowersSnapshot.isConstructed,
    watchtowersSnapshot.needsMasonryRestoration,
    mausoleumSnapshot.isConstructed,
    mausoleumSnapshot.needsLanternRestoration,
  ]);

  // همگام‌سازی زنده با تغییرات تیک بازی (از جمله فرسایش و نیاز مرمت تمام بناهای موج ۲، ۳ و ۴)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromStorage = () => {
      setSaveData(loadIranShahrSaveFromStorage(saveId));
      setShushtarOp(loadShushtarOperationalState(saveId));
      setQanatOp(loadQanatOperationalState(saveId));
      setPasargadaeOp(loadPasargadaeOperationalState(saveId));
      setWindcatchersOp(loadWindcatchersOperationalState(saveId));
      setIcehouseOp(loadIcehouseOperationalState(saveId));
      setMaraghehOp(loadMaraghehOperationalState(saveId));
      setGundishapurOp(loadGundishapurOperationalState(saveId));
      setPersepolisOp(loadPersepolisOperationalState(saveId));
      setChoghaZanbilOp(loadChoghaZanbilOperationalState(saveId));
      setArgBamOp(loadArgBamOperationalState(saveId));
      setAlamutOp(loadAlamutOperationalState(saveId));
      setBazaarOp(loadBazaarTimchehOperationalState(saveId));
      setCaravanseraiOp(loadCaravanseraiOperationalState(saveId));
      setKhajuBridgeOp(loadKhajuBridgeOperationalState(saveId));
      setAdurGushnaspOp(loadAdurGushnaspOperationalState(saveId));
      setCtesiphonOp(loadCtesiphonOperationalState(saveId));
      setBistoonOp(loadBistoonOperationalState(saveId));
      setSoltaniyehOp(loadSoltaniyehOperationalState(saveId));
      setWatchtowersOp(loadHistoricWatchtowersOperationalState(saveId));
      setMausoleumOp(loadAncestralMausoleumOperationalState(saveId));
      setLiteraryOp(loadLiteraryOperationalState(saveId));
      setMythicOp(loadMythicHeroesState(saveId));
    };
    syncFromStorage();
    window.addEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, [saveId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useHardwareBackDismiss(true, onClose, {
    id: 'iranshahr-geography-view',
    priority: 45,
    labelFa: 'جغرافیای ایران‌شهر',
  });

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (typeof window !== 'undefined') {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
    }
  }, []);

  const commitSave = useCallback(
    (nextSave: IranShahrSaveData) => {
      setSaveData(nextSave);
      persistIranShahrSaveToStorage(nextSave, saveId);
    },
    [saveId],
  );

  const emitLiterarySeal = useCallback(
    (trigger: LiterarySealTrigger, contextLabel?: string) => {
      if (!isIranShahrActive) {
        return;
      }
      if (trigger === 'milestone_build') {
        playIranShahrSfx('iran_monument_built', true);
      }
      if (onTriggerLiterarySeal) {
        onTriggerLiterarySeal(trigger, contextLabel);
        return;
      }
      const reducedMotion =
        prefersReducedMotion !== undefined
          ? prefersReducedMotion
          : typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const seedIndex = sealSeedRef.current;
      sealSeedRef.current += 1;
      const payload = createLiterarySealPayload({
        trigger,
        contextLabel,
        recentCoupletIds: recentCoupletIdsRef.current,
        seedIndex,
        prefersReducedMotion: reducedMotion,
      });
      recentCoupletIdsRef.current = pushRecentSealCoupletId(
        recentCoupletIdsRef.current,
        payload.couplet.id,
      );
      setLocalLiterarySeal(payload);
    },
    [isIranShahrActive, onTriggerLiterarySeal, prefersReducedMotion],
  );

  const handleDismissLocalSeal = useCallback(() => {
    setLocalLiterarySeal(null);
  }, []);

  const handleConstructShushtar = useCallback(() => {
    const result = constructShushtarWatermills(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveShushtarOperationalState(shushtarOp, saveId);
    showToast('سازه‌های آبی شوشتر احداث شد و سقف جمعیت ایران‌شهر جهش یافت.');
    emitLiterarySeal('milestone_build', 'احداث سازه‌های آبی شوشتر');
  }, [saveData, shushtarOp, saveId, commitSave, showToast, emitLiterarySeal]);

  const handleSelectSluiceMode = useCallback(
    (mode: ShushtarSluiceMode) => {
      const nextOp: ShushtarOperationalState = {
        ...shushtarOp,
        sluiceMode: mode,
      };
      setShushtarOp(nextOp);
      saveShushtarOperationalState(nextOp, saveId);
      const preset = SHUSHTAR_SLUICE_PRESETS[mode];
      showToast(`دریچه‌های شوشتر روی حالت «${preset.titleFa}» تنظیم شد.`);
    },
    [shushtarOp, saveId, showToast],
  );

  const handleDesiltCanals = useCallback(() => {
    if (shushtarOp.siltLevelPercent <= 0) {
      showToast('کانال‌های شوشتر هم‌اکنون کاملاً پاکیزه هستند.');
      return;
    }
    const nextOp = clearShushtarCanalSilt(shushtarOp);
    setShushtarOp(nextOp);
    saveShushtarOperationalState(nextOp, saveId);
    showToast('لایروبی کانال‌های شوشتر انجام شد و بازدهی آب به ۱۰۰٪ بازگشت.');
  }, [shushtarOp, saveId, showToast]);

  const handleConstructQanat = useCallback(() => {
    const result = constructIranShahrQanat(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveQanatOperationalState(qanatOp, saveId);
    showToast('قنات و کاریز باستانی احداث شد و اراضی کویری به زمین‌های قابل ساخت تبدیل شدند.');
    emitLiterarySeal('milestone_build', 'احداث قنات و کاریز باستانی');
  }, [saveData, qanatOp, saveId, commitSave, showToast, emitLiterarySeal]);

  const handleSelectQanatMode = useCallback(
    (mode: QanatExtractionMode) => {
      const nextOp: QanatOperationalState = {
        ...qanatOp,
        extractionMode: mode,
      };
      setQanatOp(nextOp);
      saveQanatOperationalState(nextOp, saveId);
      const preset = QANAT_EXTRACTION_PRESETS[mode];
      showToast(`بهره‌برداری کاریز روی حالت «${preset.titleFa}» تنظیم شد.`);
    },
    [qanatOp, saveId, showToast],
  );

  const handleConstructPasargadae = useCallback(() => {
    const result = constructPasargadaeGarden(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    savePasargadaeOperationalState(pasargadaeOp, saveId);
    showToast('پاسارگاد و باغ ایرانی احداث شد و آرامش چهارباغ در فلات مرکزی طنین‌انداز شد.');
    emitLiterarySeal('milestone_build', 'احداث پاسارگاد و باغ ایرانی');
  }, [saveData, pasargadaeOp, saveId, commitSave, showToast, emitLiterarySeal]);

  const handleSelectPasargadaeMode = useCallback(
    (mode: PasargadaeGardenMode) => {
      const nextOp: PasargadaeOperationalState = {
        ...pasargadaeOp,
        gardenMode: mode,
      };
      setPasargadaeOp(nextOp);
      savePasargadaeOperationalState(nextOp, saveId);
      const preset = PASARGADAE_GARDEN_PRESETS[mode];
      showToast(`اداره باغ پاسارگاد روی «${preset.titleFa}» تنظیم شد.`);
    },
    [pasargadaeOp, saveId, showToast],
  );

  const handleTendPasargadae = useCallback(() => {
    const nextOp = tendPasargadaeGarden(pasargadaeOp);
    setPasargadaeOp(nextOp);
    savePasargadaeOperationalState(nextOp, saveId);
    showToast('رسیدگی و هرس سروها و جوی‌های باغ ایرانی انجام شد و سرزندگی به ۱۰۰٪ بازگشت.');
  }, [pasargadaeOp, saveId, showToast]);

  const handleConstructWindcatchers = useCallback(() => {
    const result = constructYazdWindcatchers(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'بادگیرهای یزد');
  }, [commitSave, emitLiterarySeal, saveData, showToast]);

  const handleSelectWindcatcherMode = useCallback(
    (mode: WindcatcherAirflowMode) => {
      const nextOp: WindcatchersOperationalState = {
        ...windcatchersOp,
        airflowMode: mode,
      };
      setWindcatchersOp(nextOp);
      saveWindcatchersOperationalState(nextOp, saveId);
      const preset = WINDCATCHER_AIRFLOW_PRESETS[mode];
      showToast(`هدایت بادگیرها روی «${preset.titleFa}» تنظیم شد.`);
    },
    [saveId, showToast, windcatchersOp],
  );

  const handleCleanWindcatchers = useCallback(() => {
    const nextOp = cleanWindcatcherVents(windcatchersOp);
    setWindcatchersOp(nextOp);
    saveWindcatchersOperationalState(nextOp, saveId);
    showToast('غبارروبی دریچه‌های بادگیر انجام شد و گرفتگی به صفر رسید.');
  }, [saveId, showToast, windcatchersOp]);

  const handleConstructIcehouse = useCallback(() => {
    const result = constructTraditionalIcehouse(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveIcehouseOperationalState(icehouseOp, saveId);
    showToast('یخچال خشتی باستانی احداث شد؛ شهر در برابر قحطی زمستان مصون گردید.');
    emitLiterarySeal('milestone_build', 'یخچال‌های خشتی باستانی');
  }, [commitSave, emitLiterarySeal, icehouseOp, saveData, saveId, showToast]);

  const handleSelectIcehouseMode = useCallback(
    (mode: IcehouseStorageMode) => {
      const nextOp: IcehouseOperationalState = {
        ...icehouseOp,
        storageMode: mode,
      };
      setIcehouseOp(nextOp);
      saveIcehouseOperationalState(nextOp, saveId);
      const preset = ICEHOUSE_STORAGE_PRESETS[mode];
      showToast(`مدیریت ذخیره‌سازی یخچال روی «${preset.titleFa}» تنظیم شد.`);
    },
    [icehouseOp, saveId, showToast],
  );

  const handleRepairIcehousePlaster = useCallback(() => {
    const nextOp = repairIcehousePlaster(icehouseOp);
    setIcehouseOp(nextOp);
    saveIcehouseOperationalState(nextOp, saveId);
    showToast('مرمت اندود ساروج گنبد یخچال انجام شد؛ فرسایش به صفر رسید و ذخایر احیا شد.');
  }, [icehouseOp, saveId, showToast]);

  const handleConstructMaragheh = useCallback(() => {
    const result = constructMaraghehObservatory(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveMaraghehOperationalState(maraghehOp, saveId);
    showToast('رصدخانه مراغه احداث شد؛ شتاب درخت فناوری و مسیر عصر ستارگان فعال گردید.');
    emitLiterarySeal('milestone_build', 'رصدخانه مراغه');
  }, [commitSave, emitLiterarySeal, maraghehOp, saveData, saveId, showToast]);

  const handleSelectMaraghehMode = useCallback(
    (mode: MaraghehObservationMode) => {
      const nextOp: MaraghehOperationalState = {
        ...maraghehOp,
        observationMode: mode,
      };
      setMaraghehOp(nextOp);
      saveMaraghehOperationalState(nextOp, saveId);
      const preset = MARAGHEH_OBSERVATION_PRESETS[mode];
      showToast(`برنامه رصد افلاک روی «${preset.titleFa}» تنظیم شد.`);
    },
    [maraghehOp, saveId, showToast],
  );

  const handleCalibrateMaraghehAstrolabe = useCallback(() => {
    const nextOp = calibrateMaraghehAstrolabe(maraghehOp);
    setMaraghehOp(nextOp);
    saveMaraghehOperationalState(nextOp, saveId);
    showToast('هم‌ترازی حلقه‌های اسطرلاب طلایی انجام شد؛ انحراف به صفر رسید.');
  }, [maraghehOp, saveId, showToast]);

  const handleConstructGundishapur = useCallback(() => {
    const result = constructGundishapurAcademy(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveGundishapurOperationalState(gundishapurOp, saveId);
    showToast('دانشگاه و بیمارستان جندی‌شاپور احداث شد؛ طول عمر و پژوهش خرد افزایش یافت.');
    emitLiterarySeal('milestone_build', 'احداث دانشگاه جندی‌شاپور');
  }, [commitSave, emitLiterarySeal, gundishapurOp, saveData, saveId, showToast]);

  const handleSelectGundishapurMode = useCallback(
    (mode: GundishapurAcademyMode) => {
      const nextOp: GundishapurOperationalState = {
        ...gundishapurOp,
        academyMode: mode,
      };
      setGundishapurOp(nextOp);
      saveGundishapurOperationalState(nextOp, saveId);
      const preset = GUNDISHAPUR_ACADEMY_PRESETS[mode];
      showToast(`برنامه اداره جندی‌شاپور روی «${preset.titleFa}» تنظیم شد.`);
    },
    [gundishapurOp, saveId, showToast],
  );

  const handleRestockGundishapur = useCallback(() => {
    if (gundishapurOp.herbariumDepletionPercent <= 0) {
      showToast('ذخایر گیاهان دارویی و نسخ خطی جندی‌شاپور هم‌اکنون کامل است.');
      return;
    }
    const nextOp = restockGundishapurHerbarium(gundishapurOp);
    setGundishapurOp(nextOp);
    saveGundishapurOperationalState(nextOp, saveId);
    showToast('تجدید ذخایر دارویی و نسخ خطی جندی‌شاپور با موفقیت انجام شد.');
  }, [gundishapurOp, saveId, showToast]);

  const handleConstructPersepolis = useCallback(() => {
    const result = constructPersepolis(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    savePersepolisOperationalState(persepolisOp, saveId);
    showToast('تخت جمشید (پارسه) احداث شد؛ تالار آپادانا انرژی مبدأ و دیپلماسی ۵۰ شهر را ارتقا می‌دهد.');
    emitLiterarySeal('milestone_build', 'احداث تخت جمشید (پارسه)');
  }, [commitSave, emitLiterarySeal, persepolisOp, saveData, saveId, showToast]);

  const handleSelectPersepolisMode = useCallback(
    (mode: PersepolisCeremonyMode) => {
      const nextOp: PersepolisOperationalState = {
        ...persepolisOp,
        ceremonyMode: mode,
      };
      setPersepolisOp(nextOp);
      savePersepolisOperationalState(nextOp, saveId);
      const preset = PERSEPOLIS_CEREMONY_PRESETS[mode];
      showToast(`آیین تالار آپادانا روی «${preset.titleFa}» تنظیم شد.`);
    },
    [persepolisOp, saveId, showToast],
  );

  const handleRenewPersepolisProtocols = useCallback(() => {
    if (persepolisOp.protocolFatiguePercent <= 0) {
      showToast('تشریفات و آیین دربار تخت جمشید هم‌اکنون در اوج آمادگی است.');
      return;
    }
    const nextOp = renewPersepolisProtocols(persepolisOp);
    setPersepolisOp(nextOp);
    savePersepolisOperationalState(nextOp, saveId);
    showToast('تشریفات دربار تخت جمشید تجدید شد و فرسایش به صفر بازگشت.');
  }, [persepolisOp, saveId, showToast]);

  const handleConstructChoghaZanbil = useCallback(() => {
    const result = constructChoghaZanbil(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveChoghaZanbilOperationalState(choghaZanbilOp, saveId);
    showToast('زیگورات چغازنبیل احداث شد؛ سپر دفاعی شهر و کاهش خسارت بحران فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث زیگورات چغازنبیل');
  }, [choghaZanbilOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectChoghaZanbilMode = useCallback(
    (mode: ChoghaZanbilMode) => {
      const nextOp: ChoghaZanbilOperationalState = {
        ...choghaZanbilOp,
        zigguratMode: mode,
      };
      setChoghaZanbilOp(nextOp);
      saveChoghaZanbilOperationalState(nextOp, saveId);
      const preset = CHOGHA_ZANBIL_MODE_PRESETS[mode];
      showToast(`راهبرد زیگورات چغازنبیل روی «${preset.titleFa}» تنظیم شد.`);
    },
    [choghaZanbilOp, saveId, showToast],
  );

  const handleRestoreChoghaZanbilBricks = useCallback(() => {
    if (choghaZanbilOp.glazedBrickWearPercent <= 0) {
      showToast('آجرهای لعاب‌دار و کتیبه‌دار چغازنبیل هم‌اکنون سالم و پایدارند.');
      return;
    }
    const nextOp = restoreChoghaZanbilBricks(choghaZanbilOp);
    setChoghaZanbilOp(nextOp);
    saveChoghaZanbilOperationalState(nextOp, saveId);
    showToast('مرمت آجرهای لعاب‌دار فیروزه‌ای و کتیبه‌های چغازنبیل انجام شد.');
  }, [choghaZanbilOp, saveId, showToast]);

  const handleConstructArgBam = useCallback(() => {
    const result = constructArgBam(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveArgBamOperationalState(argBamOp, saveId);
    showToast('ارگ بم احداث شد؛ حصارهای خشتی، برج‌های دیده‌بانی و کاروان‌سراهای کویر فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث ارگ بم');
  }, [argBamOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectArgBamMode = useCallback(
    (mode: ArgBamCitadelMode) => {
      const nextOp: ArgBamOperationalState = {
        ...argBamOp,
        citadelMode: mode,
      };
      setArgBamOp(nextOp);
      saveArgBamOperationalState(nextOp, saveId);
      const preset = ARG_BAM_MODE_PRESETS[mode];
      showToast(`آرایش ارگ بم روی «${preset.titleFa}» تنظیم شد.`);
    },
    [argBamOp, saveId, showToast],
  );

  const handleRepairArgBamKahgel = useCallback(() => {
    if (argBamOp.kahgelErosionPercent <= 0) {
      showToast('اندود کاهگل حصارهای ارگ بم هم‌اکنون سالم و مستحکم است.');
      return;
    }
    const nextOp = repairArgBamKahgel(argBamOp);
    setArgBamOp(nextOp);
    saveArgBamOperationalState(nextOp, saveId);
    showToast('مرمت اندود کاهگل ارگ بم انجام شد و استحکام برج‌ها بازیابی گردید.');
  }, [argBamOp, saveId, showToast]);

  const handleConstructAlamut = useCallback(() => {
    const result = constructAlamutCastle(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveAlamutOperationalState(alamutOp, saveId);
    showToast('دژ الموت احداث شد؛ آشیانه عقاب البرز، تمرین قهرمانان و انجمن شکارچیان فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث دژ الموت');
  }, [alamutOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectAlamutMode = useCallback(
    (mode: AlamutCastleMode) => {
      const nextOp: AlamutOperationalState = {
        ...alamutOp,
        castleMode: mode,
      };
      setAlamutOp(nextOp);
      saveAlamutOperationalState(nextOp, saveId);
      const preset = ALAMUT_MODE_PRESETS[mode];
      showToast(`راهبرد دژ الموت روی «${preset.titleFa}» تنظیم شد.`);
    },
    [alamutOp, saveId, showToast],
  );

  const handleResupplyAlamutConvoy = useCallback(() => {
    if (alamutOp.supplyDepletionPercent <= 0) {
      showToast('تدارکات دژ الموت در وضعیت پایدار و کامل است.');
      return;
    }
    const nextOp = resupplyAlamutConvoy(alamutOp);
    setAlamutOp(nextOp);
    saveAlamutOperationalState(nextOp, saveId);
    showToast('کاروان تدارکات کوهستانی به دژ الموت رسید؛ ذخایر و بازدهی قلعه احیا شد.');
  }, [alamutOp, saveId, showToast]);

  const handleConstructBazaarTimcheh = useCallback(() => {
    const result = constructBazaarTimcheh(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveBazaarTimchehOperationalState(bazaarOp, saveId);
    showToast('بازار سرپوشیده و تیمچه احداث شد؛ رونق کاروان‌ها و تخفیف اصناف فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث بازار سرپوشیده و تیمچه');
  }, [bazaarOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectBazaarMode = useCallback(
    (mode: BazaarTimchehMode) => {
      const nextOp: BazaarTimchehOperationalState = {
        ...bazaarOp,
        bazaarMode: mode,
      };
      setBazaarOp(nextOp);
      saveBazaarTimchehOperationalState(nextOp, saveId);
      const preset = BAZAAR_TIMCHEH_MODE_PRESETS[mode];
      showToast(`سیاست بازار سرپوشیده و تیمچه روی «${preset.titleFa}» تنظیم شد.`);
    },
    [bazaarOp, saveId, showToast],
  );

  const handleReorganizeBazaarGuilds = useCallback(() => {
    if (bazaarOp.congestionPercent <= 0) {
      showToast('راسته‌های بازار و تیمچه هم‌اکنون خلوت و منظم است.');
      return;
    }
    const nextOp = reorganizeBazaarGuilds(bazaarOp);
    setBazaarOp(nextOp);
    saveBazaarTimchehOperationalState(nextOp, saveId);
    showToast('ساماندهی اصناف انجام شد؛ ازدحام راسته‌ها برطرف و بازدهی بازار بازیابی گردید.');
  }, [bazaarOp, saveId, showToast]);

  const handleConstructCaravanserai = useCallback(() => {
    const result = constructShahAbbasiCaravanserai(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveCaravanseraiOperationalState(caravanseraiOp, saveId);
    showToast('کاروانسرای شاه‌عباسی احداث شد؛ راه ابریشم، تخفیف مبادلات و جذب مسافران نادر فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث کاروانسرای شاه‌عباسی');
  }, [caravanseraiOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectCaravanseraiMode = useCallback(
    (mode: CaravanseraiMode) => {
      const nextOp: CaravanseraiOperationalState = {
        ...caravanseraiOp,
        caravanseraiMode: mode,
      };
      setCaravanseraiOp(nextOp);
      saveCaravanseraiOperationalState(nextOp, saveId);
      const preset = CARAVANSERAI_MODE_PRESETS[mode];
      showToast(`شیوه اداره کاروانسرای شاه‌عباسی روی «${preset.titleFa}» تنظیم شد.`);
    },
    [caravanseraiOp, saveId, showToast],
  );

  const handleRestockCaravanserai = useCallback(() => {
    if (caravanseraiOp.provisionsDepletionPercent <= 0) {
      showToast('تدارکات مهمان‌سرای کاروانسرا هم‌اکنون تکمیل است.');
      return;
    }
    const nextOp = restockCaravanseraiProvisions(caravanseraiOp);
    setCaravanseraiOp(nextOp);
    saveCaravanseraiOperationalState(nextOp, saveId);
    showToast('تدارکات مهمان‌سرای کاروانسرای شاه‌عباسی تأمین و بازدهی آن به‌طور کامل بازیابی شد.');
  }, [caravanseraiOp, saveId, showToast]);

  const handleConstructKhajuBridge = useCallback(() => {
    const result = constructKhajuBridge(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveKhajuBridgeOperationalState(khajuBridgeOp, saveId);
    showToast('پل خواجو / سی‌وسه‌پل احداث شد؛ مهار سیلاب، پیوند محله‌ها و نشاط شبانه شهروندان فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث پل خواجو / سی‌وسه‌پل');
  }, [commitSave, emitLiterarySeal, khajuBridgeOp, saveData, saveId, showToast]);

  const handleSelectKhajuBridgeMode = useCallback(
    (mode: KhajuBridgeMode) => {
      const nextOp: KhajuBridgeOperationalState = {
        ...khajuBridgeOp,
        bridgeMode: mode,
      };
      setKhajuBridgeOp(nextOp);
      saveKhajuBridgeOperationalState(nextOp, saveId);
      const preset = KHAJU_BRIDGE_MODE_PRESETS[mode];
      showToast(`وضعیت عملیاتی پل خواجو روی «${preset.titleFa}» تنظیم شد.`);
    },
    [khajuBridgeOp, saveId, showToast],
  );

  const handleDredgeKhajuSluices = useCallback(() => {
    if (khajuBridgeOp.sluiceSiltPercent <= 0) {
      showToast('دریچه‌های آبی پل خواجو هم‌اکنون کاملاً پاکیزه و روان است.');
      return;
    }
    const nextOp = dredgeKhajuSluices(khajuBridgeOp);
    setKhajuBridgeOp(nextOp);
    saveKhajuBridgeOperationalState(nextOp, saveId);
    showToast('لایروبی دریچه‌های پل خواجو انجام شد و بازدهی هیدرولیکی به ۱۰۰٪ بازگشت.');
  }, [khajuBridgeOp, saveId, showToast]);

  const handleConstructAdurGushnasp = useCallback(() => {
    const result = constructAdurGushnasp(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveAdurGushnaspOperationalState(adurGushnaspOp, saveId);
    showToast('آتشکده آذرگشسب افروخته شد؛ هم‌افزایی قوانین آتش و قدرت هجومی ارتش سیاره فعال گردید.');
    emitLiterarySeal('milestone_build', 'احداث آتشکده آذرگشسب');
  }, [adurGushnaspOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectAdurGushnaspMode = useCallback(
    (mode: AdurGushnaspMode) => {
      const nextOp: AdurGushnaspOperationalState = {
        ...adurGushnaspOp,
        templeMode: mode,
      };
      setAdurGushnaspOp(nextOp);
      saveAdurGushnaspOperationalState(nextOp, saveId);
      const preset = ADUR_GUSHNASP_MODE_PRESETS[mode];
      showToast(`آیین شعله آذرگشسب روی «${preset.titleFa}» تنظیم شد.`);
    },
    [adurGushnaspOp, saveId, showToast],
  );

  const handleTendAdurGushnaspFlame = useCallback(() => {
    if (adurGushnaspOp.emberDepletionPercent <= 0) {
      showToast('آتشدان آذرگشسب هم‌اکنون با اوج شکوه و تابندگی شعله‌ور است.');
      return;
    }
    const nextOp = tendAdurGushnaspFlame(adurGushnaspOp);
    setAdurGushnaspOp(nextOp);
    saveAdurGushnaspOperationalState(nextOp, saveId);
    showToast('اخگرهای آتشدان آذرگشسب با هیزم و عود خوش‌بو تازه شد و بازدهی شعله به ۱۰۰٪ بازگشت.');
  }, [adurGushnaspOp, saveId, showToast]);

  const handleConstructCtesiphon = useCallback(() => {
    const result = constructCtesiphonArch(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveCtesiphonOperationalState(ctesiphonOp, saveId);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'احداث طاق کسری (ایوان مدائن)');
  }, [commitSave, ctesiphonOp, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectCtesiphonMode = useCallback(
    (mode: CtesiphonArchMode) => {
      const nextOp: CtesiphonArchOperationalState = { ...ctesiphonOp, archMode: mode };
      setCtesiphonOp(nextOp);
      saveCtesiphonOperationalState(nextOp, saveId);
      showToast(`حالت طاق کسری روی «${CTESIPHON_ARCH_MODE_PRESETS[mode].titleFa}» تنظیم شد.`);
    },
    [ctesiphonOp, saveId, showToast],
  );

  const handleReinforceCtesiphon = useCallback(() => {
    const nextOp = reinforceCtesiphonVault(ctesiphonOp);
    setCtesiphonOp(nextOp);
    saveCtesiphonOperationalState(nextOp, saveId);
    showToast('قوس آجری طاق کسری مرمت و استحکام‌بخشی شد.');
  }, [ctesiphonOp, saveId, showToast]);

  const handleConstructBistoon = useCallback(() => {
    const result = constructBistoonInscription(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveBistoonOperationalState(bistoonOp, saveId);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'احداث کتیبه بیستون');
  }, [bistoonOp, commitSave, emitLiterarySeal, saveData, saveId, showToast]);

  const handleSelectBistoonMode = useCallback(
    (mode: BistoonInscriptionMode) => {
      const nextOp: BistoonOperationalState = { ...bistoonOp, inscriptionMode: mode };
      setBistoonOp(nextOp);
      saveBistoonOperationalState(nextOp, saveId);
      showToast(`حالت کتیبه بیستون روی «${BISTOON_MODE_PRESETS[mode].titleFa}» تنظیم شد.`);
    },
    [bistoonOp, saveId, showToast],
  );

  const handleConserveBistoon = useCallback(() => {
    const nextOp = conserveBistoonRelief(bistoonOp);
    setBistoonOp(nextOp);
    saveBistoonOperationalState(nextOp, saveId);
    showToast('سنگ‌نبشته و نقش‌برجسته بیستون حفاظت و پاک‌سازی شد.');
  }, [bistoonOp, saveId, showToast]);

  const handleConstructSoltaniyeh = useCallback(() => {
    const result = constructSoltaniyehDome(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveSoltaniyehOperationalState(soltaniyehOp, saveId);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'احداث گنبد سلطانیه');
  }, [commitSave, emitLiterarySeal, saveData, saveId, showToast, soltaniyehOp]);

  const handleSelectSoltaniyehMode = useCallback(
    (mode: SoltaniyehDomeMode) => {
      const nextOp: SoltaniyehOperationalState = { ...soltaniyehOp, domeMode: mode };
      setSoltaniyehOp(nextOp);
      saveSoltaniyehOperationalState(nextOp, saveId);
      showToast(`حالت گنبد سلطانیه روی «${SOLTANIYEH_MODE_PRESETS[mode].titleFa}» تنظیم شد.`);
    },
    [saveId, showToast, soltaniyehOp],
  );

  const handleRestoreSoltaniyeh = useCallback(() => {
    const nextOp = restoreSoltaniyehTiles(soltaniyehOp);
    setSoltaniyehOp(nextOp);
    saveSoltaniyehOperationalState(nextOp, saveId);
    showToast('کاشی‌های فیروزه‌ای و سفت‌کاری گنبد سلطانیه مرمت شد.');
  }, [saveId, showToast, soltaniyehOp]);

  const handleConstructWatchtowers = useCallback(() => {
    const result = constructHistoricWatchtowers(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveHistoricWatchtowersOperationalState(watchtowersOp, saveId);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'احداث برج‌های دیده‌بانی و مناره');
  }, [commitSave, emitLiterarySeal, saveData, saveId, showToast, watchtowersOp]);

  const handleSelectWatchtowersMode = useCallback(
    (mode: HistoricWatchtowersMode) => {
      const nextOp: HistoricWatchtowersOperationalState = { ...watchtowersOp, watchMode: mode };
      setWatchtowersOp(nextOp);
      saveHistoricWatchtowersOperationalState(nextOp, saveId);
      showToast(
        `آرایش برج‌های دیده‌بانی روی «${HISTORIC_WATCHTOWERS_MODE_PRESETS[mode].titleFa}» تنظیم شد.`,
      );
    },
    [saveId, showToast, watchtowersOp],
  );

  const handleRestoreWatchtowers = useCallback(() => {
    const nextOp = restoreHistoricWatchtowersMasonry(watchtowersOp);
    setWatchtowersOp(nextOp);
    saveHistoricWatchtowersOperationalState(nextOp, saveId);
    showToast('آجرکاری، کنگره‌ها و مشعل‌های برج‌های دیده‌بانی مرمت شد.');
  }, [saveId, showToast, watchtowersOp]);

  const handleConstructMausoleum = useCallback(() => {
    const result = constructAncestralMausoleum(saveData);
    if (!result.ok) {
      showToast(result.messageFa);
      return;
    }
    commitSave(result.nextSave);
    saveAncestralMausoleumOperationalState(mausoleumOp, saveId);
    showToast(result.messageFa);
    emitLiterarySeal('milestone_build', 'احداث باغ مزار و آرامگاه نیاکان');
  }, [commitSave, emitLiterarySeal, mausoleumOp, saveData, saveId, showToast]);

  const handleSelectMausoleumMode = useCallback(
    (mode: AncestralMausoleumMode) => {
      const nextOp: AncestralMausoleumOperationalState = { ...mausoleumOp, ritualMode: mode };
      setMausoleumOp(nextOp);
      saveAncestralMausoleumOperationalState(nextOp, saveId);
      showToast(
        `آیین باغ مزار نیاکان روی «${ANCESTRAL_MAUSOLEUM_MODE_PRESETS[mode].titleFa}» تنظیم شد.`,
      );
    },
    [mausoleumOp, saveId, showToast],
  );

  const handleRestoreMausoleum = useCallback(() => {
    const nextOp = restoreAncestralMausoleumLanterns(mausoleumOp);
    setMausoleumOp(nextOp);
    saveAncestralMausoleumOperationalState(nextOp, saveId);
    showToast('طاق‌نماها و فانوس‌های یادبود باغ مزار نیاکان مرمت شد.');
  }, [mausoleumOp, saveId, showToast]);

  const handleBulkRestoreMonuments = useCallback(() => {
    let restored = 0;
    if (shushtarSnapshot.isConstructed && shushtarSnapshot.needsDesilting) {
      const next = clearShushtarCanalSilt(shushtarOp);
      setShushtarOp(next);
      saveShushtarOperationalState(next, saveId);
      restored += 1;
    }
    if (pasargadaeSnapshot.isConstructed && pasargadaeSnapshot.isVitalityLow) {
      const next = tendPasargadaeGarden(pasargadaeOp);
      setPasargadaeOp(next);
      savePasargadaeOperationalState(next, saveId);
      restored += 1;
    }
    if (windcatchersSnapshot.isConstructed && windcatchersSnapshot.needsVentCleaning) {
      const next = cleanWindcatcherVents(windcatchersOp);
      setWindcatchersOp(next);
      saveWindcatchersOperationalState(next, saveId);
      restored += 1;
    }
    if (icehouseSnapshot.isConstructed && icehouseSnapshot.needsPlasterMaintenance) {
      const next = repairIcehousePlaster(icehouseOp);
      setIcehouseOp(next);
      saveIcehouseOperationalState(next, saveId);
      restored += 1;
    }
    if (maraghehSnapshot.isConstructed && maraghehSnapshot.needsCalibration) {
      const next = calibrateMaraghehAstrolabe(maraghehOp);
      setMaraghehOp(next);
      saveMaraghehOperationalState(next, saveId);
      restored += 1;
    }
    if (gundishapurSnapshot.isConstructed && gundishapurSnapshot.needsRestock) {
      const next = restockGundishapurHerbarium(gundishapurOp);
      setGundishapurOp(next);
      saveGundishapurOperationalState(next, saveId);
      restored += 1;
    }
    if (persepolisSnapshot.isConstructed && persepolisSnapshot.needsProtocolRenewal) {
      const next = renewPersepolisProtocols(persepolisOp);
      setPersepolisOp(next);
      savePersepolisOperationalState(next, saveId);
      restored += 1;
    }
    if (choghaZanbilSnapshot.isConstructed && choghaZanbilSnapshot.needsBrickRestoration) {
      const next = restoreChoghaZanbilBricks(choghaZanbilOp);
      setChoghaZanbilOp(next);
      saveChoghaZanbilOperationalState(next, saveId);
      restored += 1;
    }
    if (argBamSnapshot.isConstructed && argBamSnapshot.needsKahgelRepair) {
      const next = repairArgBamKahgel(argBamOp);
      setArgBamOp(next);
      saveArgBamOperationalState(next, saveId);
      restored += 1;
    }
    if (alamutSnapshot.isConstructed && alamutSnapshot.needsSupplyConvoy) {
      const next = resupplyAlamutConvoy(alamutOp);
      setAlamutOp(next);
      saveAlamutOperationalState(next, saveId);
      restored += 1;
    }
    if (bazaarSnapshot.isConstructed && bazaarSnapshot.needsGuildAudit) {
      const next = reorganizeBazaarGuilds(bazaarOp);
      setBazaarOp(next);
      saveBazaarTimchehOperationalState(next, saveId);
      restored += 1;
    }
    if (caravanseraiSnapshot.isConstructed && caravanseraiSnapshot.needsProvisionsRestock) {
      const next = restockCaravanseraiProvisions(caravanseraiOp);
      setCaravanseraiOp(next);
      saveCaravanseraiOperationalState(next, saveId);
      restored += 1;
    }
    if (khajuBridgeSnapshot.isConstructed && khajuBridgeSnapshot.needsSluiceDredging) {
      const next = dredgeKhajuSluices(khajuBridgeOp);
      setKhajuBridgeOp(next);
      saveKhajuBridgeOperationalState(next, saveId);
      restored += 1;
    }
    if (adurGushnaspSnapshot.isConstructed && adurGushnaspSnapshot.needsFlameTending) {
      const next = tendAdurGushnaspFlame(adurGushnaspOp);
      setAdurGushnaspOp(next);
      saveAdurGushnaspOperationalState(next, saveId);
      restored += 1;
    }
    if (ctesiphonSnapshot.isConstructed && ctesiphonSnapshot.needsVaultReinforcement) {
      const next = reinforceCtesiphonVault(ctesiphonOp);
      setCtesiphonOp(next);
      saveCtesiphonOperationalState(next, saveId);
      restored += 1;
    }
    if (bistoonSnapshot.isConstructed && bistoonSnapshot.needsReliefConservation) {
      const next = conserveBistoonRelief(bistoonOp);
      setBistoonOp(next);
      saveBistoonOperationalState(next, saveId);
      restored += 1;
    }
    if (soltaniyehSnapshot.isConstructed && soltaniyehSnapshot.needsTileRestoration) {
      const next = restoreSoltaniyehTiles(soltaniyehOp);
      setSoltaniyehOp(next);
      saveSoltaniyehOperationalState(next, saveId);
      restored += 1;
    }
    if (watchtowersSnapshot.isConstructed && watchtowersSnapshot.needsMasonryRestoration) {
      const next = restoreHistoricWatchtowersMasonry(watchtowersOp);
      setWatchtowersOp(next);
      saveHistoricWatchtowersOperationalState(next, saveId);
      restored += 1;
    }
    if (mausoleumSnapshot.isConstructed && mausoleumSnapshot.needsLanternRestoration) {
      const next = restoreAncestralMausoleumLanterns(mausoleumOp);
      setMausoleumOp(next);
      saveAncestralMausoleumOperationalState(next, saveId);
      restored += 1;
    }
    if (restored > 0) {
      showToast(`رسیدگی و مرمت یک‌جای ${restored.toLocaleString('fa-IR')} بنا با موفقیت انجام شد.`);
    } else {
      showToast('همه بناهای احداث‌شده هم‌اکنون در بهترین وضعیت بازدهی هستند.');
    }
  }, [
    shushtarSnapshot,
    shushtarOp,
    pasargadaeSnapshot,
    pasargadaeOp,
    windcatchersSnapshot,
    windcatchersOp,
    icehouseSnapshot,
    icehouseOp,
    maraghehSnapshot,
    maraghehOp,
    gundishapurSnapshot,
    gundishapurOp,
    persepolisSnapshot,
    persepolisOp,
    choghaZanbilSnapshot,
    choghaZanbilOp,
    argBamSnapshot,
    argBamOp,
    alamutSnapshot,
    alamutOp,
    bazaarSnapshot,
    bazaarOp,
    caravanseraiSnapshot,
    caravanseraiOp,
    khajuBridgeSnapshot,
    khajuBridgeOp,
    adurGushnaspSnapshot,
    adurGushnaspOp,
    ctesiphonSnapshot,
    ctesiphonOp,
    bistoonSnapshot,
    bistoonOp,
    soltaniyehSnapshot,
    soltaniyehOp,
    watchtowersSnapshot,
    watchtowersOp,
    mausoleumSnapshot,
    mausoleumOp,
    saveId,
    showToast,
  ]);

  const handleToggleMonument = (monumentId: string) => {
    if (isIranShahrMonumentLocked(saveData.unlockedMonuments, monumentId)) {
      showToast('این بنا پیش‌تر احداث شده و در ایران‌شهر فعال است.');
      return;
    }
    if (monumentId === SHUSHTAR_MONUMENT_ID) {
      handleConstructShushtar();
      return;
    }
    if (monumentId === QANAT_MONUMENT_ID) {
      handleConstructQanat();
      return;
    }
    if (monumentId === PASARGADAE_MONUMENT_ID) {
      handleConstructPasargadae();
      return;
    }
    if (monumentId === WINDCATCHERS_MONUMENT_ID) {
      handleConstructWindcatchers();
      return;
    }
    if (monumentId === ICEHOUSE_MONUMENT_ID) {
      handleConstructIcehouse();
      return;
    }
    if (monumentId === MARAGHEH_MONUMENT_ID) {
      handleConstructMaragheh();
      return;
    }
    if (monumentId === GUNDISHAPUR_MONUMENT_ID) {
      handleConstructGundishapur();
      return;
    }
    if (monumentId === PERSEPOLIS_MONUMENT_ID) {
      handleConstructPersepolis();
      return;
    }
    if (monumentId === CHOGHA_ZANBIL_MONUMENT_ID) {
      handleConstructChoghaZanbil();
      return;
    }
    if (monumentId === ARG_BAM_MONUMENT_ID) {
      handleConstructArgBam();
      return;
    }
    if (monumentId === ALAMUT_MONUMENT_ID) {
      handleConstructAlamut();
      return;
    }
    if (monumentId === BAZAAR_TIMCHEH_MONUMENT_ID) {
      handleConstructBazaarTimcheh();
      return;
    }
    if (monumentId === CARAVANSERAI_MONUMENT_ID) {
      handleConstructCaravanserai();
      return;
    }
    if (monumentId === KHAJU_BRIDGE_MONUMENT_ID) {
      handleConstructKhajuBridge();
      return;
    }
    if (monumentId === ADUR_GUSHNASP_MONUMENT_ID) {
      handleConstructAdurGushnasp();
      return;
    }
    if (monumentId === CTESIPHON_ARCH_MONUMENT_ID) {
      handleConstructCtesiphon();
      return;
    }
    if (monumentId === BISTOON_MONUMENT_ID) {
      handleConstructBistoon();
      return;
    }
    if (monumentId === SOLTANIYEH_DOME_MONUMENT_ID) {
      handleConstructSoltaniyeh();
      return;
    }
    if (monumentId === HISTORIC_WATCHTOWERS_MONUMENT_ID) {
      handleConstructWatchtowers();
      return;
    }
    if (monumentId === ANCESTRAL_MAUSOLEUM_MONUMENT_ID) {
      handleConstructMausoleum();
      return;
    }
    const next = unlockIranShahrMonumentInSave(saveData, monumentId);
    commitSave(next);
    showToast('بنا با موفقیت در ایران‌شهر احداث شد.');
    const monument = monuments.find((m) => m.id === monumentId);
    emitLiterarySeal(
      'milestone_build',
      monument ? `احداث ${monument.name}` : 'احداث بنای تاریخی',
    );
  };

  const handleToggleLiterary = (literaryId: string) => {
    const isSolved = Boolean(saveData.solvedLiteraryPieces[literaryId]);
    const next: IranShahrSaveData = isSolved
      ? {
          ...saveData,
          solvedLiteraryPieces: { ...saveData.solvedLiteraryPieces, [literaryId]: false },
          lastUpdatedTimestamp: Date.now(),
        }
      : solveIranShushtarLiteraryCompat(saveData, literaryId);
    commitSave(next);
    showToast(isSolved ? 'حکایت از خاطرات پاک شد.' : 'حکایت ادبی ثبت و پاداش دریافت شد.');
    if (!isSolved) {
      const piece = literaryPieces.find((p) => p.id === literaryId);
      emitLiterarySeal(
        'major_decision',
        piece ? `حکایت ${piece.title}` : 'ثبت حکایت ادبی',
      );
    }
  };

  const handleResolveLiteraryChoice = useCallback(
    (pieceId: string, choiceId: string) => {
      const result = resolveLiteraryChoice(saveData, literaryOp, pieceId, choiceId);
      if (!result.ok) {
        showToast(result.messageFa);
        return;
      }
      setLiteraryOp(result.nextOperational);
      saveLiteraryOperationalState(result.nextOperational, saveId);
      commitSave(result.nextSave);
      if (result.soulEssenceDelta > 0 && onLiterarySoulEssenceGranted) {
        onLiterarySoulEssenceGranted(result.soulEssenceDelta);
      }
      if (result.darknessAndUnrestReset && result.moraleDelta > 0 && onLiteraryNowruzMoraleBoost) {
        onLiteraryNowruzMoraleBoost(result.moraleDelta);
      }
      showToast(result.messageFa);
      if (isIranShahrActive) {
        playIranShahrSfx(
          pieceId === 'nowruz_spring_festival' ? 'iran_nowruz_festival' : 'iran_literary_solved',
          true,
        );
      }
      if (result.sealTrigger) {
        const piece = literaryPieces.find((p) => p.id === pieceId);
        emitLiterarySeal(
          result.sealTrigger,
          piece ? piece.title : 'دفتر حکمت ایران‌شهر',
        );
      }
    },
    [
      saveData,
      literaryOp,
      saveId,
      commitSave,
      showToast,
      onLiterarySoulEssenceGranted,
      onLiteraryNowruzMoraleBoost,
      literaryPieces,
      emitLiterarySeal,
      isIranShahrActive,
    ],
  );

  const handleAdvanceLabors = () => {
    const nextProg = (saveData.sevenLaborsProgress + 1) % 8;
    commitSave(updateSevenLaborsInSave(saveData, nextProg));
    showToast(`پیشرفت هفت‌خوان به خوان ${nextProg.toLocaleString('fa-IR')} رسید.`);
    if (nextProg > 0) {
      emitLiterarySeal('haft_khan', `فتح خوان ${nextProg.toLocaleString('fa-IR')}`);
    }
  };

  const handleCollectPlunder = () => {
    commitSave(addPlunderInSave(saveData, { gold: 100, energy: 50, stone: 150 }));
    showToast('غنایم تازه به خزانه ایران‌شهر اضافه شد.');
  };

  const handleUnlockMythicHero = useCallback(
    (heroId: MythicHeroId) => {
      const result = unlockMythicHero(saveData, mythicOp, heroId);
      if (!result.ok) {
        showToast(result.messageFa);
        return;
      }
      setMythicOp(result.nextState);
      saveMythicHeroesState(result.nextState, saveId);
      commitSave(result.nextSave);
      showToast(result.messageFa);
      if (isIranShahrActive) {
        playIranShahrSfx('iran_literary_solved', true);
      }
    },
    [saveData, mythicOp, saveId, commitSave, showToast, isIranShahrActive],
  );

  const handleUpgradeMythicHero = useCallback(
    (heroId: MythicHeroId) => {
      const result = upgradeMythicHero(saveData, mythicOp, heroId);
      if (!result.ok) {
        showToast(result.messageFa);
        return;
      }
      setMythicOp(result.nextState);
      saveMythicHeroesState(result.nextState, saveId);
      commitSave(result.nextSave);
      showToast(result.messageFa);
      if (isIranShahrActive) {
        playIranShahrSfx('iran_literary_solved', true);
      }
    },
    [saveData, mythicOp, saveId, commitSave, showToast, isIranShahrActive],
  );

  const handleToggleDeployMythicHero = useCallback(
    (heroId: MythicHeroId) => {
      const result = toggleDeployMythicHero(mythicOp, heroId);
      if (!result.ok) {
        showToast(result.messageFa);
        return;
      }
      setMythicOp(result.nextState);
      saveMythicHeroesState(result.nextState, saveId);
      showToast(result.messageFa);
    },
    [mythicOp, saveId, showToast],
  );

  const renderViewOnPlanetButton = useCallback(
    (monumentId: string, labelFa: string, isConstructed: boolean) => {
      if (!isConstructed || !onFocusMonument3D) return null;
      return (
        <button
          type="button"
          data-testid={`iranshahr-view-on-planet-${monumentId}`}
          onClick={(e) => {
            e.stopPropagation();
            onFocusMonument3D(monumentId, labelFa);
          }}
          className="min-h-[44px] min-w-[44px] self-start sm:self-auto shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-400/55 bg-teal-950/75 hover:bg-teal-900/85 hover:border-teal-300/80 px-3 py-2 text-xs font-bold text-teal-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Eye className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
          <span>مشاهده روی سیاره</span>
        </button>
      );
    },
    [onFocusMonument3D],
  );

  const getZoneIcon = (type: IranShahrZone['type']) => {
    switch (type) {
      case 'snow_peak':
        return <Mountain className="w-5 h-5 text-cyan-300" />;
      case 'central_plateau':
        return <Compass className="w-5 h-5 text-emerald-400" />;
      case 'main_river':
        return <Droplet className="w-5 h-5 text-blue-400" />;
      case 'rocky_margin':
        return <Shield className="w-5 h-5 text-amber-400" />;
      case 'turquoise_halo':
        return <Sparkles className="w-5 h-5 text-teal-300" />;
      default:
        return <Compass className="w-5 h-5 text-indigo-300" />;
    }
  };

  const hasEnoughResourcesForShushtar =
    saveData.gatheredPlunder.gold >= shushtarCost.gold &&
    saveData.gatheredPlunder.energy >= shushtarCost.energy &&
    saveData.gatheredPlunder.stone >= shushtarCost.stone;

  const hasEnoughResourcesForQanat =
    saveData.gatheredPlunder.gold >= qanatCost.gold &&
    saveData.gatheredPlunder.energy >= qanatCost.energy &&
    saveData.gatheredPlunder.stone >= qanatCost.stone;

  const hasEnoughResourcesForPasargadae =
    saveData.gatheredPlunder.gold >= pasargadaeCost.gold &&
    saveData.gatheredPlunder.energy >= pasargadaeCost.energy &&
    saveData.gatheredPlunder.stone >= pasargadaeCost.stone;

  const displayedPopBonusPercent = shushtarSnapshot.isConstructed
    ? shushtarSnapshot.populationCapBonusPercent
    : 35;
  const displayedIrrigationRadius = shushtarSnapshot.isConstructed
    ? shushtarSnapshot.irrigationRadius
    : SHUSHTAR_BASE_IRRIGATION_RADIUS;
  const displayedEnergyPercent = shushtarSnapshot.isConstructed
    ? shushtarSnapshot.energyEfficiencyBonusPercent
    : 18;
  const displayedGoldPerTick = shushtarSnapshot.isConstructed
    ? shushtarSnapshot.passiveGoldPerTick
    : 6;
  const displayedEfficiencyPercent = shushtarSnapshot.isConstructed
    ? Math.round(shushtarSnapshot.efficiencyFactor * 100)
    : 100;

  const displayedQanatPlots = qanatSnapshot.isConstructed
    ? qanatSnapshot.buildablePlotsBonus
    : 2;
  const displayedQanatWaterReduction = qanatSnapshot.isConstructed
    ? qanatSnapshot.waterConsumptionReductionPercent
    : 20;
  const displayedQanatAquiferLevel = qanatSnapshot.isConstructed
    ? qanatSnapshot.aquiferLevelPercent
    : 85;
  const displayedQanatOasisRadius = qanatSnapshot.isConstructed
    ? qanatSnapshot.oasisRadius
    : 160;
  const displayedQanatEfficiencyPercent = qanatSnapshot.isConstructed
    ? Math.round(qanatSnapshot.efficiencyFactor * 100)
    : 100;

  const displayedPasargadaeMorale = pasargadaeSnapshot.isConstructed
    ? pasargadaeSnapshot.moraleBonus
    : 12;
  const displayedPasargadaeGrowth = pasargadaeSnapshot.isConstructed
    ? pasargadaeSnapshot.generationGrowthBonusPercent
    : 18;
  const displayedPasargadaeVitality = pasargadaeSnapshot.isConstructed
    ? pasargadaeSnapshot.gardenVitalityPercent
    : 100;
  const displayedPasargadaeSerenityRadius = pasargadaeSnapshot.isConstructed
    ? pasargadaeSnapshot.serenityRadius
    : 175;
  const displayedPasargadaeEfficiencyPercent = pasargadaeSnapshot.isConstructed
    ? Math.round(pasargadaeSnapshot.efficiencyFactor * 100)
    : 100;

  const builtMonumentsCount = useMemo(
    () =>
      monuments.reduce(
        (count, monument) => (saveData.unlockedMonuments[monument.id] ? count + 1 : count),
        0,
      ),
    [monuments, saveData.unlockedMonuments],
  );
  const solvedLiteraryCount = useMemo(
    () =>
      literaryPieces.reduce(
        (count, piece) => (saveData.solvedLiteraryPieces[piece.id] ? count + 1 : count),
        0,
      ),
    [literaryPieces, saveData.solvedLiteraryPieces],
  );
  const monumentsProgressPct =
    monuments.length > 0 ? Math.min(100, Math.round((builtMonumentsCount / monuments.length) * 100)) : 0;
  const literaryProgressPct =
    literaryPieces.length > 0
      ? Math.min(100, Math.round((solvedLiteraryCount / literaryPieces.length) * 100))
      : 0;
  const isImmortalIranShahr =
    builtMonumentsCount >= monuments.length &&
    solvedLiteraryCount >= literaryPieces.length &&
    monuments.length > 0 &&
    literaryPieces.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/88 p-2.5 sm:p-4 pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]"
      dir="rtl"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <div
        className="relative w-full max-w-4xl bg-[#071024]/96 border border-teal-400/45 rounded-2xl shadow-[0_18px_48px_rgba(5,11,24,0.85)] overflow-hidden flex flex-col max-h-[92dvh] iranshahr-tile-pattern"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 top-0 h-[2px] z-10 iranshahr-ornament-line"
        />
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-3.5 bg-gradient-to-r from-[#082230] via-[#0c1a3a] to-[#082230] border-b border-teal-400/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-teal-500/15 border border-amber-400/45 text-amber-200 shrink-0">
              <Mountain className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-amber-200 tracking-wide truncate">
                {config.titleFa}
              </h2>
              <p className="text-xs text-teal-100/80 truncate">
                نقشه اقلیم‌ها، سازه‌های آبی شوشتر، کاریز باستانی و مدیریت بناها
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toastMessage && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}
            {onReplayPrologue && isIranShahrActive && (
              <button
                type="button"
                data-testid="iranshahr-replay-prologue-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onReplayPrologue();
                }}
                aria-label="بازپخش اسطوره پیدایش"
                className="min-w-[44px] min-h-[44px] px-2.5 sm:px-3 py-2 flex items-center justify-center gap-1.5 rounded-xl bg-teal-950/75 border border-amber-400/40 text-amber-100 hover:bg-teal-900/85 hover:border-amber-300/70 transition-colors cursor-pointer whitespace-nowrap text-xs font-bold"
              >
                <Scroll className="w-4 h-4 text-teal-200 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">بازپخش اسطوره پیدایش</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center rounded-xl bg-slate-900/85 border border-teal-400/25 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Toast */}
        {toastMessage && (
          <div className="shrink-0 md:hidden px-4 py-2 bg-emerald-950/90 border-b border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span className="leading-snug">{toastMessage}</span>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="shrink-0 flex flex-wrap items-center gap-2 px-3.5 sm:px-6 py-3 bg-slate-950/80 border-b border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('geography')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-medium transition-colors min-h-[44px] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'geography'
                ? 'bg-amber-500/20 border border-amber-500/50 text-amber-200 shadow-sm'
                : 'bg-slate-800/60 border border-slate-700/60 text-slate-300 hover:text-white'
            }`}
          >
            <Mountain className="w-4 h-4 shrink-0" />
            <span>جغرافیا، شوشتر و کاریز</span>
          </button>
          <button
            type="button"
            data-testid="iranshahr-tab-heroes"
            onClick={() => setActiveTab('heroes')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-colors min-h-[44px] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'heroes'
                ? 'bg-gradient-to-l from-amber-500/30 via-teal-500/25 to-amber-500/25 border border-amber-400/70 text-amber-100 shadow-sm'
                : 'bg-slate-800/60 border border-amber-400/30 text-amber-100/90 hover:text-white hover:border-amber-400/60'
            }`}
          >
            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            <span>کارت قهرمانان اسطوره‌ای</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('persistence')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-medium transition-colors min-h-[44px] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'persistence'
                ? 'bg-amber-500/20 border border-amber-500/50 text-amber-200 shadow-sm'
                : 'bg-slate-800/60 border border-slate-700/60 text-slate-300 hover:text-white'
            }`}
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>بناها، حکایات و هفت‌خوان</span>
          </button>
          <button
            type="button"
            data-testid="iranshahr-tab-literary"
            onClick={() => setActiveTab('literary')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-medium transition-colors min-h-[44px] flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'literary'
                ? 'bg-teal-500/25 border border-teal-400/60 text-teal-100 shadow-sm'
                : 'bg-slate-800/60 border border-slate-700/60 text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>دفتر حکمت و اساطیر</span>
          </button>
        </div>

        {/* Unified Civilization Progress Summary Bar */}
        <section
          aria-label="خلاصه پیشرفت تمدن ایران‌شهر"
          data-testid="iranshahr-progress-summary"
          className={`shrink-0 px-3.5 sm:px-6 py-2.5 border-b ${
            isImmortalIranShahr
              ? 'bg-gradient-to-l from-amber-950/55 via-teal-950/55 to-[#08172b]/95 border-amber-300/45'
              : 'bg-[#060f20]/95 border-teal-400/20'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-3 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setActiveTab('persistence')}
                className="min-h-[44px] min-w-[44px] flex-1 sm:max-w-[205px] rounded-xl border border-amber-400/30 bg-slate-950/75 hover:border-amber-300/60 px-2.5 py-1.5 text-right transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200 truncate">
                    <Landmark className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">بناهای تاریخی</span>
                  </span>
                  <span className="font-bold text-amber-100 tabular-nums shrink-0">
                    {builtMonumentsCount.toLocaleString('fa-IR')}/
                    {monuments.length.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    style={{
                      transform: `scaleX(${(monumentsProgressPct / 100).toFixed(3)})`,
                      transformOrigin: 'right center',
                    }}
                    className="h-full w-full bg-gradient-to-l from-amber-300 via-amber-400 to-teal-300"
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('literary')}
                className="min-h-[44px] min-w-[44px] flex-1 sm:max-w-[215px] rounded-xl border border-teal-400/30 bg-slate-950/75 hover:border-teal-300/60 px-2.5 py-1.5 text-right transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-teal-200 truncate">
                    <BookOpen className="w-3.5 h-3.5 text-teal-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">دفتر حکمت و اساطیر</span>
                  </span>
                  <span className="font-bold text-teal-100 tabular-nums shrink-0">
                    {solvedLiteraryCount.toLocaleString('fa-IR')}/
                    {literaryPieces.length.toLocaleString('fa-IR')}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    style={{
                      transform: `scaleX(${(literaryProgressPct / 100).toFixed(3)})`,
                      transformOrigin: 'right center',
                    }}
                    className="h-full w-full bg-gradient-to-l from-teal-300 via-cyan-300 to-amber-300"
                  />
                </div>
              </button>

              <div className="hidden lg:flex items-center gap-1.5 rounded-xl border border-indigo-400/30 bg-slate-950/70 px-3 min-h-[44px] text-[11px] font-semibold text-indigo-100 tabular-nums whitespace-nowrap shrink-0">
                <Shield className="w-3.5 h-3.5 text-indigo-300 shrink-0" aria-hidden="true" />
                <span>هفت‌خوان: {saveData.sevenLaborsProgress.toLocaleString('fa-IR')}/۷</span>
              </div>
            </div>

            {isImmortalIranShahr ? (
              <div
                data-testid="iranshahr-immortal-badge"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300/75 bg-gradient-to-l from-amber-500/25 via-teal-500/20 to-amber-500/25 px-3 py-1.5 text-xs font-black text-amber-100 whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.25)]"
              >
                <Crown className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span>تمدن جاودان ایران‌شهر</span>
              </div>
            ) : (
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-950/65 px-3 min-h-[44px] text-[11px] font-medium text-teal-100/85 whitespace-nowrap shrink-0 tabular-nums">
                <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>
                  پیشرفت کل:{' '}
                  {Math.round(
                    ((builtMonumentsCount + solvedLiteraryCount) /
                      Math.max(1, monuments.length + literaryPieces.length)) *
                      100,
                  ).toLocaleString('fa-IR')}
                  ٪
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Content Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain scroll-pt-6 scroll-pb-8 px-3.5 pt-4 pb-8 sm:px-6 sm:pt-6 sm:pb-10 space-y-5">
          {activeTab === 'heroes' ? (
            <HeroCardsTabErrorBoundary resetKey={saveId ?? 'default'}>
              <Suspense
                fallback={
                  <div
                    dir="rtl"
                    className="flex min-h-[200px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-amber-400/30 bg-slate-950/85 p-6 text-center text-xs font-semibold text-amber-200"
                  >
                    <div className="h-6 w-6 rounded-full border-2 border-amber-400/30 border-t-amber-300 animate-spin" />
                    <span>در حال فراخوانی کارت قهرمانان اسطوره‌ای…</span>
                  </div>
                }
              >
                <IranShahrHeroCardsView
                  saveData={saveData}
                  mythicOp={mythicOp}
                  onUnlockHero={handleUnlockMythicHero}
                  onUpgradeHero={handleUpgradeMythicHero}
                  onToggleDeployHero={handleToggleDeployMythicHero}
                />
              </Suspense>
            </HeroCardsTabErrorBoundary>
          ) : activeTab === 'literary' ? (
            <LiteraryTabErrorBoundary resetKey={saveId ?? 'default'}>
              <Suspense
                fallback={
                  <div
                    dir="rtl"
                    className="flex min-h-[180px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-950/85 p-6 text-center text-xs font-semibold text-teal-200"
                  >
                    <div className="h-6 w-6 rounded-full border-2 border-teal-400/30 border-t-teal-300 animate-spin" />
                    <span>در حال گشودن دفتر حکمت و اساطیر…</span>
                  </div>
                }
              >
                <IranShahrLiteraryView
                  saveData={saveData}
                  literaryOp={literaryOp}
                  onResolveChoice={handleResolveLiteraryChoice}
                  onJumpToMonument={(monumentId) => {
                    const isBuilt = Boolean(saveData.unlockedMonuments[monumentId]);
                    if (isBuilt && onFocusMonument3D) {
                      onFocusMonument3D(monumentId);
                      return;
                    }
                    setWaveFilter('all');
                    setActiveTab('geography');
                  }}
                />
              </Suspense>
            </LiteraryTabErrorBoundary>
          ) : activeTab === 'geography' ? (
            <>
              {/* نوار فیلتر دسته‌بندی موج‌ها برای مدیریت مرتب بناها در موبایل */}
              <div
                role="tablist"
                aria-label="فیلتر دسته‌بندی بناهای ایران‌شهر"
                className="flex flex-wrap items-center gap-2 rounded-2xl bg-slate-950/75 border border-slate-800/90 p-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={waveFilter === 'all'}
                  onClick={() => setWaveFilter('all')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    waveFilter === 'all'
                      ? 'bg-amber-500/25 border border-amber-400/70 text-amber-100 shadow-sm'
                      : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>همه ({monuments.length.toLocaleString('fa-IR')})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={waveFilter === 'water_knowledge'}
                  onClick={() => setWaveFilter('water_knowledge')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    waveFilter === 'water_knowledge'
                      ? 'bg-cyan-500/25 border border-cyan-400/70 text-cyan-100 shadow-sm'
                      : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Waves className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>آب و دانش ({(7).toLocaleString('fa-IR')})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={waveFilter === 'glory_defense'}
                  onClick={() => setWaveFilter('glory_defense')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    waveFilter === 'glory_defense'
                      ? 'bg-amber-500/25 border border-amber-400/70 text-amber-100 shadow-sm'
                      : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Landmark className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>شکوه و دفاع ({(7).toLocaleString('fa-IR')})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={waveFilter === 'ritual_culture'}
                  onClick={() => setWaveFilter('ritual_culture')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    waveFilter === 'ritual_culture'
                      ? 'bg-orange-500/25 border border-orange-400/70 text-orange-100 shadow-sm'
                      : 'bg-slate-900/80 border border-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                  <span>آیین و فرهنگ ({(6).toLocaleString('fa-IR')})</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleBulkRestoreMonuments();
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 sm:mr-auto ${
                    monumentsNeedingMaintenanceCount > 0
                      ? 'bg-rose-500/25 border border-rose-400/70 text-rose-100 hover:bg-rose-500/35'
                      : 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    رسیدگی و مرمت یک‌جا
                    {monumentsNeedingMaintenanceCount > 0
                      ? ` (${monumentsNeedingMaintenanceCount.toLocaleString('fa-IR')})`
                      : ''}
                  </span>
                </button>
              </div>

              {(waveFilter === 'all' || waveFilter === 'water_knowledge') && (
              <>
              {/* کارت اختصاصی و تعاملی سازه‌های آبی شوشتر */}
              <section
                aria-label="سازه‌های آبی شوشتر"
                className="rounded-2xl border border-teal-400/40 bg-gradient-to-br from-slate-950 via-[#071b26] to-slate-900 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-400/35 text-teal-300 shrink-0">
                      <Waves className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="text-base font-bold text-teal-100">
                          سازه‌های آبی شوشتر
                        </h3>
                        <span className="text-xs text-slate-300">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            !shushtarSnapshot.isConstructed
                              ? 'text-amber-300'
                              : shushtarSnapshot.needsDesilting
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {!shushtarSnapshot.isConstructed
                            ? 'آماده احداث در حاشیه رودخانه'
                            : shushtarSnapshot.needsDesilting
                              ? 'نیازمند لایروبی کانال'
                              : 'فعال و در حال بهره‌برداری'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        پل‌بند سنگی، آبشارها و سه چرخ‌آسیاب تاریخی برای آبیاری خودکار دشت‌ها و جهش پایدار سقف جمعیت.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(SHUSHTAR_MONUMENT_ID, 'سازه‌های آبی شوشتر', shushtarSnapshot.isConstructed)}
                </div>

                {/* ۴ شاخص زنده هیدرولوژی */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      <span className="truncate">جهش سقف جمعیت</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-teal-200 mt-1 tabular-nums">
                      +{displayedPopBonusPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {shushtarSnapshot.isConstructed ? 'اعمال‌شده روی شهر' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Droplet className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="truncate">شعاع آبیاری خودکار</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-sky-200 mt-1 tabular-nums">
                      {displayedIrrigationRadius.toLocaleString('fa-IR')} واحد
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {shushtarSnapshot.isConstructed ? 'آبیاری پیرامون رود' : 'دامنه پایه'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">بازده انرژی و آسیاب</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-200 mt-1 tabular-nums">
                      +{displayedEnergyPercent.toLocaleString('fa-IR')}٪ · +{displayedGoldPerTick.toLocaleString('fa-IR')} سکه
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      سهم هر چرخه تمدن
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">پاکیزگی کانال‌ها</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        shushtarSnapshot.needsDesilting ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {displayedEfficiencyPercent.toLocaleString('fa-IR')}٪ بازده
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                      رسوب: {shushtarSnapshot.siltLevelPercent.toLocaleString('fa-IR')}٪
                    </div>
                  </div>
                </div>

                {!shushtarSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {shushtarCost.gold.toLocaleString('fa-IR')} طلا
                        </span>
                        {' · '}
                        <span className="font-bold text-cyan-300">
                          {shushtarCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>
                        {' · '}
                        <span className="font-bold text-amber-200">
                          {shushtarCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConstructShushtar}
                      className={`min-w-[44px] min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                        hasEnoughResourcesForShushtar
                          ? 'bg-teal-600 hover:bg-teal-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-500/40'
                      }`}
                    >
                      <Waves className="w-4 h-4 shrink-0" />
                      <span>احداث سازه‌های آبی شوشتر</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخابگر ۳حالته دریچه‌های آبشار */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        تنظیم تاکتیکی دریچه‌های آبشار
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {SLUICE_MODE_ORDER.map((modeId) => {
                          const preset = SHUSHTAR_SLUICE_PRESETS[modeId];
                          const isActive = shushtarOp.sluiceMode === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() => handleSelectSluiceMode(modeId)}
                              className={`min-h-[44px] p-2.5 rounded-xl border text-right transition-colors cursor-pointer flex flex-col justify-center ${
                                isActive
                                  ? 'bg-teal-500/20 border-teal-400 text-teal-100'
                                  : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="text-xs font-bold">{preset.titleFa}</div>
                              <div className="text-[11px] text-slate-300/85 mt-0.5 tabular-nums">
                                +{Math.round(preset.populationCapBonusRatio * 100).toLocaleString('fa-IR')}٪ جمعیت · +{preset.passiveGoldPerTick.toLocaleString('fa-IR')} سکه
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-slate-300/85">
                        {SHUSHTAR_SLUICE_PRESETS[shushtarOp.sluiceMode].subtitleFa}
                      </p>
                    </div>

                    {/* وضعیت رسوب‌گیری و دکمه لایروبی */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {shushtarSnapshot.needsDesilting && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>میزان رسوب‌گرفتگی کانال‌ها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {shushtarSnapshot.siltLevelPercent.toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد رسوب کانال‌های شوشتر"
                          aria-valuenow={shushtarSnapshot.siltLevelPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              shushtarSnapshot.needsDesilting ? 'bg-amber-500' : 'bg-teal-400'
                            }`}
                            style={{ width: `${shushtarSnapshot.siltLevelPercent}%` }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleDesiltCanals}
                        disabled={shushtarOp.siltLevelPercent <= 0}
                        className={`min-w-[44px] min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 ${
                          shushtarOp.siltLevelPercent <= 0
                            ? 'bg-slate-800/60 text-slate-500 cursor-not-allowed'
                            : shushtarSnapshot.needsDesilting
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              : 'bg-teal-600 hover:bg-teal-500 text-white cursor-pointer'
                        }`}
                      >
                        <Wrench className="w-4 h-4 shrink-0" />
                        <span>لایروبی کانال‌ها</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* نشان ویژه هم‌افزایی شبکه آب‌رسانی باستانی (شوشتر + قنات) */}
              {qanatSnapshot.hasWaterNetworkSynergy && (
                <div className="rounded-2xl border border-cyan-400/60 bg-gradient-to-r from-teal-950/80 via-cyan-950/70 to-slate-900 p-3.5 flex items-center gap-3 shadow-lg shadow-cyan-950/40">
                  <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-cyan-200">
                      ✨ هم‌افزایی شبکه آب‌رسانی (شوشتر + قنات) فعال است
                    </div>
                    <div className="text-[11px] text-cyan-300/85 mt-0.5">
                      اتصال سد و آبشارهای شوشتر به کاریز باستانی: +۱ زمین قابل ساخت اضافی و +۳٪/تیک تغذیه شتابان آبخوان زیرزمینی.
                    </div>
                  </div>
                </div>
              )}

              {/* کارت اختصاصی و تعاملی قنات و کاریز باستانی */}
              <section
                aria-label="قنات و کاریز باستانی"
                className="rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-slate-950 via-[#032024] to-slate-900 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 shrink-0">
                      <Droplet className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="text-base font-bold text-cyan-100">
                          قنات و کاریز باستانی
                        </h3>
                        <span className="text-xs text-slate-300">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            !qanatSnapshot.isConstructed
                              ? 'text-amber-300'
                              : qanatSnapshot.isAquiferLow
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {!qanatSnapshot.isConstructed
                            ? 'آماده احداث در اراضی کویری'
                            : qanatSnapshot.isAquiferLow
                              ? 'هشدار افت آبخوان زیرزمینی'
                              : 'فعال و تغذیه‌کننده دشت‌ها'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        سامانه پنج‌چاهی کاریز با مظهر سرسبز و هدایت آب‌های زیرزمینی؛ آزادسازی اراضی قابل ساخت در کویر و کاهش مصرف آب شهر.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(QANAT_MONUMENT_ID, 'قنات و کاریز باستانی', qanatSnapshot.isConstructed)}
                </div>

                {/* ۴ شاخص زنده کاریز */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">زمین‌های آزادشده</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-200 mt-1 tabular-nums">
                      +{displayedQanatPlots.toLocaleString('fa-IR')} زمین در کویر
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {qanatSnapshot.isConstructed ? 'پلات‌های شهری آزاد' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Droplet className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span className="truncate">کاهش مصرف آب شهر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-sky-200 mt-1 tabular-nums">
                      -{displayedQanatWaterReduction.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      صرفه‌جویی پایدار منابع
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">سطح آبخوان زیرزمینی</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        qanatSnapshot.isAquiferLow ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {displayedQanatAquiferLevel.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                      {qanatSnapshot.isConstructed
                        ? `نرخ: ${qanatSnapshot.aquiferDeltaPerTick >= 0 ? '+' : ''}${qanatSnapshot.aquiferDeltaPerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'ذخیره پایه کاریز'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Sparkles className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      <span className="truncate">شعاع سرسبزی کویر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-teal-200 mt-1 tabular-nums">
                      {displayedQanatOasisRadius.toLocaleString('fa-IR')} واحد
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      دامنه نفوذ واحه مظهر
                    </div>
                  </div>
                </div>

                {!qanatSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {qanatCost.gold.toLocaleString('fa-IR')} طلا
                        </span>
                        {' · '}
                        <span className="font-bold text-cyan-300">
                          {qanatCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>
                        {' · '}
                        <span className="font-bold text-amber-200">
                          {qanatCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConstructQanat}
                      className={`min-w-[44px] min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                        hasEnoughResourcesForQanat
                          ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-500/40'
                      }`}
                    >
                      <Droplet className="w-4 h-4 shrink-0" />
                      <span>احداث قنات و کاریز باستانی</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخابگر ۳حالته بهره‌برداری آبخوان */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        تنظیم تاکتیکی بهره‌برداری آبخوان کاریز
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {QANAT_EXTRACTION_MODE_ORDER.map((modeId) => {
                          const preset = QANAT_EXTRACTION_PRESETS[modeId];
                          const isActive = qanatOp.extractionMode === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() => handleSelectQanatMode(modeId)}
                              className={`min-h-[44px] p-2.5 rounded-xl border text-right transition-colors cursor-pointer flex flex-col justify-center ${
                                isActive
                                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                                  : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="text-xs font-bold">{preset.titleFa}</div>
                              <div className="text-[11px] text-slate-300/85 mt-0.5 tabular-nums">
                                +{preset.buildablePlotsBonus.toLocaleString('fa-IR')} زمین · -{Math.round(preset.waterConsumptionReductionRatio * 100).toLocaleString('fa-IR')}٪ آب
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-slate-300/85">
                        {QANAT_EXTRACTION_PRESETS[qanatOp.extractionMode].subtitleFa}
                      </p>
                    </div>

                    {/* وضعیت سطح آبخوان زیرزمینی و نوار پیشرفت */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {qanatSnapshot.isAquiferLow && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>سطح ذخیره آبخوان زیرزمینی</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {qanatSnapshot.aquiferLevelPercent.toLocaleString('fa-IR')}٪
                            {qanatSnapshot.isAquiferLow ? ' (هشدار افت)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد سطح آبخوان قنات"
                          aria-valuenow={qanatSnapshot.aquiferLevelPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              qanatSnapshot.isAquiferLow ? 'bg-amber-500' : 'bg-cyan-400'
                            }`}
                            style={{ width: `${qanatSnapshot.aquiferLevelPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="text-xs text-slate-300/90 shrink-0">
                        ضریب بازدهی: <span className="font-bold text-cyan-200 tabular-nums">{displayedQanatEfficiencyPercent.toLocaleString('fa-IR')}٪</span>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* نشان ویژه هم‌افزایی سه‌گانه بهشت‌آباد (شوشتر + قنات + پاسارگاد) */}
              {pasargadaeSnapshot.hasParadiseTriadSynergy ? (
                <div className="rounded-2xl border border-amber-400/60 bg-gradient-to-r from-amber-950/80 via-emerald-950/70 to-slate-900 p-3.5 flex items-center gap-3 shadow-lg shadow-amber-950/40">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-amber-200">
                      👑 هم‌افزایی سه‌گانه بهشت‌آباد (شوشتر + قنات + پاسارگاد) فعال است
                    </div>
                    <div className="text-[11px] text-amber-300/85 mt-0.5 leading-relaxed">
                      پیوند آبشارهای شوشتر و کاریز با چهارباغ پاسارگاد: +۴ رضایت عمومی مازاد و مصونیت کامل سرزندگی باغ از افت در جشن و بارعام شاهی.
                    </div>
                  </div>
                </div>
              ) : pasargadaeSnapshot.hasQanatGardenSynergy ? (
                <div className="rounded-2xl border border-teal-400/60 bg-gradient-to-r from-teal-950/80 via-slate-900 to-cyan-950/70 p-3.5 flex items-center gap-3 shadow-lg shadow-teal-950/40">
                  <div className="p-2.5 rounded-xl bg-teal-500/20 border border-teal-400/40 text-teal-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-teal-200">
                      ✨ جریان کاریز در چهارباغ فعال است
                    </div>
                    <div className="text-[11px] text-teal-300/85 mt-0.5 leading-relaxed">
                      آب زلال کاریز به جوی‌های چهارباغ پاسارگاد سرازیر شد: +۵ رضایت عمومی مازاد و +۶٪ شتاب در رشد نسل‌ها.
                    </div>
                  </div>
                </div>
              ) : null}

              {/* کارت اختصاصی و تعاملی پاسارگاد و باغ ایرانی */}
              <section
                aria-label="پاسارگاد و باغ ایرانی"
                className="rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-slate-950 via-[#03291e] to-slate-900 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="text-base font-bold text-emerald-100">
                          پاسارگاد و باغ ایرانی
                        </h3>
                        <span className="text-xs text-slate-300">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            !pasargadaeSnapshot.isConstructed
                              ? 'text-amber-300'
                              : pasargadaeSnapshot.isVitalityLow
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {!pasargadaeSnapshot.isConstructed
                            ? 'آماده احداث در فلات حاصلخیز'
                            : pasargadaeSnapshot.isVitalityLow
                              ? 'هشدار افت سرزندگی باغ'
                              : 'چهارباغ سرسبز و آرامش‌بخش'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        چهارباغ متقارن با آرامگاه سنگی کوروش، جوی‌های آب فیروزه‌ای و سروهای بلندقامت؛ افزایش دائمی رضایت شهروندان و رشد نرخ زادوولد نسل‌ها.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(PASARGADAE_MONUMENT_ID, 'پاسارگاد و باغ ایرانی', pasargadaeSnapshot.isConstructed)}
                </div>

                {/* ۴ شاخص زنده پاسارگاد و باغ ایرانی */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">رضایت دائمی شهروندان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-200 mt-1 tabular-nums">
                      +{displayedPasargadaeMorale.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {pasargadaeSnapshot.isConstructed ? 'پاداش دائمی روحیه' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">رشد زادوولد نسل‌ها</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-200 mt-1 tabular-nums">
                      +{displayedPasargadaeGrowth.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      شتاب در توالد تمدن
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Waves className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">سرزندگی باغ ایرانی</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        pasargadaeSnapshot.isVitalityLow ? 'text-amber-300' : 'text-teal-300'
                      }`}
                    >
                      {displayedPasargadaeVitality.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                      {pasargadaeSnapshot.isConstructed
                        ? `نرخ: ${pasargadaeSnapshot.vitalityDeltaPerTick >= 0 ? '+' : ''}${pasargadaeSnapshot.vitalityDeltaPerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'سرزندگی پایه'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Compass className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      <span className="truncate">شعاع آرامش چهارباغ</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-teal-200 mt-1 tabular-nums">
                      {displayedPasargadaeSerenityRadius.toLocaleString('fa-IR')} واحد
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      هاله اعتلای روح فلات
                    </div>
                  </div>
                </div>

                {!pasargadaeSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {pasargadaeCost.gold.toLocaleString('fa-IR')} طلا
                        </span>
                        {' · '}
                        <span className="font-bold text-cyan-300">
                          {pasargadaeCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>
                        {' · '}
                        <span className="font-bold text-amber-200">
                          {pasargadaeCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConstructPasargadae}
                      className={`min-w-[44px] min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center justify-center gap-2 ${
                        hasEnoughResourcesForPasargadae
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-500/40'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>احداث پاسارگاد و باغ ایرانی</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخابگر ۳حالته اداره باغ پاسارگاد */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-200">
                        تنظیم تاکتیکی اداره باغ ایرانی پاسارگاد
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PASARGADAE_GARDEN_MODE_ORDER.map((modeId) => {
                          const preset = PASARGADAE_GARDEN_PRESETS[modeId];
                          const isActive = pasargadaeOp.gardenMode === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() => handleSelectPasargadaeMode(modeId)}
                              className={`min-h-[44px] p-2.5 rounded-xl border text-right transition-colors cursor-pointer flex flex-col justify-center ${
                                isActive
                                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                  : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="text-xs font-bold">{preset.titleFa}</div>
                              <div className="text-[11px] text-slate-300/85 mt-0.5 tabular-nums">
                                +{preset.moraleBonus.toLocaleString('fa-IR')}٪ رضایت · +{Math.round(preset.generationGrowthBonusRatio * 100).toLocaleString('fa-IR')}٪ رشد
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-slate-300/85">
                        {PASARGADAE_GARDEN_PRESETS[pasargadaeOp.gardenMode].subtitleFa}
                      </p>
                    </div>

                    {/* وضعیت سرزندگی باغ و دکمه رسیدگی/هرس */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {pasargadaeSnapshot.isVitalityLow && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>شاخص سرزندگی سروها و جوی‌های باغ</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {pasargadaeSnapshot.gardenVitalityPercent.toLocaleString('fa-IR')}٪
                            {pasargadaeSnapshot.isVitalityLow ? ' (نیاز به هرس)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد سرزندگی باغ پاسارگاد"
                          aria-valuenow={pasargadaeSnapshot.gardenVitalityPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              pasargadaeSnapshot.isVitalityLow ? 'bg-amber-500' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${pasargadaeSnapshot.gardenVitalityPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی: <span className="font-bold text-emerald-200 tabular-nums">{displayedPasargadaeEfficiencyPercent.toLocaleString('fa-IR')}٪</span>
                        </div>
                        {pasargadaeSnapshot.gardenVitalityPercent < 100 && (
                          <button
                            type="button"
                            onClick={handleTendPasargadae}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>هرس و آبیاری باغ</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* بادگیرهای یزد (کنترل جریان باد کویری و مصونیت گرما) */}
              <section
                aria-label="بادگیرهای یزد و تهویه کویر"
                className="rounded-2xl border border-amber-600/40 bg-gradient-to-br from-amber-950/55 via-slate-900/92 to-slate-950/96 p-4 sm:p-5 shadow-xl shadow-amber-950/20 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 shrink-0">
                      <Wind className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-amber-200 truncate">
                          بادگیرهای یزد (شاهکار تهویه کویر)
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold ${
                            !windcatchersSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : windcatchersSnapshot.needsVentCleaning
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                          }`}
                        >
                          {!windcatchersSnapshot.isConstructed
                            ? 'آماده احداث در کویر یزد'
                            : windcatchersSnapshot.needsVentCleaning
                              ? '⚠️ نیاز به غبارروبی دریچه‌ها'
                              : 'جریان هوای مطبوع و خنک'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        برج‌های بلند مستطیلی با شیارهای مکش هوا و تیرک‌های چوبی سنتی برای خنک‌سازی طبیعی و مهار کامل موج گرما.
                      </p>
                    </div>
                  </div>

                  {windcatchersSnapshot.isConstructed && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                      <div className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-400/40 rounded-xl px-2.5 py-1.5 text-xs text-amber-200 font-bold">
                        <Shield className="w-3.5 h-3.5 text-amber-300" />
                        <span>مصونیت کامل موج گرما</span>
                      </div>
                      {renderViewOnPlanetButton(WINDCATCHERS_MONUMENT_ID, 'بادگیرهای یزد', true)}
                    </div>
                  )}
                </div>

                {/* نشان ویژه هم‌افزایی تبخیری قنات + بادگیر */}
                {windcatchersSnapshot.hasEvaporativeCoolingSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/60 via-teal-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 animate-pulse" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">❄️ هم‌افزایی خنک‌سازی تبخیری (قنات + بادگیر):</span>{' '}
                      گذر باد خنک از روی مجاری آب قنات، ۱۰٪ کاهش مصرف آب اضافه، ۸٪ صرفه‌جویی انرژی و ۵ امتیاز رضایت تابستانی پدید آورده است.
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">موج گرمای تابستان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-200 mt-1 truncate">
                      {windcatchersSnapshot.isConstructed ? 'مصونیت ۱۰۰٪' : 'پس از احداث'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      مهار جریمه گرما
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Droplet className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">کاهش مصرف آب</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      -{windcatchersSnapshot.waterReductionPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      صرفه‌جویی پایدار
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
                      <span className="truncate">صرفه‌جویی انرژی</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-yellow-200 mt-1 tabular-nums">
                      +{windcatchersSnapshot.energySavingsPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      تهویه خودکار
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">گرفتگی گردوغبار</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        windcatchersSnapshot.needsVentCleaning ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {windcatchersSnapshot.dustClogPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                      {windcatchersSnapshot.isConstructed
                        ? `نرخ: +${windcatchersSnapshot.dustPerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'بدون غبار'}
                    </div>
                  </div>
                </div>

                {!windcatchersSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {windcatchersCost.gold.toLocaleString('fa-IR')} طلا
                        </span>
                        {' · '}
                        <span className="font-bold text-cyan-300">
                          {windcatchersCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>
                        {' · '}
                        <span className="font-bold text-amber-200">
                          {windcatchersCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleConstructWindcatchers}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white font-bold text-sm shadow-lg shadow-amber-600/25 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Wind className="w-4 h-4" />
                      <span>احداث بادگیرهای یزد</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-slate-200">
                        تنظیم تاکتیکی هدایت جریان باد کویر
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {WINDCATCHER_AIRFLOW_MODE_ORDER.map((modeId) => {
                          const preset = WINDCATCHER_AIRFLOW_PRESETS[modeId];
                          const isActive = windcatchersOp.airflowMode === modeId;
                          return (
                            <button
                              key={modeId}
                              type="button"
                              onClick={() => handleSelectWindcatcherMode(modeId)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-amber-100 shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:bg-slate-900 hover:border-slate-700'
                              }`}
                            >
                              <div className="font-bold text-xs truncate">{preset.titleFa}</div>
                              <div className="text-[10px] text-slate-400 tabular-nums mt-0.5 truncate">
                                -{Math.round(preset.waterReductionRatio * 100).toLocaleString('fa-IR')}٪ آب · +{Math.round(preset.energySavingsRatio * 100).toLocaleString('fa-IR')}٪ انرژی
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-xs text-slate-300/85">
                        {WINDCATCHER_AIRFLOW_PRESETS[windcatchersOp.airflowMode].subtitleFa}
                      </p>
                    </div>

                    {/* وضعیت گردوغبار و دکمه غبارروبی دریچه‌ها */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {windcatchersSnapshot.needsVentCleaning && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>گرفتگی گردوغبار دریچه‌ها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {windcatchersSnapshot.dustClogPercent.toLocaleString('fa-IR')}٪
                            {windcatchersSnapshot.needsVentCleaning ? ' (نیاز به غبارروبی)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد گرفتگی گردوغبار دریچه‌های بادگیر"
                          aria-valuenow={windcatchersSnapshot.dustClogPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              windcatchersSnapshot.needsVentCleaning ? 'bg-amber-500' : 'bg-teal-500'
                            }`}
                            style={{ width: `${windcatchersSnapshot.dustClogPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی: <span className="font-bold text-amber-200 tabular-nums">{Math.round(windcatchersSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪</span>
                        </div>
                        {windcatchersSnapshot.dustClogPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleCleanWindcatchers}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>غبارروبی دریچه‌ها</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* بخش اختصاصی: یخچال‌های خشتی باستانی (فاز ۱۱ - مصونیت قحطی زمستان، انبارش سرد و هم‌افزایی اقلیمی) */}
              <section className="rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-cyan-950/30 p-4 sm:p-5 space-y-4 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 shrink-0">
                      <Snowflake className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          یخچال‌های خشتی باستانی
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !icehouseSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-400'
                              : icehouseSnapshot.needsPlasterMaintenance
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200'
                          }`}
                        >
                          {!icehouseSnapshot.isConstructed
                            ? 'آماده احداث در کویر خاوری'
                            : icehouseSnapshot.needsPlasterMaintenance
                              ? '⚠️ نیاز به مرمت اندود ساروج'
                              : 'گنبد ساروجی عایق و ذخیره پایدار'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        گنبد مخروطی پلکانی خشتی سفید با دیوار سایه‌انداز عمیق و حوضچه یخ‌بندان برای مهار قطعی قحطی زمستان و نگهداری آذوقه.
                      </p>
                    </div>
                  </div>

                  {icehouseSnapshot.isConstructed && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                      <div className="flex items-center gap-1.5 bg-cyan-500/15 border border-cyan-400/40 rounded-xl px-2.5 py-1.5 text-xs text-cyan-200 font-bold">
                        <Shield className="w-3.5 h-3.5 text-cyan-300" />
                        <span>مصونیت کامل قحطی زمستان</span>
                      </div>
                      {renderViewOnPlanetButton(ICEHOUSE_MONUMENT_ID, 'یخچال‌های خشتی باستانی', true)}
                    </div>
                  )}
                </div>

                {/* نشان ویژه هم‌افزایی قنات + یخچال */}
                {icehouseSnapshot.hasQanatIceSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/60 via-teal-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 animate-pulse" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">❄️ هم‌افزایی انجماد کاریز (قنات + یخچال):</span>{' '}
                      هدایت آب زلال قنات به حوضچه یخ‌بندان، ۱۲٪ کاهش فساد غذا اضافه (تا سقف ۶۰٪) و ۱۰٪ سپر ذخیره زمستانی به همراه آورده است.
                    </div>
                  </div>
                )}

                {/* نشان شاهکار اقلیم کویر (قنات + بادگیر + یخچال) */}
                {icehouseSnapshot.hasDesertClimateTriadSynergy && (
                  <div className="rounded-xl border border-teal-400/60 bg-gradient-to-r from-teal-950/70 via-emerald-950/60 to-cyan-950/70 p-3 flex items-center gap-2.5 text-xs text-teal-200">
                    <Sparkles className="w-4 h-4 text-emerald-300 shrink-0 animate-pulse" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">✨ مثلث شاهکار اقلیم کویر (قنات + بادگیر + یخچال):</span>{' '}
                      همگرایی تهویه طبیعی و برودت سنتی، سرعت فرسایش اندود ساروج را به نصف کاهش داده و ۶ امتیاز رضایت در تمام فصول تابستان و زمستان اهدا می‌کند.
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">قحطی زمستان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-200 mt-1 truncate">
                      {icehouseSnapshot.isConstructed ? 'مصونیت ۱۰۰٪' : 'پس از احداث'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      مهار تلفات سرما
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Droplet className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                      <span className="truncate">ذخیره یخ و سرما</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-blue-200 mt-1 tabular-nums">
                      {icehouseSnapshot.isConstructed
                        ? `${icehouseSnapshot.iceReservePercent.toLocaleString('fa-IR')}٪`
                        : 'آماده انجماد'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {icehouseSnapshot.isConstructed ? `سپر زمستانی: +${icehouseSnapshot.winterReserveShieldPercent.toLocaleString('fa-IR')}٪` : 'حوضچه یخ‌بندان'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">کاهش فساد غذا</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      -{icehouseSnapshot.foodSpoilageReductionPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      ماندگاری آذوقه
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">فرسایش اندود ساروج</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        icehouseSnapshot.needsPlasterMaintenance ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {icehouseSnapshot.plasterWearPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums truncate">
                      {icehouseSnapshot.isConstructed
                        ? `نرخ: +${icehouseSnapshot.plasterWearPerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'بدون فرسایش'}
                    </div>
                  </div>
                </div>

                {!icehouseSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {icehouseCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {icehouseCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {icehouseCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructIcehouse}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-teal-600 to-sky-600 hover:from-cyan-500 hover:to-sky-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-cyan-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Snowflake className="w-4 h-4" />
                      <span>احداث یخچال خشتی</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته انبارش */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          حالت تاکتیکی انبارش و سرمایش:
                        </span>
                        <span className="text-cyan-300 font-medium">
                          {ICEHOUSE_STORAGE_PRESETS[icehouseOp.storageMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {ICEHOUSE_STORAGE_MODE_ORDER.map((mode) => {
                          const preset = ICEHOUSE_STORAGE_PRESETS[mode];
                          const isActive = icehouseOp.storageMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectIcehouseMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-cyan-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-300 tabular-nums">
                                <span>فساد: -{Math.round(preset.foodSpoilageReductionRatio * 100)}٪</span>
                                <span>·</span>
                                <span>سپر: +{Math.round(preset.winterReserveShieldRatio * 100)}٪</span>
                                <span>·</span>
                                <span>فرسایش: +{preset.plasterWearPerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت فرسایش اندود ساروج و دکمه مرمت */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {icehouseSnapshot.needsPlasterMaintenance && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>فرسایش اندود ساروج گنبد</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {icehouseSnapshot.plasterWearPercent.toLocaleString('fa-IR')}٪
                            {icehouseSnapshot.needsPlasterMaintenance ? ' (نیاز به مرمت)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش اندود ساروج گنبد یخچال"
                          aria-valuenow={icehouseSnapshot.plasterWearPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              icehouseSnapshot.needsPlasterMaintenance ? 'bg-amber-500' : 'bg-cyan-500'
                            }`}
                            style={{ width: `${icehouseSnapshot.plasterWearPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-cyan-200 tabular-nums">
                            {Math.round(icehouseSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {icehouseSnapshot.plasterWearPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleRepairIcehousePlaster}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>مرمت ساروج و احیا</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* بخش اختصاصی و تعاملی رصدخانه مراغه (فاز ۱۲) */}
              <section
                aria-label="مدیریت رصدخانه مراغه"
                className="rounded-2xl border border-amber-500/45 bg-gradient-to-br from-slate-950/95 via-indigo-950/40 to-amber-950/35 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                      <Orbit className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          رصدخانه مراغه
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !maraghehSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-400'
                              : maraghehSnapshot.needsCalibration
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                          }`}
                        >
                          {!maraghehSnapshot.isConstructed
                            ? 'آماده احداث بر فراز تپه شمال‌غربی'
                            : maraghehSnapshot.needsCalibration
                              ? '⚠️ نیاز به هم‌ترازی اسطرلاب'
                              : 'اسطرلاب طلایی در مدار دقیق'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        گنبد آجری ایلخانی با اسطرلاب سه‌حلقه‌ای طلایی، کتابخانه بزرگ و تالار زیج برای شتاب‌دهی پژوهش‌ها و گشودن راه ستارگان.
                      </p>
                    </div>
                  </div>

                  {maraghehSnapshot.isConstructed && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                      <div className="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-2.5 py-1.5 text-xs text-emerald-200 font-bold">
                        <Star className="w-3.5 h-3.5 text-emerald-300" />
                        <span>مسیر عصر ستارگان باز شد</span>
                      </div>
                      {renderViewOnPlanetButton(MARAGHEH_MONUMENT_ID, 'رصدخانه مراغه', true)}
                    </div>
                  )}
                </div>

                {/* نشان ویژه هم‌افزایی پاسارگاد + مراغه */}
                {maraghehSnapshot.hasGardenObservatorySynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/60 via-indigo-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🔭 تأمل در چهارباغ و افلاک (پاسارگاد + مراغه):</span>{' '}
                      آرامش چهارباغ ایرانی در کنار رصدخانه، ۱۲٪ شتاب فناوری اضافه افزوده و انحراف حلقه‌های اسطرلاب را به نصف کاهش داده است.
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی سه‌گانه دانش و آب */}
                {maraghehSnapshot.hasStarlightTriadSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/70 via-indigo-950/60 to-amber-950/60 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🌌 شکوفایی دانش و آب (شوشتر + پاسارگاد + مراغه):</span>{' '}
                      هم‌افزایی کامل آبادانی، باغ و نجوم: ۱۰٪ تولید خرد و دانش اضافه و ۲۵٪ کاهش آستانه خرد مورد نیاز برای عصر ستارگان و سفینه کهکشانی!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">شتاب درخت فناوری</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 mt-1 tabular-nums">
                      +{(maraghehSnapshot.isConstructed ? maraghehSnapshot.techSpeedBonusPercent : 50).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      تولید خرد: +{(maraghehSnapshot.isConstructed ? maraghehSnapshot.wisdomProductionBonusPercent : 15).toLocaleString('fa-IR')}٪
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Star className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">عصر ستارگان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-200 mt-1 truncate">
                      {maraghehSnapshot.isConstructed ? 'مسیر باز شد' : 'پس از احداث'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {maraghehSnapshot.hasStarlightTriadSynergy
                        ? 'کاهش ۲۵٪ آستانه سفینه'
                        : 'آسان‌سازی سفر کیهانی'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <BookOpen className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">تخفیف پژوهش خرد</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-200 mt-1 tabular-nums">
                      -{(maraghehSnapshot.isConstructed ? maraghehSnapshot.techCostDiscountPercent : 20).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      کاهش هزینه فناوری‌ها
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Compass className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                      <span className="truncate">انحراف اسطرلاب</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        maraghehSnapshot.needsCalibration ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {maraghehSnapshot.astrolabeDriftPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {maraghehSnapshot.isConstructed
                        ? maraghehSnapshot.driftRatePerTick > 0
                          ? `نرخ: +${maraghehSnapshot.driftRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                          : 'هم‌ترازی پایدار'
                        : 'بدون انحراف'}
                    </div>
                  </div>
                </div>

                {!maraghehSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {maraghehCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {maraghehCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {maraghehCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructMaragheh}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Orbit className="w-4 h-4" />
                      <span>احداث رصدخانه مراغه</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته رصد افلاک */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          برنامه رصد و پژوهش رصدخانه:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {MARAGHEH_OBSERVATION_PRESETS[maraghehOp.observationMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {MARAGHEH_OBSERVATION_MODE_ORDER.map((mode) => {
                          const preset = MARAGHEH_OBSERVATION_PRESETS[mode];
                          const isActive = maraghehOp.observationMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectMaraghehMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>شتاب: +{Math.round(preset.techSpeedBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>تخفیف: -{Math.round(preset.techCostDiscountRatio * 100)}٪</span>
                                <span>·</span>
                                {preset.moraleBonus > 0 ? (
                                  <span>رضایت: +{preset.moraleBonus}</span>
                                ) : (
                                  <span>انحراف: +{preset.astrolabeDriftRatePerTick}٪</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت انحراف حلقه‌های اسطرلاب و دکمه هم‌ترازی */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {maraghehSnapshot.needsCalibration && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>انحراف هم‌ترازی اسطرلاب</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {maraghehSnapshot.astrolabeDriftPercent.toLocaleString('fa-IR')}٪
                            {maraghehSnapshot.needsCalibration ? ' (نیاز به هم‌ترازی)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد انحراف هم‌ترازی اسطرلاب رصدخانه مراغه"
                          aria-valuenow={maraghehSnapshot.astrolabeDriftPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              maraghehSnapshot.needsCalibration ? 'bg-rose-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${maraghehSnapshot.astrolabeDriftPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(maraghehSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {maraghehSnapshot.astrolabeDriftPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleCalibrateMaraghehAstrolabe}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>هم‌ترازی اسطرلاب</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* بخش اختصاصی و تعاملی دانشگاه جندی‌شاپور (فاز ۱۳ — پایان موج ۲: آب و دانش) */}
              <section
                aria-label="مدیریت دانشگاه جندی‌شاپور"
                className="rounded-2xl border border-teal-500/45 bg-gradient-to-br from-slate-950/95 via-teal-950/35 to-amber-950/25 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <IranShahrPortraitBadge
                      portraitId="gundishapur_sage"
                      altFa="حکیم و درمانگر جندی‌شاپور"
                      size="md"
                      shape="octagon"
                      fallbackEmblem={<GraduationCap className="w-6 h-6 text-teal-200" />}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          دانشگاه جندی‌شاپور
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !gundishapurSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-400'
                              : gundishapurSnapshot.needsRestock
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                          }`}
                        >
                          {!gundishapurSnapshot.isConstructed
                            ? 'آماده احداث در جنوب‌غربی فلات'
                            : gundishapurSnapshot.needsRestock
                              ? '⚠️ نیاز به تجدید ذخایر دارویی'
                              : 'حوزه حکمت و درمان فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        ایوان بزرگ کاشی‌کاری‌شده ساسانی با بیمارستان شبانه‌روزی، حیاط حکیمان و باغچه گیاهان دارویی برای افزایش طول عمر نژاد، کاهش مرگ‌ومیر و پرورش دانشمندان.
                      </p>
                    </div>
                  </div>

                  {gundishapurSnapshot.isConstructed && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                      {gundishapurSnapshot.seasonalIllnessImmune && (
                        <div className="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-2.5 py-1.5 text-xs text-emerald-200 font-bold">
                          <Shield className="w-3.5 h-3.5 text-emerald-300" />
                          <span>مصونیت از بیماری فصلی</span>
                        </div>
                      )}
                      {renderViewOnPlanetButton(GUNDISHAPUR_MONUMENT_ID, 'دانشگاه جندی‌شاپور', true)}
                    </div>
                  )}
                </div>

                {/* نشان هم‌افزایی باغ دارویی پاسارگاد + جندی‌شاپور */}
                {gundishapurSnapshot.hasHerbalGardenSynergy && (
                  <div className="rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-950/70 via-teal-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
                    <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🌿 باغ دارویی پاسارگاد + جندی‌شاپور:</span>{' '}
                      تأمین مستقیم گیاهان شفا‌بخش از چهارباغ، سرعت مصرف ذخایر دارویی را نصف کرده و ۱۰٪ کاهش مرگ‌ومیر اضافه افزوده است.
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی محفل دانش مراغه + جندی‌شاپور */}
                {gundishapurSnapshot.hasGrandAcademySynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/60 via-teal-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">📜 محفل دانش مراغه + جندی‌شاپور:</span>{' '}
                      هم‌کاری ستاره‌شناسان مراغه و پزشکان جندی‌شاپور، ۱۵٪ تولید خرد و پرورش دانشمندان و ۸٪ افزایش طول عمر نژاد افزوده است.
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی چهارگانه عصر طلایی آب و دانش */}
                {gundishapurSnapshot.hasWave2GoldenAgeSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/70 via-teal-950/60 to-amber-950/60 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Award className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">👑 عصر طلایی آب و دانش ایران‌شهر:</span>{' '}
                      کمال چهار بنای بزرگ شوشتر، پاسارگاد، مراغه و جندی‌شاپور؛ +۶ رضایت دائمی شهروندان و ۱۰٪ انتقال مهارت به نسل‌های تازه!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <HeartPulse className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">افزایش طول عمر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      +{(gundishapurSnapshot.isConstructed ? gundishapurSnapshot.lifespanBonusPercent : 25).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      نژاد و قهرمانان
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">کاهش مرگ‌ومیر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-200 mt-1 tabular-nums">
                      -{(gundishapurSnapshot.isConstructed ? gundishapurSnapshot.mortalityReductionPercent : 35).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {gundishapurSnapshot.seasonalIllnessImmune
                        ? 'مصون از بیماری فصلی'
                        : 'سقف کاهش تا ۷۰٪'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <GraduationCap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">پرورش دانشمندان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-200 mt-1 tabular-nums">
                      +{(gundishapurSnapshot.isConstructed ? gundishapurSnapshot.scholarWisdomBonusPercent : 14).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      ارث‌بری نسل‌ها: +{(gundishapurSnapshot.isConstructed ? gundishapurSnapshot.generationalSkillBonusPercent : 0).toLocaleString('fa-IR')}٪
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <BookOpen className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                      <span className="truncate">ذخایر دارویی و کتابخانه</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        gundishapurSnapshot.needsRestock ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {gundishapurSnapshot.herbariumDepletionPercent.toLocaleString('fa-IR')}٪ کاهش
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {gundishapurSnapshot.isConstructed
                        ? `نرخ مصرف: +${gundishapurSnapshot.supplyDepletionRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'ذخایر کامل'}
                    </div>
                  </div>
                </div>

                {!gundishapurSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {gundishapurCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {gundishapurCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {gundishapurCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructGundishapur}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>احداث دانشگاه جندی‌شاپور</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته اداره دانشگاه جندی‌شاپور */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          شیوه اداره بیمارستان و حیاط حکیمان:
                        </span>
                        <span className="text-teal-300 font-medium">
                          {GUNDISHAPUR_ACADEMY_PRESETS[gundishapurOp.academyMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {GUNDISHAPUR_ACADEMY_MODE_ORDER.map((mode) => {
                          const preset = GUNDISHAPUR_ACADEMY_PRESETS[mode];
                          const isActive = gundishapurOp.academyMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectGundishapurMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-teal-500/20 border-teal-400 text-white shadow-md shadow-teal-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-teal-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>عمر: +{Math.round(preset.lifespanBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>مرگ: -{Math.round(preset.mortalityReductionRatio * 100)}٪</span>
                                <span>·</span>
                                <span>خرد: +{Math.round(preset.scholarWisdomBonusRatio * 100)}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت ذخایر دارویی و کتابخانه + دکمه تجدید ذخایر */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {gundishapurSnapshot.needsRestock && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>کاهش ذخایر دارویی و نسخ خطی</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {gundishapurSnapshot.herbariumDepletionPercent.toLocaleString('fa-IR')}٪
                            {gundishapurSnapshot.needsRestock ? ' (نیاز به تجدید ذخایر)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد کاهش ذخایر دارویی و کتابخانه دانشگاه جندی‌شاپور"
                          aria-valuenow={gundishapurSnapshot.herbariumDepletionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              gundishapurSnapshot.needsRestock ? 'bg-rose-500' : 'bg-teal-500'
                            }`}
                            style={{ width: `${gundishapurSnapshot.herbariumDepletionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-teal-200 tabular-nums">
                            {Math.round(gundishapurSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {gundishapurSnapshot.herbariumDepletionPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleRestockGundishapur}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>تجدید ذخایر دارویی</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
              </>
              )}

              {(waveFilter === 'all' || waveFilter === 'glory_defense') && (
              <>
              <section
                aria-label="مدیریت تخت جمشید (پارسه)"
                className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-slate-950/95 via-amber-950/30 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          تخت جمشید (پارسه)
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !persepolisSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : persepolisSnapshot.needsProtocolRenewal
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          }`}
                        >
                          {!persepolisSnapshot.isConstructed
                            ? 'آماده احداث در ارتفاعات فلات'
                            : persepolisSnapshot.needsProtocolRenewal
                              ? '⚠️ نیاز به تجدید تشریفات دربار'
                              : 'تالار آپادانا و بارعام فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        تراس سنگی دوطبقه با پلکان متقارن، دروازه ملل و دوازده ستون بلند آپادانا؛ کانون شکوه هخامنشی برای جهش انرژی مبدأ و رهبری دیپلماسی پنجاه شهر.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(PERSEPOLIS_MONUMENT_ID, 'تخت جمشید', persepolisSnapshot.isConstructed)}
                </div>

                {/* نشان هم‌افزایی میراث هخامنشی (پاسارگاد + تخت جمشید) */}
                {persepolisSnapshot.hasAchaemenidLegacySynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-emerald-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🏛️ میراث هخامنشی: پاسارگاد + تخت جمشید:</span>{' '}
                      پیوند باغ ایرانی و تالار آپادانا؛ +۱۰٪ تولید انرژی مبدأ اضافه و نصف شدن نرخ فرسایش تشریفات دربار!
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی شکوه خرد و اقتدار (تخت جمشید + مراغه + جندی‌شاپور) */}
                {persepolisSnapshot.hasImperialEnlightenmentSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/70 via-amber-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Crown className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">👑 شکوه خرد و اقتدار: تخت جمشید + مراغه + جندی‌شاپور:</span>{' '}
                      اتحاد اقتدار پایتخت با رصدخانه و دانشگاه؛ +۱۰ اعتبار دیپلماتیک در روابط ۵۰ شهر و +۱۲٪ انرژی مبدأ اضافه!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده تخت جمشید */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">جهش انرژی مبدأ</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      +{(persepolisSnapshot.isConstructed ? persepolisSnapshot.originEnergyBonusPercent : 30).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {persepolisSnapshot.isConstructed ? 'اعمال‌شده روی سیاره' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">دیپلماسی ۵۰ شهر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-200 mt-1 tabular-nums">
                      +{(persepolisSnapshot.isConstructed ? persepolisSnapshot.diplomacyStandingBonus : 15).toLocaleString('fa-IR')}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {persepolisSnapshot.moraleBonus > 0
                        ? `+${persepolisSnapshot.moraleBonus.toLocaleString('fa-IR')} رضایت شهروندان`
                        : 'ارتقای روابط ۵۰ شهر'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Coins className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">تخفیف اقدامات دیپلماتیک</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      -{(persepolisSnapshot.isConstructed ? persepolisSnapshot.diplomacyCostDiscountPercent : 20).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      اعزام سفیر و پیمان اتحاد
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">وضعیت تشریفات دربار</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        persepolisSnapshot.needsProtocolRenewal ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {persepolisSnapshot.protocolFatiguePercent.toLocaleString('fa-IR')}٪ فرسایش
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {persepolisSnapshot.isConstructed
                        ? `نرخ: +${persepolisSnapshot.protocolFatigueRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'تشریفات آماده'}
                    </div>
                  </div>
                </div>

                {!persepolisSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {persepolisCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {persepolisCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {persepolisCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructPersepolis}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Landmark className="w-4 h-4" />
                      <span>احداث تخت جمشید (پارسه)</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته تالار آپادانا */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          آیین و راهبرد تالار آپادانا:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {PERSEPOLIS_CEREMONY_PRESETS[persepolisOp.ceremonyMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PERSEPOLIS_CEREMONY_MODE_ORDER.map((mode) => {
                          const preset = PERSEPOLIS_CEREMONY_PRESETS[mode];
                          const isActive = persepolisOp.ceremonyMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectPersepolisMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>انرژی: +{Math.round(preset.originEnergyBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>روابط: +{preset.diplomacyStandingBonus}</span>
                                <span>·</span>
                                <span>تخفیف: -{Math.round(preset.diplomacyCostDiscountRatio * 100)}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت فرسایش تشریفات دربار + دکمه تجدید تشریفات */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {persepolisSnapshot.needsProtocolRenewal && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>فرسایش تشریفات دربار آپادانا</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {persepolisSnapshot.protocolFatiguePercent.toLocaleString('fa-IR')}٪
                            {persepolisSnapshot.needsProtocolRenewal ? ' (نیاز به تجدید تشریفات)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش تشریفات دربار تخت جمشید"
                          aria-valuenow={persepolisSnapshot.protocolFatiguePercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              persepolisSnapshot.needsProtocolRenewal ? 'bg-rose-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${persepolisSnapshot.protocolFatiguePercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(persepolisSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {persepolisSnapshot.protocolFatiguePercent > 0 && (
                          <button
                            type="button"
                            onClick={handleRenewPersepolisProtocols}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>تجدید تشریفات دربار</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی زیگورات چغازنبیل */}
              <section
                aria-label="مدیریت زیگورات چغازنبیل"
                className="rounded-2xl border border-amber-500/45 bg-gradient-to-br from-slate-950/95 via-blue-950/25 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          زیگورات چغازنبیل
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !choghaZanbilSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : choghaZanbilSnapshot.needsBrickRestoration
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                          }`}
                        >
                          {!choghaZanbilSnapshot.isConstructed
                            ? 'آماده احداث در دشت‌های خوزستان'
                            : choghaZanbilSnapshot.needsBrickRestoration
                              ? '⚠️ نیاز به مرمت آجرهای لعاب‌دار'
                              : 'زیگورات دفاعی و آیینی فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        هرم پلکانی ۵طبقه ایلامی با آجر پخته گرم، نوارهای لعاب‌دار فیروزه‌ای و لاجوردی، پلکان طاق‌دار و معبد اینشوشیناک برای استحکام دفاع شهر و مهار سریع بحران‌ها.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(CHOGHA_ZANBIL_MONUMENT_ID, 'زیگورات چغازنبیل', choghaZanbilSnapshot.isConstructed)}
                </div>

                {/* نشان هم‌افزایی تمدن کهن خوزستان (شوشتر + چغازنبیل) */}
                {choghaZanbilSnapshot.hasKhuzestanAncientSynergy && (
                  <div className="rounded-xl border border-teal-400/60 bg-gradient-to-r from-teal-950/70 via-amber-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-teal-200">
                    <Sparkles className="w-4 h-4 text-teal-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🧱 تمدن کهن خوزستان: شوشتر + چغازنبیل:</span>{' '}
                      پیوند سازه‌های آبی شوشتر با دژ خشتی چغازنبیل؛ +۱۰٪ قدرت دفاعی اضافه و نصف شدن فرسایش آجرهای لعاب‌دار!
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی تخت و نیایشگاه (تخت جمشید + چغازنبیل) */}
                {choghaZanbilSnapshot.hasImperialSanctuarySynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-blue-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🛡️ تخت و نیایشگاه: تخت جمشید + چغازنبیل:</span>{' '}
                      اتحاد آپادانا و نیایشگاه کهن؛ -۱۰٪ کاهش خسارت بحران اضافه و +۱۲٪ شتاب مهار بحران زنده!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده زیگورات چغازنبیل */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">قدرت دفاعی شهر</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 mt-1 tabular-nums">
                      +{(choghaZanbilSnapshot.isConstructed ? choghaZanbilSnapshot.cityDefenseBonusPercent : 28).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {choghaZanbilSnapshot.isConstructed ? 'محافظت از ارتش و شهر' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <AlertTriangle className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">کاهش خسارت بحران</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      -{(choghaZanbilSnapshot.isConstructed ? choghaZanbilSnapshot.crisisDamageReductionPercent : 22).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {choghaZanbilSnapshot.crisisMoraleBonus > 0
                        ? `+${choghaZanbilSnapshot.crisisMoraleBonus.toLocaleString('fa-IR')} رضایت در بحران`
                        : 'سپر در برابر بحران و یورش'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Zap className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                      <span className="truncate">شتاب مهار بحران</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-blue-200 mt-1 tabular-nums">
                      +{(choghaZanbilSnapshot.isConstructed ? choghaZanbilSnapshot.crisisMitigationBoostPercent : 10).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {choghaZanbilSnapshot.wisdomBonusPercent > 0
                        ? `خرد و انرژی: +${choghaZanbilSnapshot.wisdomBonusPercent.toLocaleString('fa-IR')}٪`
                        : 'سرعت واکنش بازیکن'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">وضعیت آجرهای لعاب‌دار</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        choghaZanbilSnapshot.needsBrickRestoration ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {choghaZanbilSnapshot.glazedBrickWearPercent.toLocaleString('fa-IR')}٪ فرسایش
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {choghaZanbilSnapshot.isConstructed
                        ? `نرخ: +${choghaZanbilSnapshot.brickWearRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'کتیبه‌ها سالم'}
                    </div>
                  </div>
                </div>

                {!choghaZanbilSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {choghaZanbilCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {choghaZanbilCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {choghaZanbilCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructChoghaZanbil}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-blue-600 hover:from-amber-500 hover:to-blue-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Shield className="w-4 h-4" />
                      <span>احداث زیگورات چغازنبیل</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته زیگورات چغازنبیل */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          آرایش دفاعی و آیینی زیگورات چغازنبیل:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {CHOGHA_ZANBIL_MODE_PRESETS[choghaZanbilOp.zigguratMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {CHOGHA_ZANBIL_MODE_ORDER.map((mode) => {
                          const preset = CHOGHA_ZANBIL_MODE_PRESETS[mode];
                          const isActive = choghaZanbilOp.zigguratMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectChoghaZanbilMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>دفاع: +{Math.round(preset.cityDefenseBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>خسارت: -{Math.round(preset.crisisDamageReductionRatio * 100)}٪</span>
                                <span>·</span>
                                {preset.wisdomBonusRatio > 0 ? (
                                  <span>خرد: +{Math.round(preset.wisdomBonusRatio * 100)}٪</span>
                                ) : (
                                  <span>مهار: +{Math.round(preset.crisisMitigationBoostRatio * 100)}٪</span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت فرسایش آجرهای لعاب‌دار + دکمه مرمت */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {choghaZanbilSnapshot.needsBrickRestoration && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>فرسایش آجرهای لعاب‌دار و کتیبه‌ها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {choghaZanbilSnapshot.glazedBrickWearPercent.toLocaleString('fa-IR')}٪
                            {choghaZanbilSnapshot.needsBrickRestoration ? ' (نیاز به مرمت آجرها)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش آجرهای لعاب‌دار زیگورات چغازنبیل"
                          aria-valuenow={choghaZanbilSnapshot.glazedBrickWearPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              choghaZanbilSnapshot.needsBrickRestoration ? 'bg-rose-500' : 'bg-blue-400'
                            }`}
                            style={{ width: `${choghaZanbilSnapshot.glazedBrickWearPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(choghaZanbilSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {choghaZanbilSnapshot.glazedBrickWearPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleRestoreChoghaZanbilBricks}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>مرمت آجرهای لعاب‌دار</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی ارگ بم */}
              <section
                aria-label="ارگ بم"
                className="rounded-2xl border border-amber-500/45 bg-gradient-to-br from-slate-950/95 via-amber-950/25 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          ارگ بم
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !argBamSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : argBamSnapshot.needsKahgelRepair
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          }`}
                        >
                          {!argBamSnapshot.isConstructed
                            ? 'آماده احداث در کویر کرمان'
                            : argBamSnapshot.needsKahgelRepair
                              ? 'نیاز به مرمت اندود کاهگل'
                              : 'دژ خشتی و کاروانی فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        بزرگ‌ترین سازه خشتی جهان با حصارهای چندلایه و برج‌های دیده‌بانی؛ افزایش استحکام دفاعی شهر، تاب‌آوری پادگان و رونق کاروان‌های کویر.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(ARG_BAM_MONUMENT_ID, 'ارگ بم', argBamSnapshot.isConstructed)}
                </div>

                {/* نشان‌های هم‌افزایی ارگ بم */}
                {argBamSnapshot.hasOasisFortressSynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/70 via-amber-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Droplet className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">هم‌افزایی واحه و دژ (قنات + ارگ بم):</span>{' '}
                      تأمین آب حصارهای کویری؛ +۱۲٪ استحکامات دفاعی اضافه و نصف شدن نرخ فرسایش اندود کاهگل!
                    </div>
                  </div>
                )}

                {argBamSnapshot.hasTwinFortressSynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">هم‌افزایی دژ دوقلو (چغازنبیل + ارگ بم):</span>{' '}
                      شبکه دفاعی ایلامی-کرمانی؛ +۱۴٪ دفاع مضاعف و -۱۲٪ کاهش بیشتر خسارت هجوم‌ها!
                    </div>
                  </div>
                )}

                {argBamSnapshot.hasDesertCitadelTriadSynergy && (
                  <div className="rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-950/70 via-amber-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
                    <Wind className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">سه‌گانه دژ کویری (بادگیر یزد + یخچال خشتی + ارگ بم):</span>{' '}
                      اقلیم خنک و ذخیره خوراک درون دژ؛ +۱۵٪ تاب‌آوری پادگان و +۶ رضایت شهروندان!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده ارگ بم */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">استحکامات دفاعی</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 mt-1 tabular-nums">
                      +{(argBamSnapshot.isConstructed ? argBamSnapshot.fortificationBonusPercent : 32).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {argBamSnapshot.isConstructed ? 'سپاه و باروهای شهر' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">تاب‌آوری پادگان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      +{(argBamSnapshot.isConstructed ? argBamSnapshot.garrisonResiliencePercent : 18).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      پایداری نیرو و قهرمانان
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Coins className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">کاروان و مهار یورش</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      +{(argBamSnapshot.isConstructed ? argBamSnapshot.caravanGoldBonusPercent : 10).toLocaleString('fa-IR')}٪ طلا
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {argBamSnapshot.raidDamageReductionPercent > 0
                        ? `کاهش یورش: -${argBamSnapshot.raidDamageReductionPercent.toLocaleString('fa-IR')}٪`
                        : argBamSnapshot.moraleBonus > 0
                          ? `رضایت: +${argBamSnapshot.moraleBonus.toLocaleString('fa-IR')}`
                          : 'تجارت و دفاع کویر'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">وضعیت اندود کاهگل</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        argBamSnapshot.needsKahgelRepair ? 'text-rose-300' : 'text-slate-200'
                      }`}
                    >
                      {argBamSnapshot.kahgelErosionPercent.toLocaleString('fa-IR')}٪ فرسایش
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {argBamSnapshot.isConstructed
                        ? `نرخ: +${argBamSnapshot.kahgelErosionRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'حصار سالم'}
                    </div>
                  </div>
                </div>

                {!argBamSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {argBamCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {argBamCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {argBamCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructArgBam}
                      className="min-h-[44px] min-w-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Shield className="w-4 h-4" />
                      <span>احداث ارگ بم</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته ارگ بم */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          آرایش دفاعی و بازرگانی ارگ بم:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {ARG_BAM_MODE_PRESETS[argBamOp.citadelMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {ARG_BAM_MODE_ORDER.map((mode) => {
                          const preset = ARG_BAM_MODE_PRESETS[mode];
                          const isActive = argBamOp.citadelMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectArgBamMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>دفاع: +{Math.round(preset.fortificationBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>پادگان: +{Math.round(preset.garrisonResilienceRatio * 100)}٪</span>
                                {preset.caravanGoldBonusRatio > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>کاروان: +{Math.round(preset.caravanGoldBonusRatio * 100)}٪</span>
                                  </>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت فرسایش اندود کاهگل + دکمه مرمت */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {argBamSnapshot.needsKahgelRepair && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>فرسایش اندود کاهگل حصارها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {argBamSnapshot.kahgelErosionPercent.toLocaleString('fa-IR')}٪
                            {argBamSnapshot.needsKahgelRepair ? ' (نیاز به مرمت کاهگل)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش اندود کاهگل ارگ بم"
                          aria-valuenow={argBamSnapshot.kahgelErosionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              argBamSnapshot.needsKahgelRepair ? 'bg-rose-500' : 'bg-amber-400'
                            }`}
                            style={{ width: `${argBamSnapshot.kahgelErosionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(argBamSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {argBamSnapshot.kahgelErosionPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleRepairArgBamKahgel}
                            className="min-h-[44px] min-w-[44px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>مرمت اندود کاهگل</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی دژ الموت */}
              <section
                aria-label="دژ الموت"
                className="rounded-2xl border border-cyan-400/50 bg-gradient-to-br from-slate-950/95 via-cyan-950/30 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 shrink-0">
                      <Mountain className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          دژ الموت
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !alamutSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : alamutSnapshot.needsSupplyConvoy
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          }`}
                        >
                          {!alamutSnapshot.isConstructed
                            ? 'آماده احداث در ارتفاعات البرز'
                            : alamutSnapshot.needsSupplyConvoy
                              ? '⚠️ نیاز به کاروان تدارکات'
                              : 'آشیانه عقاب البرز فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        قلعه صخره‌ای مستحکم در ارتفاعات کوهستانی البرز؛ آشیانه عقاب، تمرین قهرمانان نخبه و شبکه دیده‌بانی کوهستان برای مهار بحران‌ها.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(ALAMUT_MONUMENT_ID, 'قلعه الموت', alamutSnapshot.isConstructed)}
                </div>

                {/* نشان هم‌افزایی سپر کویر و کوهستان (ارگ بم + دژ الموت) */}
                {alamutSnapshot.hasTwinCitadelsSynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">🏔️ سپر کویر و کوهستان: ارگ بم + دژ الموت:</span>{' '}
                      اتحاد ارگ خشتی بم و دژ صخره‌ای الموت؛ +۱۴٪ قدرت دفاعی و شکارچیان اضافه و نصف شدن نرخ افت تدارکات قلعه!
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی حکمت در ارتفاعات (مراغه + دژ الموت) */}
                {alamutSnapshot.hasMountainScholarsSynergy && (
                  <div className="rounded-xl border border-purple-400/60 bg-gradient-to-r from-purple-950/70 via-cyan-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-purple-200">
                    <Star className="w-4 h-4 text-purple-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">📜 حکمت در ارتفاعات: مراغه + دژ الموت:</span>{' '}
                      پژوهش‌های اخترشناسی و دیده‌بانی کوهستان؛ +۱۸٪ تولید خرد و غنایم اکتشاف و شتاب مضاعف در تربیت قهرمانان!
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی پهلوانان شکست‌ناپذیر (جندی‌شاپور + دژ الموت) */}
                {alamutSnapshot.hasHeroRecoverySynergy && (
                  <div className="rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-950/70 via-cyan-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
                    <Award className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">⚔️ پهلوانان شکست‌ناپذیر: جندی‌شاپور + دژ الموت:</span>{' '}
                      تبادل پزشکی و رزمی؛ +۲۰٪ تاب‌آوری و بازیابی قهرمانان و حکیمان در ماموریت‌ها!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده دژ الموت */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Flame className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">انجمن شکارچیان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      +{(alamutSnapshot.isConstructed ? alamutSnapshot.hunterGuildBonusPercent : 24).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {alamutSnapshot.isConstructed ? 'قدرت و بهره انجمن' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">تربیت قهرمانان</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      +{(alamutSnapshot.isConstructed ? alamutSnapshot.heroTrainingBonusPercent : 20).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      سرعت تربیت و تجربه
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">شتاب دیده‌بانی</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-200 mt-1 tabular-nums">
                      +{(alamutSnapshot.isConstructed ? alamutSnapshot.intelMitigationBonusPercent : 18).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      مهار بحران‌های زنده
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-stone-300 shrink-0" />
                      <span className="truncate">تدارکات کوهستانی</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        alamutSnapshot.needsSupplyConvoy ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {alamutSnapshot.supplyDepletionPercent.toLocaleString('fa-IR')}٪ افت
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {alamutSnapshot.isConstructed
                        ? `نرخ: +${alamutSnapshot.supplyDepletionRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'تدارکات پایدار'}
                    </div>
                  </div>
                </div>

                {!alamutSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {alamutCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {alamutCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {alamutCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConstructAlamut}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-cyan-500 to-amber-600 hover:from-cyan-500 hover:to-amber-500 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-cyan-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Mountain className="w-4 h-4" />
                      <span>احداث دژ الموت</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* دوراهی تاکتیکی ۳حالته دژ الموت */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-bold">
                          راهبرد و اداره دژ الموت:
                        </span>
                        <span className="text-cyan-300 font-medium">
                          {ALAMUT_MODE_PRESETS[alamutOp.castleMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {ALAMUT_MODE_ORDER.map((mode) => {
                          const preset = ALAMUT_MODE_PRESETS[mode];
                          const isActive = alamutOp.castleMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => handleSelectAlamutMode(mode)}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-xs text-cyan-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>شکارچیان: +{Math.round(preset.hunterGuildBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>تربیت: +{Math.round(preset.heroTrainingBonusRatio * 100)}٪</span>
                                {preset.intelWisdomBonusRatio > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>خرد: +{Math.round(preset.intelWisdomBonusRatio * 100)}٪</span>
                                  </>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت تدارکات کوهستانی + دکمه ارسال کاروان */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {alamutSnapshot.needsSupplyConvoy && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 animate-bounce" />
                            )}
                            <span>تدارکات و آذوقه کوهستانی قلعه</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {alamutSnapshot.supplyDepletionPercent.toLocaleString('fa-IR')}٪ افت
                            {alamutSnapshot.needsSupplyConvoy ? ' (نیاز به ارسال کاروان)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد افت تدارکات دژ الموت"
                          aria-valuenow={alamutSnapshot.supplyDepletionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              alamutSnapshot.needsSupplyConvoy ? 'bg-amber-500' : 'bg-cyan-400'
                            }`}
                            style={{ width: `${alamutSnapshot.supplyDepletionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-cyan-200 tabular-nums">
                            {Math.round(alamutSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {alamutSnapshot.supplyDepletionPercent > 0 && (
                          <button
                            type="button"
                            onClick={handleResupplyAlamutConvoy}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Shield className="w-3.5 h-3.5" />
                            <span>ارسال کاروان تدارکات</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی بازار سرپوشیده و تیمچه */}
              <section
                aria-label="بازار سرپوشیده و تیمچه"
                className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-slate-950/95 via-amber-950/25 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                      <Coins className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          بازار سرپوشیده و تیمچه
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !bazaarSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : bazaarSnapshot.needsGuildAudit
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          }`}
                        >
                          {!bazaarSnapshot.isConstructed
                            ? 'آماده احداث در قلب ایران‌شهر'
                            : bazaarSnapshot.needsGuildAudit
                              ? 'نیاز به ساماندهی اصناف'
                              : 'کاروان‌های تجاری فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        ردیف گنبدهای آجری پیوسته با نورگیرهای گرم، تیمچه مرکزی و حوض فیروزه‌ای برای رونق تجارت، کاهش هزینه ساخت‌وساز و تاب‌آوری اقتصادی.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(BAZAAR_TIMCHEH_MONUMENT_ID, 'بازار و تیمچه', bazaarSnapshot.isConstructed)}
                </div>

                {/* نشان هم‌افزایی امنیت مسیر کاروان‌ها (ارگ بم) */}
                {bazaarSnapshot.hasCaravanSecuritySynergy && (
                  <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                    <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">امنیت راه کاروان‌ها (ارگ بم):</span>{' '}
                      حفاظت مسیرهای تجاری؛ +۱۵٪ سود بیشتر کاروان‌ها و نصف شدن نرخ ازدحام راسته‌ها!
                    </div>
                  </div>
                )}

                {/* نشان هم‌افزایی شکوه و تهویه تیمچه (تخت جمشید / بادگیرهای یزد) */}
                {bazaarSnapshot.hasVentilationGlorySynergy && (
                  <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/65 via-slate-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                    <Wind className="w-4 h-4 text-cyan-300 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-bold text-white">
                        {bazaarSnapshot.hasPersepolisGlorySynergy && bazaarSnapshot.hasYazdVentilationSynergy
                          ? 'شکوه و تهویه کامل (تخت جمشید و بادگیرهای یزد):'
                          : bazaarSnapshot.hasPersepolisGlorySynergy
                            ? 'شکوه بازرگانی (تخت جمشید):'
                            : 'تهویه خنک تیمچه (بادگیرهای یزد):'}
                      </span>{' '}
                      افزایش تخفیف ساخت‌وساز اصناف و بهبود بازدهی مبادلات در سراسر بازار!
                    </div>
                  </div>
                )}

                {/* ۴ شاخص زنده بازار سرپوشیده و تیمچه */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="truncate">رونق تجاری</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 mt-1 tabular-nums">
                      +{(bazaarSnapshot.isConstructed ? bazaarSnapshot.tradeGoldBonusPercent : 26).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {bazaarSnapshot.isConstructed ? 'درآمد طلا و مبادلات' : 'پس از احداث'}
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Wrench className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">تخفیف اصناف</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 mt-1 tabular-nums">
                      {(bazaarSnapshot.isConstructed ? bazaarSnapshot.constructionDiscountPercent : 12).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      کاهش هزینه ساخت‌وساز
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Shield className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">تاب‌آوری اقتصادی</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 mt-1 tabular-nums">
                      {(bazaarSnapshot.isConstructed ? bazaarSnapshot.crisisResiliencePercent : 8).toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      کاهش خسارت بحران‌ها
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-3 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 text-stone-300 shrink-0" />
                      <span className="truncate">ازدحام راسته‌ها</span>
                    </div>
                    <div
                      className={`text-sm sm:text-base font-bold mt-1 tabular-nums ${
                        bazaarSnapshot.needsGuildAudit ? 'text-amber-300' : 'text-slate-200'
                      }`}
                    >
                      {bazaarSnapshot.congestionPercent.toLocaleString('fa-IR')}٪
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {bazaarSnapshot.isConstructed
                        ? `نرخ: +${bazaarSnapshot.congestionRatePerTick.toLocaleString('fa-IR')}٪/تیک`
                        : 'راسته‌ها خلوت'}
                    </div>
                  </div>
                </div>

                {!bazaarSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-200 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {bazaarCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {bazaarCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {bazaarCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructBazaarTimcheh();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-cyan-500 hover:from-amber-400 hover:to-cyan-400 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Coins className="w-4 h-4" />
                      <span>احداث بازار سرپوشیده و تیمچه</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخاب ۳ حالت مدیریتی اصناف و کاروان‌ها */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          شیوه اداره بازار و تیمچه:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {BAZAAR_TIMCHEH_MODE_PRESETS[bazaarOp.bazaarMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {BAZAAR_TIMCHEH_MODE_ORDER.map((mode) => {
                          const preset = BAZAAR_TIMCHEH_MODE_PRESETS[mode];
                          const isActive = bazaarOp.bazaarMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectBazaarMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>درآمد: +{Math.round(preset.tradeGoldBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>تخفیف: {Math.round(preset.constructionDiscountRatio * 100)}٪</span>
                                <span>·</span>
                                <span>ازدحام: +{preset.congestionRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت ازدحام و دکمه ساماندهی اصناف */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {bazaarSnapshot.needsGuildAudit && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>نظم و تردد راسته‌های بازار</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {bazaarSnapshot.congestionPercent.toLocaleString('fa-IR')}٪ ازدحام
                            {bazaarSnapshot.needsGuildAudit ? ' (نیاز به ساماندهی)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد ازدحام راسته‌های بازار"
                          aria-valuenow={bazaarSnapshot.congestionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              bazaarSnapshot.needsGuildAudit ? 'bg-amber-500' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${bazaarSnapshot.congestionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(bazaarSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {bazaarSnapshot.congestionPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleReorganizeBazaarGuilds();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>ساماندهی اصناف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی کاروانسرای شاه‌عباسی */}
              <section
                aria-label="کاروانسرای شاه‌عباسی"
                className="rounded-2xl border border-cyan-400/50 bg-gradient-to-br from-slate-950/95 via-cyan-950/20 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 shrink-0">
                      <Compass className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          کاروانسرای شاه‌عباسی
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !caravanseraiSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : caravanseraiSnapshot.needsProvisionsRestock
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          }`}
                        >
                          {!caravanseraiSnapshot.isConstructed
                            ? 'آماده احداث در مسیر کاروانی'
                            : caravanseraiSnapshot.needsProvisionsRestock
                              ? 'نیاز به تأمین تدارکات'
                              : 'مهمان‌سرا و کاروان‌ها فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        پلان چهارایوانی صفوی با سردر مرتفع، حوض هشت‌ضلعی فیروزه‌ای، حجره‌های طاق‌دار و مشعل‌های شبانه برای اسکان کاروان‌ها، تخفیف مبادلات و جذب مسافران نادر.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(CARAVANSERAI_MONUMENT_ID, 'کاروانسرای شاه‌عباسی', caravanseraiSnapshot.isConstructed)}
                </div>

                {/* نشان‌های هم‌افزایی فعال */}
                {(caravanseraiSnapshot.hasSilkRoadNetworkSynergy ||
                  caravanseraiSnapshot.hasSafeDesertRouteSynergy ||
                  caravanseraiSnapshot.hasRumorIntelSynergy) && (
                  <div className="space-y-2">
                    {caravanseraiSnapshot.hasSilkRoadNetworkSynergy && (
                      <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/65 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                        <Coins className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          🐪 <strong>شاهراه ابریشم (بازار سرپوشیده + کاروانسرا):</strong> +۱۰٪ تخفیف تجاری اضافه (تا سقف ۴۵٪)، +۱۴٪ درآمد کاروان‌ها و نصف شدن نرخ افت تدارکات!
                        </span>
                      </div>
                    )}
                    {caravanseraiSnapshot.hasSafeDesertRouteSynergy && (
                      <div className="rounded-xl border border-emerald-400/55 bg-gradient-to-r from-emerald-950/60 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
                        <Shield className="w-4 h-4 text-emerald-300 shrink-0" />
                        <span>
                          🛡️ <strong>کاروان امن کویر (ارگ بم + کاروانسرا):</strong> +۱۵٪ پایداری درآمد کاروان‌ها و کاهش ۱۵٪ اثر منفی بحران بر تجارت!
                        </span>
                      </div>
                    )}
                    {caravanseraiSnapshot.hasRumorIntelSynergy && (
                      <div className="rounded-xl border border-cyan-400/55 bg-gradient-to-r from-cyan-950/65 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                        <Scroll className="w-4 h-4 text-cyan-300 shrink-0" />
                        <span>
                          🗺️ <strong>شبکه خبررسانی (دژ الموت + کاروانسرا):</strong> +۱۸٪ شانس مسافران نادر و پاداش شایعات و اکتشاف!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* ۴ شاخص زنده کاروانسرای شاه‌عباسی */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">تخفیف مبادلات تجاری</div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 tabular-nums mt-0.5">
                      {caravanseraiSnapshot.isConstructed
                        ? `${caravanseraiSnapshot.tradeDiscountPercent.toLocaleString('fa-IR')}٪`
                        : '۱۸٪ تا ۲۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">مسافران نادر و شایعات</div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 tabular-nums mt-0.5">
                      {caravanseraiSnapshot.isConstructed
                        ? `+${caravanseraiSnapshot.rareTravelerBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۲٪ تا +۳۴٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">درآمد کاروان‌های گذری</div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                      {caravanseraiSnapshot.isConstructed
                        ? `+${caravanseraiSnapshot.transitGoldBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۲٪ تا +۲۶٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت تدارکات</div>
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                        !caravanseraiSnapshot.isConstructed
                          ? 'text-slate-300'
                          : caravanseraiSnapshot.needsProvisionsRestock
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {caravanseraiSnapshot.isConstructed
                        ? `${Math.max(0, Math.round(100 - caravanseraiSnapshot.provisionsDepletionPercent)).toLocaleString('fa-IR')}٪ آماده`
                        : 'آماده راه‌اندازی'}
                    </div>
                  </div>
                </div>

                {!caravanseraiSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-300 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {caravanseraiCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {caravanseraiCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {caravanseraiCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructCaravanserai();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-teal-400 to-amber-400 hover:from-cyan-400 hover:to-amber-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-cyan-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Compass className="w-4 h-4" />
                      <span>احداث کاروانسرای شاه‌عباسی</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخاب ۳ حالت مدیریتی */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          شیوه اداره کاروانسرا:
                        </span>
                        <span className="text-cyan-300 font-medium">
                          {CARAVANSERAI_MODE_PRESETS[caravanseraiOp.caravanseraiMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {CARAVANSERAI_MODE_ORDER.map((mode) => {
                          const preset = CARAVANSERAI_MODE_PRESETS[mode];
                          const isActive = caravanseraiOp.caravanseraiMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectCaravanseraiMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-cyan-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>تخفیف: {Math.round(preset.tradeDiscountRatio * 100)}٪</span>
                                <span>·</span>
                                <span>نادر: +{Math.round(preset.rareTravelerBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>افت تدارکات: +{preset.provisionsDepletionRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت افت تدارکات و دکمه تأمین تدارکات */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {caravanseraiSnapshot.needsProvisionsRestock && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>تدارکات مهمان‌سرای کاروانسرا</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {caravanseraiSnapshot.provisionsDepletionPercent.toLocaleString('fa-IR')}٪ افت
                            {caravanseraiSnapshot.needsProvisionsRestock ? ' (نیاز به تأمین)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد افت تدارکات کاروانسرای شاه‌عباسی"
                          aria-valuenow={caravanseraiSnapshot.provisionsDepletionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              caravanseraiSnapshot.needsProvisionsRestock
                                ? 'bg-amber-500'
                                : 'bg-cyan-400'
                            }`}
                            style={{ width: `${caravanseraiSnapshot.provisionsDepletionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-cyan-200 tabular-nums">
                            {Math.round(caravanseraiSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {caravanseraiSnapshot.provisionsDepletionPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRestockCaravanserai();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>تأمین تدارکات</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی پل خواجو / سی‌وسه‌پل */}
              <section
                aria-label="پل خواجو / سی‌وسه‌پل"
                className="rounded-2xl border border-cyan-400/55 bg-gradient-to-br from-slate-950/95 via-teal-950/25 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-teal-500/20 border border-teal-400/50 text-teal-300 shrink-0">
                      <Waves className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          پل خواجو / سی‌وسه‌پل
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !khajuBridgeSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : khajuBridgeSnapshot.needsSluiceDredging
                                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                : 'bg-teal-500/20 border-teal-400/50 text-teal-200'
                          }`}
                        >
                          {!khajuBridgeSnapshot.isConstructed
                            ? 'آماده احداث بر روی زاینده‌رود'
                            : khajuBridgeSnapshot.needsSluiceDredging
                              ? 'نیازمند لایروبی دریچه‌ها'
                              : 'پل و دریچه‌های تنظیم آب فعال'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        پل چندطاقی دوطبقه صفوی با آب‌شکن‌های مثلثی، دریچه‌های تنظیم آب، شاه‌نشین فیروزه‌ای و بازتاب فانوس‌های شبانه برای مهار سیلاب، اتصال محله‌ها و نشاط شهروندان.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(KHAJU_BRIDGE_MONUMENT_ID, 'پل خواجو', khajuBridgeSnapshot.isConstructed)}
                </div>

                {/* نشان‌های هم‌افزایی فعال */}
                {(khajuBridgeSnapshot.hasRiverMasterySynergy ||
                  khajuBridgeSnapshot.hasRiversideGardenSynergy ||
                  khajuBridgeSnapshot.hasSafavidCapitalSynergy) && (
                  <div className="space-y-2">
                    {khajuBridgeSnapshot.hasRiverMasterySynergy && (
                      <div className="rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-950/65 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-cyan-200">
                        <Waves className="w-4 h-4 text-cyan-300 shrink-0" />
                        <span>
                          🌊 <strong>مهندسی آب: شوشتر + پل خواجو</strong> — +۱۲٪ مهار سیلاب اضافه (تا سقف ۶۰٪) و نصف شدن نرخ رسوب‌گیری دریچه‌ها!
                        </span>
                      </div>
                    )}
                    {khajuBridgeSnapshot.hasRiversideGardenSynergy && (
                      <div className="rounded-xl border border-emerald-400/55 bg-gradient-to-r from-emerald-950/60 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-emerald-200">
                        <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                        <span>
                          🌿 <strong>چهارباغ و زاینده‌رود: پاسارگاد + پل خواجو</strong> — +۶ امتیاز نشاط اضافه و +۱۰٪ پایداری رفاه شهروندان در بحران!
                        </span>
                      </div>
                    )}
                    {khajuBridgeSnapshot.hasSafavidCapitalSynergy && (
                      <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/65 via-stone-950/50 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                        <Landmark className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          🏛️ <strong>نگین صفوی: بازار + کاروانسرا + پل خواجو</strong> — +۱۴٪ رونق محلی و درآمد طلا و +۱۰٪ شتاب بهره‌وری محله‌ها!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* ۴ شاخص زنده پل خواجو / سی‌وسه‌پل */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">مهار سیلاب و بحران</div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 tabular-nums mt-0.5">
                      {khajuBridgeSnapshot.isConstructed
                        ? `${khajuBridgeSnapshot.floodMitigationPercent.toLocaleString('fa-IR')}٪`
                        : '۱۲٪ تا ۴۰٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">اتصال محله‌ها</div>
                    <div className="text-sm sm:text-base font-bold text-teal-300 tabular-nums mt-0.5">
                      {khajuBridgeSnapshot.isConstructed
                        ? `+${khajuBridgeSnapshot.districtMobilityBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۰٪ تا +۱۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">نشاط شهروندان</div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 tabular-nums mt-0.5">
                      {khajuBridgeSnapshot.isConstructed
                        ? `+${khajuBridgeSnapshot.happinessBonusPoints.toLocaleString('fa-IR')}`
                        : '+۴ تا +۱۴'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت رسوب دریچه‌ها</div>
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                        !khajuBridgeSnapshot.isConstructed
                          ? 'text-slate-300'
                          : khajuBridgeSnapshot.needsSluiceDredging
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {khajuBridgeSnapshot.isConstructed
                        ? `${khajuBridgeSnapshot.sluiceSiltPercent.toLocaleString('fa-IR')}٪ رسوب`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!khajuBridgeSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-300 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {khajuBridgeCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {khajuBridgeCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {khajuBridgeCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructKhajuBridge();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 via-cyan-400 to-amber-400 hover:from-teal-400 hover:to-amber-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-teal-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Waves className="w-4 h-4" />
                      <span>احداث پل خواجو / سی‌وسه‌پل</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخاب ۳ حالت مدیریتی */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          حالت بهره‌برداری پل و دریچه‌ها:
                        </span>
                        <span className="text-teal-300 font-medium">
                          {KHAJU_BRIDGE_MODE_PRESETS[khajuBridgeOp.bridgeMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {KHAJU_BRIDGE_MODE_ORDER.map((mode) => {
                          const preset = KHAJU_BRIDGE_MODE_PRESETS[mode];
                          const isActive = khajuBridgeOp.bridgeMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectKhajuBridgeMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-teal-500/20 border-teal-400 text-white shadow-md shadow-teal-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-teal-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>سیلاب: {Math.round(preset.floodMitigationRatio * 100)}٪</span>
                                <span>·</span>
                                <span>اتصال: +{Math.round(preset.districtMobilityBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>نشاط: +{preset.happinessBonusPoints}</span>
                                <span>·</span>
                                <span>رسوب: +{preset.siltAccumulationRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت رسوب دریچه‌ها و دکمه لایروبی */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {khajuBridgeSnapshot.needsSluiceDredging && (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span>رسوب دریچه‌های تنظیم آب</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {khajuBridgeSnapshot.sluiceSiltPercent.toLocaleString('fa-IR')}٪ رسوب
                            {khajuBridgeSnapshot.needsSluiceDredging ? ' (نیازمند لایروبی)' : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد رسوب دریچه‌های پل خواجو"
                          aria-valuenow={khajuBridgeSnapshot.sluiceSiltPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              khajuBridgeSnapshot.needsSluiceDredging
                                ? 'bg-amber-500'
                                : 'bg-teal-400'
                            }`}
                            style={{ width: `${khajuBridgeSnapshot.sluiceSiltPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-teal-200 tabular-nums">
                            {Math.round(khajuBridgeSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {khajuBridgeSnapshot.sluiceSiltPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDredgeKhajuSluices();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>لایروبی دریچه‌ها</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
              </>
              )}

              {(waveFilter === 'all' || waveFilter === 'ritual_culture') && (
              <>
              {/* کارت اختصاصی و تعاملی آتشکده آذرگشسب (آیین و فرهنگ کهن) */}
              <section
                aria-label="مدیریت آتشکده آذرگشسب"
                className="rounded-2xl border border-orange-400/50 bg-gradient-to-br from-slate-950/95 via-orange-950/25 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-orange-500/20 border border-orange-400/50 text-orange-300 shrink-0">
                      <Flame className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">
                          آتشکده آذرگشسب
                        </h3>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                            !adurGushnaspSnapshot.isConstructed
                              ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                              : adurGushnaspSnapshot.needsFlameTending
                                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                                : 'bg-orange-500/20 border-orange-400/50 text-orange-200'
                          }`}
                        >
                          {!adurGushnaspSnapshot.isConstructed
                            ? 'آماده احداث در ارتفاعات شمال‌غربی'
                            : adurGushnaspSnapshot.needsFlameTending
                              ? '⚠️ نیاز به افروختن و نگهداری شعله'
                              : 'چهارطاقی و شعله جاودان فروزان'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                        چهارطاقی سنگی باشکوه در کنار دریاچه مقدس فیروزه‌ای با آتشدان برنزی و شعله جاودان؛ تقویت هم‌افزایی قوانین آتش، قدرت هجومی ارتش و تولید انرژی مبدأ.
                      </p>
                    </div>
                  </div>
                  {renderViewOnPlanetButton(ADUR_GUSHNASP_MONUMENT_ID, 'آتشکده آذرگشسب', adurGushnaspSnapshot.isConstructed)}
                </div>

                {/* نشان‌های هم‌افزایی فعال آتشکده آذرگشسب */}
                {(adurGushnaspSnapshot.hasAncientSplendorSynergy ||
                  adurGushnaspSnapshot.hasBladeAndEmberSynergy ||
                  adurGushnaspSnapshot.hasStarAndFireSynergy) && (
                  <div className="space-y-2">
                    {adurGushnaspSnapshot.hasAncientSplendorSynergy && (
                      <div className="rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-950/70 via-orange-950/45 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-amber-200">
                        <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          🔥 <strong>شکوه ایران باستان: تخت جمشید + آذرگشسب</strong> — +۱۲٪ انرژی مبدأ اضافه، +۱۰٪ قدرت هجومی و نصف شدن افت اخگر آتشدان!
                        </span>
                      </div>
                    )}
                    {adurGushnaspSnapshot.hasBladeAndEmberSynergy && (
                      <div className="rounded-xl border border-rose-400/60 bg-gradient-to-r from-rose-950/65 via-orange-950/45 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-rose-200">
                        <Shield className="w-4 h-4 text-rose-300 shrink-0" />
                        <span>
                          ⚔️ <strong>تیغ و اخگر: دژ الموت + آذرگشسب</strong> — +۱۵٪ قدرت هجومی ارتش و شکارچیان اضافه در نبردهای سیاره!
                        </span>
                      </div>
                    )}
                    {adurGushnaspSnapshot.hasStarAndFireSynergy && (
                      <div className="rounded-xl border border-indigo-400/60 bg-gradient-to-r from-indigo-950/65 via-amber-950/40 to-slate-900/70 p-3 flex items-center gap-2.5 text-xs text-indigo-200">
                        <Star className="w-4 h-4 text-indigo-300 shrink-0" />
                        <span>
                          ✨ <strong>اختر و آذر: مراغه + آذرگشسب</strong> — +۱۸٪ هم‌افزایی قوانین آتش (تا سقف ۷۵٪) و +۱۲٪ تولید خرد!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* ۴ شاخص زنده آتشکده آذرگشسب */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">هم‌افزایی قوانین آتش</div>
                    <div className="text-sm sm:text-base font-bold text-orange-300 tabular-nums mt-0.5">
                      {adurGushnaspSnapshot.isConstructed
                        ? `+${adurGushnaspSnapshot.fireLawSynergyPercent.toLocaleString('fa-IR')}٪`
                        : '+۲۲٪ تا +۳۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">قدرت هجومی ارتش</div>
                    <div className="text-sm sm:text-base font-bold text-rose-300 tabular-nums mt-0.5">
                      {adurGushnaspSnapshot.isConstructed
                        ? `+${adurGushnaspSnapshot.armyOffenseBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۴٪ تا +۴۰٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">تولید انرژی مبدأ</div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 tabular-nums mt-0.5">
                      {adurGushnaspSnapshot.isConstructed
                        ? `+${adurGushnaspSnapshot.originEnergyBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۸٪ تا +۲۴٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت اخگر آتشدان</div>
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                        !adurGushnaspSnapshot.isConstructed
                          ? 'text-slate-300'
                          : adurGushnaspSnapshot.needsFlameTending
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {adurGushnaspSnapshot.isConstructed
                        ? `${adurGushnaspSnapshot.emberDepletionPercent.toLocaleString('fa-IR')}٪ افت`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!adurGushnaspSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-300 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {adurGushnaspCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {adurGushnaspCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {adurGushnaspCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructAdurGushnasp();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 via-amber-400 to-rose-400 hover:from-orange-400 hover:to-rose-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-orange-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Flame className="w-4 h-4" />
                      <span>احداث آتشکده آذرگشسب</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    {/* انتخاب ۳ حالت مدیریتی */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          آیین شعله و تدبیر آذرگشسب:
                        </span>
                        <span className="text-orange-300 font-medium">
                          {ADUR_GUSHNASP_MODE_PRESETS[adurGushnaspOp.templeMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {ADUR_GUSHNASP_MODE_ORDER.map((mode) => {
                          const preset = ADUR_GUSHNASP_MODE_PRESETS[mode];
                          const isActive = adurGushnaspOp.templeMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectAdurGushnaspMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-orange-500/20 border-orange-400 text-white shadow-md shadow-orange-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-orange-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>آتش: +{Math.round(preset.fireLawSynergyRatio * 100)}٪</span>
                                <span>·</span>
                                <span>یورش: +{Math.round(preset.armyOffenseBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>انرژی: +{Math.round(preset.originEnergyBonusRatio * 100)}٪</span>
                                {preset.sanctuaryWisdomBonusRatio > 0 && (
                                  <>
                                    <span>·</span>
                                    <span>خرد: +{Math.round(preset.sanctuaryWisdomBonusRatio * 100)}٪</span>
                                  </>
                                )}
                                <span>·</span>
                                <span>افت اخگر: +{preset.emberDepletionRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* وضعیت اخگر آتشدان و دکمه افروختن و نگهداری شعله */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {adurGushnaspSnapshot.needsFlameTending && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>افت اخگر آتشدان جاودان</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {adurGushnaspSnapshot.emberDepletionPercent.toLocaleString('fa-IR')}٪ افت
                            {adurGushnaspSnapshot.needsFlameTending
                              ? ' (نیازمند نگهداری شعله)'
                              : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد افت اخگر آتشکده آذرگشسب"
                          aria-valuenow={adurGushnaspSnapshot.emberDepletionPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              adurGushnaspSnapshot.needsFlameTending
                                ? 'bg-rose-500'
                                : 'bg-orange-400'
                            }`}
                            style={{ width: `${adurGushnaspSnapshot.emberDepletionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-orange-200 tabular-nums">
                            {Math.round(adurGushnaspSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {adurGushnaspSnapshot.emberDepletionPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTendAdurGushnaspFlame();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Flame className="w-3.5 h-3.5" />
                            <span>افروختن و نگهداری شعله</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی طاق کسری (ایوان مدائن) */}
              <section
                aria-label="مدیریت طاق کسری"
                className="rounded-2xl border border-amber-400/50 bg-gradient-to-br from-slate-950/95 via-amber-950/20 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">طاق کسری (ایوان مدائن)</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                          !ctesiphonSnapshot.isConstructed
                            ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                            : ctesiphonSnapshot.needsVaultReinforcement
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                        }`}
                      >
                        {!ctesiphonSnapshot.isConstructed
                          ? 'آماده احداث در پایتخت کهن'
                          : ctesiphonSnapshot.needsVaultReinforcement
                            ? '⚠️ نیاز به استحکام‌بخشی قوس آجری'
                            : 'تالار شورا و زنجیر عدل فعال'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      بزرگ‌ترین طاق خشتی بدون قالب جهان با زنجیر عدل طلایی؛ ارتقای تالار شورا و دو برابر شدن اثر احکام عدالت و سیاست.
                    </p>
                    {ctesiphonSnapshot.isConstructed && onFocusMonument3D && (
                      <div className="mt-2.5">
                        {renderViewOnPlanetButton(CTESIPHON_ARCH_MONUMENT_ID, 'طاق کسری', true)}
                      </div>
                    )}
                  </div>
                </div>

                {(ctesiphonSnapshot.hasSassanianEmpireSynergy ||
                  ctesiphonSnapshot.hasRoyalDiplomacySynergy ||
                  ctesiphonSnapshot.hasJustScholarsSynergy) && (
                  <div className="space-y-1.5 text-xs">
                    {ctesiphonSnapshot.hasSassanianEmpireSynergy && (
                      <div className="rounded-xl border border-orange-400/50 bg-orange-950/40 p-2.5 text-orange-200">
                        🔥 شکوه ساسانی: آذرگشسب + طاق کسری (نصف شدن فرسایش قوس)
                      </div>
                    )}
                    {ctesiphonSnapshot.hasRoyalDiplomacySynergy && (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 p-2.5 text-amber-200">
                        👑 دیپلماسی شاهنشاهی: تخت جمشید + طاق کسری
                      </div>
                    )}
                    {ctesiphonSnapshot.hasJustScholarsSynergy && (
                      <div className="rounded-xl border border-cyan-400/50 bg-cyan-950/40 p-2.5 text-cyan-200">
                        📚 حکیمان دادگر: جندی‌شاپور + طاق کسری
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">اثر احکام عدالت</div>
                    <div className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                      {ctesiphonSnapshot.isConstructed
                        ? `+${ctesiphonSnapshot.edictImpactBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۴۰٪ تا +۱۰۰٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">ثبات حکمرانی</div>
                    <div className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                      {ctesiphonSnapshot.isConstructed
                        ? `+${ctesiphonSnapshot.governanceStabilityPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۴٪ تا +۲۲٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">خرد دیوان</div>
                    <div className="text-sm font-bold text-cyan-300 tabular-nums mt-0.5">
                      {ctesiphonSnapshot.isConstructed
                        ? `+${ctesiphonSnapshot.councilWisdomBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۰٪ تا +۱۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت طاق آجری</div>
                    <div className="text-sm font-bold text-slate-200 tabular-nums mt-0.5">
                      {ctesiphonSnapshot.isConstructed
                        ? `${ctesiphonSnapshot.vaultWearPercent.toLocaleString('fa-IR')}٪ فرسایش`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!ctesiphonSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="text-xs text-slate-300 tabular-nums">
                      هزینه احداث: {ctesiphonCost.gold.toLocaleString('fa-IR')} طلا ·{' '}
                      {ctesiphonCost.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                      {ctesiphonCost.stone.toLocaleString('fa-IR')} سنگ
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructCtesiphon();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer shrink-0"
                    >
                      احداث طاق کسری
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {CTESIPHON_MODE_ORDER.map((mode) => {
                        const preset = CTESIPHON_ARCH_MODE_PRESETS[mode];
                        const isActive = ctesiphonOp.archMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectCtesiphonMode(mode);
                            }}
                            className={`p-2.5 rounded-xl border text-right min-h-[44px] cursor-pointer ${
                              isActive
                                ? 'bg-amber-500/20 border-amber-400 text-white'
                                : 'bg-slate-900/60 border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="font-bold text-xs text-amber-200">{preset.titleFa}</div>
                            <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                              فرسایش: +{preset.vaultWearRatePerTick}٪
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {ctesiphonSnapshot.vaultWearPercent > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleReinforceCtesiphon();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        مرمت و استحکام‌بخشی قوس آجری
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی کتیبه بیستون */}
              <section
                aria-label="مدیریت کتیبه بیستون"
                className="rounded-2xl border border-indigo-400/50 bg-gradient-to-br from-slate-950/95 via-indigo-950/20 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-indigo-300 shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">کتیبه بیستون</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                          !bistoonSnapshot.isConstructed
                            ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                            : bistoonSnapshot.needsReliefConservation
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                        }`}
                      >
                        {!bistoonSnapshot.isConstructed
                          ? 'آماده حکاکی در دامنه کوهستان'
                          : bistoonSnapshot.needsReliefConservation
                            ? '⚠️ نیاز به حفاظت نقش‌برجسته'
                            : 'سنگ‌نبشته سه‌زبانه جاودان'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      صخره حکاکی‌شده نورانی در ارتفاعات کوهستان؛ ثبت افتخارات تمدن و ایجاد بونوس دائمی دیپلماسی و خرد برای نسل‌های بعدی.
                    </p>
                    {bistoonSnapshot.isConstructed && onFocusMonument3D && (
                      <div className="mt-2.5">
                        {renderViewOnPlanetButton(BISTOON_MONUMENT_ID, 'کتیبه بیستون', true)}
                      </div>
                    )}
                  </div>
                </div>

                {(bistoonSnapshot.hasAchaemenidHeritageSynergy ||
                  bistoonSnapshot.hasStoneAndLawSynergy ||
                  bistoonSnapshot.hasCuneiformKnowledgeSynergy) && (
                  <div className="space-y-1.5 text-xs">
                    {bistoonSnapshot.hasAchaemenidHeritageSynergy && (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 p-2.5 text-amber-200">
                        🏛️ میراث هخامنشی: تخت جمشید + بیستون (نصف شدن فرسایش صخره)
                      </div>
                    )}
                    {bistoonSnapshot.hasStoneAndLawSynergy && (
                      <div className="rounded-xl border border-indigo-400/50 bg-indigo-950/40 p-2.5 text-indigo-200">
                        ⚖️ سنگ و قانون: طاق کسری + بیستون
                      </div>
                    )}
                    {bistoonSnapshot.hasCuneiformKnowledgeSynergy && (
                      <div className="rounded-xl border border-cyan-400/50 bg-cyan-950/40 p-2.5 text-cyan-200">
                        📜 خط میخی و دانش: چغازنبیل + بیستون
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">جایگاه دیپلماتیک</div>
                    <div className="text-sm font-bold text-indigo-300 tabular-nums mt-0.5">
                      {bistoonSnapshot.isConstructed
                        ? `+${bistoonSnapshot.diplomaticStandingBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۶٪ تا +۴۲٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">تولید خرد</div>
                    <div className="text-sm font-bold text-cyan-300 tabular-nums mt-0.5">
                      {bistoonSnapshot.isConstructed
                        ? `+${bistoonSnapshot.wisdomBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۰٪ تا +۳۴٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">کشف قانون و دانش</div>
                    <div className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                      {bistoonSnapshot.isConstructed
                        ? `+${bistoonSnapshot.lawDiscoverySpeedBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۰٪ تا +۲۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">فرسایش صخره</div>
                    <div className="text-sm font-bold text-slate-200 tabular-nums mt-0.5">
                      {bistoonSnapshot.isConstructed
                        ? `${bistoonSnapshot.cliffWeatheringPercent.toLocaleString('fa-IR')}٪`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!bistoonSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="text-xs text-slate-300 tabular-nums">
                      هزینه احداث: {bistoonCost.gold.toLocaleString('fa-IR')} طلا ·{' '}
                      {bistoonCost.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                      {bistoonCost.stone.toLocaleString('fa-IR')} سنگ
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructBistoon();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm cursor-pointer shrink-0"
                    >
                      احداث کتیبه بیستون
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {BISTOON_MODE_ORDER.map((mode) => {
                        const preset = BISTOON_MODE_PRESETS[mode];
                        const isActive = bistoonOp.inscriptionMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectBistoonMode(mode);
                            }}
                            className={`p-2.5 rounded-xl border text-right min-h-[44px] cursor-pointer ${
                              isActive
                                ? 'bg-indigo-500/20 border-indigo-400 text-white'
                                : 'bg-slate-900/60 border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="font-bold text-xs text-indigo-200">{preset.titleFa}</div>
                            <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                              فرسایش: +{preset.cliffWeatheringRatePerTick}٪
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {bistoonSnapshot.cliffWeatheringPercent > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleConserveBistoon();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs cursor-pointer"
                      >
                        حفاظت و پاک‌سازی سنگ‌نبشته
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی گنبد سلطانیه */}
              <section
                aria-label="مدیریت گنبد سلطانیه"
                className="rounded-2xl border border-cyan-400/50 bg-gradient-to-br from-slate-950/95 via-cyan-950/20 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">گنبد سلطانیه</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                          !soltaniyehSnapshot.isConstructed
                            ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                            : soltaniyehSnapshot.needsTileRestoration
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        }`}
                      >
                        {!soltaniyehSnapshot.isConstructed
                          ? 'آماده احداث در قلب تمدن'
                          : soltaniyehSnapshot.needsTileRestoration
                            ? '⚠️ نیاز به مرمت کاشی فیروزه‌ای'
                            : 'شگفتی معماری عصر بالا فعال'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      گنبد عظیم فیروزه‌ای با هشت مناره پیرامونی؛ جهش امتیاز تکامل ۶ مرحله‌ای، تولید انرژی منشأ و شکوه معماری تمدن.
                    </p>
                    {soltaniyehSnapshot.isConstructed && onFocusMonument3D && (
                      <div className="mt-2.5">
                        {renderViewOnPlanetButton(SOLTANIYEH_DOME_MONUMENT_ID, 'گنبد سلطانیه', true)}
                      </div>
                    )}
                  </div>
                </div>

                {(soltaniyehSnapshot.hasIlkhanateStarBridgeSynergy ||
                  soltaniyehSnapshot.hasImperialVaultDomeSynergy ||
                  soltaniyehSnapshot.hasEternalMonumentChronicleSynergy) && (
                  <div className="space-y-1.5 text-xs">
                    {soltaniyehSnapshot.hasIlkhanateStarBridgeSynergy && (
                      <div className="rounded-xl border border-indigo-400/50 bg-indigo-950/40 p-2.5 text-indigo-200">
                        🔭 زیج و گنبد ایلخانی: مراغه + سلطانیه
                      </div>
                    )}
                    {soltaniyehSnapshot.hasImperialVaultDomeSynergy && (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 p-2.5 text-amber-200">
                        🏛️ شکوه طاق و گنبد: طاق کسری + سلطانیه (نصف شدن فرسایش کاشی)
                      </div>
                    )}
                    {soltaniyehSnapshot.hasEternalMonumentChronicleSynergy && (
                      <div className="rounded-xl border border-cyan-400/50 bg-cyan-950/40 p-2.5 text-cyan-200">
                        📜 جاودانگی آیین و معماری: بیستون + سلطانیه
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">جهش تکامل</div>
                    <div className="text-sm font-bold text-cyan-300 tabular-nums mt-0.5">
                      {soltaniyehSnapshot.isConstructed
                        ? `+${soltaniyehSnapshot.evolutionScoreBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۲۰٪ تا +۴۶٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">انرژی منشأ</div>
                    <div className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                      {soltaniyehSnapshot.isConstructed
                        ? `+${soltaniyehSnapshot.originEnergyBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۴٪ تا +۳۶٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">امتیاز شگفتی</div>
                    <div className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                      {soltaniyehSnapshot.isConstructed
                        ? `+${soltaniyehSnapshot.wonderArchitectureBonusPoints.toLocaleString('fa-IR')} سازه`
                        : '+۲ تا +۴'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">فرسایش کاشی</div>
                    <div className="text-sm font-bold text-slate-200 tabular-nums mt-0.5">
                      {soltaniyehSnapshot.isConstructed
                        ? `${soltaniyehSnapshot.tileWeatheringPercent.toLocaleString('fa-IR')}٪`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!soltaniyehSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="text-xs text-slate-300 tabular-nums">
                      هزینه احداث: {soltaniyehCost.gold.toLocaleString('fa-IR')} طلا ·{' '}
                      {soltaniyehCost.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                      {soltaniyehCost.stone.toLocaleString('fa-IR')} سنگ
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructSoltaniyeh();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer shrink-0"
                    >
                      احداث گنبد سلطانیه
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {SOLTANIYEH_MODE_ORDER.map((mode) => {
                        const preset = SOLTANIYEH_MODE_PRESETS[mode];
                        const isActive = soltaniyehOp.domeMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectSoltaniyehMode(mode);
                            }}
                            className={`p-2.5 rounded-xl border text-right min-h-[44px] cursor-pointer ${
                              isActive
                                ? 'bg-cyan-500/20 border-cyan-400 text-white'
                                : 'bg-slate-900/60 border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="font-bold text-xs text-cyan-200">{preset.titleFa}</div>
                            <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                              فرسایش: +{preset.tileWeatheringRatePerTick}٪
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {soltaniyehSnapshot.tileWeatheringPercent > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRestoreSoltaniyeh();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        مرمت کاشی‌های فیروزه‌ای
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی برج‌های دیده‌بانی و مناره */}
              <section
                aria-label="مدیریت برج‌های دیده‌بانی و مناره"
                className="rounded-2xl border border-amber-400/55 bg-gradient-to-br from-slate-950/95 via-orange-950/20 to-slate-900/95 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">برج‌های دیده‌بانی و مناره</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                          !watchtowersSnapshot.isConstructed
                            ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                            : watchtowersSnapshot.needsMasonryRestoration
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        }`}
                      >
                        {!watchtowersSnapshot.isConstructed
                          ? 'آماده احداث در چهارگوشه شهر'
                          : watchtowersSnapshot.needsMasonryRestoration
                            ? '⚠️ نیاز به مرمت آجرکاری و مشعل‌ها'
                            : 'شبکه پیام نوری و امنیت فعال'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      برج‌های آجری مشعل‌دار در چهارگوشه شهر و مناره فرماندهی مرکزی؛ افزایش امنیت شهری، هشدار زودهنگام و خنثی‌سازی توطئه‌های داخلی.
                    </p>
                    {watchtowersSnapshot.isConstructed && onFocusMonument3D && (
                      <div className="mt-2.5">
                        {renderViewOnPlanetButton(HISTORIC_WATCHTOWERS_MONUMENT_ID, 'برج‌های دیده‌بانی و مناره', true)}
                      </div>
                    )}
                  </div>
                </div>

                {(watchtowersSnapshot.hasDomeMinaretHorizonSynergy ||
                  watchtowersSnapshot.hasCitadelWatchtowerRingSynergy ||
                  watchtowersSnapshot.hasEagleCounterespionageSynergy) && (
                  <div className="space-y-1.5">
                    {watchtowersSnapshot.hasDomeMinaretHorizonSynergy && (
                      <div className="rounded-xl border border-cyan-400/55 bg-cyan-950/45 p-2.5 flex items-center gap-2 text-xs text-cyan-200">
                        <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                        <span>
                          <strong>افق مناره‌ها و گنبد: گنبد سلطانیه + برج‌های دیده‌بانی</strong> — +۱۴٪ هشدار زودهنگام، +۸٪ امنیت شهری و نصف شدن فرسایش آجرکاری!
                        </span>
                      </div>
                    )}
                    {watchtowersSnapshot.hasCitadelWatchtowerRingSynergy && (
                      <div className="rounded-xl border border-amber-400/55 bg-amber-950/45 p-2.5 flex items-center gap-2 text-xs text-amber-200">
                        <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          <strong>دژ و برج‌های نگهبانی: ارگ بم + برج‌های دیده‌بانی</strong> — +۱۴٪ استحکام دفاعی و +۱۲٪ امنیت شهری!
                        </span>
                      </div>
                    )}
                    {watchtowersSnapshot.hasEagleCounterespionageSynergy && (
                      <div className="rounded-xl border border-indigo-400/55 bg-indigo-950/45 p-2.5 flex items-center gap-2 text-xs text-indigo-200">
                        <Award className="w-4 h-4 text-indigo-300 shrink-0" />
                        <span>
                          <strong>چشم عقاب و ضدجاسوسی: دژ الموت + برج‌های دیده‌بانی</strong> — +۱۶٪ مهار توطئه‌های داخلی و +۵ روحیه عمومی!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">امنیت شهری</div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 tabular-nums mt-0.5">
                      {watchtowersSnapshot.isConstructed
                        ? `+${watchtowersSnapshot.urbanSecurityBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۲۰٪ تا +۴۶٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">هشدار زودهنگام</div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 tabular-nums mt-0.5">
                      {watchtowersSnapshot.isConstructed
                        ? `-${watchtowersSnapshot.earlyWarningBonusPercent.toLocaleString('fa-IR')}٪ خسارت`
                        : '-۱۸٪ تا -۴۴٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">خنثی‌سازی توطئه</div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                      {watchtowersSnapshot.isConstructed
                        ? `-${watchtowersSnapshot.conspiracyNeutralizationPercent.toLocaleString('fa-IR')}٪`
                        : '-۲۲٪ تا -۳۶٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت آجرکاری</div>
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                        !watchtowersSnapshot.isConstructed
                          ? 'text-slate-300'
                          : watchtowersSnapshot.needsMasonryRestoration
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {watchtowersSnapshot.isConstructed
                        ? `${watchtowersSnapshot.masonryWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!watchtowersSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-300 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {watchtowersCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {watchtowersCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {watchtowersCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructWatchtowers();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-400 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-amber-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Shield className="w-4 h-4" />
                      <span>احداث برج‌های دیده‌بانی و مناره</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          آرایش دیده‌بانی و پیام نوری:
                        </span>
                        <span className="text-amber-300 font-medium">
                          {HISTORIC_WATCHTOWERS_MODE_PRESETS[watchtowersOp.watchMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {WATCHTOWERS_MODE_ORDER.map((mode) => {
                          const preset = HISTORIC_WATCHTOWERS_MODE_PRESETS[mode];
                          const isActive = watchtowersOp.watchMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectWatchtowersMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-amber-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>امنیت: +{Math.round(preset.urbanSecurityBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>هشدار: -{Math.round(preset.earlyWarningBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>توطئه: -{Math.round(preset.conspiracyNeutralizationRatio * 100)}٪</span>
                                <span>·</span>
                                <span>فرسایش: +{preset.masonryWeatheringRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {watchtowersSnapshot.needsMasonryRestoration && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>فرسایش آجرکاری و مشعل‌ها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {watchtowersSnapshot.masonryWeatheringPercent.toLocaleString('fa-IR')}٪
                            {watchtowersSnapshot.needsMasonryRestoration
                              ? ' (نیازمند مرمت)'
                              : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش آجرکاری برج‌های دیده‌بانی و مناره"
                          aria-valuenow={watchtowersSnapshot.masonryWeatheringPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              watchtowersSnapshot.needsMasonryRestoration
                                ? 'bg-rose-500'
                                : 'bg-amber-400'
                            }`}
                            style={{ width: `${watchtowersSnapshot.masonryWeatheringPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-amber-200 tabular-nums">
                            {Math.round(watchtowersSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {watchtowersSnapshot.masonryWeatheringPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRestoreWatchtowers();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>مرمت آجرکاری و مشعل‌ها</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* کارت اختصاصی و تعاملی باغ مزار و آرامگاه نیاکان (بیستمین و آخرین بنای تاریخی ایران‌شهر) */}
              <section
                aria-label="مدیریت باغ مزار و آرامگاه نیاکان"
                className="rounded-2xl border border-cyan-400/55 bg-gradient-to-br from-slate-950/95 via-cyan-950/20 to-indigo-950/30 p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-white">باغ مزار و آرامگاه نیاکان</h3>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
                          !mausoleumSnapshot.isConstructed
                            ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                            : mausoleumSnapshot.needsLanternRestoration
                              ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                              : mausoleumSnapshot.hasTwentyMonumentsLegacySynergy
                                ? 'bg-amber-500/25 border-amber-300/70 text-amber-100'
                                : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        }`}
                      >
                        {!mausoleumSnapshot.isConstructed
                          ? 'آماده احداث در باغ سرو'
                          : mausoleumSnapshot.needsLanternRestoration
                            ? '⚠️ نیاز به مرمت فانوس‌ها و طاق‌نماها'
                            : mausoleumSnapshot.hasTwentyMonumentsLegacySynergy
                              ? '👑 تکمیل کامل هر ۲۰ بنای تاریخی'
                              : 'باغ مزار و جوهر روح فعال'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/85 mt-1 leading-relaxed">
                      طاق‌نماهای آرام، سروهای کهنسال و فانوس‌های یادبود برای بزرگداشت بزرگان تمدن؛ افزایش استخراج جوهر روح برای باززایی قدرتمند قهرمانان.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {mausoleumSnapshot.isConstructed && onFocusMonument3D &&
                        renderViewOnPlanetButton(ANCESTRAL_MAUSOLEUM_MONUMENT_ID, 'باغ مزار و آرامگاه نیاکان', true)}
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          if (typeof window !== 'undefined') {
                            window.dispatchEvent(new CustomEvent('takvin:open-city-cemetery'));
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-500/20 hover:bg-amber-500/30 active:scale-95 px-3 py-2 text-xs font-extrabold text-amber-100 transition cursor-pointer"
                      >
                        <span>🕯️ ورود به آرامستان و آیین تدفین</span>
                      </button>
                    </div>
                  </div>
                </div>

                {(mausoleumSnapshot.hasWatchtowerLanternVigilSynergy ||
                  mausoleumSnapshot.hasPasargadaeCypressGardenSynergy ||
                  mausoleumSnapshot.hasTwentyMonumentsLegacySynergy) && (
                  <div className="space-y-1.5">
                    {mausoleumSnapshot.hasWatchtowerLanternVigilSynergy && (
                      <div className="rounded-xl border border-amber-400/55 bg-amber-950/45 p-2.5 flex items-center gap-2 text-xs text-amber-200">
                        <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          <strong>پاسداشت فانوس‌ها و مناره‌ها: برج‌های دیده‌بانی + آرامگاه نیاکان</strong> — +۱۰٪ جوهر روح، +۸٪ خرد باززایی و نصف شدن فرسایش فانوس‌ها!
                        </span>
                      </div>
                    )}
                    {mausoleumSnapshot.hasPasargadaeCypressGardenSynergy && (
                      <div className="rounded-xl border border-emerald-400/55 bg-emerald-950/45 p-2.5 flex items-center gap-2 text-xs text-emerald-200">
                        <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                        <span>
                          <strong>باغ سرو و یادبود جاودان: پاسارگاد + آرامگاه نیاکان</strong> — +۱۲٪ جوهر روح و +۶ روحیه عمومی!
                        </span>
                      </div>
                    )}
                    {mausoleumSnapshot.hasTwentyMonumentsLegacySynergy && (
                      <div className="rounded-xl border border-amber-300/65 bg-indigo-950/60 p-2.5 flex items-center gap-2 text-xs text-amber-100">
                        <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                        <span>
                          <strong>میراث کامل ایران‌شهر (هر ۲۰ بنای تاریخی)</strong> — +۱۶٪ جوهر روح، +۱۴٪ خرد باززایی، +۱۴٪ قدرت قهرمانان باززایی و +۱۲٪ انرژی مبدأ!
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">استخراج جوهر روح</div>
                    <div className="text-sm sm:text-base font-bold text-cyan-300 tabular-nums mt-0.5">
                      {mausoleumSnapshot.isConstructed
                        ? `+${mausoleumSnapshot.soulEssenceBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۲۰٪ تا +۴۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">خرد باززایی</div>
                    <div className="text-sm sm:text-base font-bold text-emerald-300 tabular-nums mt-0.5">
                      {mausoleumSnapshot.isConstructed
                        ? `+${mausoleumSnapshot.reincarnationWisdomBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۲۲٪ تا +۳۸٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">قدرت باززایی قهرمان</div>
                    <div className="text-sm sm:text-base font-bold text-amber-300 tabular-nums mt-0.5">
                      {mausoleumSnapshot.isConstructed
                        ? `+${mausoleumSnapshot.heroRevivalPowerBonusPercent.toLocaleString('fa-IR')}٪`
                        : '+۱۴٪ تا +۳۰٪'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
                    <div className="text-[11px] text-slate-400">وضعیت فانوس‌ها</div>
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                        !mausoleumSnapshot.isConstructed
                          ? 'text-slate-300'
                          : mausoleumSnapshot.needsLanternRestoration
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {mausoleumSnapshot.isConstructed
                        ? `${mausoleumSnapshot.lanternWeatheringPercent.toLocaleString('fa-IR')}٪ فرسایش`
                        : 'آماده احداث'}
                    </div>
                  </div>
                </div>

                {!mausoleumSnapshot.isConstructed ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1 text-xs">
                      <div className="text-slate-300 tabular-nums">
                        هزینه احداث:{' '}
                        <span className="font-bold text-amber-300">
                          {mausoleumCost.gold.toLocaleString('fa-IR')} طلا
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-cyan-300">
                          {mausoleumCost.energy.toLocaleString('fa-IR')} انرژی
                        </span>{' '}
                        ·{' '}
                        <span className="font-bold text-slate-300">
                          {mausoleumCost.stone.toLocaleString('fa-IR')} سنگ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        موجودی خزانه ایران‌شهر:{' '}
                        {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')} طلا ·{' '}
                        {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')} انرژی ·{' '}
                        {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')} سنگ
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConstructMausoleum();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400 hover:from-cyan-400 hover:to-emerald-300 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-cyan-900/30 transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>احداث باغ مزار و آرامگاه نیاکان</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/90">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 font-bold">
                          آیین یادبود و استخراج جوهر روح:
                        </span>
                        <span className="text-cyan-300 font-medium">
                          {ANCESTRAL_MAUSOLEUM_MODE_PRESETS[mausoleumOp.ritualMode].titleFa}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {MAUSOLEUM_MODE_ORDER.map((mode) => {
                          const preset = ANCESTRAL_MAUSOLEUM_MODE_PRESETS[mode];
                          const isActive = mausoleumOp.ritualMode === mode;
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectMausoleumMode(mode);
                              }}
                              className={`p-2.5 rounded-xl border text-right transition-all min-h-[44px] cursor-pointer ${
                                isActive
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md shadow-cyan-500/10'
                                  : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-xs text-cyan-200">
                                  {preset.titleFa}
                                </span>
                                {isActive && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                                {preset.subtitleFa}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 tabular-nums">
                                <span>جوهر: +{Math.round(preset.soulEssenceBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>خرد: +{Math.round(preset.reincarnationWisdomBonusRatio * 100)}٪</span>
                                <span>·</span>
                                <span>روحیه: +{preset.publicMoraleBonusPoints}</span>
                                <span>·</span>
                                <span>فرسایش: +{preset.lanternWeatheringRatePerTick}٪</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/75 border border-slate-800 rounded-xl p-3">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-300 flex items-center gap-1.5">
                            {mausoleumSnapshot.needsLanternRestoration && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span>فرسایش فانوس‌ها و طاق‌نماها</span>
                          </span>
                          <span className="font-bold text-slate-200 tabular-nums">
                            {mausoleumSnapshot.lanternWeatheringPercent.toLocaleString('fa-IR')}٪
                            {mausoleumSnapshot.needsLanternRestoration
                              ? ' (نیازمند مرمت)'
                              : ''}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="درصد فرسایش فانوس‌ها و طاق‌نماهای باغ مزار و آرامگاه نیاکان"
                          aria-valuenow={mausoleumSnapshot.lanternWeatheringPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-2 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden"
                        >
                          <div
                            className={`h-full transition-all ${
                              mausoleumSnapshot.needsLanternRestoration
                                ? 'bg-rose-500'
                                : 'bg-cyan-400'
                            }`}
                            style={{ width: `${mausoleumSnapshot.lanternWeatheringPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-xs text-slate-300/90">
                          ضریب بازدهی:{' '}
                          <span className="font-bold text-cyan-200 tabular-nums">
                            {Math.round(mausoleumSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        {mausoleumSnapshot.lanternWeatheringPercent > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRestoreMausoleum();
                            }}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>مرمت فانوس‌ها و طاق‌نماها</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
              </>
              )}

              {/* فهرست نواحی و جزئیات جغرافیایی */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {/* Zones List */}
                <div className="space-y-2.5 min-w-0">
                  <h3 className="text-sm font-semibold text-amber-300/90 mb-2">
                    عوارض و نواحی جغرافیایی
                  </h3>
                  {config.zones.map((zone: IranShahrZone) => {
                    const isSelected = selectedZone?.id === zone.id;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setSelectedZone(zone)}
                        className={`w-full text-right p-3 rounded-xl border transition-colors flex items-center gap-3 min-h-[48px] cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-500 text-amber-100 shadow-lg shadow-amber-500/10'
                            : 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-700 shrink-0">
                          {getZoneIcon(zone.type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate">{zone.nameFa}</div>
                          <div className="text-xs text-slate-400 tabular-nums truncate">
                            ارتفاع: {Math.round(zone.elevation * 100).toLocaleString('fa-IR')}٪ · باروری:{' '}
                            {Math.round(zone.fertility * 100).toLocaleString('fa-IR')}٪
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Zone Detail */}
                <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0">
                  {selectedZone ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
                        <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 shrink-0">
                          {getZoneIcon(selectedZone.type)}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-base sm:text-lg font-bold text-amber-200 truncate">
                            {selectedZone.nameFa}
                          </h4>
                          <div className="text-xs text-amber-300/90 mt-0.5">
                            اقلیم: {ZONE_TYPE_LABELS_FA[selectedZone.type] ?? 'ناحیه تمدنی'}
                          </div>
                        </div>
                      </div>

                      <p className="text-sm text-slate-300 leading-relaxed">
                        {selectedZone.descriptionFa}
                      </p>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="bg-slate-900/80 border border-slate-800 p-3 rounded-xl min-w-0">
                          <div className="text-xs text-slate-400">مختصات اقلیم</div>
                          <div className="text-sm font-bold text-cyan-300 mt-1 tabular-nums truncate" dir="ltr">
                            ({selectedZone.coordinates.x}, {selectedZone.coordinates.y},{' '}
                            {selectedZone.coordinates.z})
                          </div>
                        </div>
                        <div className="bg-slate-900/80 border border-slate-800 p-3 rounded-xl min-w-0">
                          <div className="text-xs text-slate-400">شاخص باروری و عمران</div>
                          <div className="text-sm font-bold text-emerald-300 mt-1 tabular-nums">
                            {Math.round(selectedZone.fertility * 100).toLocaleString('fa-IR')}٪
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full text-slate-400 text-sm">
                      یک ناحیه را از لیست انتخاب کنید تا جزئیات جغرافیایی آن نمایش داده شود.
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-6">
              {/* Save Summary Banner */}
              <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-indigo-950/50 border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-3 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 shrink-0">
                    <Save className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-amber-200 text-sm sm:text-base">
                      وضعیت پیشرفت و خزانه ایران‌شهر
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      آخرین به‌روزرسانی:{' '}
                      {new Date(saveData.lastUpdatedTimestamp).toLocaleTimeString('fa-IR')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleAdvanceLabors}
                    className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors min-h-[44px] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Award className="w-4 h-4 shrink-0" />
                    <span>
                      پیشروی هفت‌خوان ({saveData.sevenLaborsProgress.toLocaleString('fa-IR')}/۷)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCollectPlunder}
                    className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors min-h-[44px] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Coins className="w-4 h-4 shrink-0" />
                    <span>افزودن غنایم خزانه</span>
                  </button>
                </div>
              </div>

              {/* Plunder & Treasury Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl text-center">
                  <div className="text-xs text-slate-400">سکه طلا</div>
                  <div className="text-base font-bold text-amber-300 mt-1 tabular-nums">
                    {saveData.gatheredPlunder.gold.toLocaleString('fa-IR')}
                  </div>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl text-center">
                  <div className="text-xs text-slate-400">انرژی مبدأ</div>
                  <div className="text-base font-bold text-cyan-300 mt-1 tabular-nums">
                    {saveData.gatheredPlunder.energy.toLocaleString('fa-IR')}
                  </div>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl text-center">
                  <div className="text-xs text-slate-400">سنگ و خشت</div>
                  <div className="text-base font-bold text-amber-500 mt-1 tabular-nums">
                    {saveData.gatheredPlunder.stone.toLocaleString('fa-IR')}
                  </div>
                </div>
                <div className="bg-slate-950/60 border border-slate-800 p-3.5 rounded-xl text-center">
                  <div className="text-xs text-slate-400">یادگارها و پرها</div>
                  <div className="text-base font-bold text-purple-300 mt-1 tabular-nums">
                    {saveData.gatheredPlunder.rareRelics.length.toLocaleString('fa-IR')}
                  </div>
                </div>
              </div>

              {/* Monuments Persistence List */}
              <div>
                <h3 className="text-sm font-semibold text-amber-300/90 mb-3 flex items-center gap-2">
                  <Mountain className="w-4 h-4 text-amber-400" />
                  <span className="tabular-nums">
                    وضعیت احداث بناهای باستانی (
                    {Object.values(saveData.unlockedMonuments).filter(Boolean).length.toLocaleString('fa-IR')}
                    /{monuments.length.toLocaleString('fa-IR')})
                  </span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto overscroll-contain pr-1">
                  {monuments.map((m: IranShahrMonument) => {
                    const isUnlocked = isIranShahrMonumentLocked(
                      saveData.unlockedMonuments,
                      m.id,
                    );
                    return (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl border flex flex-col gap-2 transition-colors ${
                          isUnlocked
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                            : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={isUnlocked}
                          aria-disabled={isUnlocked}
                          onClick={() => handleToggleMonument(m.id)}
                          className={`w-full flex items-center justify-between gap-2 text-right min-h-[44px] ${
                            isUnlocked ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-200 truncate">{m.name}</div>
                            <div className="text-xs text-slate-400 truncate">{m.era}</div>
                          </div>
                          <div
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 whitespace-nowrap ${
                              isUnlocked
                                ? 'bg-amber-500 text-slate-950 font-bold'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {isUnlocked ? 'احداث‌شده' : 'ساخت‌وساز'}
                          </div>
                        </button>
                        {isUnlocked && onFocusMonument3D && (
                          <button
                            type="button"
                            data-testid={`iranshahr-persistence-view-on-planet-${m.id}`}
                            onClick={() => onFocusMonument3D(m.id, m.name)}
                            className="w-full min-h-[44px] rounded-lg border border-teal-400/50 bg-teal-950/75 hover:bg-teal-900/85 px-3 py-1.5 text-xs font-bold text-teal-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Eye className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                            <span>مشاهده روی سیاره</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Literary Pieces Persistence List */}
              <div>
                <h3 className="text-sm font-semibold text-amber-300/90 mb-3 flex items-center gap-2">
                  <Scroll className="w-4 h-4 text-amber-400" />
                  <span className="tabular-nums">
                    حکایات و ادبیات ثبت‌شده (
                    {Object.values(saveData.solvedLiteraryPieces).filter(Boolean).length.toLocaleString('fa-IR')}
                    /{literaryPieces.length.toLocaleString('fa-IR')})
                  </span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-60 overflow-y-auto overscroll-contain pr-1">
                  {literaryPieces.map((p: IranShahrLiteraryPiece) => {
                    const isSolved = Boolean(saveData.solvedLiteraryPieces[p.id]);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleToggleLiterary(p.id)}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-right cursor-pointer transition-colors min-h-[48px] ${
                          isSolved
                            ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-100'
                            : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 flex-1 pl-2">
                          <div className="text-sm font-medium text-slate-200 truncate">{p.title}</div>
                          <div className="text-xs text-slate-400 truncate">{p.authorOrSource}</div>
                        </div>
                        <div
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium shrink-0 whitespace-nowrap ${
                            isSolved
                              ? 'bg-indigo-500 text-white font-bold'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {isSolved ? 'خوانده‌شده' : 'مطالعه'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            ذخیره‌سازی ۱۰۰٪ آفلاین و محلی در دستگاه شما
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-sm transition-colors min-h-[44px] cursor-pointer whitespace-nowrap"
          >
            تایید و بازگشت
          </button>
        </div>
      </div>

      {!onTriggerLiterarySeal && (
        <IranShahrLiterarySealToast
          seal={localLiterarySeal}
          isIranShahrActive={isIranShahrActive}
          onDismiss={handleDismissLocalSeal}
        />
      )}
    </div>
  );
};

function solveIranShushtarLiteraryCompat(
  save: IranShahrSaveData,
  literaryId: string,
): IranShahrSaveData {
  return solveIranShahrLiteraryInSave(save, literaryId);
}

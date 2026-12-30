import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createBlackHoleAiSnapshot, evaluateBlackHoleAiSnapshotInPlace } from '../utils/blackHoleAiEngine';
import { buildArticulatedHumanoidGeometry } from '../utils/proceduralArt';
import { WorldHtml } from './WorldHtml';
import { generateSoftRadialMistTextureData } from '../utils/visualPolishPassHelpers';
import { displaceMountainConeVerticesInPlace } from '../utils/stylizedNatureEngine';
import {
  getPlanetDungeons,
  getPlanetEcosystem,
  type DungeonSpec,
  type NativeCitySpec,
  type PlanetLandmarkSpec,
} from '../data/planetLore';
import {
  IRANSHAHR_STATE_CHANGE_EVENT,
  loadIranShahrSaveFromStorage,
} from '../utils/iranShahrSaveEngine';
import { isIranShahrPlanetActive } from '../utils/iranShahrLiterarySealEngine';
import { shouldRenderIranShahrMonument3D } from '../utils/iranShahrBundleEngine';
import {
  createHunterPatrolPool,
  stepPatrollingHuntersInPlace,
} from '../utils/portalRaidAndHunterPatrolEngine';
import {
  computeShushtarHydrologySnapshot,
  loadShushtarOperationalState,
  type ShushtarHydrologySnapshot,
} from '../utils/iranShahrShushtarEngine';
import {
  computeQanatSnapshot,
  loadQanatOperationalState,
  type QanatHydrologySnapshot,
} from '../utils/iranShahrQanatEngine';
import {
  computePasargadaeSnapshot,
  loadPasargadaeOperationalState,
  type PasargadaeSnapshot,
} from '../utils/iranShahrPasargadaeEngine';
import {
  computeWindcatchersSnapshot,
  loadWindcatchersOperationalState,
  type WindcatchersSnapshot,
} from '../utils/iranShahrWindcatchersEngine';
import {
  computeIcehouseSnapshot,
  loadIcehouseOperationalState,
  type IcehouseSnapshot,
} from '../utils/iranShahrIcehouseEngine';
import {
  computeMaraghehSnapshot,
  loadMaraghehOperationalState,
  type MaraghehSnapshot,
} from '../utils/iranShahrMaraghehEngine';
import {
  computeGundishapurSnapshot,
  loadGundishapurOperationalState,
  type GundishapurSnapshot,
} from '../utils/iranShahrGundishapurEngine';
import {
  computePersepolisSnapshot,
  loadPersepolisOperationalState,
  type PersepolisSnapshot,
} from '../utils/iranShahrPersepolisEngine';
import {
  computeChoghaZanbilSnapshot,
  loadChoghaZanbilOperationalState,
  type ChoghaZanbilSnapshot,
} from '../utils/iranShahrChoghaZanbilEngine';
import {
  computeArgBamSnapshot,
  loadArgBamOperationalState,
  type ArgBamSnapshot,
} from '../utils/iranShahrArgBamEngine';
import {
  computeAlamutSnapshot,
  loadAlamutOperationalState,
  type AlamutSnapshot,
} from '../utils/iranShahrAlamutEngine';
import {
  computeBazaarTimchehSnapshot,
  loadBazaarTimchehOperationalState,
  type BazaarTimchehSnapshot,
} from '../utils/iranShahrBazaarTimchehEngine';
import {
  computeCaravanseraiSnapshot,
  loadCaravanseraiOperationalState,
  type CaravanseraiSnapshot,
} from '../utils/iranShahrCaravanseraiEngine';
import {
  computeKhajuBridgeSnapshot,
  loadKhajuBridgeOperationalState,
  type KhajuBridgeSnapshot,
} from '../utils/iranShahrKhajuBridgeEngine';
import {
  computeAdurGushnaspSnapshot,
  loadAdurGushnaspOperationalState,
  type AdurGushnaspSnapshot,
} from '../utils/iranShahrAdurGushnaspEngine';
import {
  computeCtesiphonSnapshot,
  loadCtesiphonOperationalState,
  type CtesiphonArchSnapshot,
} from '../utils/iranShahrCtesiphonEngine';
import {
  computeBistoonSnapshot,
  loadBistoonOperationalState,
  type BistoonSnapshot,
} from '../utils/iranShahrBistoonEngine';
import {
  computeSoltaniyehSnapshot,
  loadSoltaniyehOperationalState,
  type SoltaniyehSnapshot,
} from '../utils/iranShahrSoltaniyehEngine';
import {
  computeHistoricWatchtowersSnapshot,
  loadHistoricWatchtowersOperationalState,
  type HistoricWatchtowersSnapshot,
} from '../utils/iranShahrHistoricWatchtowersEngine';
import {
  computeAncestralMausoleumSnapshot,
  loadAncestralMausoleumOperationalState,
  type AncestralMausoleumSnapshot,
} from '../utils/iranShahrAncestralMausoleumEngine';
import {
  SKY_ISLAND_OPEN_EVENT,
  SKY_ISLAND_STATE_CHANGE_EVENT,
  computeSkyIslandSnapshot,
  loadSkyIslandCoreState,
  shouldRenderSkyIsland3D,
  type SkyIslandSnapshot,
} from '../utils/skyIsland/skyIslandCoreEngine';
import {
  computeSatelliteIsletsSnapshot,
  loadSatelliteIsletsState,
  type SatelliteIsletsSnapshot,
} from '../utils/skyIsland/satelliteIsletsInstancer';
import {
  computeCityDaylightSnapshot,
  loadCityDaylightState,
  type CityDaylightSnapshot,
} from '../utils/skyIsland/cityDaylightEngine';
import {
  computeStylizedSkyCloudsSnapshot,
  loadStylizedSkyCloudsState,
  type StylizedSkyCloudsSnapshot,
} from '../utils/skyIsland/stylizedSkyClouds';
import {
  computeCityOrbitalCameraSnapshot,
  loadCityOrbitalCameraState,
  type CityOrbitalCameraSnapshot,
} from '../utils/skyIsland/cityOrbitalCamera';
import {
  computeCentralCanalSnapshot,
  loadCentralCanalState,
  type CentralCanalSnapshot,
} from '../utils/skyIsland/centralCanalMesh';
import {
  computeStylizedWaterSnapshot,
  loadStylizedWaterState,
  type StylizedWaterSnapshot,
} from '../utils/skyIsland/stylizedWaterShader';
import {
  computeArchedBridgesSnapshot,
  loadArchedBridgesState,
  type ArchedBridgesSnapshot,
} from '../utils/skyIsland/archedCanalBridges';
import {
  computeSkyBridgeConnectorsSnapshot,
  loadSkyBridgeConnectorsState,
  type SkyBridgeConnectorsSnapshot,
} from '../utils/skyIsland/skyBridgeConnectors';
import {
  computeWaterFeatureParticlesSnapshot,
  loadWaterFeatureParticlesState,
  type WaterFeatureParticlesSnapshot,
} from '../utils/skyIsland/waterFeatureParticles';
import type { GraphicsQualityMode, NativeCityRelationStatus, SeedSkin } from '../types/game';
import { toArchetypeSeedId } from '../config/seedSkins';
import { RaceAvatar3D } from './RaceAvatar3D';
import { SafeGLTFModel, preloadSafeGLTF } from './SafeGLTFModel';
import { StaticMergedGroup } from './StaticMergedGroup';
import { ambientAudioEngine } from '../utils/ambientAudio';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';
import {
  createWorldChunkStreamingController,
  worldPosToChunkCoord,
  type WorldChunkLodTier,
  type WorldChunkStreamingController,
} from '../utils/worldChunkStreamingLodEngine';

const SKY_ISLAND_MODEL_URL = '/models/sky_island.glb';
const DUNGEON_GATE_MODEL_URL = '/models/dungeon_gate.glb';
const HELL_THRONE_MODEL_URL = '/models/hell_throne.glb';
import {
  buildNativeCityLocalObstacles,
  buildPolygonalWallSegments,
  computeObstacleAvoidanceSteer,
  getFlutedPillarGeometry,
  getGabledRoofGeometry,
  getGateArchGeometry,
  getGrandDomeGeometry,
  getMerlonGeometry,
  resolveCircleCollisions,
  sampleSlopedFoundation,
  type CollisionCircle,
  type PolygonalWallSegmentSpec,
} from '../utils/worldPhysics3D';

const ShushtarWatermills3D = React.lazy(() =>
  import('./ShushtarWatermills3D').then((m) => ({ default: m.ShushtarWatermills3D })),
);
const QanatSystem3D = React.lazy(() =>
  import('./QanatSystem3D').then((m) => ({ default: m.QanatSystem3D })),
);
const PasargadaeGarden3D = React.lazy(() =>
  import('./PasargadaeGarden3D').then((m) => ({ default: m.PasargadaeGarden3D })),
);
const YazdWindcatchers3D = React.lazy(() =>
  import('./YazdWindcatchers3D').then((m) => ({ default: m.YazdWindcatchers3D })),
);
const TraditionalIcehouse3D = React.lazy(() =>
  import('./TraditionalIcehouse3D').then((m) => ({ default: m.TraditionalIcehouse3D })),
);
const MaraghehObservatory3D = React.lazy(() =>
  import('./MaraghehObservatory3D').then((m) => ({ default: m.MaraghehObservatory3D })),
);
const GundishapurAcademy3D = React.lazy(() =>
  import('./GundishapurAcademy3D').then((m) => ({ default: m.GundishapurAcademy3D })),
);
const Persepolis3D = React.lazy(() =>
  import('./Persepolis3D').then((m) => ({ default: m.Persepolis3D })),
);
const ChoghaZanbilZiggurat3D = React.lazy(() =>
  import('./ChoghaZanbilZiggurat3D').then((m) => ({ default: m.ChoghaZanbilZiggurat3D })),
);
const ArgBamCitadel3D = React.lazy(() =>
  import('./ArgBamCitadel3D').then((m) => ({ default: m.ArgBamCitadel3D })),
);
const AlamutCastle3D = React.lazy(() =>
  import('./AlamutCastle3D').then((m) => ({ default: m.AlamutCastle3D })),
);
const BazaarTimcheh3D = React.lazy(() =>
  import('./BazaarTimcheh3D').then((m) => ({ default: m.BazaarTimcheh3D })),
);
const ShahAbbasiCaravanserai3D = React.lazy(() =>
  import('./ShahAbbasiCaravanserai3D').then((m) => ({ default: m.ShahAbbasiCaravanserai3D })),
);
const KhajuBridge3D = React.lazy(() =>
  import('./KhajuBridge3D').then((m) => ({ default: m.KhajuBridge3D })),
);
const AdurGushnasp3D = React.lazy(() =>
  import('./AdurGushnasp3D').then((m) => ({ default: m.AdurGushnasp3D })),
);
const CtesiphonArch3D = React.lazy(() =>
  import('./CtesiphonArch3D').then((m) => ({ default: m.CtesiphonArch3D })),
);
const BistoonInscription3D = React.lazy(() =>
  import('./BistoonInscription3D').then((m) => ({ default: m.BistoonInscription3D })),
);
const SoltaniyehDome3D = React.lazy(() =>
  import('./SoltaniyehDome3D').then((m) => ({ default: m.SoltaniyehDome3D })),
);
const HistoricWatchtowers3D = React.lazy(() =>
  import('./HistoricWatchtowers3D').then((m) => ({ default: m.HistoricWatchtowers3D })),
);
const AncestralMausoleum3D = React.lazy(() =>
  import('./AncestralMausoleum3D').then((m) => ({ default: m.AncestralMausoleum3D })),
);
const SkyIslandCitadel3D = React.lazy(() =>
  import('./SkyIslandCitadel3D').then((m) => ({ default: m.SkyIslandCitadel3D })),
);
const DiegeticWorldLandmarks3D = React.lazy(() =>
  import('./DiegeticWorldLandmarks3D').then((m) => ({ default: m.DiegeticWorldLandmarks3D })),
);
const VisualOnboardingBeacon3D = React.lazy(() =>
  import('./VisualOnboardingBeacon3D').then((m) => ({ default: m.VisualOnboardingBeacon3D })),
);
const CinematicPlanetLightingRig3D = React.lazy(() =>
  import('./CinematicPlanetLightingRig3D').then((m) => ({ default: m.CinematicPlanetLightingRig3D })),
);

class IranShahrMonumentErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  componentDidCatch(): void {
    // Graceful no-op so offline or chunk-load failures never crash the planet canvas.
  }
  render(): React.ReactNode {
    return this.state.hasError ? null : this.props.children;
  }
}

const _cityInstObj = new THREE.Object3D();
const _cityInstColor = new THREE.Color();
const _marchInstObj = new THREE.Object3D();

export interface DungeonThreatSnapshot {
  progress: number;
  secondsLeft: number;
  isBreached: boolean;
  activeMonsters: number;
}

export interface WorldDungeonPlacement {
  dungeon: DungeonSpec;
  x: number;
  y: number;
  z: number;
}

export interface WorldCityPlacement {
  id: string;
  name: string;
  raceName: string;
  primaryColor: string;
  accentColor: string;
  guardPower: number;
  x: number;
  y: number;
  z: number;
  isPlayerCity?: boolean;
}

export interface MarchingArmySpec {
  id: string;
  label: string;
  originName: string;
  targetName: string;
  faction: 'player' | 'native';
  missionKind: 'dungeon_raid' | 'city_assault' | 'monster_intercept';
  raceName: string;
  primaryColor: string;
  accentColor: string;
  bannerColor: string;
  originX: number;
  originZ: number;
  targetX: number;
  targetZ: number;
  heroCount: number;
  heroNames: string[];
  soldierCount: number;
  speed: number;
  startedAt: number;
  phase: 'marching' | 'engaging' | 'returning';
  phaseStartedAt: number;
  targetDungeonId?: string;
  targetCityId?: string;
  originCityId?: string;
  isAutoCityExpedition?: boolean;
  armyPower: number;
  retreating?: boolean;
}

export interface WorldRaidMonster {
  id: string;
  dungeonId: string;
  dungeonName: string;
  monsterName: string;
  portalTheme: 'purple' | 'fiery';
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  hp: number;
  maxHp: number;
  power: number;
  state: 'roaming' | 'attacking' | 'intercepted';
  targetLabel: 'حیوانات وحشی' | 'شهروندان دهکده' | 'دشت‌های سیاره';
  spawnedAt: number;
}

export interface WorldLandmarks3DProps {
  /** پوسته بذر سیاره برای خواندن اکوسیستم اختصاصی */
  seedSkin: SeedSkin;
  /** سطح فعلی بازیکن برای نمایش وضعیت قفل یا باز بودن شهرهای بومی */
  playerLevel: number;
  /** وضعیت فعلی روابط امپراتوری با شهرهای بومی (متحد / فتح‌شده) */
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  /** شناسه دانجن‌هایی که بازیکن قبلاً پاکسازی کرده است */
  clearedDungeons?: string[];
  /** پیشرفت فتح طبقات نگهبان هر دانجن */
  dungeonProgress?: Record<string, number>;
  /** وضعیت زنده نوار خطر (Threat Timer) برای هر دانجن فعال روی نقشه */
  dungeonThreatStates?: Record<string, DungeonThreatSnapshot>;
  /** فهرست هیولاهای خارج‌شده از پورتال دانجن‌ها که در دنیای سیاره حرکت و حمله می‌کنند */
  raidMonsters?: WorldRaidMonster[];
  /** فهرست ستون‌های نظامی در حال لشکرکشی روی سطح سه‌بعدی سیاره */
  marchingArmies?: MarchingArmySpec[];
  /** نام نزدیک‌ترین شهر به هر دانجن برای نمایش روی برچسب ورودی دانجن */
  nearestCityNameByDungeonId?: Record<string, string>;
  /** رویداد پایان فاز حرکت یا درگیری یک ستون لشکرکشی */
  onMarchingArmyPhaseComplete?: (armyId: string, phase: MarchingArmySpec['phase']) => void;
  /** رویداد کلیک روی یک ستون لشکرکشی زنده برای تمرکز دوربین */
  onSelectMarchingArmy?: (army: MarchingArmySpec, pos: { x: number; z: number }) => void;
  /** رویداد کلیک روی هیولای مهاجم دانجن در نقشه سه‌بعدی */
  onSelectRaidMonster?: (monster: WorldRaidMonster) => void;
  /** اعلام مختصات دقیق و معتبرسنجی‌شده دانجن‌ها روی زمین خشک برای خروج هیولاها از پورتال */
  onDungeonPlacementsReady?: (placements: WorldDungeonPlacement[]) => void;
  /** اعلام مختصات دقیق شهرهای بومی برای جانمایی سازه‌های فناوری و محاسبه فاصله تا دانجن‌ها */
  onCityPlacementsReady?: (placements: WorldCityPlacement[]) => void;
  /** اعلام مختصات دقیق بناهای تاریخی ایران‌شهر برای تمرکز روان دوربین سه‌بعدی */
  onIranShahrMonumentPlacementsReady?: (
    placements: Partial<Record<string, { x: number; y: number; z: number }>>,
  ) => void;
  /** رویداد کلیک روی یکی از شهرهای بومی روی نقشه */
  onSelectCity?: (city: NativeCitySpec) => void;
  /** رویداد کلیک روی یکی از ورودی‌های دانجن روی نقشه */
  onSelectDungeon?: (dungeon: DungeonSpec) => void;
  /** تابع دریافت ارتفاع زمین در مختصات (x, z) برای نشستن دقیق روی سطح */
  getGroundY?: (x: number, z: number) => number;
  /** ارتفاع سطح آب دریا (WATER_LEVEL) برای اعتبارسنجی خشکی */
  waterLevel?: number;
  /** تابع دقیق یافتن نزدیک‌ترین دشت مرتفع و خشک برای جلوگیری از ساخت شهر داخل دریا */
  findSafeDryLand?: (
    targetX: number,
    targetZ: number,
    footprintRadius: number,
    avoidPoints?: ReadonlyArray<{ x: number; z: number; minDistance: number }>,
  ) => { x: number; y: number; z: number };
  /** مختصات فعلی روستای بازیکن برای جلوگیری از هم‌پوشانی شهرهای بومی و دانجن‌ها */
  playerVillagePosition?: { x: number; z: number };
  /** کاهش حرکت برای دسترسی‌پذیری */
  prefersReducedMotion?: boolean;
  /** شدت نور شبانه (۰ در روز تا ۱ در شب) برای روشن شدن چراغ‌ها، پنجره‌ها و مشعل‌ها */
  nightIntensity?: number;
  /** مختصات مرکز دید دوربین برای سیستم نمایش بر اساس فاصله */
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  /** کیفیت گرافیک: بالا / متوسط (مخصوص گوشی) */
  graphicsQuality?: GraphicsQualityMode;
  /** پروفایل حرارتی فعال برای استریمینگ چانک‌ها */
  thermalPresetId?: ThermalPresetId;
  /** آیا حالت ۸ طبقه جهنم هم‌اکنون فعال است */
  isHellModeActive?: boolean;
  /** شماره طبقه فعال جهنم */
  activeHellLayerNumber?: number;
  /** رویداد کلیک روی دروازه ۸ طبقه جهنم برای باز کردن پنل طبقات */
  onOpenHellGate?: () => void;
  /** اعلام شعاع‌های برخورد (Collision Radius) شهرها، دیوارها و بناهای شاخص به موتور فیزیک */
  onObstaclesReady?: (obstacles: CollisionCircle[]) => void;
  /** فهرست موانع فیزیکی دنیای سیاره برای دوری هیولاهای مهاجم از دیوارها و ساختمان‌ها */
  worldObstacles?: ReadonlyArray<CollisionCircle>;
  /** رویداد کلیک روی سیاه‌چاله کیهانی در آسمان برای باز کردن مأموریت‌های اکتشاف کیهانی */
  onOpenBlackHoleMission?: () => void;
  /** رویداد کلیک روی یکی از شهرهای معلق آسمان */
  onSelectSkyCity?: (cityName: string) => void;
  /** رویداد کلیک روی سازه‌های آبی شوشتر در صحنه سه‌بعدی */
  onSelectShushtar?: () => void;
  /** رویداد کلیک روی قنات و کاریز باستانی در صحنه سه‌بعدی */
  onSelectQanat?: () => void;
  /** رویداد کلیک روی پاسارگاد و باغ ایرانی در صحنه سه‌بعدی */
  onSelectPasargadae?: () => void;
  /** رویداد کلیک روی بادگیرهای یزد در صحنه سه‌بعدی */
  onSelectWindcatchers?: () => void;
  /** رویداد کلیک روی یخچال‌های خشتی باستانی در صحنه سه‌بعدی */
  onSelectIcehouse?: () => void;
  /** رویداد کلیک روی رصدخانه مراغه در صحنه سه‌بعدی */
  onSelectMaragheh?: () => void;
  /** رویداد کلیک روی دانشگاه جندی‌شاپور در صحنه سه‌بعدی */
  onSelectGundishapur?: () => void;
  /** رویداد کلیک روی تخت جمشید (پارسه) در صحنه سه‌بعدی */
  onSelectPersepolis?: () => void;
  /** رویداد کلیک روی زیگورات چغازنبیل در صحنه سه‌بعدی */
  onSelectChoghaZanbil?: () => void;
  /** رویداد کلیک روی ارگ بم در صحنه سه‌بعدی */
  onSelectArgBam?: () => void;
  /** رویداد کلیک روی دژ الموت در صحنه سه‌بعدی */
  onSelectAlamut?: () => void;
  /** رویداد کلیک روی بازار سرپوشیده و تیمچه در صحنه سه‌بعدی */
  onSelectBazaar?: () => void;
  /** رویداد کلیک روی کاروانسرای شاه‌عباسی در صحنه سه‌بعدی */
  onSelectCaravanserai?: () => void;
  /** رویداد کلیک روی پل خواجو / سی‌وسه‌پل در صحنه سه‌بعدی */
  onSelectKhajuBridge?: () => void;
  /** رویداد کلیک روی آتشکده آذرگشسب در صحنه سه‌بعدی */
  onSelectAdurGushnasp?: () => void;
  /** رویداد کلیک روی طاق کسری در صحنه سه‌بعدی */
  onSelectCtesiphon?: () => void;
  /** رویداد کلیک روی کتیبه بیستون در صحنه سه‌بعدی */
  onSelectBistoon?: () => void;
  /** رویداد کلیک روی گنبد سلطانیه در صحنه سه‌بعدی */
  onSelectSoltaniyeh?: () => void;
  /** رویداد کلیک روی برج‌های دیده‌بانی و مناره در صحنه سه‌بعدی */
  onSelectWatchtowers?: () => void;
  /** رویداد کلیک روی باغ مزار و آرامگاه نیاکان در صحنه سه‌بعدی */
  onSelectMausoleum?: () => void;
  /** شناسه ذخیره فعال برای تفکیک داده‌های ایران‌شهر بین دنیاها و اکانت‌ها */
  saveId?: string;
  /** شناسه سیاره فعال */
  planetId?: string;
  /** نام سیاره فعال */
  planetName?: string;
  /** پرچم صریح فعال بودن سیاره ایران‌شهر */
  isIranShahrPlanet?: boolean;
  /** آیا نمای زیرآب هم‌اکنون فعال است (مخفی کردن جزیره شناور در حالت زیرآب) */
  isUnderwater?: boolean;
  /** رویداد کلیک روی جزیره شناور لنگرگاه اتر برای باز کردن پنل مدیریت */
  onSelectSkyIsland?: () => void;
}

export { shouldRenderIranShahrMonument3D };

export const WORLD_LANDMARK_SCALE = 10;
export const RIVAL_CITY_SCALE = WORLD_LANDMARK_SCALE * 1.65;
export const LANDMARK_WORLD_X = 0;
export const LANDMARK_WORLD_Z = -700;
export const HELL_GATE_WORLD_X = -650;
export const HELL_GATE_WORLD_Z = -450;

/**
 * مختصات ثابت و مشخص روی خشکی قاره‌های سیاره برای هر دانجن
 * (پیش از جانمایی نهایی با findSafeDryLand نیز اعتبارسنجی می‌شوند تا دقیقاً روی سطح زمین خشک بنشینند)
 */
export const DUNGEON_FIXED_LAND_COORDS: Readonly<Record<string, { x: number; z: number }>> = {
  dungeon_forest_crypt: { x: 285, z: 225 },
  dungeon_sleeping_dragon: { x: 430, z: -185 },
  dungeon_ancient_titans: { x: -245, z: 165 },
  dungeon_abyssal_sanctum: { x: -165, z: -295 },
};

export type CityArchitectureStyle = 'forge' | 'sylvan' | 'fortress' | 'temple' | 'scifi';

export function resolveCityStyleFromRace(raceText?: string): CityArchitectureStyle {
  const text = (raceText || '').toLowerCase();
  if (
    text.includes('سیکلوپ') ||
    text.includes('کوره') ||
    text.includes('معدن') ||
    text.includes('آهنگر') ||
    text.includes('گدازه') ||
    text.includes('ماگما') ||
    text.includes('کوتوله') ||
    text.includes('اژدها') ||
    text.includes('اورک') ||
    text.includes('dragon') ||
    text.includes('orc')
  ) {
    return 'forge';
  }
  if (
    text.includes('تایتان') ||
    text.includes('دژ') ||
    text.includes('سنگر') ||
    text.includes('پناهگاه') ||
    text.includes('دفاع') ||
    text.includes('سپر') ||
    text.includes('گولم') ||
    text.includes('انسان') ||
    text.includes('human')
  ) {
    return 'fortress';
  }
  if (
    text.includes('سانتور') ||
    text.includes('دشت') ||
    text.includes('الف') ||
    text.includes('بیشه') ||
    text.includes('جنگل') ||
    text.includes('مرجان') ||
    text.includes('باغ') ||
    text.includes('elf')
  ) {
    return 'sylvan';
  }
  if (
    text.includes('پلاسما') ||
    text.includes('آندروئید') ||
    text.includes('کوانتوم') ||
    text.includes('ترابشر') ||
    text.includes('سایبر') ||
    text.includes('نت‌رانر') ||
    text.includes('تکینگی') ||
    text.includes('هوش') ||
    text.includes('ربات') ||
    text.includes('بخار') ||
    text.includes('فضایی') ||
    text.includes('بیگانه') ||
    text.includes('cyborg') ||
    text.includes('alien')
  ) {
    return 'scifi';
  }
  return 'temple';
}

function blendColor(hexA: string, hexB: string, ratio: number): string {
  try {
    return `#${new THREE.Color(hexA).lerp(new THREE.Color(hexB), ratio).getHexString()}`;
  } catch {
    return hexB;
  }
}

function seededOffset(seed: number): number {
  const x = Math.sin(seed * 17.13 + 91.7) * 43758.5453;
  return x - Math.floor(x);
}

let cachedDungeonParticleTex: THREE.CanvasTexture | null = null;
function getDungeonPortalParticleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedDungeonParticleTex) return cachedDungeonParticleTex;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.38, 'rgba(232, 121, 249, 0.92)');
  grad.addColorStop(0.72, 'rgba(168, 85, 247, 0.42)');
  grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  cachedDungeonParticleTex = new THREE.CanvasTexture(canvas);
  cachedDungeonParticleTex.needsUpdate = true;
  return cachedDungeonParticleTex;
}

function resolveCityArchitectureStyle(city: NativeCitySpec): CityArchitectureStyle {
  const text = `${city.name} ${city.raceName} ${city.specialty}`.toLowerCase();

  if (
    text.includes('سیکلوپ') ||
    text.includes('کوره') ||
    text.includes('معدن') ||
    text.includes('آهنگر') ||
    text.includes('گدازه') ||
    text.includes('ماگما') ||
    text.includes('کوتوله')
  ) {
    return 'forge';
  }

  if (
    text.includes('تایتان') ||
    text.includes('دژ') ||
    text.includes('سنگر') ||
    text.includes('پناهگاه') ||
    text.includes('دفاع') ||
    text.includes('سپر') ||
    text.includes('گولم')
  ) {
    return 'fortress';
  }

  if (
    text.includes('سانتور') ||
    text.includes('دشت') ||
    text.includes('الف') ||
    text.includes('بیشه') ||
    text.includes('جنگل') ||
    text.includes('مرجان') ||
    text.includes('باغ')
  ) {
    return 'sylvan';
  }

  if (
    text.includes('پلاسما') ||
    text.includes('آندروئید') ||
    text.includes('کوانتوم') ||
    text.includes('ترابشر') ||
    text.includes('سایبر') ||
    text.includes('نت‌رانر') ||
    text.includes('تکینگی') ||
    text.includes('هوش') ||
    text.includes('ربات') ||
    text.includes('بخار')
  ) {
    return 'scifi';
  }

  return 'temple';
}

interface ColossalLandmarkMeshProps {
  landmark: PlanetLandmarkSpec;
  position: [number, number, number];
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
}

/**
 * بنای عظیم و نمادین مرکزی/شمالی سیاره (مثلاً کوه المپ، برج سیتادل، قله اژدها و...)
 * ساخته شده با ترکیب مخروط‌ها، ستون‌های نورانی، ابرهای حلقوی و معبد درخشان قله
 */
const ColossalLandmarkMesh: React.FC<ColossalLandmarkMeshProps> = ({
  landmark,
  position,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const fineDetailsRef = useRef<THREE.Group | null>(null);
  const cloudRingLowerRef = useRef<THREE.Group | null>(null);
  const cloudRingUpperRef = useRef<THREE.Group | null>(null);
  const crownOrbRef = useRef<THREE.Mesh | null>(null);

  const scaleFactor = Math.max(1.0, landmark.height / 9.2);
  const mountainPeakY = 10.6 * scaleFactor;
  const isSciFiSpire = landmark.shape === 'citadel' || landmark.shape === 'spire';
  const isPyramid = landmark.shape === 'pyramid';
  const isVolcano = landmark.shape === 'volcano';
  const isTree = landmark.shape === 'tree';

  const baseStoneColor = useMemo(
    () => (isVolcano ? '#322c36' : blendColor(landmark.primaryColor, '#1e293b', 0.52)),
    [isVolcano, landmark.primaryColor],
  );
  const peakSnowOrTrim = useMemo(() => {
    if (isVolcano) return '#c2410c';
    if (isSciFiSpire) return landmark.secondaryColor;
    if (isTree) return '#22c55e';
    return blendColor(landmark.secondaryColor, '#f8fafc', 0.55);
  }, [isVolcano, isSciFiSpire, isTree, landmark.secondaryColor]);

  // هندسه‌های تراش‌خورده کوه و یال‌های صخره‌ای با نویز چندلایه ریج و رنگ‌بندی ارتفاع/شیب (۰ Draw Call اضافه)
  const mountainGeometries = useMemo(() => {
    if (isSciFiSpire || isPyramid || isTree) return null;
    const mode = isVolcano ? 'volcano' : 'alpine';
    const seedNum = Array.from(landmark.name).reduce((acc, ch) => acc + ch.charCodeAt(0), 17);

    const buildCarvedCone = (radius: number, height: number, segR: number, segH: number, seed: number, strength: number) => {
      const geo = new THREE.ConeGeometry(radius, height, segR, segH);
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const colorArr = new Float32Array(posAttr.count * 3);
      displaceMountainConeVerticesInPlace(
        posAttr.array as Float32Array,
        colorArr,
        radius,
        height,
        seed,
        strength,
        { mode },
      );
      posAttr.needsUpdate = true;
      geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return geo;
    };

    const mainPeak = buildCarvedCone(8.4, mountainPeakY, 20, 8, seedNum, isVolcano ? 0.32 : 0.36);
    const ridgeSpecs = [
      { x: -5.4, z: 2.8, h: 6.2 * scaleFactor, r: 3.8, rot: 0.4, seed: seedNum + 11 },
      { x: 5.5, z: 2.4, h: 6.8 * scaleFactor, r: 4.1, rot: -0.3, seed: seedNum + 23 },
      { x: -4.6, z: -4.2, h: 7.4 * scaleFactor, r: 4.0, rot: 0.8, seed: seedNum + 37 },
      { x: 4.9, z: -4.1, h: 6.5 * scaleFactor, r: 3.7, rot: -0.7, seed: seedNum + 53 },
    ];
    const ridges = ridgeSpecs.map((spec) => ({
      ...spec,
      geometry: buildCarvedCone(spec.r, spec.h, 12, 5, spec.seed, 0.34),
    }));
    return { mainPeak, ridges };
  }, [isSciFiSpire, isPyramid, isTree, isVolcano, landmark.name, mountainPeakY, scaleFactor]);

  useEffect(() => {
    if (!mountainGeometries) return;
    return () => {
      mountainGeometries.mainPeak.dispose();
      for (let i = 0; i < mountainGeometries.ridges.length; i += 1) {
        mountainGeometries.ridges[i].geometry.dispose();
      }
    };
  }, [mountainGeometries]);

  useFrame((state) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (position[0] - fx) ** 2 + (position[2] - fz) ** 2;
    const maxRootDistSq = graphicsQuality === 'medium' ? 1100 * 1100 : 1550 * 1550;
    const maxDetailDistSq = graphicsQuality === 'medium' ? 620 * 620 : 880 * 880;

    const showRoot = distSq <= maxRootDistSq;
    const showDetails = showRoot && distSq <= maxDetailDistSq;

    if (rootRef.current && rootRef.current.visible !== showRoot) {
      rootRef.current.visible = showRoot;
    }
    if (fineDetailsRef.current && fineDetailsRef.current.visible !== showDetails) {
      fineDetailsRef.current.visible = showDetails;
    }
    if (!showRoot || prefersReducedMotion) return;

    const t = state.clock.elapsedTime;
    if (showDetails) {
      if (cloudRingLowerRef.current) {
        cloudRingLowerRef.current.rotation.y = t * 0.16;
      }
      if (cloudRingUpperRef.current) {
        cloudRingUpperRef.current.rotation.y = -t * 0.24;
      }
    }
    if (crownOrbRef.current) {
      crownOrbRef.current.position.y = mountainPeakY + 2.55 + Math.sin(t * 2.2) * 0.24;
      crownOrbRef.current.rotation.y = t * 0.9;
    }
  });

  const labelY = mountainPeakY + 4.3;

  return (
    <group ref={rootRef} position={position} scale={WORLD_LANDMARK_SCALE}>
      {/* برچسب شناور نام بنای عظیم */}
      <WorldHtml
        position={[0, labelY, 0]}
        center
        distanceFactor={340}
        zIndexRange={[10, 1]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          dir="rtl"
          className="pointer-events-none select-none whitespace-nowrap rounded-2xl bg-[#070b18]/95 border-2 border-amber-400/80 px-3.5 py-1.5 shadow-[0_8px_28px_rgba(250,204,21,0.35)] text-center"
        >
          <div className="flex items-center justify-center gap-1.5">
            <span className="text-sm" aria-hidden="true">
              {landmark.icon || '⛰️'}
            </span>
            <span className="text-xs sm:text-sm font-black text-amber-200">
              {landmark.name}
            </span>
          </div>
          <div className="text-[10px] font-semibold text-slate-300 mt-0.5">
            {landmark.subtitle}
          </div>
        </div>
      </WorldHtml>

      {/* سکوی سنگی پایه بنای عظیم با ریشه عمیق برای شیب زمین */}
      <mesh position={[0, -0.35, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[9.4, 11.8, 2.5, 12]} />
        <meshStandardMaterial color={baseStoneColor} roughness={0.92} metalness={0.08} />
      </mesh>

      {/* هاله نورانی پیرامون پایه بنا */}
      <mesh position={[0, 0.94, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 9.3, 40]} />
        <meshBasicMaterial color={landmark.auraColor} transparent opacity={0.55} />
      </mesh>

      {/* بخش بدنه اصلی بر اساس نوع بنای بذر */}
      <StaticMergedGroup
        batchKey={`colossal_${landmark.name}_${landmark.shape}_${Math.round(nightIntensity * 4)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="terrain_rock_cliff"
        metalPbrKind="metal_bronze_armor"
      >
      {isSciFiSpire ? (
        /* برج مداری سیتادل / ابرسازه علمی-تخیلی */
        <group>
          <mesh position={[0, mountainPeakY * 0.42, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.2, 5.4, mountainPeakY * 0.84, 8]} />
            <meshStandardMaterial color="#1e293b" roughness={0.38} metalness={0.68} />
          </mesh>
          <mesh position={[0, mountainPeakY * 0.72, 0]} castShadow>
            <cylinderGeometry args={[1.15, 2.3, mountainPeakY * 0.52, 8]} />
            <meshStandardMaterial color={landmark.primaryColor} roughness={0.3} metalness={0.72} />
          </mesh>
          {[0, 1, 2, 3].map((idx) => {
            const ang = (idx / 4) * Math.PI * 2 + Math.PI / 4;
            return (
              <group key={idx} position={[Math.cos(ang) * 4.8, 0.8, Math.sin(ang) * 4.8]}>
                <mesh position={[0, 3.6 * scaleFactor, 0]} castShadow>
                  <cylinderGeometry args={[0.35, 0.65, 7.2 * scaleFactor, 6]} />
                  <meshStandardMaterial color="#334155" roughness={0.42} metalness={0.65} />
                </mesh>
                <mesh position={[0, 7.4 * scaleFactor, 0]}>
                  <coneGeometry args={[0.45, 1.1, 6]} />
                  <meshStandardMaterial
                    color={landmark.auraColor}
                    emissive={landmark.auraColor}
                    emissiveIntensity={1.6}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      ) : isPyramid ? (
        /* هرم عظیم خورشیدی / زیگورات باستانی */
        <group>
          <mesh position={[0, mountainPeakY * 0.48, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
            <coneGeometry args={[8.8, mountainPeakY * 0.96, 4]} />
            <meshStandardMaterial color={landmark.primaryColor} roughness={0.74} metalness={0.18} />
          </mesh>
          <mesh position={[0, mountainPeakY * 0.85, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[2.7, mountainPeakY * 0.3, 4]} />
            <meshStandardMaterial
              color={landmark.secondaryColor}
              emissive={landmark.secondaryColor}
              emissiveIntensity={0.45}
              roughness={0.28}
              metalness={0.78}
            />
          </mesh>
        </group>
      ) : isTree ? (
        /* درخت کیهانی عظیم ایگدراسیل */
        <group>
          <mesh position={[0, mountainPeakY * 0.45, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.65, 3.8, mountainPeakY * 0.9, 10]} />
            <meshStandardMaterial color="#451a03" roughness={0.88} metalness={0.05} />
          </mesh>
          <mesh position={[0, mountainPeakY * 0.66, 0]} castShadow>
            <coneGeometry args={[6.8, 4.4 * scaleFactor, 9]} />
            <meshStandardMaterial color={peakSnowOrTrim} roughness={0.72} metalness={0.08} />
          </mesh>
          <mesh position={[0, mountainPeakY * 0.88, 0]} castShadow>
            <coneGeometry args={[4.8, 3.8 * scaleFactor, 9]} />
            <meshStandardMaterial
              color={landmark.secondaryColor}
              emissive={landmark.primaryColor}
              emissiveIntensity={0.25}
              roughness={0.62}
            />
          </mesh>
        </group>
      ) : (
        /* کوه باشکوه / آتشفشان / قله اساطیری با هندسه تراش‌خورده ریج و رنگ‌بندی طبیعی دامنه تا کلاهک برفی */
        <group>
          {mountainGeometries && (
            <>
              <mesh
                geometry={mountainGeometries.mainPeak}
                position={[0, mountainPeakY * 0.5, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial
                  color="#ffffff"
                  vertexColors
                  roughness={isVolcano ? 0.86 : 0.78}
                  metalness={0.08}
                />
              </mesh>
              {mountainGeometries.ridges.map((ridge, idx) => (
                <mesh
                  key={idx}
                  geometry={ridge.geometry}
                  position={[ridge.x, ridge.h * 0.5, ridge.z]}
                  rotation={[0, ridge.rot, 0]}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial
                    color={isVolcano ? '#e8d8d0' : '#edf2f7'}
                    vertexColors
                    roughness={0.86}
                    metalness={0.06}
                  />
                </mesh>
              ))}
            </>
          )}
        </group>
      )}
      </StaticMergedGroup>

      {/* ابرهای حلقوی چرخان و جزئیات معبد قله (با فاصله دور از دوربین مخفی می‌شود) */}
      <group ref={fineDetailsRef}>
        <group ref={cloudRingLowerRef} position={[0, mountainPeakY * 0.64, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[5.9, 0.36, 8, 32]} />
            <meshStandardMaterial
              color="#e2e8f0"
              emissive={landmark.auraColor}
              emissiveIntensity={0.28}
              transparent
              opacity={0.72}
              roughness={0.9}
            />
          </mesh>
          <mesh position={[0, 0.25, 0]} rotation={[Math.PI / 2 + 0.08, 0.1, 0]}>
            <torusGeometry args={[4.8, 0.26, 8, 28]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive={landmark.secondaryColor}
              emissiveIntensity={0.32}
              transparent
              opacity={0.62}
              roughness={0.88}
            />
          </mesh>
        </group>

        <group ref={cloudRingUpperRef} position={[0, mountainPeakY * 0.86, 0]}>
          <mesh rotation={[Math.PI / 2 - 0.06, 0, 0]}>
            <torusGeometry args={[3.7, 0.22, 8, 28]} />
            <meshStandardMaterial
              color={landmark.auraColor}
              emissive={landmark.auraColor}
              emissiveIntensity={0.85}
              transparent
              opacity={0.78}
              roughness={0.35}
            />
          </mesh>
        </group>

        {/* معبد درخشان و ستون‌های نورانی در نوک قله */}
        <group position={[0, mountainPeakY - 0.35, 0]}>
          <StaticMergedGroup
            batchKey={`colossal_temple_${landmark.name}_${landmark.shape}_${Math.round(nightIntensity * 4)}`}
            castShadow={graphicsQuality === 'high'}
            receiveShadow={graphicsQuality === 'high'}
            pbrQuality={graphicsQuality}
            mattePbrKind="building_adobe_stone"
            metalPbrKind="dome_turquoise_tile"
          >
          {/* سکوی مرمرین معبد قله */}
          <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.55, 2.95, 0.4, 12]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} metalness={0.28} />
          </mesh>

          {/* ۶ ستون نورانی پیرامون معبد قله */}
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const ang = (idx / 6) * Math.PI * 2;
            return (
              <group key={idx} position={[Math.cos(ang) * 1.95, 0.4, Math.sin(ang) * 1.95]}>
                <mesh position={[0, 0.95, 0]} castShadow>
                  <cylinderGeometry args={[0.16, 0.2, 1.9, 8]} />
                  <meshStandardMaterial
                    color="#f8fafc"
                    emissive={landmark.auraColor}
                    emissiveIntensity={0.32 + nightIntensity * 0.7}
                    roughness={0.28}
                    metalness={0.35}
                  />
                </mesh>
                <mesh position={[0, 1.96, 0]}>
                  <boxGeometry args={[0.42, 0.16, 0.42]} />
                  <meshStandardMaterial
                    color={landmark.secondaryColor}
                    emissive={landmark.secondaryColor}
                    emissiveIntensity={0.65 + nightIntensity * 0.95}
                  />
                </mesh>
              </group>
            );
          })}

          {/* سقف درخشان معبد قله */}
          <mesh position={[0, 2.45, 0]} castShadow>
            <coneGeometry args={[2.5, 1.1, 6]} />
            <meshStandardMaterial
              color={landmark.secondaryColor}
              emissive={landmark.auraColor}
              emissiveIntensity={0.65 + nightIntensity * 0.75}
              roughness={0.22}
              metalness={0.78}
            />
          </mesh>
          </StaticMergedGroup>
        </group>
      </group>

      {/* گوی نورانی و ستون نوری اوج بنا */}
      <mesh ref={crownOrbRef} position={[0, mountainPeakY + 2.55, 0]}>
        <octahedronGeometry args={[0.62, 0]} />
        <meshStandardMaterial
          color={landmark.auraColor}
          emissive={landmark.auraColor}
          emissiveIntensity={landmark.glowIntensity * (1.15 + nightIntensity * 0.85)}
          toneMapped={false}
        />
      </mesh>
      {graphicsQuality === 'high' && (
        <pointLight
          position={[0, mountainPeakY + 2.6, 0]}
          color={landmark.auraColor}
          intensity={2.6 + nightIntensity * 2.2}
          distance={340}
        />
      )}
    </group>
  );
};

export interface SpecializedCityBuildingProps {
  accentColor?: string;
  nightIntensity?: number;
  prefersReducedMotion?: boolean;
  graphicsQuality?: 'low' | 'medium' | 'high';
  isHighlighted?: boolean;
}

/**
 * آهنگری (Blacksmith Forge): کارگاه سنگی با کوره نارنجی نورانی، سندان، بشکه آب‌کاری و دودکش با دود سبک متحرک
 */
export const BlacksmithForgeMesh: React.FC<SpecializedCityBuildingProps> = ({
  nightIntensity = 0,
  prefersReducedMotion = false,
  graphicsQuality = 'high',
  isHighlighted = false,
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const hearthGlowRef = useRef<THREE.Mesh | null>(null);
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);
  const puffCount = graphicsQuality === 'low' ? 2 : graphicsQuality === 'medium' ? 3 : 4;
  const emberGlow = (isHighlighted ? 2.1 : 1.55) + nightIntensity * 1.45;
  const windowGlow = 0.3 + nightIntensity * 1.9;

  useFrame((state) => {
    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime;
    if (hearthGlowRef.current) {
      const flicker = 0.94 + Math.sin(t * 7.8) * 0.08 + Math.cos(t * 13.2) * 0.04;
      hearthGlowRef.current.scale.set(flicker, 0.92 + Math.sin(t * 9.4) * 0.1, flicker);
    }
    for (let i = 0; i < puffCount; i += 1) {
      const puff = smokeRefs.current[i];
      if (!puff) continue;
      const cycle = ((t * 0.42 + i / puffCount) % 1);
      puff.position.set(
        0.31 + Math.sin(t * 1.4 + i * 1.7) * (0.04 + cycle * 0.11),
        1.14 + cycle * 0.62,
        -0.16 + Math.cos(t * 1.1 + i * 1.3) * (0.03 + cycle * 0.08),
      );
      const s = 0.55 + Math.sin(cycle * Math.PI) * 0.85;
      puff.scale.setScalar(s);
    }
  });

  return (
    <StaticMergedGroup
      batchKey={`forge_${Math.round(nightIntensity * 4)}_${isHighlighted ? 1 : 0}`}
      castShadow={graphicsQuality === 'high'}
      receiveShadow={graphicsQuality === 'high'}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
    >
      {/* سکوی سنگی کارگاه */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.16, 0.1, 1.02]} />
        <meshStandardMaterial color="#475569" roughness={0.9} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.06, 0.04, 0.92]} />
        <meshStandardMaterial color="#64748b" roughness={0.86} metalness={0.16} />
      </mesh>

      {/* بدنه اصلی کارگاه سنگی */}
      <mesh position={[-0.08, 0.36, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[0.8, 0.48, 0.66]} />
        <meshStandardMaterial color="#57534e" roughness={0.88} metalness={0.12} />
      </mesh>
      {/* تیرک‌های چوبی تیره گوشه‌ها */}
      {[
        [-0.47, -0.38],
        [0.31, -0.38],
        [-0.47, 0.26],
        [0.31, 0.26],
      ].map(([cx, cz], i) => (
        <mesh key={`forge_post_${i}`} position={[cx, 0.36, cz]} castShadow>
          <boxGeometry args={[0.06, 0.5, 0.06]} />
          <meshStandardMaterial color="#3f2e21" roughness={0.78} />
        </mesh>
      ))}

      {/* سقف شیروانی سنگی-تیره با تیرک آهنی */}
      <mesh
        geometry={roofGeo}
        position={[-0.08, 0.61, -0.06]}
        scale={[0.92, 0.68, 0.78]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#292524" roughness={0.62} metalness={0.28} />
      </mesh>
      <mesh position={[-0.08, 0.95, -0.06]}>
        <boxGeometry args={[0.06, 0.05, 0.86]} />
        <meshStandardMaterial color="#52525b" roughness={0.45} metalness={0.55} />
      </mesh>

      {/* کوره سنگی قوسی با آتش نارنجی نورانی */}
      <group position={[0.31, 0.12, -0.14]}>
        <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.32, 0.52, 0.38]} />
          <meshStandardMaterial color="#44403c" roughness={0.9} metalness={0.14} />
        </mesh>
        <mesh geometry={archGeo} position={[0, 0.04, 0.19]} scale={[0.14, 0.22, 0.12]} castShadow>
          <meshStandardMaterial color="#292524" roughness={0.85} />
        </mesh>
        {/* زغال‌ها و شعله درخشان دهانه کوره */}
        <mesh ref={hearthGlowRef} position={[0, 0.16, 0.175]} userData={{ noBatch: true }}>
          <dodecahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial
            color="#fb923c"
            emissive="#f97316"
            emissiveIntensity={emberGlow}
            toneMapped={false}
          />
        </mesh>
        {/* دودکش بلند سنگی */}
        <mesh position={[0, 0.72, -0.02]} castShadow receiveShadow>
          <boxGeometry args={[0.21, 0.52, 0.21]} />
          <meshStandardMaterial color="#44403c" roughness={0.88} metalness={0.14} />
        </mesh>
        <mesh position={[0, 0.99, -0.02]}>
          <boxGeometry args={[0.27, 0.055, 0.27]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.45} />
        </mesh>
      </group>

      {/* دود سبک و متحرک از دودکش */}
      {!prefersReducedMotion &&
        Array.from({ length: puffCount }, (_, idx) => (
          <mesh
            key={`forge_smoke_${idx}`}
            ref={(el) => {
              smokeRefs.current[idx] = el;
            }}
            position={[0.31, 1.2 + idx * 0.16, -0.16]}
            userData={{ noBatch: true }}
          >
            <dodecahedronGeometry args={[0.085, 0]} />
            <meshStandardMaterial
              color="#cbd5e1"
              roughness={0.95}
              transparent
              opacity={0.46}
              depthWrite={false}
            />
          </mesh>
        ))}

      {/* سایبان باز جلو کارگاه + سندان آهنی + شمش گداخته + بشکه آب‌کاری */}
      <group position={[-0.08, 0.12, 0.36]}>
        <mesh position={[0, 0.39, 0]} rotation={[0.28, 0, 0]} castShadow>
          <boxGeometry args={[0.78, 0.04, 0.34]} />
          <meshStandardMaterial color="#3f2e21" roughness={0.78} />
        </mesh>
        {[-0.34, 0.34].map((px, i) => (
          <mesh key={`awning_p_${i}`} position={[px, 0.19, 0.12]} castShadow>
            <cylinderGeometry args={[0.025, 0.028, 0.38, 6]} />
            <meshStandardMaterial color="#451a03" roughness={0.82} />
          </mesh>
        ))}
        {/* سندان آهنی */}
        <group position={[0.06, 0, 0.02]}>
          <mesh position={[0, 0.06, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.095, 0.12, 6]} />
            <meshStandardMaterial color="#78350f" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.15, 0]} castShadow>
            <boxGeometry args={[0.17, 0.07, 0.09]} />
            <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.82} />
          </mesh>
          {/* شمش گداخته روی سندان */}
          <mesh position={[0, 0.195, 0]}>
            <boxGeometry args={[0.09, 0.022, 0.036]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f97316"
              emissiveIntensity={emberGlow}
              toneMapped={false}
            />
          </mesh>
        </group>
        {/* بشکه آب‌کاری */}
        <group position={[-0.22, 0, 0.02]}>
          <mesh position={[0, 0.09, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.068, 0.18, 8]} />
            <meshStandardMaterial color="#78350f" roughness={0.84} />
          </mesh>
          <mesh position={[0, 0.175, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.065, 8]} />
            <meshStandardMaterial color="#0284c7" roughness={0.2} metalness={0.3} />
          </mesh>
        </group>
      </group>

      {/* پنجره گرم کارگاه */}
      <mesh position={[-0.28, 0.38, 0.28]}>
        <boxGeometry args={[0.17, 0.16, 0.03]} />
        <meshStandardMaterial
          color="#fdba74"
          emissive="#ea580c"
          emissiveIntensity={windowGlow}
          toneMapped={nightIntensity < 0.25}
        />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * نانوایی (Bakery): گنبد تنور آجری با دهانه گرم و نورانی، سایبان چوبی و پیشخوان نان‌های طلایی
 */
export const BakeryBuildingMesh: React.FC<SpecializedCityBuildingProps> = ({
  accentColor = '#d97706',
  nightIntensity = 0,
  prefersReducedMotion = false,
  graphicsQuality = 'high',
  isHighlighted = false,
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const ovenFireRef = useRef<THREE.Mesh | null>(null);
  const ovenGlow = (isHighlighted ? 2.0 : 1.45) + nightIntensity * 1.45;
  const windowGlow = 0.28 + nightIntensity * 1.95;

  useFrame((state) => {
    if (prefersReducedMotion || !ovenFireRef.current) return;
    const t = state.clock.elapsedTime;
    const pulse = 0.94 + Math.sin(t * 6.4) * 0.08;
    ovenFireRef.current.scale.set(pulse, 0.96 + Math.cos(t * 7.2) * 0.07, 1);
  });

  return (
    <StaticMergedGroup
      batchKey={`bakery_${accentColor}_${Math.round(nightIntensity * 4)}_${isHighlighted ? 1 : 0}`}
      castShadow={graphicsQuality === 'high'}
      receiveShadow={graphicsQuality === 'high'}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
    >
      {/* سکوی گرم ماسه‌سنگی */}
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.12, 0.09, 0.98]} />
        <meshStandardMaterial color="#a8a29e" roughness={0.88} metalness={0.08} />
      </mesh>

      {/* بدنه دنج گچ گرم و آجرپایه */}
      <mesh position={[-0.12, 0.22, -0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.72, 0.26, 0.64]} />
        <meshStandardMaterial color="#b45309" roughness={0.85} metalness={0.06} />
      </mesh>
      <mesh position={[-0.12, 0.46, -0.04]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.26, 0.62]} />
        <meshStandardMaterial color="#f5ebd6" roughness={0.78} metalness={0.04} />
      </mesh>
      {/* قاب چوبی نما */}
      <mesh position={[-0.12, 0.59, -0.04]} castShadow>
        <boxGeometry args={[0.76, 0.04, 0.68]} />
        <meshStandardMaterial color="#78350f" roughness={0.74} />
      </mesh>

      {/* سقف شیروانی سفالی گرم */}
      <mesh
        geometry={roofGeo}
        position={[-0.12, 0.61, -0.04]}
        scale={[0.84, 0.62, 0.74]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#b94a2c" roughness={0.58} metalness={0.12} />
      </mesh>

      {/* گنبد تنور آجری با فضای درونی نارنجی نورانی */}
      <group position={[0.34, 0.09, -0.02]}>
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.23, 0.25, 0.28, 10]} />
          <meshStandardMaterial color="#a16207" roughness={0.88} />
        </mesh>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <sphereGeometry args={[0.23, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshStandardMaterial color="#c2410c" roughness={0.76} metalness={0.08} />
        </mesh>
        {/* دودکش کوچک تنور */}
        <mesh position={[0, 0.54, -0.04]} castShadow>
          <cylinderGeometry args={[0.05, 0.065, 0.22, 8]} />
          <meshStandardMaterial color="#9a3412" roughness={0.82} />
        </mesh>
        {/* دهانه نورانی تنور */}
        <mesh position={[0, 0.24, 0.215]}>
          <boxGeometry args={[0.17, 0.15, 0.05]} />
          <meshStandardMaterial color="#451a03" roughness={0.85} />
        </mesh>
        <mesh ref={ovenFireRef} position={[0, 0.235, 0.225]} userData={{ noBatch: true }}>
          <boxGeometry args={[0.12, 0.1, 0.04]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f97316"
            emissiveIntensity={ovenGlow}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* سایبان چوبی راه‌راه جلو و پیشخوان فروش نان */}
      <group position={[-0.12, 0.09, 0.39]}>
        <mesh position={[0, 0.36, 0.04]} rotation={[0.36, 0, 0]} castShadow>
          <boxGeometry args={[0.68, 0.036, 0.32]} />
          <meshStandardMaterial color="#92400e" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.375, 0.04]} rotation={[0.36, 0, 0]}>
          <boxGeometry args={[0.32, 0.038, 0.33]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.65} />
        </mesh>
        {[-0.3, 0.3].map((px, i) => (
          <mesh key={`bak_post_${i}`} position={[px, 0.17, 0.15]} castShadow>
            <cylinderGeometry args={[0.02, 0.024, 0.34, 6]} />
            <meshStandardMaterial color="#78350f" roughness={0.8} />
          </mesh>
        ))}
        {/* پیشخوان نمایش نان‌های تازه */}
        <mesh position={[0, 0.1, 0.06]} castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.18, 0.18]} />
          <meshStandardMaterial color="#78350f" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.195, 0.06]}>
          <boxGeometry args={[0.58, 0.024, 0.2]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.7} />
        </mesh>
        {[-0.16, 0, 0.16].map((lx, i) => (
          <mesh key={`loaf_${i}`} position={[lx, 0.23, 0.06]} scale={[1.15, 0.72, 0.85]} castShadow>
            <dodecahedronGeometry args={[0.048, 0]} />
            <meshStandardMaterial color={i === 1 ? '#f59e0b' : '#d97706'} roughness={0.65} />
          </mesh>
        ))}
      </group>

      {/* پنجره گرم ویترین + تابلو صنف نانوایی */}
      <mesh position={[-0.12, 0.46, 0.28]}>
        <boxGeometry args={[0.26, 0.15, 0.03]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fbbf24"
          emissiveIntensity={windowGlow}
          toneMapped={nightIntensity < 0.25}
        />
      </mesh>
      <mesh position={[-0.44, 0.44, 0.32]}>
        <boxGeometry args={[0.12, 0.14, 0.025]} />
        <meshStandardMaterial color={accentColor} roughness={0.55} />
      </mesh>
    </StaticMergedGroup>
  );
};

/**
 * مدرسه (School): عمارت حیاط‌دار با سقف شیروانی، برج ناقوس، پرچم مدرسه و پنجره‌های روشن و گرم
 */
export const SchoolBuildingMesh: React.FC<SpecializedCityBuildingProps> = ({
  accentColor = '#38bdf8',
  nightIntensity = 0,
  prefersReducedMotion = false,
  graphicsQuality = 'high',
  isHighlighted = false,
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const bellRef = useRef<THREE.Mesh | null>(null);
  const windowGlow = (isHighlighted ? 0.85 : 0.45) + nightIntensity * 2.1;

  useFrame((state) => {
    if (prefersReducedMotion || !bellRef.current) return;
    bellRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 2.2) * 0.14;
  });

  return (
    <StaticMergedGroup
      batchKey={`school_${accentColor}_${Math.round(nightIntensity * 4)}_${isHighlighted ? 1 : 0}`}
      castShadow={graphicsQuality === 'high'}
      receiveShadow={graphicsQuality === 'high'}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="metal_bronze_armor"
    >
      {/* حیاط سنگی پلکانی مدرسه */}
      <mesh position={[0, 0.04, 0.06]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 0.08, 1.12]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.86} metalness={0.08} />
      </mesh>
      {/* ستونک‌های کوتاه نرده حیاط */}
      {[
        [-0.56, 0.56],
        [-0.24, 0.56],
        [0.24, 0.56],
        [0.56, 0.56],
      ].map(([px, pz], i) => (
        <mesh key={`yard_post_${i}`} position={[px, 0.15, pz]} castShadow>
          <boxGeometry args={[0.065, 0.15, 0.065]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.8} />
        </mesh>
      ))}

      {/* تالار اصلی مدرسه */}
      <mesh position={[0, 0.34, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[0.96, 0.52, 0.64]} />
        <meshStandardMaterial color="#f8f1dc" roughness={0.76} metalness={0.05} />
      </mesh>
      {/* ستونک‌های چوبی نما */}
      {[-0.47, -0.18, 0.18, 0.47].map((tx, i) => (
        <mesh key={`sch_trim_${i}`} position={[tx, 0.34, 0.265]} castShadow>
          <boxGeometry args={[0.045, 0.53, 0.035]} />
          <meshStandardMaterial color="#7c4a2d" roughness={0.72} />
        </mesh>
      ))}
      <mesh position={[0, 0.61, -0.06]} castShadow>
        <boxGeometry args={[1.04, 0.045, 0.72]} />
        <meshStandardMaterial color="#7c4a2d" roughness={0.7} />
      </mesh>

      {/* سقف شیروانی */}
      <mesh
        geometry={roofGeo}
        position={[0, 0.63, -0.06]}
        scale={[1.08, 0.68, 0.78]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#3b6998" roughness={0.5} metalness={0.18} />
      </mesh>

      {/* برج ناقوس مرکزی با ناقوس برنجی */}
      <group position={[0, 0.94, 0.06]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <boxGeometry args={[0.26, 0.08, 0.26]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
        </mesh>
        {[
          [-0.09, -0.09],
          [0.09, -0.09],
          [-0.09, 0.09],
          [0.09, 0.09],
        ].map(([bx, bz], i) => (
          <mesh key={`belfry_${i}`} position={[bx, 0.17, bz]} castShadow>
            <boxGeometry args={[0.032, 0.2, 0.032]} />
            <meshStandardMaterial color="#7c4a2d" roughness={0.72} />
          </mesh>
        ))}
        <mesh ref={bellRef} position={[0, 0.17, 0]} castShadow userData={{ noBatch: true }}>
          <coneGeometry args={[0.055, 0.1, 8]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.78} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
          <coneGeometry args={[0.2, 0.18, 4]} />
          <meshStandardMaterial color="#2c4e73" roughness={0.48} metalness={0.22} />
        </mesh>
      </group>

      {/* درگاه ورودی مدرسه */}
      <group position={[0, 0.08, 0.27]}>
        <mesh geometry={archGeo} scale={[0.13, 0.22, 0.12]} castShadow>
          <meshStandardMaterial color="#94a3b8" roughness={0.76} />
        </mesh>
        <mesh position={[0, 0.12, -0.005]}>
          <boxGeometry args={[0.16, 0.23, 0.03]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.78} />
        </mesh>
      </group>

      {/* پنجره‌های روشن و گرم مدرسه */}
      {[-0.32, 0.32].map((wx, i) => (
        <group key={`sch_fwin_${i}`} position={[wx, 0.36, 0.268]}>
          <mesh>
            <boxGeometry args={[0.18, 0.2, 0.025]} />
            <meshStandardMaterial color="#7c4a2d" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <boxGeometry args={[0.14, 0.16, 0.02]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#fbbf24"
              emissiveIntensity={windowGlow}
              toneMapped={nightIntensity < 0.2}
            />
          </mesh>
        </group>
      ))}
      {[-0.488, 0.488].map((sx, i) => (
        <mesh key={`sch_swin_${i}`} position={[sx, 0.36, -0.06]}>
          <boxGeometry args={[0.025, 0.17, 0.28]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#fbbf24"
            emissiveIntensity={windowGlow}
            toneMapped={nightIntensity < 0.2}
          />
        </mesh>
      ))}

      {/* میله پرچم حیاط مدرسه */}
      <group position={[-0.46, 0.08, 0.44]}>
        <mesh position={[0, 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.018, 0.72, 6]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.65} />
        </mesh>
        <mesh position={[0.11, 0.62, 0]} castShadow>
          <boxGeometry args={[0.2, 0.12, 0.018]} />
          <meshStandardMaterial color={accentColor} roughness={0.5} />
        </mesh>
      </group>
    </StaticMergedGroup>
  );
};

/**
 * دانشگاه / آکادمی (University / Academy): تالار ستون‌دار باشکوه با گنبد دوطبقه و جزئیات فیروزه‌ای/طلایی علم
 */
export const UniversityAcademyMesh: React.FC<SpecializedCityBuildingProps> = ({
  accentColor = '#38bdf8',
  nightIntensity = 0,
  prefersReducedMotion = false,
  graphicsQuality = 'high',
  isHighlighted = false,
}) => {
  const pillarGeo = useMemo(() => getFlutedPillarGeometry(), []);
  const domeGeo = useMemo(() => getGrandDomeGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const orbRef = useRef<THREE.Mesh | null>(null);
  const cyanGlow = (isHighlighted ? 1.7 : 1.05) + nightIntensity * 1.45;
  const warmWindowGlow = 0.28 + nightIntensity * 1.9;

  useFrame((state) => {
    if (prefersReducedMotion || !orbRef.current) return;
    const t = state.clock.elapsedTime;
    orbRef.current.rotation.y = t * 1.15;
    orbRef.current.position.y = 1.66 + Math.sin(t * 2.2) * 0.035;
  });

  return (
    <StaticMergedGroup
      batchKey={`university_${accentColor}_${graphicsQuality}_${Math.round(nightIntensity * 4)}_${isHighlighted ? 1 : 0}`}
      castShadow={graphicsQuality === 'high'}
      receiveShadow={graphicsQuality === 'high'}
      pbrQuality={graphicsQuality}
      mattePbrKind="building_adobe_stone"
      metalPbrKind="dome_turquoise_tile"
    >
      {/* سکوی مرمری دوطبقه + پلکان ورودی */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 0.12, 1.24]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.78} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.16, 0.08, 1.06]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.68} metalness={0.16} />
      </mesh>
      <mesh position={[0, 0.09, 0.62]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.1, 0.16]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.76} />
      </mesh>

      {/* تالار اصلی مرمرین آکادمی */}
      <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.56, 0.84]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.62} metalness={0.1} />
      </mesh>

      {/* رواق ستون‌های شیاردار نما و گوشه‌ها */}
      {[
        [-0.48, 0.44],
        [-0.18, 0.44],
        [0.18, 0.44],
        [0.48, 0.44],
        [-0.48, -0.44],
        [0.48, -0.44],
      ].map(([px, pz], i) => (
        <mesh
          key={`uni_pillar_${i}`}
          geometry={pillarGeo}
          position={[px, 0.19, pz]}
          scale={[0.095, 0.56, 0.095]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#f1f5f9" roughness={0.5} metalness={0.22} />
        </mesh>
      ))}

      {/* سردر قوسی + کتیبه طلایی-فیروزه‌ای */}
      <mesh geometry={archGeo} position={[0, 0.19, 0.43]} scale={[0.16, 0.28, 0.12]} castShadow>
        <meshStandardMaterial color="#cbd5e1" roughness={0.6} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.34, 0.425]}>
        <boxGeometry args={[0.18, 0.24, 0.03]} />
        <meshStandardMaterial
          color="#bae6fd"
          emissive={accentColor}
          emissiveIntensity={cyanGlow * 0.72}
          toneMapped={nightIntensity < 0.25}
        />
      </mesh>

      {/* قرنیز طبقه همکف با نوار طلایی */}
      <mesh position={[0, 0.77, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.12, 0.08, 1.02]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.55} metalness={0.24} />
      </mesh>
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[1.08, 0.03, 0.98]} />
        <meshStandardMaterial color="#eab308" roughness={0.32} metalness={0.72} />
      </mesh>

      {/* طبقه دوم هشت‌ضلعی (Rotunda Drum) با نورپردازی علمی فیروزه‌ای */}
      <mesh position={[0, 0.97, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.46, 0.28, 8]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.58} metalness={0.18} />
      </mesh>
      {graphicsQuality !== 'low' && (
        <mesh position={[0, 0.98, 0]}>
          <cylinderGeometry args={[0.445, 0.445, 0.06, 8]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={cyanGlow}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* گنبد رگه‌دار باشکوه آکادمی */}
      <mesh geometry={domeGeo} position={[0, 1.09, 0]} scale={[0.44, 0.44, 0.44]} castShadow>
        <meshStandardMaterial color="#1d4ed8" roughness={0.32} metalness={0.52} />
      </mesh>
      {/* نوار طلایی پایه گنبد */}
      <mesh position={[0, 1.11, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
        <torusGeometry args={[0.43, 0.025, 6, 16]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.3} metalness={0.78} />
      </mesh>

      {/* گوی علمی درخشان بر فراز گنبد */}
      <mesh ref={orbRef} position={[0, 1.66, 0]} castShadow userData={{ noBatch: true }}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color="#7dd3fc"
          emissive="#38bdf8"
          emissiveIntensity={cyanGlow}
          roughness={0.18}
          metalness={0.55}
          toneMapped={false}
        />
      </mesh>

      {/* پنجره‌های گرم کتابخانه طرفین */}
      {[-0.47, 0.47].map((sx, i) => (
        <mesh key={`uni_win_${i}`} position={[sx, 0.45, 0]}>
          <boxGeometry args={[0.028, 0.24, 0.34]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={warmWindowGlow}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      ))}
    </StaticMergedGroup>
  );
};

interface NativeCityBuildingsProps {
  city: NativeCitySpec;
  style: CityArchitectureStyle;
  isLocked: boolean;
  accentOverride?: string;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  graphicsQuality?: GraphicsQualityMode;
  getLocalPlacement: (
    lx: number,
    lz: number,
    localFootprint?: number,
  ) => { floorY: number; foundationH: number };
}

/**
 * مشعل دروازه شهر بومی با پایه سنگی/آهنی و شعله نارنجی emissive
 */
const CityGateTorchMesh: React.FC<{
  position: [number, number, number];
  nightIntensity: number;
  withLight?: boolean;
  graphicsQuality?: GraphicsQualityMode;
}> = ({ position, nightIntensity, withLight = false, graphicsQuality = 'high' }) => {
  const torchFlameIntensity = 1.35 + nightIntensity * 1.45;
  return (
    <group position={position}>
      <StaticMergedGroup
        batchKey={`gate_torch_${graphicsQuality}_${Math.round(nightIntensity * 4)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="building_adobe_stone"
        metalPbrKind="metal_bronze_armor"
      >
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.22, 0.16, 0.22]} />
        <meshStandardMaterial color="#475569" roughness={0.88} metalness={0.18} />
      </mesh>
      <mesh position={[0, 0.44, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.055, 0.62, 6]} />
        <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.065, 0.11, 6]} />
        <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.62} />
      </mesh>
      <mesh position={[0, 0.94, 0]}>
        <coneGeometry args={[0.095, 0.24, 6]} />
        <meshStandardMaterial
          color="#fb923c"
          emissive="#f97316"
          emissiveIntensity={torchFlameIntensity}
          roughness={0.25}
          toneMapped={false}
        />
      </mesh>
      {graphicsQuality === 'high' && (
        <mesh position={[0, 0.9, 0]}>
          <coneGeometry args={[0.05, 0.15, 5]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#fb923c"
            emissiveIntensity={torchFlameIntensity + 0.35}
            toneMapped={false}
          />
        </mesh>
      )}
      </StaticMergedGroup>
      {withLight && graphicsQuality === 'high' && (
        <pointLight
          position={[0, 1.08, 0]}
          color="#fb923c"
          intensity={0.95 + nightIntensity * 1.35}
          distance={70}
        />
      )}
    </group>
  );
};

/**
 * برجک دیده‌بانی گوشه شهر بومی با پرچم رنگی کوچک (فقط Box، Cylinder و Cone)
 */
const CityCornerWatchtowerMesh: React.FC<{
  position: [number, number, number];
  foundationHeight: number;
  style: CityArchitectureStyle;
  accentColor: string;
  flagColor: string;
  nightIntensity: number;
  graphicsQuality?: GraphicsQualityMode;
}> = ({
  position,
  foundationHeight,
  style,
  accentColor,
  flagColor,
  nightIntensity,
  graphicsQuality = 'high',
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(style === 'sylvan'), [style]);
  const domeGeo = useMemo(() => getGrandDomeGeometry(style === 'scifi'), [style]);
  const isGabled = style === 'fortress' || style === 'sylvan';
  const isSciFi = style === 'scifi';

  return (
    <group position={position}>
      <StaticMergedGroup
        batchKey={`wt_${style}_${accentColor}_${flagColor}_${Math.round(foundationHeight * 2)}_${Math.round(nightIntensity * 4)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="building_adobe_stone"
        metalPbrKind="metal_bronze_armor"
      >
      {/* سکوی سنگی زیر برجک برای قفل شدن روی شیب */}
      <mesh position={[0, -foundationHeight * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.5, Math.max(0.24, foundationHeight), 8]} />
        <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.28, 0.36, 1.24, 8]} />
        <meshStandardMaterial
          color={isSciFi ? '#1e293b' : '#334155'}
          roughness={isSciFi ? 0.36 : 0.78}
          metalness={isSciFi ? 0.62 : 0.22}
        />
      </mesh>
      <mesh position={[0, 1.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.14, 0.78]} />
        <meshStandardMaterial color="#64748b" roughness={0.72} metalness={0.24} />
      </mesh>
      {[
        [-0.26, -0.26],
        [0.26, -0.26],
        [-0.26, 0.26],
        [0.26, 0.26],
      ].map(([px, pz], idx) => (
        <mesh key={idx} position={[px, 1.48, pz]} castShadow>
          <cylinderGeometry args={[0.032, 0.032, 0.3, 6]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.35} />
        </mesh>
      ))}
      {isGabled ? (
        <mesh geometry={roofGeo} position={[0, 1.62, 0]} scale={[0.78, 0.72, 0.78]} castShadow>
          <meshStandardMaterial color={accentColor} roughness={0.55} metalness={0.2} />
        </mesh>
      ) : (
        <mesh geometry={domeGeo} position={[0, 1.62, 0]} scale={[0.36, 0.42, 0.36]} castShadow>
          <meshStandardMaterial
            color={accentColor}
            emissive={isSciFi ? accentColor : '#000000'}
            emissiveIntensity={isSciFi ? 0.55 + nightIntensity * 0.6 : 0}
            roughness={0.32}
            metalness={0.55}
          />
        </mesh>
      )}
      <mesh position={[0, 2.22, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.024, 0.46, 6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.65} />
      </mesh>
      <mesh position={[0.16, 2.34, 0]} castShadow>
        <boxGeometry args={[0.3, 0.17, 0.03]} />
        <meshStandardMaterial
          color={flagColor}
          emissive={flagColor}
          emissiveIntensity={0.4 + nightIntensity * 0.4}
          roughness={0.45}
        />
      </mesh>
      </StaticMergedGroup>
    </group>
  );
};

/**
 * دروازه باشکوه شهر بومی با طاق سنگی/تکنولوژیک و برجک‌های دوقلو
 */
const NativeCityGatehouse: React.FC<{
  position: [number, number, number];
  foundationHeight: number;
  style: CityArchitectureStyle;
  bannerColor: string;
  trimColor: string;
  nightIntensity: number;
  graphicsQuality: GraphicsQualityMode;
}> = ({ position, foundationHeight, style, bannerColor, trimColor, nightIntensity, graphicsQuality }) => {
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const roofGeo = useMemo(() => getGabledRoofGeometry(style === 'sylvan'), [style]);
  const isSciFi = style === 'scifi';
  const isGabled = style === 'fortress' || style === 'sylvan';

  return (
    <group position={position}>
      <StaticMergedGroup
        batchKey={`gatehouse_${style}_${bannerColor}_${trimColor}_${Math.round(foundationHeight * 2)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="building_adobe_stone"
        metalPbrKind="metal_bronze_armor"
      >
      {/* سکوی سنگی زیر دروازه */}
      <mesh position={[0, -foundationHeight * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.35, Math.max(0.24, foundationHeight), 0.78]} />
        <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.14} />
      </mesh>
      <mesh geometry={archGeo} position={[0, 0, 0]} scale={[0.74, 0.92, 0.72]} castShadow receiveShadow>
        <meshStandardMaterial
          color={isSciFi ? '#1e293b' : '#475569'}
          roughness={isSciFi ? 0.35 : 0.78}
          metalness={isSciFi ? 0.65 : 0.2}
        />
      </mesh>
      <mesh position={[0, 1.18, 0]} castShadow>
        <boxGeometry args={[1.92, 0.16, 0.5]} />
        <meshStandardMaterial color={bannerColor} roughness={0.48} metalness={0.32} />
      </mesh>
      {[-0.86, 0.86].map((gx, idx) => (
        <group key={idx} position={[gx, 0, 0]}>
          <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.26, 0.32, 1.5, 8]} />
            <meshStandardMaterial
              color={isSciFi ? '#334155' : '#475569'}
              roughness={isSciFi ? 0.35 : 0.75}
              metalness={isSciFi ? 0.62 : 0.22}
            />
          </mesh>
          {isGabled ? (
            <mesh geometry={roofGeo} position={[0, 1.5, 0]} scale={[0.62, 0.64, 0.62]} castShadow>
              <meshStandardMaterial color={bannerColor} roughness={0.55} />
            </mesh>
          ) : (
            <mesh position={[0, 1.72, 0]} castShadow>
              <coneGeometry args={[0.42, 0.46, 8]} />
              <meshStandardMaterial color={trimColor} roughness={0.35} metalness={0.55} />
            </mesh>
          )}
        </group>
      ))}
      </StaticMergedGroup>
      <CityGateTorchMesh
        position={[-1.16, 0, 0.26]}
        nightIntensity={nightIntensity}
        withLight
        graphicsQuality={graphicsQuality}
      />
      <CityGateTorchMesh
        position={[1.16, 0, 0.26]}
        nightIntensity={nightIntensity}
        graphicsQuality={graphicsQuality}
      />
    </group>
  );
};

/**
 * رندر انبوه دیوارهای دفاعی دوازده‌ضلعی، کنگره‌های سنگی، ستون‌ها، مشعل‌ها و سنگفرش شهر بومی با InstancedMesh
 */
const NativeCityInstancedPerimeter: React.FC<{
  style: CityArchitectureStyle;
  accentColor: string;
  nightIntensity: number;
  wallSegments: ReadonlyArray<PolygonalWallSegmentSpec>;
  getLocalPlacement: (
    lx: number,
    lz: number,
    localFootprint?: number,
  ) => { floorY: number; foundationH: number };
}> = ({ style, accentColor, nightIntensity, wallSegments, getLocalPlacement }) => {
  const cobbleRef = useRef<THREE.InstancedMesh | null>(null);
  const wallRef = useRef<THREE.InstancedMesh | null>(null);
  const merlonRef = useRef<THREE.InstancedMesh | null>(null);
  const pillarRef = useRef<THREE.InstancedMesh | null>(null);
  const torchStandRef = useRef<THREE.InstancedMesh | null>(null);
  const torchFlameRef = useRef<THREE.InstancedMesh | null>(null);

  const merlonGeo = useMemo(() => getMerlonGeometry(), []);
  const pillarGeo = useMemo(() => getFlutedPillarGeometry(), []);

  const layout = useMemo(() => {
    const cobbles: Array<{ x: number; y: number; z: number; sx: number; sz: number; ry: number; color: string }> = [];
    const walls: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; color: string }> = [];
    const merlons: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; color: string }> = [];
    const pillars: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; color: string }> = [];
    const torches: Array<{ x: number; y: number; z: number }> = [];

    const isSciFi = style === 'scifi';
    const isForge = style === 'forge';
    const isTemple = style === 'temple';
    const wallTone = isSciFi ? '#1e293b' : isForge ? '#292524' : isTemple ? '#e2e8f0' : '#475569';
    const merlonTone = isSciFi ? accentColor : isForge ? '#57534e' : isTemple ? '#f8fafc' : '#64748b';
    const pillarTone = isTemple ? '#f8fafc' : isSciFi ? '#38bdf8' : '#cbd5e1';

    for (let p = -2.85; p <= 3.15; p += 0.56) {
      if (Math.abs(p) < 0.72) continue;
      const gNS = getLocalPlacement(0, p, 0.25);
      cobbles.push({
        x: 0,
        y: gNS.floorY + 0.015,
        z: p,
        sx: 0.44,
        sz: 0.42,
        ry: 0,
        color: Math.round(p * 10) % 2 === 0 ? '#64748b' : '#475569',
      });
      if (Math.abs(p) <= 2.65) {
        const gEW = getLocalPlacement(p, 0, 0.25);
        cobbles.push({
          x: p,
          y: gEW.floorY + 0.015,
          z: 0,
          sx: 0.42,
          sz: 0.44,
          ry: 0,
          color: Math.round(p * 10) % 2 === 0 ? '#475569' : '#94a3b8',
        });
      }
    }

    wallSegments.forEach((seg) => {
      const sample = getLocalPlacement(seg.x, seg.z, Math.max(0.35, seg.length * 0.4));
      const totalH = seg.height + sample.foundationH;
      const centerY = sample.floorY + seg.height * 0.5 - sample.foundationH * 0.5;
      walls.push({
        x: seg.x,
        y: centerY,
        z: seg.z,
        sx: seg.length,
        sy: totalH,
        sz: seg.thickness,
        ry: seg.rotationY,
        color: wallTone,
      });

      const dirX = Math.cos(-seg.rotationY);
      const dirZ = Math.sin(-seg.rotationY);
      const merlonCount = Math.max(2, Math.floor(seg.length / 0.46));
      for (let m = 0; m < merlonCount; m += 1) {
        const t = ((m + 0.5) / merlonCount - 0.5) * (seg.length * 0.82);
        merlons.push({
          x: seg.x + dirX * t,
          y: sample.floorY + seg.height + 0.09,
          z: seg.z + dirZ * t,
          sx: isForge ? 0.16 : 0.22,
          sy: isForge ? 0.24 : 0.18,
          sz: seg.thickness * 0.9,
          ry: seg.rotationY,
          color: merlonTone,
        });
      }

      const jx = seg.x + dirX * (seg.length * 0.48);
      const jz = seg.z + dirZ * (seg.length * 0.48);
      const jG = getLocalPlacement(jx, jz, 0.2);
      pillars.push({
        x: jx,
        y: jG.floorY,
        z: jz,
        sx: 0.22,
        sy: seg.height + 0.12,
        sz: 0.22,
        color: pillarTone,
      });
    });

    // Citadel colonnade pillars around center
    for (let c = 0; c < 6; c += 1) {
      const ang = (c / 6) * Math.PI * 2 + 0.3;
      const px = Math.cos(ang) * 1.18;
      const pz = Math.sin(ang) * 1.18 - 0.15;
      const pG = getLocalPlacement(px, pz, 0.2);
      pillars.push({
        x: px,
        y: pG.floorY,
        z: pz,
        sx: 0.19,
        sy: 1.38,
        sz: 0.19,
        color: pillarTone,
      });
    }

    // Perimeter torches
    [
      [-1.35, 3.65],
      [1.35, 3.65],
      [-2.85, 0],
      [2.85, 0],
      [0, -3.55],
    ].forEach(([tx, tz]) => {
      const tG = getLocalPlacement(tx, tz, 0.15);
      torches.push({ x: tx, y: tG.floorY, z: tz });
    });

    return { cobbles, walls, merlons, pillars, torches };
  }, [style, accentColor, wallSegments, getLocalPlacement]);

  useEffect(() => {
    const cMesh = cobbleRef.current;
    if (cMesh) {
      layout.cobbles.forEach((c, idx) => {
        _cityInstObj.position.set(c.x, c.y, c.z);
        _cityInstObj.rotation.set(0, c.ry, 0);
        _cityInstObj.scale.set(c.sx, 0.015, c.sz);
        _cityInstObj.updateMatrix();
        cMesh.setMatrixAt(idx, _cityInstObj.matrix);
        cMesh.setColorAt(idx, _cityInstColor.set(c.color));
      });
      cMesh.count = layout.cobbles.length;
      cMesh.instanceMatrix.needsUpdate = true;
      if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
      cMesh.computeBoundingSphere();
    }

    const wMesh = wallRef.current;
    if (wMesh) {
      layout.walls.forEach((w, idx) => {
        _cityInstObj.position.set(w.x, w.y, w.z);
        _cityInstObj.rotation.set(0, w.ry, 0);
        _cityInstObj.scale.set(w.sx, w.sy, w.sz);
        _cityInstObj.updateMatrix();
        wMesh.setMatrixAt(idx, _cityInstObj.matrix);
        wMesh.setColorAt(idx, _cityInstColor.set(w.color));
      });
      wMesh.count = layout.walls.length;
      wMesh.instanceMatrix.needsUpdate = true;
      if (wMesh.instanceColor) wMesh.instanceColor.needsUpdate = true;
      wMesh.computeBoundingSphere();
    }

    const mMesh = merlonRef.current;
    if (mMesh) {
      layout.merlons.forEach((m, idx) => {
        _cityInstObj.position.set(m.x, m.y, m.z);
        _cityInstObj.rotation.set(0, m.ry, 0);
        _cityInstObj.scale.set(m.sx, m.sy, m.sz);
        _cityInstObj.updateMatrix();
        mMesh.setMatrixAt(idx, _cityInstObj.matrix);
        mMesh.setColorAt(idx, _cityInstColor.set(m.color));
      });
      mMesh.count = layout.merlons.length;
      mMesh.instanceMatrix.needsUpdate = true;
      if (mMesh.instanceColor) mMesh.instanceColor.needsUpdate = true;
      mMesh.computeBoundingSphere();
    }

    const pMesh = pillarRef.current;
    if (pMesh) {
      layout.pillars.forEach((p, idx) => {
        _cityInstObj.position.set(p.x, p.y, p.z);
        _cityInstObj.rotation.set(0, 0, 0);
        _cityInstObj.scale.set(p.sx, p.sy, p.sz);
        _cityInstObj.updateMatrix();
        pMesh.setMatrixAt(idx, _cityInstObj.matrix);
        pMesh.setColorAt(idx, _cityInstColor.set(p.color));
      });
      pMesh.count = layout.pillars.length;
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      pMesh.computeBoundingSphere();
    }

    const tsMesh = torchStandRef.current;
    const tfMesh = torchFlameRef.current;
    if (tsMesh && tfMesh) {
      layout.torches.forEach((t, idx) => {
        _cityInstObj.position.set(t.x, t.y + 0.3, t.z);
        _cityInstObj.rotation.set(0, 0, 0);
        _cityInstObj.scale.set(1, 1, 1);
        _cityInstObj.updateMatrix();
        tsMesh.setMatrixAt(idx, _cityInstObj.matrix);

        _cityInstObj.position.set(t.x, t.y + 0.68, t.z);
        _cityInstObj.updateMatrix();
        tfMesh.setMatrixAt(idx, _cityInstObj.matrix);
      });
      tsMesh.count = layout.torches.length;
      tfMesh.count = layout.torches.length;
      tsMesh.instanceMatrix.needsUpdate = true;
      tfMesh.instanceMatrix.needsUpdate = true;
      tsMesh.computeBoundingSphere();
      tfMesh.computeBoundingSphere();
    }
  }, [layout]);

  const flameIntensity = 1.45 + nightIntensity * 1.45;

  return (
    <group>
      {layout.cobbles.length > 0 && (
        <instancedMesh ref={cobbleRef} args={[undefined, undefined, layout.cobbles.length]} receiveShadow frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.92} metalness={0.06} />
        </instancedMesh>
      )}
      {layout.walls.length > 0 && (
        <instancedMesh ref={wallRef} args={[undefined, undefined, layout.walls.length]} castShadow receiveShadow frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.84} metalness={0.18} />
        </instancedMesh>
      )}
      {layout.merlons.length > 0 && (
        <instancedMesh ref={merlonRef} args={[merlonGeo, undefined, layout.merlons.length]} castShadow frustumCulled={false}>
          <meshStandardMaterial roughness={0.78} metalness={0.22} />
        </instancedMesh>
      )}
      {layout.pillars.length > 0 && (
        <instancedMesh ref={pillarRef} args={[pillarGeo, undefined, layout.pillars.length]} castShadow frustumCulled={false}>
          <meshStandardMaterial roughness={0.42} metalness={0.32} />
        </instancedMesh>
      )}
      {layout.torches.length > 0 && (
        <>
          <instancedMesh ref={torchStandRef} args={[undefined, undefined, layout.torches.length]} castShadow frustumCulled={false}>
            <cylinderGeometry args={[0.04, 0.07, 0.6, 6]} />
            <meshStandardMaterial color="#1e293b" roughness={0.55} metalness={0.62} />
          </instancedMesh>
          <instancedMesh ref={torchFlameRef} args={[undefined, undefined, layout.torches.length]} frustumCulled={false}>
            <coneGeometry args={[0.09, 0.22, 6]} />
            <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={flameIntensity} toneMapped={false} />
          </instancedMesh>
        </>
      )}
    </group>
  );
};

/**
 * پل ارتباطی داخلی شهر بومی بین ارگ مرکزی و عمارت‌های پیرامونی
 */
const NativeCityBridgeMesh: React.FC<{
  start: [number, number, number];
  end: [number, number, number];
  deckColor: string;
  trimColor: string;
  glowColor?: string;
  isSciFi?: boolean;
}> = ({ start, end, deckColor, trimColor, glowColor, isSciFi = false }) => {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horiz = Math.hypot(dx, dz);
  const fullLen = Math.hypot(dx, dy, dz);
  const mx = (start[0] + end[0]) * 0.5;
  const my = (start[1] + end[1]) * 0.5;
  const mz = (start[2] + end[2]) * 0.5;
  const yaw = -Math.atan2(dz, dx);
  const pitch = Math.atan2(dy, Math.max(0.01, horiz));

  return (
    <group position={[mx, my, mz]} rotation={[0, yaw, pitch]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[fullLen, 0.1, 0.42]} />
        <meshStandardMaterial color={deckColor} roughness={isSciFi ? 0.3 : 0.72} metalness={isSciFi ? 0.7 : 0.22} />
      </mesh>
      <mesh position={[0, -0.09, 0]} castShadow>
        <boxGeometry args={[fullLen * 0.9, 0.08, 0.28]} />
        <meshStandardMaterial color={trimColor} roughness={0.65} metalness={0.3} />
      </mesh>
      {[-0.19, 0.19].map((rz, idx) => (
        <mesh key={idx} position={[0, 0.1, rz]} castShadow>
          <boxGeometry args={[fullLen, 0.09, 0.04]} />
          <meshStandardMaterial
            color={isSciFi && glowColor ? glowColor : trimColor}
            emissive={isSciFi && glowColor ? glowColor : '#000000'}
            emissiveIntensity={isSciFi ? 0.85 : 0}
          />
        </mesh>
      ))}
    </group>
  );
};

/**
 * مجموعه ساختمان‌های چندلایه متناسب با نژاد هر شهر بومی با ارگ مرکزی، گنبد/سقف شیروانی، مناره‌ها، پل‌ها و سکوی سنگی ضدشیب
 */
const NativeCityBuildings: React.FC<NativeCityBuildingsProps> = ({
  city,
  style,
  isLocked,
  accentOverride,
  prefersReducedMotion,
  nightIntensity,
  graphicsQuality = 'high',
  getLocalPlacement,
}) => {
  const furnaceGlowRef = useRef<THREE.Mesh | null>(null);
  const templeOrbRef = useRef<THREE.Mesh | null>(null);
  const accent = accentOverride || city.accentColor || '#fbbf24';
  const windowGlow = 0.16 + nightIntensity * 2.05;
  const torchGlow = 0.4 + nightIntensity * 1.9;

  const domeGeo = useMemo(() => getGrandDomeGeometry(style === 'scifi' || style === 'temple'), [style]);
  const gabledGeo = useMemo(() => getGabledRoofGeometry(style === 'sylvan'), [style]);
  const archGeo = useMemo(() => getGateArchGeometry(), []);

  useFrame((state) => {
    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime;
    if (furnaceGlowRef.current) {
      const pulse = 1 + Math.sin(t * 6.5) * 0.12;
      furnaceGlowRef.current.scale.set(pulse, 1 + Math.cos(t * 8) * 0.15, pulse);
    }
    if (templeOrbRef.current) {
      templeOrbRef.current.position.y = 3.32 + Math.sin(t * 2.4) * 0.14;
      templeOrbRef.current.rotation.y = t * 1.1;
    }
  });

  const centerP = getLocalPlacement(0, -0.15, 1.35);
  const satellites: ReadonlyArray<[number, number, number]> = [
    [-1.78, 0.72, 0.25],
    [1.78, 0.72, -0.25],
    [-1.55, -1.52, -0.35],
    [1.55, -1.52, 0.35],
  ];
  const isSciFi = style === 'scifi';
  const isForge = style === 'forge';
  const isSylvan = style === 'sylvan';
  const isFortress = style === 'fortress';
  const isTemple = style === 'temple';

  const wallColor = isSciFi
    ? '#1e293b'
    : isForge
      ? '#292524'
      : isSylvan
        ? '#f0fdf4'
        : isTemple
          ? '#f8fafc'
          : '#475569';
  const trimColor = isForge ? '#57534e' : isSciFi ? '#38bdf8' : isSylvan ? '#78350f' : '#cbd5e1';
  const bridgeDeck = isSciFi ? '#1e293b' : isForge ? '#334155' : isSylvan ? '#92400e' : '#e2e8f0';

  return (
    <group>
      {/* ارگ مرکزی چندطبقه چسبیده به سطح زمین */}
      <group position={[0, centerP.floorY, -0.15]}>
        <StaticMergedGroup
          batchKey={`citadel_${style}_${accent}_${isLocked ? 1 : 0}_${Math.round(centerP.foundationH * 2)}_${Math.round(nightIntensity * 4)}`}
          castShadow={graphicsQuality === 'high'}
          receiveShadow={graphicsQuality === 'high'}
          pbrQuality={graphicsQuality}
          mattePbrKind="building_adobe_stone"
          metalPbrKind="dome_turquoise_tile"
        >
        {/* سکوی سنگی پایه ارگ */}
        <mesh position={[0, -centerP.foundationH * 0.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.38, 1.56, Math.max(0.28, centerP.foundationH), 8]} />
          <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.14} />
        </mesh>

        {/* طبقه همکف ارگ با طاق ورودی */}
        <mesh position={[0, 0.58, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.08, 1.24, 1.16, 8]} />
          <meshStandardMaterial
            color={wallColor}
            roughness={isSciFi ? 0.34 : 0.74}
            metalness={isSciFi ? 0.68 : 0.22}
          />
        </mesh>
        <mesh geometry={archGeo} position={[0, 0, 1.05]} scale={[0.52, 0.72, 0.45]} castShadow>
          <meshStandardMaterial color={trimColor} roughness={0.55} metalness={0.35} />
        </mesh>

        {/* تراس طبقه دوم ارگ */}
        <mesh position={[0, 1.24, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.28, 1.22, 0.16, 8]} />
          <meshStandardMaterial color={trimColor} roughness={0.55} metalness={0.32} />
        </mesh>

        {/* طبقه بالایی / گالری زیر گنبد */}
        <mesh position={[0, 1.72, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.78, 0.92, 0.82, 8]} />
          <meshStandardMaterial
            color={isFortress ? '#334155' : wallColor}
            roughness={isSciFi ? 0.32 : 0.65}
            metalness={isSciFi ? 0.7 : 0.25}
          />
        </mesh>

        {/* گنبد طلایی/کریستالی یا سقف شیروانی نژادی ارگ */}
        {isFortress || isSylvan ? (
          <mesh
            geometry={gabledGeo}
            position={[0, 2.12, 0]}
            scale={[1.76, 1.15, 1.68]}
            castShadow
          >
            <meshStandardMaterial color={accent} roughness={0.52} metalness={0.22} />
          </mesh>
        ) : isForge ? (
          <group>
            <mesh position={[0, 2.3, 0]} castShadow>
              <cylinderGeometry args={[0.42, 0.78, 0.42, 8]} />
              <meshStandardMaterial color="#1c1917" roughness={0.85} metalness={0.3} />
            </mesh>
            <mesh ref={furnaceGlowRef} position={[0, 2.7, 0]} userData={{ noBatch: true }}>
              <coneGeometry args={[0.36, 0.78, 6]} />
              <meshStandardMaterial
                color="#fb923c"
                emissive="#ea580c"
                emissiveIntensity={(isLocked ? 0.9 : 1.7) + nightIntensity * 1.1}
                toneMapped={false}
              />
            </mesh>
          </group>
        ) : (
          <group>
            <mesh geometry={domeGeo} position={[0, 2.1, 0]} scale={[0.88, 0.86, 0.88]} castShadow>
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={(isSciFi ? 0.65 : 0.35) + nightIntensity * 0.85}
                roughness={0.2}
                metalness={isSciFi ? 0.6 : 0.85}
              />
            </mesh>
            {isTemple && (
              <mesh ref={templeOrbRef} position={[0, 3.32, 0]} userData={{ noBatch: true }}>
                <octahedronGeometry args={[0.24, 0]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={1.35 + nightIntensity * 0.95}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        )}

        {/* ۴ مناره باریک در چهار گوشه تراس ارگ */}
        {[
          [-0.86, -0.86],
          [0.86, -0.86],
          [-0.86, 0.86],
          [0.86, 0.86],
        ].map(([mx, mz], idx) => (
          <group key={`minaret_${idx}`} position={[mx, 1.32, mz]}>
            <mesh position={[0, 0.55, 0]} castShadow>
              <cylinderGeometry args={[0.09, 0.13, 1.1, 7]} />
              <meshStandardMaterial color={wallColor} roughness={0.5} metalness={0.35} />
            </mesh>
            <mesh position={[0, 1.24, 0]} castShadow>
              <coneGeometry args={[0.15, 0.42, 7]} />
              <meshStandardMaterial
                color={accent}
                emissive={isSciFi || isTemple ? accent : '#000000'}
                emissiveIntensity={0.6 + nightIntensity * 0.8}
                roughness={0.3}
                metalness={0.6}
              />
            </mesh>
          </group>
        ))}

        {/* پنجره‌های نورانی ارگ */}
        <mesh position={[0, 1.72, 0.88]}>
          <boxGeometry args={[0.38, 0.32, 0.04]} />
          <meshStandardMaterial
            color="#fde047"
            emissive={isSciFi ? accent : '#f59e0b'}
            emissiveIntensity={windowGlow}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
        </StaticMergedGroup>
      </group>

      {/* ۴ عمارت تخصصی پیرامونی (آهنگری، نانوایی، مدرسه، دانشگاه) + پل‌های ارتباطی با ارگ مرکزی */}
      {satellites.map(([bx, bz, rot], idx) => {
        const satP = getLocalPlacement(bx, bz, 0.65);
        const bridgeStart: [number, number, number] = [bx * 0.42, centerP.floorY + 1.26, -0.15 + (bz + 0.15) * 0.42];
        const bridgeEnd: [number, number, number] = [bx * 0.85, satP.floorY + 1.05, bz * 0.85];

        return (
          <React.Fragment key={`sat_group_${idx}`}>
            <group position={[bx, satP.floorY, bz]} rotation={[0, rot, 0]}>
              {/* سکوی سنگی ضدشیب زیر ساختمان تخصصی */}
              <mesh position={[0, -satP.foundationH * 0.5, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.18, Math.max(0.26, satP.foundationH), 1.1]} />
                <meshStandardMaterial color="#3b4252" roughness={0.9} metalness={0.14} />
              </mesh>
              <group scale={0.94}>
                {idx === 0 && (
                  <BlacksmithForgeMesh
                    accentColor={accent}
                    nightIntensity={nightIntensity}
                    prefersReducedMotion={prefersReducedMotion}
                    graphicsQuality={graphicsQuality}
                  />
                )}
                {idx === 1 && (
                  <BakeryBuildingMesh
                    accentColor={accent}
                    nightIntensity={nightIntensity}
                    prefersReducedMotion={prefersReducedMotion}
                    graphicsQuality={graphicsQuality}
                  />
                )}
                {idx === 2 && (
                  <SchoolBuildingMesh
                    accentColor={accent}
                    nightIntensity={nightIntensity}
                    prefersReducedMotion={prefersReducedMotion}
                    graphicsQuality={graphicsQuality}
                  />
                )}
                {idx === 3 && (
                  <UniversityAcademyMesh
                    accentColor={accent}
                    nightIntensity={nightIntensity}
                    prefersReducedMotion={prefersReducedMotion}
                    graphicsQuality={graphicsQuality}
                  />
                )}
              </group>
            </group>

            <NativeCityBridgeMesh
              start={bridgeStart}
              end={bridgeEnd}
              deckColor={bridgeDeck}
              trimColor={trimColor}
              glowColor={accent}
              isSciFi={isSciFi}
            />
          </React.Fragment>
        );
      })}
    </group>
  );
};

export interface CityFarmsAndWorkersProps {
  centerX: number;
  centerZ: number;
  cityGroundY: number;
  style: CityArchitectureStyle;
  accentColor: string;
  primaryColor: string;
  farmRadius?: number;
  warehouseLocalPos?: [number, number, number];
  getGroundY?: (x: number, z: number) => number;
  waterLevel?: number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  seedSalt: number;
  cityObstaclesWorld?: ReadonlyArray<CollisionCircle>;
  onSelectWarehouse?: () => void;
}

interface FarmPlotPlacement {
  id: string;
  localX: number;
  localY: number;
  localZ: number;
  worldX: number;
  worldZ: number;
  rotationY: number;
  foundationHeight: number;
}

interface WorkerCommuteSpec {
  id: string;
  farmIdx: number;
  phaseOffset: number;
  speed: number;
  laneOffset: number;
}

/**
 * انبار / سیلو اختصاصی هر شهر متناسب با نژاد ساکن (مقصد تحویل بار کارگران مزارع و کارگاه‌ها)
 */
const CityWarehouseMesh: React.FC<{
  position: [number, number, number];
  foundationHeight: number;
  style: CityArchitectureStyle;
  accentColor: string;
  primaryColor: string;
  nightIntensity: number;
  graphicsQuality?: GraphicsQualityMode;
}> = ({
  position,
  foundationHeight,
  style,
  accentColor,
  primaryColor,
  nightIntensity,
  graphicsQuality = 'high',
}) => {
  const glow = 0.25 + nightIntensity * 1.6;
  const roofGeo = useMemo(() => getGabledRoofGeometry(style === 'sylvan'), [style]);
  const domeGeo = useMemo(() => getGrandDomeGeometry(style === 'scifi'), [style]);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const wallColor =
    style === 'forge'
      ? '#3d3733'
      : style === 'scifi'
        ? '#1e293b'
        : style === 'temple'
          ? '#f3ece0'
          : style === 'sylvan'
            ? '#e8ddc8'
            : '#e6dcc8';
  const trimColor =
    style === 'scifi' ? '#38bdf8' : style === 'forge' ? '#57534e' : '#5e4128';
  const roofColor =
    style === 'forge'
      ? '#9a3412'
      : style === 'scifi'
        ? '#0284c7'
        : style === 'temple'
          ? accentColor
          : style === 'sylvan'
            ? '#2f6f4e'
            : '#36547a';

  const safeFoundH = Math.max(2.4, foundationHeight);

  return (
    <group position={position}>
      <StaticMergedGroup
        batchKey={`warehouse_${style}_${accentColor}_${primaryColor}_${Math.round(safeFoundH)}_${Math.round(nightIntensity * 4)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="building_wood_roof"
        metalPbrKind="metal_bronze_armor"
      >
      {/* سکوی سنگی عمیق زیر انبار منطبق با شیب زمین */}
      <mesh position={[0, -safeFoundH * 0.5, 0]} receiveShadow castShadow>
        <boxGeometry args={[13.2, safeFoundH, 11.0]} />
        <meshStandardMaterial color="#3b4252" roughness={0.92} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.35, 0]} receiveShadow castShadow>
        <boxGeometry args={[12.2, 0.7, 9.8]} />
        <meshStandardMaterial color="#646b75" roughness={0.86} metalness={0.14} />
      </mesh>
      {/* بدنه اصلی انبار */}
      <mesh position={[0, 3.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[11.0, 5.4, 8.4]} />
        <meshStandardMaterial
          color={wallColor}
          roughness={style === 'scifi' ? 0.35 : 0.78}
          metalness={style === 'scifi' ? 0.68 : 0.12}
        />
      </mesh>
      {/* ستون‌های چوبی/سنگی چهار گوشه و قرنیز زیر بام */}
      {[
        [-5.45, -4.15],
        [5.45, -4.15],
        [-5.45, 4.15],
        [5.45, 4.15],
      ].map(([cx, cz], idx) => (
        <mesh key={`wh_pilaster_${idx}`} position={[cx, 3.1, cz]} castShadow>
          <boxGeometry args={[0.68, 5.5, 0.68]} />
          <meshStandardMaterial color={trimColor} roughness={0.75} metalness={style === 'scifi' ? 0.55 : 0.12} />
        </mesh>
      ))}
      <mesh position={[0, 5.75, 0]} castShadow>
        <boxGeometry args={[12.1, 0.45, 9.5]} />
        <meshStandardMaterial color={trimColor} roughness={0.74} metalness={0.15} />
      </mesh>
      {/* سقف متناسب با نژاد با لبه بیرون‌زده */}
      {style === 'scifi' || style === 'temple' ? (
        <mesh geometry={domeGeo} position={[0, 5.95, 0]} scale={[5.4, 2.7, 4.4]} castShadow>
          <meshStandardMaterial color={roofColor} roughness={0.3} metalness={0.68} />
        </mesh>
      ) : (
        <group position={[0, 5.95, 0]}>
          <mesh geometry={roofGeo} scale={[12.4, 6.4, 9.6]} castShadow>
            <meshStandardMaterial color={roofColor} roughness={0.6} metalness={0.14} />
          </mesh>
          <mesh position={[3.2, 2.1, -1.6]} castShadow>
            <boxGeometry args={[1.25, 2.8, 1.25]} />
            <meshStandardMaterial color="#646b75" roughness={0.86} />
          </mesh>
        </group>
      )}
      {/* درب بزرگ طاق‌دار بارگیری انبار */}
      <mesh geometry={archGeo} position={[0, 0.65, 4.22]} scale={[2.2, 2.15, 1.1]} castShadow>
        <meshStandardMaterial color="#646b75" roughness={0.8} metalness={0.16} />
      </mesh>
      <mesh position={[0, 2.25, 4.24]}>
        <boxGeometry args={[3.2, 3.4, 0.25]} />
        <meshStandardMaterial color="#2b1e14" roughness={0.88} />
      </mesh>
      {/* پنجره‌های گرم بالا در نمای جانبی */}
      {[-3.6, 3.6].map((wx, idx) => (
        <mesh key={`wh_win_${idx}`} position={[wx, 4.2, 4.25]}>
          <boxGeometry args={[1.35, 1.15, 0.16]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={0.28 + nightIntensity * 1.45}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      ))}
      {/* فانوس درخشان بالای درب انبار */}
      <mesh position={[0, 4.7, 4.42]}>
        <boxGeometry args={[1.4, 0.72, 0.35]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={glow}
          toneMapped={false}
        />
      </mesh>
      {/* جعبه‌ها، بشکه‌ها یا کپسول‌های انبارشده کنار دروازه انبار */}
      {[-3.6, 3.6].map((sx, idx) => (
        <group key={`depot_crate_${idx}`} position={[sx, 1.05, 4.85]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.7, 1.5, 1.6]} />
            <meshStandardMaterial
              color={style === 'scifi' ? primaryColor : style === 'forge' ? '#475569' : '#a16207'}
              roughness={style === 'scifi' ? 0.32 : 0.85}
              metalness={style === 'scifi' ? 0.65 : 0.1}
            />
          </mesh>
          <mesh position={[0, 1.25, 0]} castShadow>
            <boxGeometry args={[1.15, 1.0, 1.15]} />
            <meshStandardMaterial
              color={accentColor}
              emissive={style === 'scifi' || style === 'forge' ? accentColor : '#000000'}
              emissiveIntensity={style === 'scifi' || style === 'forge' ? 0.45 : 0}
              roughness={0.6}
            />
          </mesh>
        </group>
      ))}
      </StaticMergedGroup>
    </group>
  );
};

/**
 * یک قطعه مزرعه یا کارگاه اختصاصی در حاشیه شهر با ظاهر متفاوت بر اساس نژاد
 */
const RaceFarmOrWorkshopPlot: React.FC<{
  plot: FarmPlotPlacement;
  style: CityArchitectureStyle;
  accentColor: string;
  primaryColor: string;
  nightIntensity: number;
  graphicsQuality?: GraphicsQualityMode;
}> = ({ plot, style, accentColor, primaryColor, nightIntensity, graphicsQuality = 'high' }) => {
  const glow = 0.35 + nightIntensity * 1.4;

  return (
    <group position={[plot.localX, plot.localY, plot.localZ]} rotation={[0, plot.rotationY, 0]}>
      <StaticMergedGroup
        batchKey={`farm_plot_${style}_${accentColor}_${primaryColor}_${Math.round(plot.foundationHeight)}_${Math.round(nightIntensity * 4)}`}
        castShadow={graphicsQuality === 'high'}
        receiveShadow={graphicsQuality === 'high'}
        pbrQuality={graphicsQuality}
        mattePbrKind="building_wood_roof"
        metalPbrKind="metal_bronze_armor"
      >
      {/* سکوی سنگی تسطیح‌شده زیر مزرعه/کارگاه منطبق با شیب زمین */}
      <mesh position={[0, -Math.max(3.2, plot.foundationHeight) * 0.5, 0]} receiveShadow>
        <boxGeometry args={[23.5, Math.max(3.2, plot.foundationHeight), 17.5]} />
        <meshStandardMaterial
          color={style === 'forge' ? '#292524' : style === 'scifi' ? '#1e293b' : '#4a3525'}
          roughness={0.94}
          metalness={style === 'scifi' ? 0.4 : 0.04}
        />
      </mesh>

      {style === 'forge' ? (
        /* کارگاه معدن‌کاری و ذوب سنگ آهن (سیکلوپ، کوتوله، اژدها، اورک) */
        <group>
          <mesh position={[0, 0.3, 0]} receiveShadow>
            <boxGeometry args={[21.5, 0.5, 15.5]} />
            <meshStandardMaterial color="#1c1917" roughness={0.92} metalness={0.18} />
          </mesh>
          {/* ریل‌های معدن */}
          {[-1.6, 1.6].map((rz, idx) => (
            <mesh key={`rail_${idx}`} position={[-1.5, 0.62, rz]} receiveShadow>
              <boxGeometry args={[14.5, 0.16, 0.32]} />
              <meshStandardMaterial color="#64748b" roughness={0.5} metalness={0.75} />
            </mesh>
          ))}
          {/* رگه‌های سنگ معدن گداخته و کریستال‌های فلزی */}
          {[
            [-6.4, -4.2],
            [-2.2, -4.6],
            [2.4, -4.1],
            [-5.8, 4.4],
            [1.6, 4.2],
          ].map(([ox, oz], idx) => (
            <group key={`ore_${idx}`} position={[ox, 0.6, oz]}>
              <mesh position={[0, 1.0, 0]} castShadow>
                <dodecahedronGeometry args={[1.45, 0]} />
                <meshStandardMaterial color="#44403c" roughness={0.88} flatShading />
              </mesh>
              <mesh position={[0.45, 1.5, 0.35]}>
                <octahedronGeometry args={[0.62, 0]} />
                <meshStandardMaterial
                  color="#fb923c"
                  emissive="#ea580c"
                  emissiveIntensity={0.85 + nightIntensity * 0.9}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}
          {/* کوره کوچک کارگاه با دودکش و شعله */}
          <group position={[6.8, 0.55, 0]}>
            <mesh position={[0, 2.2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.8, 2.6, 4.4, 8]} />
              <meshStandardMaterial color="#334155" roughness={0.85} metalness={0.28} />
            </mesh>
            <mesh position={[0, 4.9, 0]}>
              <coneGeometry args={[1.0, 1.8, 6]} />
              <meshStandardMaterial
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={1.3 + nightIntensity}
                toneMapped={false}
              />
            </mesh>
          </group>
        </group>
      ) : style === 'scifi' ? (
        /* مزرعه هیدروپونیک و گنبد زیستی-انرژی (سایبورگ، آندروئید، ترابشر، فضایی) */
        <group>
          <mesh position={[0, 0.3, 0]} receiveShadow>
            <boxGeometry args={[21.5, 0.55, 15.5]} />
            <meshStandardMaterial color="#0f172a" roughness={0.42} metalness={0.72} />
          </mesh>
          {/* سینی‌های کشت هیدروپونیک نورانی */}
          {[-4.2, 0, 4.2].map((rz, idx) => (
            <group key={`hydro_${idx}`} position={[-2.2, 0.85, rz]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[13.2, 0.65, 2.4]} />
                <meshStandardMaterial color="#334155" roughness={0.4} metalness={0.68} />
              </mesh>
              <mesh position={[0, 0.42, 0]}>
                <boxGeometry args={[12.2, 0.25, 1.75]} />
                <meshStandardMaterial
                  color="#10b981"
                  emissive={accentColor}
                  emissiveIntensity={0.45 + nightIntensity * 0.8}
                  roughness={0.35}
                />
              </mesh>
            </group>
          ))}
          {/* گنبد زیستی نیمه‌شفاف و برجک انرژی */}
          <group position={[7.0, 0.55, 0]}>
            <mesh position={[0, 1.1, 0]} castShadow>
              <cylinderGeometry args={[2.9, 3.2, 2.2, 10]} />
              <meshStandardMaterial color="#334155" roughness={0.38} metalness={0.75} />
            </mesh>
            <mesh position={[0, 2.2, 0]}>
              <sphereGeometry args={[2.8, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial
                color={accentColor}
                emissive={accentColor}
                emissiveIntensity={0.4 + nightIntensity * 0.8}
                transparent
                opacity={0.72}
                roughness={0.18}
              />
            </mesh>
          </group>
        </group>
      ) : style === 'sylvan' ? (
        /* باغ‌های جادویی و مزارع گیاهان دارویی (الف‌ها، سانتورها، بیشه‌نشینان) */
        <group>
          <mesh position={[0, 0.28, 0]} receiveShadow>
            <boxGeometry args={[21.5, 0.45, 15.5]} />
            <meshStandardMaterial color="#3f2e1d" roughness={0.94} />
          </mesh>
          {/* ردیف‌های گیاهان سبز و میوه‌های درخشان مانا */}
          {[-4.6, -1.6, 1.6, 4.6].map((rz, rowIdx) => (
            <group key={`sylvan_row_${rowIdx}`} position={[-1.8, 0.55, rz]}>
              <mesh position={[0, 0.2, 0]} receiveShadow>
                <boxGeometry args={[14.5, 0.4, 1.45]} />
                <meshStandardMaterial color="#2e1f12" roughness={0.95} />
              </mesh>
              {[-5.5, -2.8, 0, 2.8, 5.5].map((cx, cIdx) => (
                <group key={`bush_${cIdx}`} position={[cx, 0.75, 0]}>
                  <mesh castShadow>
                    <dodecahedronGeometry args={[0.88, 0]} />
                    <meshStandardMaterial
                      color={(rowIdx + cIdx) % 2 === 0 ? '#16a34a' : '#22c55e'}
                      roughness={0.82}
                      flatShading
                    />
                  </mesh>
                  {(rowIdx + cIdx) % 2 === 0 && (
                    <mesh position={[0, 0.78, 0]}>
                      <octahedronGeometry args={[0.28, 0]} />
                      <meshStandardMaterial
                        color={accentColor}
                        emissive={accentColor}
                        emissiveIntensity={glow}
                        toneMapped={false}
                      />
                    </mesh>
                  )}
                </group>
              ))}
            </group>
          ))}
          {/* آلاچیق چوبی برداشت محصول */}
          <group position={[7.4, 0.5, 0]}>
            <mesh position={[0, 1.8, 0]} castShadow>
              <cylinderGeometry args={[2.1, 2.3, 3.4, 6]} />
              <meshStandardMaterial color="#78350f" roughness={0.86} />
            </mesh>
            <mesh position={[0, 4.4, 0]} castShadow>
              <coneGeometry args={[3.1, 2.4, 6]} />
              <meshStandardMaterial color="#15803d" roughness={0.72} />
            </mesh>
          </group>
        </group>
      ) : style === 'temple' ? (
        /* تاکستان‌ها و مزارع گندم زرین مرمرین (المپ‌نشینان، فرشتگان، معبدنشینان) */
        <group>
          <mesh position={[0, 0.28, 0]} receiveShadow>
            <boxGeometry args={[21.5, 0.45, 15.5]} />
            <meshStandardMaterial color="#78532a" roughness={0.92} />
          </mesh>
          {/* دیواره کوتاه مرمرین دور مزرعه */}
          <mesh position={[0, 0.8, -7.6]} castShadow receiveShadow>
            <boxGeometry args={[21.6, 1.1, 0.6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.8, 7.6]} castShadow receiveShadow>
            <boxGeometry args={[21.6, 1.1, 0.6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
          </mesh>
          {/* ردیف‌های گندم طلایی */}
          {[-4.4, -1.5, 1.5, 4.4].map((rz, idx) => (
            <group key={`gold_row_${idx}`} position={[-1.8, 0.8, rz]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[14.2, 1.15, 1.55]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#eab308' : '#f59e0b'} roughness={0.84} />
              </mesh>
            </group>
          ))}
          {/* بنای کوچک ذخیره غلات مرمرین */}
          <group position={[7.2, 0.5, 0]}>
            <mesh position={[0, 1.7, 0]} castShadow>
              <boxGeometry args={[3.8, 3.4, 4.4]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.5} />
            </mesh>
            <mesh position={[0, 4.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[3.4, 2.0, 4]} />
              <meshStandardMaterial color={accentColor} roughness={0.35} metalness={0.55} />
            </mesh>
          </group>
        </group>
      ) : (
        /* مزارع گندم و انبار علوفه روستایی/دژی (انسان‌ها، تایتان‌ها، دژنشینان) */
        <group>
          <mesh position={[0, 0.28, 0]} receiveShadow>
            <boxGeometry args={[21.5, 0.45, 15.5]} />
            <meshStandardMaterial color="#5c3d20" roughness={0.94} />
          </mesh>
          {/* پرچین چوبی پیرامون مزرعه */}
          {[-7.5, 7.5].map((fz, idx) => (
            <mesh key={`fence_z_${idx}`} position={[0, 0.95, fz]} castShadow>
              <boxGeometry args={[21.2, 0.45, 0.3]} />
              <meshStandardMaterial color="#78350f" roughness={0.88} />
            </mesh>
          ))}
          {/* ردیف‌های گندم طلایی آماده درو */}
          {[-4.5, -1.5, 1.5, 4.5].map((rz, idx) => (
            <mesh key={`wheat_${idx}`} position={[-2.0, 0.95, rz]} castShadow receiveShadow>
              <boxGeometry args={[13.8, 1.25, 1.6]} />
              <meshStandardMaterial color={idx % 2 === 0 ? '#ca8a04' : '#eab308'} roughness={0.86} />
            </mesh>
          ))}
          {/* کلبک چوبی ابزار کشاورزی و عدل‌های کاه */}
          <group position={[7.2, 0.5, -1.2]}>
            <mesh position={[0, 1.8, 0]} castShadow>
              <boxGeometry args={[4.0, 3.4, 4.2]} />
              <meshStandardMaterial color="#7c2d12" roughness={0.86} />
            </mesh>
            <mesh position={[0, 4.4, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[3.5, 2.2, 4]} />
              <meshStandardMaterial color={primaryColor} roughness={0.72} />
            </mesh>
          </group>
          <mesh position={[7.2, 1.15, 3.6]} castShadow>
            <cylinderGeometry args={[1.05, 1.05, 1.6, 8]} />
            <meshStandardMaterial color="#facc15" roughness={0.9} />
          </mesh>
        </group>
      )}
      </StaticMergedGroup>
    </group>
  );
};

/**
 * کارگر کوچک متحرک با لباس و ابزار اختصاصی هر نژاد + محموله قابل حمل به سمت انبار شهر
 */
const RaceWorkerModel: React.FC<{
  style: CityArchitectureStyle;
  accentColor: string;
  primaryColor: string;
  cargoRef: (el: THREE.Mesh | null) => void;
}> = ({ style, accentColor, primaryColor, cargoRef }) => {
  const tunicColor =
    style === 'forge'
      ? '#44403c'
      : style === 'scifi'
        ? '#1e293b'
        : style === 'sylvan'
          ? '#15803d'
          : style === 'temple'
            ? '#f8fafc'
            : '#92400e';
  const headColor =
    style === 'scifi' ? '#38bdf8' : style === 'forge' ? '#d6d3d1' : '#fde68a';
  const hatColor =
    style === 'forge'
      ? '#f97316'
      : style === 'scifi'
        ? accentColor
        : style === 'sylvan'
          ? '#166534'
          : style === 'temple'
            ? '#facc15'
            : '#eab308';
  const cargoColor =
    style === 'forge'
      ? '#fb923c'
      : style === 'scifi'
        ? '#22d3ee'
        : style === 'sylvan'
          ? '#4ade80'
          : '#facc15';

  return (
    <group>
      {/* پاها */}
      <mesh position={[-0.36, 0.72, 0]} castShadow>
        <boxGeometry args={[0.42, 1.44, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      <mesh position={[0.36, 0.72, 0]} castShadow>
        <boxGeometry args={[0.42, 1.44, 0.45]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      {/* تنه با لباس نژادی */}
      <mesh position={[0, 2.05, 0]} castShadow>
        <boxGeometry args={[1.25, 1.45, 0.82]} />
        <meshStandardMaterial
          color={tunicColor}
          roughness={style === 'scifi' ? 0.35 : 0.8}
          metalness={style === 'scifi' ? 0.65 : 0.1}
        />
      </mesh>
      {/* نوار رنگی یا کمربند نژادی */}
      <mesh position={[0, 1.65, 0]}>
        <boxGeometry args={[1.32, 0.28, 0.88]} />
        <meshStandardMaterial color={primaryColor} roughness={0.5} />
      </mesh>
      {/* سر */}
      <mesh position={[0, 3.25, 0]} castShadow>
        <boxGeometry args={[0.92, 0.92, 0.92]} />
        <meshStandardMaterial
          color={headColor}
          emissive={style === 'scifi' ? '#0ea5e9' : '#000000'}
          emissiveIntensity={style === 'scifi' ? 0.65 : 0}
          roughness={style === 'scifi' ? 0.25 : 0.75}
        />
      </mesh>
      {/* کلاه / کلاه‌خود / هاله متناسب با نژاد */}
      {style === 'temple' ? (
        <mesh position={[0, 4.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.52, 0.08, 6, 16]} />
          <meshStandardMaterial
            color="#facc15"
            emissive="#facc15"
            emissiveIntensity={0.85}
            metalness={0.8}
            roughness={0.2}
          />
        </mesh>
      ) : style === 'sylvan' ? (
        <mesh position={[0, 4.08, 0]} castShadow>
          <coneGeometry args={[0.68, 0.95, 6]} />
          <meshStandardMaterial color={hatColor} roughness={0.75} />
        </mesh>
      ) : style === 'forge' ? (
        <mesh position={[0, 3.76, 0]} castShadow>
          <cylinderGeometry args={[0.56, 0.62, 0.42, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.72} />
        </mesh>
      ) : (
        <mesh position={[0, 3.82, 0]} castShadow>
          <cylinderGeometry args={[0.85, 0.96, 0.24, 8]} />
          <meshStandardMaterial color={hatColor} roughness={0.65} />
        </mesh>
      )}
      {/* محموله (جعبه سنگ معدن / سبد غلات / سلول انرژی / کوزه طلایی) که هنگام بازگشت به انبار نمایش داده می‌شود */}
      <mesh ref={cargoRef} position={[0, 2.35, 0.85]} visible={false} castShadow>
        <boxGeometry args={[0.96, 0.78, 0.88]} />
        <meshStandardMaterial
          color={cargoColor}
          emissive={style === 'scifi' || style === 'forge' ? cargoColor : '#000000'}
          emissiveIntensity={style === 'scifi' || style === 'forge' ? 0.75 : 0}
          roughness={0.5}
        />
      </mesh>
    </group>
  );
};

/**
 * مجموعه انبار شهر، ۴ مزرعه/کارگاه حاشیه‌ای و کارگران متحرک در حال رفت‌وآمد بین مزرعه و انبار
 */
export const CityFarmsAndWorkers: React.FC<CityFarmsAndWorkersProps> = ({
  centerX,
  centerZ,
  cityGroundY,
  style,
  accentColor,
  primaryColor,
  farmRadius = 66,
  warehouseLocalPos = [22, 1.4, 24],
  getGroundY,
  waterLevel = -8.5,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
  seedSalt,
  cityObstaclesWorld,
  onSelectWarehouse,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const workersRootRef = useRef<THREE.Group | null>(null);
  const workerGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const workerCargoRefs = useRef<Array<THREE.Mesh | null>>([]);

  // جانمایی ۴ مزرعه/کارگاه روی خشکی حاشیه شهر با سکوی سنگی ضدشیب
  const farmPlots = useMemo<FarmPlotPlacement[]>(() => {
    const plots: FarmPlotPlacement[] = [];
    const candidateAngles = [
      0.55, 2.45, -0.65, -2.5, 1.15, -1.25, 2.05, -2.05, 0.15, 3.0, -0.2, 2.8,
    ];
    for (let i = 0; i < candidateAngles.length && plots.length < 4; i += 1) {
      const ang = candidateAngles[i] + seededOffset(seedSalt + i * 11) * 0.22;
      const dist = farmRadius + (i % 2) * 8;
      const lx = Math.cos(ang) * dist;
      const lz = Math.sin(ang) * dist;
      const wx = centerX + lx;
      const wz = centerZ + lz;
      const gy = getGroundY ? getGroundY(wx, wz) : cityGroundY;
      if (gy <= waterLevel + 2.5 || Math.abs(gy - cityGroundY) > 22) {
        continue;
      }
      const tooClose = plots.some((p) => Math.hypot(p.localX - lx, p.localZ - lz) < 34);
      if (tooClose) continue;
      const sample = sampleSlopedFoundation(getGroundY, wx, wz, 11.5, cityGroundY, 1, 2.5);
      plots.push({
        id: `farm_${seedSalt}_${plots.length}`,
        localX: lx,
        localY: sample.floorLocalY,
        localZ: lz,
        worldX: wx,
        worldZ: wz,
        rotationY: Math.atan2(-lx, -lz),
        foundationHeight: sample.foundationHeight,
      });
    }

    const fallbackAngles = [0.6, 2.5, -0.7, -2.4];
    for (let k = 0; k < fallbackAngles.length && plots.length < 3; k += 1) {
      const ang = fallbackAngles[k];
      const dist = Math.max(46, farmRadius * 0.8);
      const lx = Math.cos(ang) * dist;
      const lz = Math.sin(ang) * dist;
      const tooClose = plots.some((p) => Math.hypot(p.localX - lx, p.localZ - lz) < 28);
      if (tooClose) continue;
      const wx = centerX + lx;
      const wz = centerZ + lz;
      const rawY = getGroundY ? getGroundY(wx, wz) : cityGroundY;
      const sample = sampleSlopedFoundation(getGroundY, wx, wz, 11.5, cityGroundY, 1, 2.5);
      plots.push({
        id: `farm_fb_${seedSalt}_${plots.length}`,
        localX: lx,
        localY: Math.max(waterLevel + 2.2 - cityGroundY, Math.max(sample.floorLocalY, rawY - cityGroundY)),
        localZ: lz,
        worldX: wx,
        worldZ: wz,
        rotationY: Math.atan2(-lx, -lz),
        foundationHeight: sample.foundationHeight,
      });
    }
    return plots;
  }, [centerX, centerZ, cityGroundY, farmRadius, getGroundY, seedSalt, waterLevel]);

  const workers = useMemo<WorkerCommuteSpec[]>(() => {
    const list: WorkerCommuteSpec[] = [];
    const perFarm = graphicsQuality === 'medium' ? 1 : 2;
    farmPlots.forEach((_, farmIdx) => {
      for (let w = 0; w < perFarm; w += 1) {
        const idx = farmIdx * perFarm + w;
        list.push({
          id: `worker_${seedSalt}_${idx}`,
          farmIdx,
          phaseOffset: (idx * 0.23 + seededOffset(seedSalt + idx * 17) * 0.35) % 1,
          speed: 0.052 + seededOffset(seedSalt + idx * 29) * 0.018,
          laneOffset: (w === 0 ? -1 : 1) * 2.4,
        });
      }
    });
    return list;
  }, [farmPlots, graphicsQuality, seedSalt]);

  const warehouseSample = useMemo(() => {
    if (!getGroundY) return { floorY: warehouseLocalPos[1], foundationH: 2.8 };
    const wx = centerX + warehouseLocalPos[0];
    const wz = centerZ + warehouseLocalPos[2];
    const sample = sampleSlopedFoundation(getGroundY, wx, wz, 6.2, cityGroundY, 1, 2.2);
    return {
      floorY: Math.max(warehouseLocalPos[1], sample.floorLocalY),
      foundationH: sample.foundationHeight,
    };
  }, [centerX, centerZ, cityGroundY, getGroundY, warehouseLocalPos]);

  // Local obstacle list relative to [centerX, centerZ] for worker collision avoidance
  const localObstacles = useMemo<CollisionCircle[]>(() => {
    const list: CollisionCircle[] = [
      // Warehouse body
      { id: 'wh_body', x: warehouseLocalPos[0], z: warehouseLocalPos[2], radius: 6.4 },
    ];
    if (cityObstaclesWorld && cityObstaclesWorld.length > 0) {
      cityObstaclesWorld.forEach((o) => {
        const lx = o.x - centerX;
        const lz = o.z - centerZ;
        if (lx * lx + lz * lz < 150 * 150) {
          list.push({ id: o.id, x: lx, z: lz, radius: o.radius });
        }
      });
    } else {
      // Fallback city core obstacle
      list.push({ id: 'city_core', x: 0, z: 0, radius: 36 });
    }
    return list;
  }, [centerX, centerZ, cityObstaclesWorld, warehouseLocalPos]);

  useFrame((state) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (centerX - fx) ** 2 + (centerZ - fz) ** 2;
    const maxDistSq = graphicsQuality === 'medium' ? 620 * 620 : 880 * 880;
    const maxWorkerDistSq = graphicsQuality === 'medium' ? 420 * 420 : 620 * 620;

    const showPlots = distSq <= maxDistSq;
    const showWorkers = showPlots && distSq <= maxWorkerDistSq;

    if (rootRef.current && rootRef.current.visible !== showPlots) {
      rootRef.current.visible = showPlots;
    }
    if (workersRootRef.current && workersRootRef.current.visible !== showWorkers) {
      workersRootRef.current.visible = showWorkers;
    }
    if (!showWorkers || farmPlots.length === 0) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const wx0 = warehouseLocalPos[0];
    const wz0 = warehouseLocalPos[2] + 5.6;

    for (let i = 0; i < workers.length; i += 1) {
      const worker = workers[i];
      const grp = workerGroupRefs.current[i];
      if (!grp) continue;
      const farm = farmPlots[worker.farmIdx];
      if (!farm) continue;

      const cycle = (t * worker.speed + worker.phaseOffset) % 1;
      const dxFull = farm.localX - wx0;
      const dzFull = farm.localZ - wz0;
      const len = Math.max(0.01, Math.hypot(dxFull, dzFull));
      const perpX = (-dzFull / len) * worker.laneOffset;
      const perpZ = (dxFull / len) * worker.laneOffset;

      let progress = 0;
      let carrying = false;
      let working = false;
      let yaw = Math.atan2(dxFull, dzFull);

      if (cycle < 0.38) {
        progress = cycle / 0.38;
        yaw = Math.atan2(dxFull, dzFull);
      } else if (cycle < 0.54) {
        progress = 1;
        working = true;
        yaw = Math.atan2(dxFull, dzFull) + Math.sin(t * 5.0 + i) * 0.45;
      } else if (cycle < 0.92) {
        progress = 1 - (cycle - 0.54) / 0.38;
        carrying = true;
        yaw = Math.atan2(-dxFull, -dzFull);
      } else {
        progress = 0;
        carrying = false;
        yaw = Math.atan2(-dxFull, -dzFull);
      }

      const rawLx = wx0 + dxFull * progress + perpX * Math.sin(progress * Math.PI);
      const rawLz = wz0 + dzFull * progress + perpZ * Math.sin(progress * Math.PI);
      // Steer & resolve collision around city walls/buildings/warehouse
      const steer = computeObstacleAvoidanceSteer(
        rawLx,
        rawLz,
        carrying ? -dxFull : dxFull,
        carrying ? -dzFull : dzFull,
        1.8,
        localObstacles,
        5.5,
        4.0,
        i % 2 === 0 ? 1 : -1,
      );
      const safePos = resolveCircleCollisions(
        rawLx + steer.steerX * 0.65,
        rawLz + steer.steerZ * 0.65,
        1.8,
        localObstacles,
      );

      const lx = safePos.x;
      const lz = safePos.z;
      const groundAtWorker = getGroundY
        ? Math.max(waterLevel + 1.2, getGroundY(centerX + lx, centerZ + lz)) - cityGroundY
        : warehouseSample.floorY * (1 - progress) + farm.localY * progress;

      const bob =
        prefersReducedMotion
          ? 0
          : working
            ? Math.abs(Math.sin(t * 7.5 + i)) * 0.35
            : Math.abs(Math.sin(t * 8.5 + i * 1.3)) * 0.42;

      grp.position.set(lx, groundAtWorker + bob, lz);
      grp.rotation.set(working ? Math.sin(t * 7.5 + i) * 0.22 : 0, yaw, 0);

      const cargoMesh = workerCargoRefs.current[i];
      if (cargoMesh && cargoMesh.visible !== carrying) {
        cargoMesh.visible = carrying;
      }
    }
  });

  return (
    <group ref={rootRef}>
      {/* انبار شهر (مقصد تحویل محصول کارگران و قابل کلیک برای ورود به انبار سه‌بعدی) */}
      <group
        onClick={
          onSelectWarehouse
            ? (e) => {
                e.stopPropagation();
                onSelectWarehouse();
              }
            : undefined
        }
        onPointerOver={
          onSelectWarehouse
            ? () => {
                if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
              }
            : undefined
        }
        onPointerOut={
          onSelectWarehouse
            ? () => {
                if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
              }
            : undefined
        }
      >
        <CityWarehouseMesh
          position={[warehouseLocalPos[0], warehouseSample.floorY, warehouseLocalPos[2]]}
          foundationHeight={warehouseSample.foundationH}
          style={style}
          accentColor={accentColor}
          primaryColor={primaryColor}
          nightIntensity={nightIntensity}
          graphicsQuality={graphicsQuality}
        />
      </group>

      {/* قطعات مزارع / کارگاه‌ها در حاشیه شهر */}
      {farmPlots.map((plot) => (
        <RaceFarmOrWorkshopPlot
          key={plot.id}
          plot={plot}
          style={style}
          accentColor={accentColor}
          primaryColor={primaryColor}
          nightIntensity={nightIntensity}
          graphicsQuality={graphicsQuality}
        />
      ))}

      {/* کارگران متحرک در رفت‌وآمد بین مزارع و انبار شهر */}
      <group ref={workersRootRef}>
        {workers.map((worker, idx) => (
          <group
            key={worker.id}
            ref={(el) => {
              workerGroupRefs.current[idx] = el;
            }}
            position={[warehouseLocalPos[0], warehouseSample.floorY, warehouseLocalPos[2] + 5]}
          >
            <RaceWorkerModel
              style={style}
              accentColor={accentColor}
              primaryColor={primaryColor}
              cargoRef={(el) => {
                workerCargoRefs.current[idx] = el;
              }}
            />
          </group>
        ))}
      </group>
    </group>
  );
};

interface NativeCityClusterProps {
  city: NativeCitySpec;
  worldX: number;
  worldZ: number;
  seedSkin: SeedSkin;
  playerLevel: number;
  relationStatus?: NativeCityRelationStatus;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  waterLevel: number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  onSelectCity?: (city: NativeCitySpec) => void;
  getWorldChunkLod?: (worldX: number, worldZ: number) => {
    lod: WorldChunkLodTier;
    hasPendingActivations: boolean;
  };
}

const CITY_CITIZEN_COUNT = 6;

/**
 * یک شهر بومی کامل با محوطه ۱۰ برابری شامل سکوی شهر، معماری مخصوص نژاد، انبار، مزارع حاشیه‌ای، کارگران در حال رفت‌وآمد و شهروندان بومی
 */
const NativeCityCluster: React.FC<NativeCityClusterProps> = ({
  city,
  worldX,
  worldZ,
  seedSkin,
  playerLevel,
  relationStatus,
  groundY,
  getGroundY,
  waterLevel,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
  onSelectCity,
  getWorldChunkLod,
}) => {
  const isAllied = relationStatus === 'allied';
  const isConquered = relationStatus === 'conquered';
  const isControlled = isAllied || isConquered;
  const isLocked = !isControlled && playerLevel < city.unlockLevel;
  const [hovered, setHovered] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  const empirePrimary = seedSkin.primaryColor || '#38bdf8';
  const empireAccent = seedSkin.accentColor || '#facc15';
  const bannerColor = isLocked ? '#64748b' : isControlled ? empirePrimary : city.accentColor;
  const bannerTrimColor = isLocked ? '#94a3b8' : isControlled ? empireAccent : city.accentColor;

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useEffect(() => {
    if (!detailsExpanded) return;
    const timer = window.setTimeout(() => {
      setDetailsExpanded(false);
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [detailsExpanded]);

  const handleCityInteract = (e?: { stopPropagation?: () => void }) => {
    e?.stopPropagation?.();
    if (isLocked) {
      setDetailsExpanded(true);
    }
    onSelectCity?.(city);
  };

  const style = useMemo(() => resolveCityArchitectureStyle(city), [city]);
  const cityRootRef = useRef<THREE.Group | null>(null);
  const cityDetailsRef = useRef<THREE.Group | null>(null);
  const citizenRefs = useRef<Array<THREE.Group | null>>([]);
  const flagBannerRef = useRef<THREE.Mesh | null>(null);
  const auraRingRef = useRef<THREE.Mesh | null>(null);

  const getLocalPlacement = useMemo(
    () => (lx: number, lz: number, localFootprint = 0.55) => {
      const sample = sampleSlopedFoundation(
        getGroundY,
        worldX + lx * RIVAL_CITY_SCALE,
        worldZ + lz * RIVAL_CITY_SCALE,
        localFootprint * RIVAL_CITY_SCALE,
        groundY,
        RIVAL_CITY_SCALE,
        0.3,
      );
      return { floorY: sample.floorLocalY, foundationH: sample.foundationHeight };
    },
    [getGroundY, worldX, worldZ, groundY],
  );

  const cityWallSegments = useMemo(
    () =>
      buildPolygonalWallSegments(
        12,
        3.48,
        0.3,
        0.85,
        [Math.PI / 2],
        0.34,
        `nc_wall_${city.id}`,
      ),
    [city.id],
  );

  const localObstacles = useMemo(() => buildNativeCityLocalObstacles(), []);
  const worldCityObstacles = useMemo<CollisionCircle[]>(
    () =>
      localObstacles.map((o) => ({
        id: `${city.id}_${o.id}`,
        x: worldX + o.x * RIVAL_CITY_SCALE,
        z: worldZ + o.z * RIVAL_CITY_SCALE,
        radius: o.radius * RIVAL_CITY_SCALE,
      })),
    [city.id, localObstacles, worldX, worldZ],
  );

  const ACTOR_RADIUS = 0.22;
  const walkerWaypoints = useMemo<ReadonlyArray<[number, number]>>(() => {
    const raw: Array<[number, number]> = [
      [0.0, 2.38],    // میدان جلوی دروازه
      [-1.78, 1.55],  // جلوی عمارت جنوب‌غربی
      [1.78, 1.55],   // جلوی عمارت جنوب‌شرقی
      [-2.55, -0.32], // گذرگاه غربی
      [2.55, -0.32],  // گذرگاه شرقی
      [-1.48, -2.36], // حیاط عمارت شمال‌غربی
      [1.48, -2.36],  // حیاط عمارت شمال‌شرقی
      [0.0, -2.62],   // باغ شمالی پشت ارگ
      [-1.12, 2.75],  // مسیر دروازه غربی
      [1.12, 2.75],   // مسیر دروازه شرقی
    ];
    return raw.map(([wx, wz]) => {
      const p = resolveCircleCollisions(wx, wz, ACTOR_RADIUS + 0.08, localObstacles);
      return [p.x, p.z];
    });
  }, [localObstacles]);

  const walkerInitial = useMemo(
    () => {
      const nativeWalkerRoles = [
        'blacksmith',
        'baker',
        'child_student',
        'scholar',
        'hunter_guild',
        'child_student',
      ] as const;
      return Array.from({ length: CITY_CITIZEN_COUNT }, (_, idx) => {
        const walkerRole = nativeWalkerRoles[idx % nativeWalkerRoles.length];
        const isChildWalker = walkerRole === 'child_student';
        const startWpIdx = (idx * 2 + city.unlockLevel) % walkerWaypoints.length;
        const nextWpIdx = (startWpIdx + 2 + (idx % 3)) % walkerWaypoints.length;
        const offsetAng = seededOffset(idx * 41 + city.unlockLevel * 7) * Math.PI * 2;
        const offsetR = 0.16 + seededOffset(idx * 23 + 11) * 0.24;
        const offX = Math.cos(offsetAng) * offsetR;
        const offZ = Math.sin(offsetAng) * offsetR;
        const startWp = walkerWaypoints[startWpIdx];
        const nextWp = walkerWaypoints[nextWpIdx];
        const p = resolveCircleCollisions(
          startWp[0] + offX,
          startWp[1] + offZ,
          ACTOR_RADIUS,
          localObstacles,
        );
        const target = resolveCircleCollisions(
          nextWp[0] + offX * 0.85,
          nextWp[1] + offZ * 0.85,
          ACTOR_RADIUS,
          localObstacles,
        );
        const initialYaw = Math.atan2(target.x - p.x, target.z - p.z);
        return {
          id: `${city.id}_npc_${idx}`,
          role: walkerRole,
          x: p.x,
          z: p.z,
          targetX: target.x,
          targetZ: target.z,
          waypointIdx: nextWpIdx,
          personalOffX: offX,
          personalOffZ: offZ,
          speed: isChildWalker
            ? 1.04 + seededOffset(idx * 31 + 3) * 0.28
            : 0.78 + seededOffset(idx * 31 + 3) * 0.36,
          smoothedSpeed: 0,
          yaw: initialYaw,
          pauseTimer: idx % 3 === 0 ? 0.6 + seededOffset(idx * 17 + 9) * 1.4 : 0,
          phase: seededOffset(idx * 13 + 5) * Math.PI * 2,
          sideBias: (idx % 2 === 0 ? 1 : -1) as 1 | -1,
          motionState: {
            isResting: idx % 3 === 0,
            activity: (idx % 3 === 0 ? 'idle' : 'walk') as 'idle' | 'walk',
            velocityX: 0,
            velocityZ: 0,
            role: walkerRole,
          },
        };
      });
    },
    [city.id, city.unlockLevel, localObstacles, walkerWaypoints],
  );

  const walkerSimRef = useRef(
    walkerInitial.map((w) => ({ ...w, motionState: { ...w.motionState } })),
  );
  if (
    walkerSimRef.current.length !== walkerInitial.length ||
    walkerSimRef.current[0]?.id !== walkerInitial[0]?.id
  ) {
    walkerSimRef.current = walkerInitial.map((w) => ({
      ...w,
      motionState: { ...w.motionState },
    }));
  }

  useFrame((state, delta) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (worldX - fx) ** 2 + (worldZ - fz) ** 2;
    const maxCityDistSq = graphicsQuality === 'medium' ? 880 * 880 : 1320 * 1320;
    const maxDetailDistSq = graphicsQuality === 'medium' ? 460 * 460 : 680 * 680;

    const chunkInfo = getWorldChunkLod ? getWorldChunkLod(worldX, worldZ) : null;
    const chunkVisible =
      !chunkInfo || chunkInfo.hasPendingActivations || chunkInfo.lod !== 'unloaded';
    const chunkAllowsDetails =
      !chunkInfo || chunkInfo.lod === 'high' || chunkInfo.lod === 'medium';

    const showCity = distSq <= maxCityDistSq && chunkVisible;
    const showDetails = showCity && distSq <= maxDetailDistSq && chunkAllowsDetails;

    if (cityRootRef.current && cityRootRef.current.visible !== showCity) {
      cityRootRef.current.visible = showCity;
    }
    if (cityDetailsRef.current && cityDetailsRef.current.visible !== showDetails) {
      cityDetailsRef.current.visible = showDetails;
    }

    if (!showCity || prefersReducedMotion) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    if (showDetails) {
      const walkers = walkerSimRef.current;
      const SEPARATION_RADIUS = 0.62;
      const SEPARATION_RADIUS_SQ = SEPARATION_RADIUS * SEPARATION_RADIUS;

      for (let i = 0; i < walkers.length; i += 1) {
        const w = walkers[i];
        const grp = citizenRefs.current[i];
        if (!grp) continue;

        let vx = 0;
        let vz = 0;

        if (w.pauseTimer > 0) {
          w.pauseTimer = Math.max(0, w.pauseTimer - dt);
          w.smoothedSpeed = THREE.MathUtils.damp(w.smoothedSpeed, 0, 7.5, dt);
          w.motionState.isResting = true;
          w.motionState.activity = 'idle';
          w.motionState.velocityX = 0;
          w.motionState.velocityZ = 0;
        } else {
          const dx = w.targetX - w.x;
          const dz = w.targetZ - w.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.24) {
            // انتخاب مقصد جدید متفاوت از مسیر فعلی + مکث طبیعی در مقصد
            const stepJump = 2 + Math.floor(Math.random() * Math.max(1, walkerWaypoints.length - 3));
            const nextIdx = (w.waypointIdx + stepJump) % walkerWaypoints.length;
            w.waypointIdx = nextIdx;
            const wp = walkerWaypoints[nextIdx];
            const jitterAng = Math.random() * Math.PI * 2;
            const jitterR = 0.12 + Math.random() * 0.26;
            const next = resolveCircleCollisions(
              wp[0] + w.personalOffX * 0.6 + Math.cos(jitterAng) * jitterR,
              wp[1] + w.personalOffZ * 0.6 + Math.sin(jitterAng) * jitterR,
              ACTOR_RADIUS,
              localObstacles,
            );
            w.targetX = next.x;
            w.targetZ = next.z;
            w.pauseTimer = 1.6 + Math.random() * 2.6;
            w.smoothedSpeed = THREE.MathUtils.damp(w.smoothedSpeed, 0, 8.0, dt);
            w.motionState.isResting = true;
            w.motionState.activity = 'idle';
            w.motionState.velocityX = 0;
            w.motionState.velocityZ = 0;
          } else {
            const dirX = dx / dist;
            const dirZ = dz / dist;
            const steer = computeObstacleAvoidanceSteer(
              w.x,
              w.z,
              dirX,
              dirZ,
              ACTOR_RADIUS,
              localObstacles,
              0.75,
              2.4,
              w.sideBias,
            );

            // نیروی دافعه سبک برای جلوگیری از تجمع شهروندان روی هم
            let sepX = 0;
            let sepZ = 0;
            for (let j = 0; j < walkers.length; j += 1) {
              if (j === i) continue;
              const other = walkers[j];
              const ox = w.x - other.x;
              const oz = w.z - other.z;
              const dSq = ox * ox + oz * oz;
              if (dSq > 1e-5 && dSq < SEPARATION_RADIUS_SQ) {
                const d = Math.sqrt(dSq);
                const strength = (SEPARATION_RADIUS - d) / SEPARATION_RADIUS;
                sepX += (ox / d) * strength * 1.45;
                sepZ += (oz / d) * strength * 1.45;
              }
            }

            let mx = dirX + steer.steerX + sepX;
            let mz = dirZ + steer.steerZ + sepZ;
            const mLen = Math.hypot(mx, mz) || 1;
            mx /= mLen;
            mz /= mLen;

            // کاهش سرعت نرم هنگام نزدیک شدن به مقصد (ease-in/out)
            const slowFactor = THREE.MathUtils.smoothstep(dist, 0.22, 0.95);
            const targetSpeed = w.speed * (0.28 + 0.72 * slowFactor);
            w.smoothedSpeed = THREE.MathUtils.damp(w.smoothedSpeed, targetSpeed, 5.2, dt);

            const prevX = w.x;
            const prevZ = w.z;
            const safe = resolveCircleCollisions(
              w.x + mx * w.smoothedSpeed * dt,
              w.z + mz * w.smoothedSpeed * dt,
              ACTOR_RADIUS,
              localObstacles,
            );
            w.x = safe.x;
            w.z = safe.z;
            const invDt = dt > 1e-4 ? 1 / dt : 0;
            vx = (w.x - prevX) * invDt;
            vz = (w.z - prevZ) * invDt;

            const desiredYaw = Math.atan2(mx, mz);
            let angleDiff = desiredYaw - w.yaw;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            w.yaw += angleDiff * (1 - Math.exp(-7.5 * dt));

            const actualSpeed = Math.hypot(vx, vz);
            w.motionState.isResting = actualSpeed < 0.08;
            w.motionState.activity = actualSpeed < 0.08 ? 'idle' : 'walk';
            w.motionState.velocityX = vx;
            w.motionState.velocityZ = vz;
          }
        }

        const localY = getGroundY
          ? (getGroundY(worldX + w.x * RIVAL_CITY_SCALE, worldZ + w.z * RIVAL_CITY_SCALE) -
              groundY) /
            RIVAL_CITY_SCALE
          : 0.04;
        grp.position.set(w.x, localY, w.z);
        grp.rotation.set(0, w.yaw, 0);
      }
    }

    if (flagBannerRef.current) {
      flagBannerRef.current.rotation.y = Math.sin(t * 3.4 + city.unlockLevel) * 0.18;
    }
    if (auraRingRef.current && isControlled) {
      const pulse = 1 + Math.sin(t * 2.6) * 0.04;
      auraRingRef.current.scale.set(pulse, pulse, 1);
    }
  });

  const faUnlockLevel = city.unlockLevel.toLocaleString('fa-IR');
  const showSecondaryDetails = hovered || detailsExpanded;

  // پالت مات و طبیعی خاک/سنگ هم‌آمیخته با زیست‌بوم سیاره (بدون هیچ دیسک نئونی یا بنفش درخشان)
  const biomeEarthBase =
    style === 'sylvan'
      ? '#5b6351'
      : style === 'forge'
        ? '#524b46'
        : style === 'temple'
          ? '#6f675a'
          : style === 'scifi'
            ? '#575d63'
            : '#635d53';
  const plazaEarthColor = blendColor(seedSkin.primaryColor || '#64748b', biomeEarthBase, 0.88);
  const plazaStoneColor = blendColor(plazaEarthColor, '#827b70', 0.56);
  const plazaCurbColor = blendColor(plazaStoneColor, '#4b463f', 0.45);
  const plazaCurbHoverColor = blendColor(plazaStoneColor, '#a39988', 0.5);

  const flagP = getLocalPlacement(2.65, 1.95, 0.3);
  const gateP = getLocalPlacement(0, 3.46, 1.0);
  const cornerWatchtowers = useMemo<ReadonlyArray<[number, number]>>(() => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 4; i += 1) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      pts.push([Math.cos(ang) * 3.48, Math.sin(ang) * 3.48]);
    }
    return pts;
  }, []);

  return (
    <group ref={cityRootRef} position={[worldX, groundY, worldZ]}>
      {/* هسته کامل شهر بومی با مقیاس هم‌تراز با شهرک بازیکن */}
      <group scale={RIVAL_CITY_SCALE}>
        <mesh
          position={[0, 1.3, 0]}
          onClick={handleCityInteract}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setHovered(false);
          }}
        >
          <cylinderGeometry args={[4.4, 4.55, 2.9, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <WorldHtml
          position={[0, 4.95, 0]}
          center
          distanceFactor={265}
          zIndexRange={[10, 1]}
          style={{ pointerEvents: 'auto' }}
        >
          <div
            dir="rtl"
            role="button"
            tabIndex={0}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onClick={(e) => handleCityInteract(e)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleCityInteract(e);
              }
            }}
            className="select-none cursor-pointer flex flex-col items-center gap-1 text-center"
          >
            {/* نشان اصلی و فشرده نام شهر (همیشه بدون هم‌پوشانی) */}
            <div
              style={
                isControlled
                  ? {
                      borderColor: empireAccent,
                    }
                  : undefined
              }
              className={`whitespace-nowrap rounded-xl px-2.5 py-1 border shadow-lg flex items-center justify-center gap-1.5 ${
                isLocked
                  ? 'bg-[#0b0e1a]/95 border-slate-500/75'
                  : isControlled
                    ? 'bg-[#091224]/95'
                    : 'bg-[#0b1326]/95 border-cyan-400/75'
              }`}
            >
              <span className="text-xs" aria-hidden="true">
                {city.icon}
              </span>
              <span className="text-[11px] font-extrabold text-white">
                {city.name}
              </span>
              {isLocked ? (
                <span className="text-[10px] text-rose-300" aria-hidden="true">
                  🔒
                </span>
              ) : isControlled ? (
                <span className="text-[10px] text-amber-300" aria-hidden="true">
                  👑
                </span>
              ) : null}
            </div>

            {/* جزئیات ثانویه (نژاد، سطح بازگشایی و اعلان قفل) فقط هنگام هاور یا کلیک در یک پشته عمودی منظم */}
            {showSecondaryDetails && (
              <div className="flex flex-col items-center gap-1">
                <div className="whitespace-nowrap rounded-lg px-2 py-0.5 bg-[#0b1326]/95 border border-slate-600/70 text-[10px] font-bold text-slate-200 shadow">
                  نژاد: {city.raceName}
                </div>
                {isLocked ? (
                  <>
                    <div className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-950/95 border border-rose-400/60 text-[10px] font-extrabold text-rose-200 tabular-nums shadow">
                      <span aria-hidden="true">🔒</span>
                      <span>بازگشایی در لول {faUnlockLevel}</span>
                    </div>
                    <div className="whitespace-nowrap px-2 py-0.5 rounded-md bg-amber-950/95 border border-amber-400/55 text-[10px] font-bold text-amber-100 shadow">
                      برای تعامل به سطح {faUnlockLevel} برسید
                    </div>
                  </>
                ) : isAllied ? (
                  <div className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/95 border border-emerald-400/60 text-[10px] font-extrabold text-emerald-200 shadow">
                    <span>👑 تحت فرمان شما · متحد 🤝</span>
                  </div>
                ) : isConquered ? (
                  <div className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-950/95 border border-amber-400/60 text-[10px] font-extrabold text-amber-200 shadow">
                    <span>👑 تحت فرمان شما · فتح‌شده ⚔️</span>
                  </div>
                ) : (
                  <div className="whitespace-nowrap inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-950/90 border border-emerald-400/50 text-[10px] font-extrabold text-emerald-200 shadow">
                    <span>{city.specialty}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </WorldHtml>

        {/* میدان طبیعی خاکی-سنگی مات هم‌آمیخته با زیست‌بوم (بدون دیسک نئونی یا درخشش مصنوعی) */}
        <mesh
          position={[0, -1.22, 0]}
          receiveShadow
          onClick={handleCityInteract}
        >
          <cylinderGeometry args={[4.45, 5.45, 2.5, 14]} />
          <meshStandardMaterial
            color={plazaEarthColor}
            roughness={0.95}
            metalness={0.02}
            emissive="#000000"
            emissiveIntensity={0}
            flatShading
          />
        </mesh>

        {/* سنگ‌فرش مات محوطه داخلی شهر */}
        <mesh
          position={[0, 0.01, 0]}
          receiveShadow
          onClick={handleCityInteract}
        >
          <cylinderGeometry args={[3.78, 3.98, 0.16, 12]} />
          <meshStandardMaterial
            color={plazaStoneColor}
            roughness={0.95}
            metalness={0.04}
            emissive="#000000"
            emissiveIntensity={0}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        {/* جدول سنگی مات پیرامون میدان شهر */}
        <mesh position={[0, 0.095, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[3.56, hovered ? 3.84 : 3.78, 12]} />
          <meshStandardMaterial
            color={hovered ? plazaCurbHoverColor : plazaCurbColor}
            roughness={0.95}
            metalness={0.04}
            emissive="#000000"
            emissiveIntensity={0}
          />
        </mesh>

        {isControlled && (
          <group>
            <mesh ref={auraRingRef} position={[0, 0.105, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <ringGeometry args={[3.86, 4.12, 16]} />
              <meshStandardMaterial
                color={blendColor(empireAccent, '#78716c', 0.65)}
                roughness={0.95}
                metalness={0.08}
                emissive="#000000"
                emissiveIntensity={0}
              />
            </mesh>
            {graphicsQuality === 'high' && (
              <pointLight position={[0, 2.8, 0]} color={empireAccent} intensity={1.8} distance={160} />
            )}
          </group>
        )}

        {/* میله و پرچم شهر چسبیده به زمین */}
        <group position={[2.65, flagP.floorY, 1.95]}>
          <mesh position={[0, 1.45, 0]} castShadow>
            <cylinderGeometry args={[0.06, 0.08, 2.9, 8]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[0, 2.96, 0]}>
            <octahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial
              color={bannerTrimColor}
              emissive={bannerTrimColor}
              emissiveIntensity={isControlled ? 1.5 : 0.4}
              toneMapped={false}
            />
          </mesh>
          <mesh ref={flagBannerRef} position={[0.46, 2.52, 0]} castShadow>
            <boxGeometry args={[0.92, 0.56, 0.05]} />
            <meshStandardMaterial
              color={bannerColor}
              emissive={bannerTrimColor}
              emissiveIntensity={isControlled ? 0.85 : 0.18}
              roughness={0.45}
              metalness={0.2}
            />
          </mesh>
        </group>

        {/* ارگ مرکزی و عمارت‌های تخصصی (آهنگری، نانوایی، مدرسه، دانشگاه) با پل‌های ارتباطی */}
        <NativeCityBuildings
          city={city}
          style={style}
          isLocked={isLocked}
          accentOverride={isControlled ? empireAccent : undefined}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          graphicsQuality={graphicsQuality}
          getLocalPlacement={getLocalPlacement}
        />

        {/* جزئیات دفاعی و پیرامونی با InstancedMesh، دروازه طاق‌دار، برجک‌ها و شهروندان با قابلیت دوری از برخورد */}
        <group ref={cityDetailsRef}>
          <NativeCityInstancedPerimeter
            style={style}
            accentColor={bannerTrimColor}
            nightIntensity={nightIntensity}
            wallSegments={cityWallSegments}
            getLocalPlacement={getLocalPlacement}
          />

          <NativeCityGatehouse
            position={[0, gateP.floorY, 3.46]}
            foundationHeight={gateP.foundationH}
            style={style}
            bannerColor={bannerColor}
            trimColor={bannerTrimColor}
            nightIntensity={nightIntensity}
            graphicsQuality={graphicsQuality}
          />

          {cornerWatchtowers.map(([cx, cz], idx) => {
            const wtP = getLocalPlacement(cx, cz, 0.45);
            return (
              <CityCornerWatchtowerMesh
                key={`city_corner_wt_${idx}`}
                position={[cx, wtP.floorY, cz]}
                foundationHeight={wtP.foundationH}
                style={style}
                accentColor={bannerColor}
                flagColor={idx % 2 === 0 ? bannerTrimColor : bannerColor}
                nightIntensity={nightIntensity}
                graphicsQuality={graphicsQuality}
              />
            );
          })}

          {walkerInitial.map((walker, idx) => (
            <group
              key={walker.id}
              ref={(el) => {
                citizenRefs.current[idx] = el;
              }}
              position={[walker.x, getLocalPlacement(walker.x, walker.z, 0.2).floorY, walker.z]}
            >
              <RaceAvatar3D
                race={city.raceName}
                role={walker.role}
                ageStage={walker.role === 'child_student' ? 'child' : undefined}
                graphicsQuality={graphicsQuality}
                isHero={false}
                scale={0.44}
                primaryColor={isControlled ? empirePrimary : city.accentColor}
                accentColor={isControlled ? empireAccent : seedSkin.accentColor}
                prefersReducedMotion={prefersReducedMotion}
                phaseOffset={walker.phase}
                motionState={walkerSimRef.current[idx]?.motionState ?? walker.motionState}
              />
            </group>
          ))}
        </group>
      </group>

      {/* مزارع/کارگاه‌های اختصاصی حاشیه شهر + انبار + کارگران در رفت‌وآمد با دوری از دیوارها */}
      <CityFarmsAndWorkers
        centerX={worldX}
        centerZ={worldZ}
        cityGroundY={groundY}
        style={style}
        accentColor={bannerTrimColor}
        primaryColor={bannerColor}
        farmRadius={96}
        warehouseLocalPos={[38, 1.4, 38]}
        getGroundY={getGroundY}
        waterLevel={waterLevel}
        prefersReducedMotion={prefersReducedMotion}
        nightIntensity={nightIntensity}
        focusTargetRef={focusTargetRef}
        graphicsQuality={graphicsQuality}
        seedSalt={city.unlockLevel * 37 + Math.round(Math.abs(worldX + worldZ))}
        cityObstaclesWorld={worldCityObstacles}
      />
    </group>
  );
};

interface DungeonEntranceMeshProps {
  dungeon: DungeonSpec;
  worldX: number;
  worldZ: number;
  groundY: number;
  getGroundY?: (x: number, z: number) => number;
  isCleared: boolean;
  clearedFloorsCount?: number;
  threatState?: DungeonThreatSnapshot;
  nearestCityLabel?: string;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  onSelectDungeon?: (dungeon: DungeonSpec) => void;
}

function formatThreatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

const DUNGEON_PILLAR_LAYOUT: readonly {
  x: number;
  z: number;
  height: number;
  hasBrazier: boolean;
}[] = [
  { x: -2.45, z: 1.65, height: 2.35, hasBrazier: true },
  { x: 2.45, z: 1.65, height: 2.35, hasBrazier: true },
  { x: -2.85, z: -0.65, height: 2.75, hasBrazier: true },
  { x: 2.85, z: -0.65, height: 2.75, hasBrazier: true },
  { x: -2.05, z: -2.15, height: 1.85, hasBrazier: false },
  { x: 2.05, z: -2.15, height: 2.1, hasBrazier: false },
] as const;

/**
 * مدل سه‌بعدی ورودی دانجن: طاق سنگی عظیم، پورتال چرخان بنفش یا آتشین و ستون‌های باستانی پیرامون
 */
const DungeonEntranceMesh: React.FC<DungeonEntranceMeshProps> = ({
  dungeon,
  worldX,
  worldZ,
  groundY,
  getGroundY,
  isCleared,
  clearedFloorsCount = 0,
  threatState,
  nearestCityLabel,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
  onSelectDungeon,
}) => {
  const [hovered, setHovered] = useState(false);
  const dungeonRootRef = useRef<THREE.Group | null>(null);
  const dungeonDetailsRef = useRef<THREE.Group | null>(null);
  const outerSwirlRef = useRef<THREE.Mesh | null>(null);
  const innerVortexRef = useRef<THREE.Mesh | null>(null);
  const shardGroupRef = useRef<THREE.Group | null>(null);
  const coreDiscRef = useRef<THREE.Mesh | null>(null);
  const portalOuterRingRef = useRef<THREE.Mesh | null>(null);
  const keystoneRef = useRef<THREE.Mesh | null>(null);
  const portalParticlesRef = useRef<THREE.Points | null>(null);
  const portalParticlesMatRef = useRef<THREE.PointsMaterial | null>(null);

  const foundationSample = useMemo(
    () => sampleSlopedFoundation(getGroundY, worldX, worldZ, 34, groundY, 8.5, 0.72),
    [getGroundY, worldX, worldZ, groundY],
  );

  const isFiery = dungeon.portalTheme === 'fiery';
  const portalPrimary = isFiery ? '#f97316' : '#a855f7';
  const portalSecondary = isFiery ? '#fde047' : '#e879f9';
  const portalDeep = isFiery ? '#9a3412' : '#4c1d95';
  const stoneMain = isFiery ? '#292524' : '#334155';
  const stoneTrim = isFiery ? '#44403c' : '#475569';

  const facingYaw = useMemo(() => {
    const angleToOrigin = Math.atan2(-worldX, 600 - worldZ);
    return angleToOrigin * 0.45;
  }, [worldX, worldZ]);

  const portalParticleTexture = useMemo(() => getDungeonPortalParticleTexture(), []);

  // ذرات نئونی بنفش چرخان پیرامون طاق و پورتال ورودی دانجن
  const portalParticlesGeo = useMemo(() => {
    const count = graphicsQuality === 'medium' ? 68 : 108;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#c084fc'),
      new THREE.Color('#d946ef'),
      new THREE.Color('#a855f7'),
      new THREE.Color('#f0abfc'),
    ];
    let seedBase = 0;
    for (let k = 0; k < dungeon.id.length; k += 1) {
      seedBase += dungeon.id.charCodeAt(k) * (k + 1);
    }

    for (let i = 0; i < count; i += 1) {
      const r1 = seededOffset(seedBase + i * 3 + 1);
      const r2 = seededOffset(seedBase + i * 3 + 2);
      const r3 = seededOffset(seedBase + i * 3 + 3);
      const angle = (i / count) * Math.PI * 2 + r1 * 0.5;
      const radius = 1.2 + r2 * 1.65;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius * 1.08 + (r3 - 0.5) * 0.45;
      positions[i * 3 + 2] = (r1 - 0.5) * 1.25;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, [dungeon.id, graphicsQuality]);

  useEffect(() => {
    return () => {
      portalParticlesGeo.dispose();
    };
  }, [portalParticlesGeo]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useFrame((state, delta) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (worldX - fx) ** 2 + (worldZ - fz) ** 2;
    const maxDungeonDistSq = graphicsQuality === 'medium' ? 860 * 860 : 1260 * 1260;
    const maxDetailDistSq = graphicsQuality === 'medium' ? 460 * 460 : 660 * 660;

    const showRoot = distSq <= maxDungeonDistSq;
    const showDetails = showRoot && distSq <= maxDetailDistSq;

    if (dungeonRootRef.current && dungeonRootRef.current.visible !== showRoot) {
      dungeonRootRef.current.visible = showRoot;
    }
    if (dungeonDetailsRef.current && dungeonDetailsRef.current.visible !== showDetails) {
      dungeonDetailsRef.current.visible = showDetails;
    }
    if (!showRoot) return;

    // محاسبه فاصله واقعی دوربین تا پورتال برای واکنش پویا به نزدیک شدن بازیکن
    const camDx = state.camera.position.x - worldX;
    const camDy = state.camera.position.y - (groundY + 16.0);
    const camDz = state.camera.position.z - worldZ;
    const cameraDistance = Math.sqrt(camDx * camDx + camDy * camDy + camDz * camDz);
    const proximity = THREE.MathUtils.clamp((440 - cameraDistance) / 340, 0, 1);
    const proximityBoost = proximity * proximity;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const threatRatio = !isCleared && threatState ? Math.min(1, threatState.progress / 100) : 0;
    const breachBoost = !isCleared && threatState?.isBreached ? 1.35 : 0;
    const swirlSpeedScale =
      1 + proximityBoost * 1.95 + threatRatio * 1.15 + breachBoost + (hovered ? 0.35 : 0);

    if (!prefersReducedMotion) {
      if (outerSwirlRef.current) {
        outerSwirlRef.current.rotation.z += dt * 1.45 * swirlSpeedScale;
      }
      if (innerVortexRef.current) {
        innerVortexRef.current.rotation.z -= dt * 2.35 * swirlSpeedScale;
      }
      if (showDetails && shardGroupRef.current) {
        shardGroupRef.current.rotation.z += dt * 0.9 * swirlSpeedScale;
      }
      if (portalParticlesRef.current) {
        portalParticlesRef.current.rotation.z +=
          dt * (0.65 + proximityBoost * 3.15 + threatRatio * 1.4 + (hovered ? 0.55 : 0));
        portalParticlesRef.current.rotation.y =
          Math.sin(t * (0.7 + proximityBoost * 1.25)) * (0.18 + proximityBoost * 0.16);
      }
    }

    if (portalParticlesMatRef.current) {
      portalParticlesMatRef.current.opacity = Math.min(
        1,
        0.58 + proximityBoost * 0.38 + threatRatio * 0.18 + (hovered ? 0.08 : 0),
      );
      portalParticlesMatRef.current.size =
        0.22 + proximityBoost * 0.18 + threatRatio * 0.08 + (hovered ? 0.04 : 0);
    }

    const pulse = Math.sin(t * (3.4 + proximityBoost * 2.2 + threatRatio * 3.0)) * 0.32;
    const hoverGlow = hovered ? 0.35 : 0;
    const proximityGlow = proximityBoost * 1.85 + threatRatio * 0.75 + breachBoost * 0.55;

    if (coreDiscRef.current) {
      const mat = coreDiscRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.55 + pulse + nightIntensity * 0.45 + proximityGlow + hoverGlow;
    }
    if (outerSwirlRef.current) {
      const mat = outerSwirlRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity =
        1.85 + nightIntensity * 0.55 + proximityBoost * 1.45 + threatRatio * 0.65 + hoverGlow;
    }
    if (innerVortexRef.current) {
      const mat = innerVortexRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.6 + proximityBoost * 1.3 + threatRatio * 0.55 + hoverGlow * 0.8;
    }
    if (portalOuterRingRef.current) {
      const mat = portalOuterRingRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity =
        1.15 + nightIntensity * 0.5 + proximityBoost * 1.1 + threatRatio * 0.5 + hoverGlow * 0.5;
    }
    if (keystoneRef.current) {
      const mat = keystoneRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity =
        1.45 + nightIntensity * 0.6 + proximityBoost * 1.15 + threatRatio * 0.7 + hoverGlow;
    }
  });

  const guardianTotal = Math.max(1, dungeon.floors - 1);
  const clampedClearedFloors = Math.max(0, Math.min(guardianTotal, clearedFloorsCount));
  const threatPct = threatState ? Math.max(0, Math.min(100, Math.round(threatState.progress))) : 0;
  const isDangerHigh = !isCleared && (threatPct >= 70 || Boolean(threatState?.isBreached));

  return (
    <group
      ref={dungeonRootRef}
      position={[worldX, groundY, worldZ]}
      rotation={[0, facingYaw, 0]}
      scale={8.5}
      onClick={(e) => {
        e.stopPropagation();
        onSelectDungeon?.(dungeon);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* نشانگر شناور نام، سطح پیشنهادی و نوار خطر (Threat Timer) بالای ورودی دانجن */}
      <WorldHtml
        position={[0, 6.25, 0]}
        center
        distanceFactor={280}
        zIndexRange={[11, 1]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          dir="rtl"
          className={`pointer-events-none select-none whitespace-nowrap rounded-xl px-2.5 py-1.5 border text-center transition-transform duration-150 ${
            hovered ? 'scale-105' : ''
          } ${
            isDangerHigh
              ? 'bg-[#21090e]/95 border-rose-500/90 shadow-[0_6px_26px_rgba(244,63,94,0.55)]'
              : isFiery
                ? 'bg-[#1c0c08]/95 border-orange-400/80 shadow-[0_6px_22px_rgba(249,115,22,0.45)]'
                : 'bg-[#140b24]/95 border-purple-400/80 shadow-[0_6px_22px_rgba(168,85,247,0.45)]'
          }`}
        >
          <div className="text-[11px] font-extrabold text-white">
            {dungeon.icon} {dungeon.name} · سطح {dungeon.recommendedLevel.toLocaleString('fa-IR')}
          </div>
          {nearestCityLabel && !isCleared && (
            <div className="text-[9px] font-bold text-emerald-300/95 mt-0.5">
              🛡️ نزدیک‌ترین شهر: {nearestCityLabel}
            </div>
          )}
          {isCleared ? (
            <div className="text-[9px] font-bold text-amber-300 mt-0.5">
              👑 فتح‌شده (پورتال مهار شد)
            </div>
          ) : (
            <div className="mt-1 space-y-1 min-w-[148px]">
              {clampedClearedFloors > 0 && (
                <div className="text-[9px] font-bold text-cyan-300 tabular-nums">
                  {clampedClearedFloors >= guardianTotal
                    ? '🔓 درِ تالار باس باز شد!'
                    : `طبقات نگهبان: ${clampedClearedFloors.toLocaleString('fa-IR')}/${guardianTotal.toLocaleString('fa-IR')}`}
                </div>
              )}
              {threatState && (
                <>
                  <div className="flex items-center justify-between gap-2 text-[9px] font-extrabold tabular-nums">
                    <span
                      className={
                        threatState.activeMonsters > 0
                          ? 'text-rose-300'
                          : threatPct >= 70
                            ? 'text-amber-300'
                            : 'text-slate-300'
                      }
                    >
                      {threatState.activeMonsters > 0
                        ? `🔥 یورش فعال (${threatState.activeMonsters.toLocaleString('fa-IR')} هیولا)`
                        : threatPct >= 70
                          ? '⚠️ خروج هیولا نزدیک است'
                          : 'نوار خطر پورتال'}
                    </span>
                    <span className="text-slate-200">
                      {threatState.activeMonsters > 0
                        ? `${threatPct.toLocaleString('fa-IR')}٪`
                        : formatThreatCountdown(threatState.secondsLeft)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-950/90 overflow-hidden border border-white/10">
                    <div
                      className={`h-full transition-all duration-300 ${
                        threatState.activeMonsters > 0 || threatPct >= 75
                          ? 'bg-gradient-to-l from-rose-500 to-orange-400'
                          : threatPct >= 45
                            ? 'bg-gradient-to-l from-amber-400 to-orange-500'
                            : 'bg-gradient-to-l from-purple-400 to-fuchsia-500'
                      }`}
                      style={{ width: `${threatPct}%` }}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </WorldHtml>

      {/* ناحیه کلیک نامرئی برای انتخاب آسان ورودی دانجن */}
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[3.65, 3.85, 4.4, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* سکوی سنگی پایه با فونداسیون عمیق برای نشستن دقیق روی شیب سطح خشکی سیاره */}
      <mesh
        position={[0, foundationSample.floorLocalY - (foundationSample.foundationHeight + 0.55) * 0.5, 0]}
        receiveShadow
        castShadow
      >
        <cylinderGeometry args={[3.55, 4.35, foundationSample.foundationHeight + 0.55, 8]} />
        <meshStandardMaterial color={stoneMain} roughness={0.9} metalness={0.12} flatShading />
      </mesh>

      {/* ذرات نئونی بنفش واکنش‌گرا و نور پورتال جلوی دروازه دانجن */}
      <group position={[0, foundationSample.floorLocalY + 2.35, 0.15]}>
        <points
          ref={portalParticlesRef}
          geometry={portalParticlesGeo}
          frustumCulled={false}
        >
          <pointsMaterial
            ref={portalParticlesMatRef}
            color="#d946ef"
            vertexColors
            map={portalParticleTexture ?? undefined}
            size={0.24}
            sizeAttenuation
            transparent
            opacity={0.72}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </points>

        {graphicsQuality === 'high' && (
          <pointLight
            position={[0, 0.1, 0.9]}
            color={portalPrimary}
            intensity={2.4 + nightIntensity * 2.2}
            distance={140}
          />
        )}
      </group>

      {/* مدل سه‌بعدی دروازه دانجن روی زمین با پشتیبان شکل قبلی در صورت نبود فایل */}
      <SafeGLTFModel
        url={DUNGEON_GATE_MODEL_URL}
        position={[0, foundationSample.floorLocalY, -0.1]}
        alignBottomToZero
        targetHorizontalSpan={5.4}
        castShadow
        receiveShadow
        fallback={
          <StaticMergedGroup
            batchKey={`dungeon_arch_${dungeon.id}_${Math.round(nightIntensity * 4)}`}
            castShadow={graphicsQuality === 'high'}
            receiveShadow={graphicsQuality === 'high'}
            pbrQuality={graphicsQuality}
            mattePbrKind="terrain_rock_cliff"
            metalPbrKind="metal_bronze_armor"
          >
            <mesh position={[0, 0.24, 0]} receiveShadow castShadow>
              <boxGeometry args={[4.4, 0.24, 3.1]} />
              <meshStandardMaterial color={stoneTrim} roughness={0.86} metalness={0.16} />
            </mesh>
            {/* پله‌های ورودی طاق */}
            <mesh position={[0, 0.14, 1.82]} receiveShadow castShadow>
              <boxGeometry args={[3.2, 0.18, 0.72]} />
              <meshStandardMaterial color={stoneTrim} roughness={0.88} />
            </mesh>
            <mesh position={[0, 0.04, 2.38]} receiveShadow castShadow>
              <boxGeometry args={[3.6, 0.14, 0.68]} />
              <meshStandardMaterial color={stoneMain} roughness={0.9} />
            </mesh>

            {/* هاله نوری زیر پورتال روی سنگفرش */}
            <mesh position={[0, 0.37, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.9, hovered ? 2.65 : 2.25, 28]} />
              <meshBasicMaterial
                color={portalPrimary}
                transparent
                opacity={hovered ? 0.55 : 0.28 + nightIntensity * 0.2}
              />
            </mesh>

            {/* طاق سنگی عظیم (ستون‌های طاق + سردر سنگی + تاج کریستالی) */}
            <group position={[0, 0.36, -0.15]}>
              {/* پایه و ستون چپ طاق */}
              <mesh position={[-1.55, 0.22, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.18, 0.44, 1.24]} />
                <meshStandardMaterial color={stoneTrim} roughness={0.84} metalness={0.18} />
              </mesh>
              <mesh position={[-1.55, 1.9, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.92, 3.1, 0.98]} />
                <meshStandardMaterial color={stoneMain} roughness={0.86} metalness={0.15} />
              </mesh>
              <mesh position={[-1.55, 1.9, 0.51]}>
                <boxGeometry args={[0.16, 2.2, 0.04]} />
                <meshStandardMaterial
                  color={portalSecondary}
                  emissive={portalPrimary}
                  emissiveIntensity={1.2 + nightIntensity * 0.7}
                  toneMapped={false}
                />
              </mesh>

              {/* پایه و ستون راست طاق */}
              <mesh position={[1.55, 0.22, 0]} castShadow receiveShadow>
                <boxGeometry args={[1.18, 0.44, 1.24]} />
                <meshStandardMaterial color={stoneTrim} roughness={0.84} metalness={0.18} />
              </mesh>
              <mesh position={[1.55, 1.9, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.92, 3.1, 0.98]} />
                <meshStandardMaterial color={stoneMain} roughness={0.86} metalness={0.15} />
              </mesh>
              <mesh position={[1.55, 1.9, 0.51]}>
                <boxGeometry args={[0.16, 2.2, 0.04]} />
                <meshStandardMaterial
                  color={portalSecondary}
                  emissive={portalPrimary}
                  emissiveIntensity={1.2 + nightIntensity * 0.7}
                  toneMapped={false}
                />
              </mesh>

              {/* قوس و سردر سنگی پلکانی بالای طاق */}
              <mesh position={[0, 3.62, 0]} castShadow receiveShadow>
                <boxGeometry args={[4.25, 0.62, 1.15]} />
                <meshStandardMaterial color={stoneTrim} roughness={0.82} metalness={0.2} />
              </mesh>
              <mesh position={[0, 4.18, 0]} castShadow receiveShadow>
                <boxGeometry args={[2.95, 0.52, 0.96]} />
                <meshStandardMaterial color={stoneMain} roughness={0.85} metalness={0.18} />
              </mesh>
              {/* سنگ کلید (Keystone) و نشان باستانی بالای طاق */}
              <mesh ref={keystoneRef} position={[0, 4.58, 0.14]} castShadow userData={{ noBatch: true }}>
                <octahedronGeometry args={[0.52, 0]} />
                <meshStandardMaterial
                  color={portalSecondary}
                  emissive={portalPrimary}
                  emissiveIntensity={1.45 + nightIntensity * 0.6}
                  roughness={0.22}
                  toneMapped={false}
                />
              </mesh>
              {/* شاخ‌های سنگی تزئینی کنار تاج طاق */}
              <mesh position={[-1.55, 4.2, 0]} rotation={[0, 0, 0.35]} castShadow>
                <coneGeometry args={[0.24, 0.85, 5]} />
                <meshStandardMaterial color={stoneTrim} roughness={0.85} />
              </mesh>
              <mesh position={[1.55, 4.2, 0]} rotation={[0, 0, -0.35]} castShadow>
                <coneGeometry args={[0.24, 0.85, 5]} />
                <meshStandardMaterial color={stoneTrim} roughness={0.85} />
              </mesh>

              {/* پورتال چرخان بنفش یا آتشین درون طاق */}
              <group position={[0, 1.95, 0.08]} userData={{ noBatch: true }}>
                {/* حلقه بیرونی حکاکی‌شده پورتال */}
                <mesh ref={portalOuterRingRef}>
                  <torusGeometry args={[1.18, 0.12, 10, 28]} />
                  <meshStandardMaterial
                    color={portalDeep}
                    emissive={portalPrimary}
                    emissiveIntensity={1.15 + nightIntensity * 0.5}
                    roughness={0.3}
                    metalness={0.45}
                  />
                </mesh>

                {/* حلقه چرخان انرژی بیرونی */}
                <mesh ref={outerSwirlRef}>
                  <torusGeometry args={[0.96, 0.075, 8, 24]} />
                  <meshStandardMaterial
                    color={portalSecondary}
                    emissive={portalPrimary}
                    emissiveIntensity={1.85 + nightIntensity * 0.55}
                    toneMapped={false}
                  />
                </mesh>

                {/* گرداب چرخان داخلی در جهت مخالف */}
                <mesh ref={innerVortexRef} position={[0, 0, 0.03]}>
                  <ringGeometry args={[0.38, 0.92, 6]} />
                  <meshStandardMaterial
                    color={portalSecondary}
                    emissive={portalSecondary}
                    emissiveIntensity={1.6}
                    transparent
                    opacity={0.78}
                    side={THREE.DoubleSide}
                    toneMapped={false}
                  />
                </mesh>

                {/* هسته درخشان پورتال */}
                <mesh ref={coreDiscRef} position={[0, 0, -0.02]}>
                  <circleGeometry args={[0.98, 24]} />
                  <meshStandardMaterial
                    color={portalPrimary}
                    emissive={portalPrimary}
                    emissiveIntensity={1.7}
                    transparent
                    opacity={0.9}
                    side={THREE.DoubleSide}
                    toneMapped={false}
                  />
                </mesh>

                {/* ۴ کریستال نورانی در حال چرخش دور پورتال */}
                <group ref={shardGroupRef}>
                  {[0, 1, 2, 3].map((idx) => {
                    const a = (idx / 4) * Math.PI * 2;
                    return (
                      <mesh
                        key={`portal_shard_${idx}`}
                        position={[Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.12]}
                        rotation={[0, 0, a]}
                      >
                        <octahedronGeometry args={[0.13, 0]} />
                        <meshStandardMaterial
                          color={portalSecondary}
                          emissive={portalSecondary}
                          emissiveIntensity={2.0}
                          toneMapped={false}
                        />
                      </mesh>
                    );
                  })}
                </group>
              </group>
            </group>

            {/* ستون‌های باستانی اطراف ورودی دانجن قفل‌شده به ارتفاع سطح زمین */}
            <group ref={dungeonDetailsRef} userData={{ noBatch: true }}>
              <StaticMergedGroup
                batchKey={`dungeon_pillars_${dungeon.id}_${Math.round(nightIntensity * 4)}`}
                castShadow={graphicsQuality === 'high'}
                receiveShadow={graphicsQuality === 'high'}
                pbrQuality={graphicsQuality}
                mattePbrKind="terrain_rock_cliff"
                metalPbrKind="metal_bronze_armor"
              >
              {DUNGEON_PILLAR_LAYOUT.map((pillar, idx) => {
                const cosY = Math.cos(facingYaw);
                const sinY = Math.sin(facingYaw);
                const wx = worldX + (pillar.x * cosY + pillar.z * sinY) * 8.5;
                const wz = worldZ + (-pillar.x * sinY + pillar.z * cosY) * 8.5;
                const pSample = sampleSlopedFoundation(getGroundY, wx, wz, 3.4, groundY, 8.5, 0.35);
                return (
                  <group key={`dungeon_pillar_${idx}`} position={[pillar.x, pSample.floorLocalY, pillar.z]}>
                    <mesh position={[0, -pSample.foundationHeight * 0.5, 0]} castShadow receiveShadow>
                      <boxGeometry args={[0.76, Math.max(0.32, pSample.foundationHeight), 0.76]} />
                      <meshStandardMaterial color={stoneMain} roughness={0.92} />
                    </mesh>
                    <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
                      <boxGeometry args={[0.68, 0.28, 0.68]} />
                      <meshStandardMaterial color={stoneTrim} roughness={0.86} />
                    </mesh>
                    <mesh position={[0, 0.28 + pillar.height * 0.5, 0]} castShadow receiveShadow>
                      <cylinderGeometry args={[0.22, 0.27, pillar.height, 8]} />
                      <meshStandardMaterial color={stoneMain} roughness={0.88} flatShading />
                    </mesh>
                    <mesh position={[0, 0.28 + pillar.height * 0.62, 0]}>
                      <cylinderGeometry args={[0.24, 0.24, 0.12, 8]} />
                      <meshStandardMaterial
                        color={portalSecondary}
                        emissive={portalPrimary}
                        emissiveIntensity={0.95 + nightIntensity * 0.8}
                        toneMapped={false}
                      />
                    </mesh>
                    <mesh position={[0, 0.28 + pillar.height + 0.1, 0]} castShadow>
                      <boxGeometry args={[0.58, 0.2, 0.58]} />
                      <meshStandardMaterial color={stoneTrim} roughness={0.82} />
                    </mesh>
                    {pillar.hasBrazier && (
                      <mesh position={[0, 0.28 + pillar.height + 0.34, 0]}>
                        <coneGeometry args={[0.16, 0.34, 6]} />
                        <meshStandardMaterial
                          color={portalSecondary}
                          emissive={portalPrimary}
                          emissiveIntensity={1.85 + nightIntensity * 0.9}
                          toneMapped={false}
                        />
                      </mesh>
                    )}
                  </group>
                );
              })}
              </StaticMergedGroup>
            </group>
          </StaticMergedGroup>
        }
      />
    </group>
  );
};

interface DungeonRaidMonsterMeshProps {
  monster: WorldRaidMonster;
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  obstacles?: ReadonlyArray<CollisionCircle>;
  onSelectRaidMonster?: (monster: WorldRaidMonster) => void;
}

/**
 * مدل مرکب ۹-جزئی هیولای مهاجم خارج‌شده از پورتال دانجن روی نقشه سه‌بعدی سیاره
 * هنگام حرکت روی سطح زمین با انیمیشن گام‌برداری حرکت می‌کند و از برخورد با دیوارها دوری می‌کند.
 */
const DungeonRaidMonsterMesh: React.FC<DungeonRaidMonsterMeshProps> = ({
  monster,
  getGroundY,
  prefersReducedMotion,
  nightIntensity,
  obstacles,
  onSelectRaidMonster,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Mesh | null>(null);
  const rightLegRef = useRef<THREE.Mesh | null>(null);
  const tailRef = useRef<THREE.Mesh | null>(null);
  const attackRingRef = useRef<THREE.Mesh | null>(null);
  const interceptSquadRef = useRef<THREE.Group | null>(null);

  const curXRef = useRef(monster.x);
  const curZRef = useRef(monster.z);
  const curYawRef = useRef(0);

  const isFiery = monster.portalTheme === 'fiery';
  const skinColor = isFiery ? '#2b120d' : '#1b112c';
  const armorColor = isFiery ? '#572214' : '#3b1c5a';
  const coreColor = isFiery ? '#fb923c' : '#e879f9';
  const eyeColor = monster.state === 'attacking' ? '#ff1f4b' : isFiery ? '#fde047' : '#f43f5e';
  const hpRatio = Math.max(0, Math.min(1, monster.hp / Math.max(1, monster.maxHp)));

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const prevX = curXRef.current;
    const prevZ = curZRef.current;

    const nextX = THREE.MathUtils.damp(curXRef.current, monster.x, 4.5, dt);
    const nextZ = THREE.MathUtils.damp(curZRef.current, monster.z, 4.5, dt);
    if (obstacles && obstacles.length > 0) {
      const safe = resolveCircleCollisions(nextX, nextZ, 5.2, obstacles);
      curXRef.current = safe.x;
      curZRef.current = safe.z;
    } else {
      curXRef.current = nextX;
      curZRef.current = nextZ;
    }

    const dx = monster.targetX - curXRef.current;
    const dz = monster.targetZ - curZRef.current;
    if (dx * dx + dz * dz > 0.25) {
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - curYawRef.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      curYawRef.current += diff * Math.min(1, dt * 5.2);
    }

    const groundY = getGroundY ? getGroundY(curXRef.current, curZRef.current) : 2.5;
    if (rootRef.current) {
      rootRef.current.position.set(curXRef.current, groundY, curZRef.current);
      rootRef.current.rotation.y = curYawRef.current;
    }

    if (prefersReducedMotion) return;

    const moveSpeed = Math.hypot(curXRef.current - prevX, curZRef.current - prevZ) / Math.max(dt, 0.001);
    const strideFreq = monster.state === 'attacking' ? 9.5 : 5.5 + Math.min(3, moveSpeed * 0.05);
    const swing = Math.sin(t * strideFreq);

    if (bodyRef.current) {
      bodyRef.current.position.y = Math.abs(swing) * 0.12;
      bodyRef.current.rotation.x =
        monster.state === 'attacking' ? 0.28 + Math.sin(t * 10) * 0.18 : 0.1;
    }
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = swing * 0.45;
      rightLegRef.current.rotation.x = -swing * 0.45;
    }
    if (leftArmRef.current && rightArmRef.current) {
      if (monster.state === 'attacking') {
        const slam = Math.sin(t * 10.5);
        leftArmRef.current.rotation.x = -0.9 + slam * 0.85;
        rightArmRef.current.rotation.x = -0.9 - slam * 0.85;
      } else {
        leftArmRef.current.rotation.x = -swing * 0.35;
        rightArmRef.current.rotation.x = swing * 0.35;
      }
    }
    if (tailRef.current) {
      tailRef.current.rotation.y = Math.sin(t * 4.5) * 0.35;
    }
    if (attackRingRef.current) {
      if (monster.state === 'attacking' || monster.state === 'intercepted') {
        const wave = ((t * 1.9) % 1);
        const s = 0.85 + wave * 1.35;
        attackRingRef.current.scale.set(s, s, 1);
        const mat = attackRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - wave) * 0.78;
      } else {
        attackRingRef.current.scale.set(1, 1, 1);
        const mat = attackRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.28;
      }
    }
    if (interceptSquadRef.current && monster.state === 'intercepted') {
      interceptSquadRef.current.rotation.y = t * 2.1;
    }
  });

  const initialGroundY = getGroundY ? getGroundY(monster.x, monster.z) : 2.5;

  return (
    <group
      ref={rootRef}
      position={[monster.x, initialGroundY, monster.z]}
      scale={7.2}
      onClick={(e) => {
        e.stopPropagation();
        onSelectRaidMonster?.(monster);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* نشانگر وضعیت و نوار جان هیولای مهاجم */}
      <WorldHtml
        position={[0, 3.65, 0]}
        center
        distanceFactor={245}
        zIndexRange={[11, 1]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          dir="rtl"
          className={`pointer-events-none select-none whitespace-nowrap rounded-lg px-2 py-1 border text-center transition-transform ${
            hovered ? 'scale-105' : ''
          } ${
            monster.state === 'intercepted'
              ? 'bg-[#081c2c]/95 border-amber-400/90'
              : monster.state === 'attacking'
                ? 'bg-[#2a070d]/95 border-rose-500/90'
                : 'bg-[#170921]/92 border-rose-400/65'
          }`}
        >
          <div className="text-[10px] font-black text-rose-100">
            👹 {monster.monsterName}
          </div>
          <div className="text-[8.5px] font-bold text-amber-200 mt-0.5">
            {monster.state === 'intercepted'
              ? '⚔️ در حال نابودی توسط ارتش شما'
              : monster.state === 'attacking'
                ? `🔥 حمله به ${monster.targetLabel}`
                : `تعقیب ${monster.targetLabel}`}
          </div>
          <div className="w-24 h-1.5 rounded-full bg-slate-950 overflow-hidden mt-1 border border-white/15">
            <div
              className="h-full bg-gradient-to-l from-rose-500 to-amber-400 transition-all duration-200"
              style={{ width: `${Math.round(hpRatio * 100)}%` }}
            />
          </div>
        </div>
      </WorldHtml>

      {/* ناحیه کلیک نامرئی برای انتخاب آسان هیولا */}
      <mesh position={[0, 1.35, 0]}>
        <cylinderGeometry args={[1.45, 1.55, 2.7, 10]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* سایه تماسی روی زمین */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05, 16]} />
        <meshBasicMaterial color="#05070d" transparent opacity={0.48} depthWrite={false} />
      </mesh>

      {/* حلقه هشدار/ضربه روی زمین */}
      <mesh ref={attackRingRef} position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.05, 1.38, 24]} />
        <meshBasicMaterial
          color={monster.state === 'intercepted' ? '#fbbf24' : '#f43f5e'}
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>

      {/* بدنه مرکب هیولا */}
      <group ref={bodyRef}>
        {/* پاهای هیولا (بخش ۱ و ۲) */}
        <mesh ref={leftLegRef} position={[-0.36, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.22, 0.85, 7]} />
          <meshStandardMaterial color={skinColor} roughness={0.86} metalness={0.18} />
        </mesh>
        <mesh ref={rightLegRef} position={[0.36, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.22, 0.85, 7]} />
          <meshStandardMaterial color={skinColor} roughness={0.86} metalness={0.18} />
        </mesh>

        {/* تنه زره‌پوش قوزکرده (بخش ۳) */}
        <mesh position={[0, 1.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.08, 1.05, 0.78]} />
          <meshStandardMaterial color={armorColor} roughness={0.55} metalness={0.52} />
        </mesh>

        {/* هسته درخشان سینه (بخش ۴) */}
        <mesh position={[0, 1.28, 0.42]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshStandardMaterial
            color={coreColor}
            emissive={coreColor}
            emissiveIntensity={1.9 + nightIntensity * 0.7}
            toneMapped={false}
          />
        </mesh>

        {/* زره‌های شانه‌ای خاردار (بخش ۵) */}
        {[-0.68, 0.68].map((sx, idx) => (
          <group key={`pauldron_${idx}`} position={[sx, 1.72, 0]}>
            <mesh castShadow>
              <dodecahedronGeometry args={[0.32, 0]} />
              <meshStandardMaterial color={skinColor} roughness={0.45} metalness={0.62} />
            </mesh>
            <mesh position={[sx > 0 ? 0.15 : -0.15, 0.28, 0]} rotation={[0, 0, sx > 0 ? -0.45 : 0.45]}>
              <coneGeometry args={[0.1, 0.42, 5]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.7} />
            </mesh>
          </group>
        ))}

        {/* سر شاخ‌دار و چشمان سرخ درخشان (بخش ۶) */}
        <group position={[0, 2.02, 0.16]}>
          <mesh castShadow>
            <dodecahedronGeometry args={[0.38, 0]} />
            <meshStandardMaterial color={skinColor} roughness={0.78} metalness={0.22} />
          </mesh>
          <mesh position={[-0.24, 0.34, -0.05]} rotation={[0.2, 0, 0.45]}>
            <coneGeometry args={[0.09, 0.52, 5]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.55} />
          </mesh>
          <mesh position={[0.24, 0.34, -0.05]} rotation={[0.2, 0, -0.45]}>
            <coneGeometry args={[0.09, 0.52, 5]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.4} metalness={0.55} />
          </mesh>
          <mesh position={[-0.13, 0.05, 0.33]}>
            <sphereGeometry args={[0.065, 8, 8]} />
            <meshStandardMaterial
              color={eyeColor}
              emissive={eyeColor}
              emissiveIntensity={2.6}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0.13, 0.05, 0.33]}>
            <sphereGeometry args={[0.065, 8, 8]} />
            <meshStandardMaterial
              color={eyeColor}
              emissive={eyeColor}
              emissiveIntensity={2.6}
              toneMapped={false}
            />
          </mesh>
        </group>

        {/* بازوهای چنگال‌دار متحرک (بخش ۷ و ۸) */}
        <group ref={leftArmRef} position={[-0.74, 1.48, 0.12]}>
          <mesh position={[0, -0.42, 0.12]} rotation={[0.35, 0, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.11, 0.88, 6]} />
            <meshStandardMaterial color={skinColor} roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.82, 0.36]} rotation={[1.25, 0, 0]}>
            <coneGeometry args={[0.12, 0.55, 5]} />
            <meshStandardMaterial
              color={coreColor}
              emissive={coreColor}
              emissiveIntensity={1.2}
              metalness={0.65}
              roughness={0.25}
            />
          </mesh>
        </group>

        <group ref={rightArmRef} position={[0.74, 1.48, 0.12]}>
          <mesh position={[0, -0.42, 0.12]} rotation={[0.35, 0, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.11, 0.88, 6]} />
            <meshStandardMaterial color={skinColor} roughness={0.82} />
          </mesh>
          <mesh position={[0, -0.82, 0.36]} rotation={[1.25, 0, 0]}>
            <coneGeometry args={[0.12, 0.55, 5]} />
            <meshStandardMaterial
              color={coreColor}
              emissive={coreColor}
              emissiveIntensity={1.2}
              metalness={0.65}
              roughness={0.25}
            />
          </mesh>
        </group>

        {/* دم خاردار متحرک (بخش ۹) */}
        <mesh ref={tailRef} position={[0, 0.82, -0.58]} rotation={[-0.85, 0, 0]} castShadow>
          <coneGeometry args={[0.15, 0.95, 6]} />
          <meshStandardMaterial color={armorColor} roughness={0.72} metalness={0.32} />
        </mesh>
      </group>

      {/* سربازان ارتش بازیکن هنگام اعزام و محاصره برای نابودی هیولا */}
      {monster.state === 'intercepted' && (
        <group ref={interceptSquadRef}>
          {[0, 1, 2].map((sIdx) => {
            const ang = (sIdx / 3) * Math.PI * 2;
            const radius = 1.85;
            return (
              <group
                key={`intercept_soldier_${sIdx}`}
                position={[Math.cos(ang) * radius, 0, Math.sin(ang) * radius]}
                rotation={[0, -ang - Math.PI / 2, 0]}
              >
                <mesh position={[0, 0.45, 0]} castShadow>
                  <cylinderGeometry args={[0.18, 0.22, 0.82, 7]} />
                  <meshStandardMaterial color="#1d4ed8" roughness={0.45} metalness={0.55} />
                </mesh>
                <mesh position={[0, 0.98, 0]} castShadow>
                  <sphereGeometry args={[0.2, 8, 8]} />
                  <meshStandardMaterial color="#facc15" roughness={0.3} metalness={0.75} />
                </mesh>
                <mesh position={[0.24, 0.65, 0.32]} rotation={[1.15, 0, 0]}>
                  <cylinderGeometry args={[0.03, 0.04, 1.05, 6]} />
                  <meshStandardMaterial
                    color="#fde047"
                    emissive="#f59e0b"
                    emissiveIntensity={1.65}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[-0.24, 0.56, 0.16]}>
                  <boxGeometry args={[0.1, 0.44, 0.36]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.3} metalness={0.7} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
};

interface MarchingDustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
  spin: number;
}

interface MarchingArmyColumn3DProps {
  army: MarchingArmySpec;
  getGroundY?: (x: number, z: number) => number;
  waterLevel: number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  graphicsQuality: GraphicsQualityMode;
  onPhaseComplete?: (armyId: string, phase: MarchingArmySpec['phase']) => void;
  onSelectMarchingArmy?: (army: MarchingArmySpec, pos: { x: number; z: number }) => void;
}

const MARCHING_DUST_POOL_SIZE = 32;
const MARCHING_ENGAGE_DURATION_SEC = 2.6;

/**
 * ستون نظامی سه‌بعدی زنده روی سطح زمین سیاره (`Marching Armies 3D`):
 * - قهرمانان جلودار با مدل کامل RaceAvatar3D در نوک ستون
 * - صف‌های منظم سربازان مرکب ۶-جزئی (زره، کلاه‌خود، پاهای متحرک، سپر، نیزه) با InstancedMesh
 * - پرچم‌داران با پرچم‌های پارچه‌ای موج‌زن سه‌بعدی در پشت سر قهرمانان
 * - پیروی دقیق تک‌تک نیروها از پستی‌وبلندی زمین (`getGroundY` / `getTerrainHeight`) در `useFrame`
 * - بلند شدن گردوخاک پویا زیر پای سربازان و قهرمانان در طول حرکت
 */
const MarchingArmyColumn3D: React.FC<MarchingArmyColumn3DProps> = ({
  army,
  getGroundY,
  waterLevel,
  prefersReducedMotion,
  nightIntensity,
  graphicsQuality,
  onPhaseComplete,
  onSelectMarchingArmy,
}) => {
  const [hovered, setHovered] = useState(false);

  const visibleHeroCount = Math.max(1, Math.min(3, army.heroCount));
  const visibleSoldierCount = Math.max(
    6,
    Math.min(graphicsQuality === 'medium' ? 12 : 16, army.soldierCount),
  );
  const flagBearerCount = visibleSoldierCount >= 10 ? 3 : 2;
  const dustPoolCount = graphicsQuality === 'medium' ? 20 : MARCHING_DUST_POOL_SIZE;

  const heroGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const flagGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const flagClothSeg1Refs = useRef<Array<THREE.Mesh | null>>([]);
  const flagClothSeg2Refs = useRef<Array<THREE.Mesh | null>>([]);
  const flagClothSeg3Refs = useRef<Array<THREE.Mesh | null>>([]);
  const bannerAnchorRef = useRef<THREE.Group | null>(null);
  const clashRingRef = useRef<THREE.Mesh | null>(null);

  const torsoInstRef = useRef<THREE.InstancedMesh | null>(null);
  const headInstRef = useRef<THREE.InstancedMesh | null>(null);
  const leftLegInstRef = useRef<THREE.InstancedMesh | null>(null);
  const rightLegInstRef = useRef<THREE.InstancedMesh | null>(null);
  const shieldInstRef = useRef<THREE.InstancedMesh | null>(null);
  const spearInstRef = useRef<THREE.InstancedMesh | null>(null);
  const dustInstRef = useRef<THREE.InstancedMesh | null>(null);

  // محاسبه نقاط شروع و توقف جلو دروازه مقصد تا نیروها وارد مدل ساختمان یا پورتال نشوند
  const pathMeta = useMemo(() => {
    const rawDx = army.targetX - army.originX;
    const rawDz = army.targetZ - army.originZ;
    const rawDist = Math.max(1, Math.hypot(rawDx, rawDz));
    const ux = rawDx / rawDist;
    const uz = rawDz / rawDist;
    const startOffset = Math.min(42, rawDist * 0.14);
    const stopOffset = Math.min(44, rawDist * 0.18);
    const startX = army.originX + ux * startOffset;
    const startZ = army.originZ + uz * startOffset;
    const endX = army.targetX - ux * stopOffset;
    const endZ = army.targetZ - uz * stopOffset;
    const travelDist = Math.max(24, Math.hypot(endX - startX, endZ - startZ));
    return {
      startX,
      startZ,
      endX,
      endZ,
      ux,
      uz,
      travelDist,
    };
  }, [army.originX, army.originZ, army.targetX, army.targetZ]);

  // آرایش صفوف قهرمانان، سربازان و پرچم‌داران در دستگاه محلی ستون (+forward جلو، +right راست)
  const heroFormation = useMemo(() => {
    if (visibleHeroCount === 1) {
      return [{ fwd: 10.5, right: 0, phase: 0 }];
    }
    if (visibleHeroCount === 2) {
      return [
        { fwd: 11.5, right: -5.2, phase: 0 },
        { fwd: 10.5, right: 5.2, phase: 1.4 },
      ];
    }
    return [
      { fwd: 13.0, right: 0, phase: 0 },
      { fwd: 9.2, right: -6.8, phase: 1.2 },
      { fwd: 9.2, right: 6.8, phase: 2.4 },
    ];
  }, [visibleHeroCount]);

  const soldierFormation = useMemo(() => {
    const slots: Array<{ fwd: number; right: number; phase: number; scale: number }> = [];
    const cols = 3;
    for (let i = 0; i < visibleSoldierCount; i += 1) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rightOffset = (col - (cols - 1) * 0.5) * 6.8 + ((row % 2) * 1.1 - 0.55);
      const fwdOffset = 1.8 - row * 6.6;
      slots.push({
        fwd: fwdOffset,
        right: rightOffset,
        phase: i * 0.72,
        scale: 0.94 + ((i * 19) % 10) * 0.015,
      });
    }
    return slots;
  }, [visibleSoldierCount]);

  const flagFormation = useMemo(() => {
    const base: Array<{ fwd: number; right: number; phase: number }> = [
      { fwd: 4.8, right: -9.8, phase: 0.4 },
      { fwd: 4.8, right: 9.8, phase: 1.9 },
      { fwd: -13.5, right: 0, phase: 3.1 },
    ];
    return base.slice(0, flagBearerCount);
  }, [flagBearerCount]);

  const dustPoolRef = useRef<MarchingDustParticle[]>([]);
  const dustCursorRef = useRef(0);
  const dustEmitAccumRef = useRef(0);
  const headPosRef = useRef<{ x: number; y: number; z: number }>({
    x: pathMeta.startX,
    y: getGroundY ? getGroundY(pathMeta.startX, pathMeta.startZ) : 3,
    z: pathMeta.startZ,
  });
  const reportedPhaseKeyRef = useRef<string | null>(null);
  const phaseProgressRef = useRef(0);

  // ریست پیشرفت محلی هنگام تغییر فاز (لشکرکشی -> درگیری -> بازگشت)
  useEffect(() => {
    phaseProgressRef.current = 0;
    reportedPhaseKeyRef.current = null;
  }, [army.phase, army.phaseStartedAt]);

  useEffect(() => {
    const pool: MarchingDustParticle[] = [];
    for (let i = 0; i < dustPoolCount; i += 1) {
      pool.push({
        x: pathMeta.startX,
        y: -999,
        z: pathMeta.startZ,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 1,
        maxAge: 1,
        baseScale: 1,
        spin: i * 0.7,
      });
    }
    dustPoolRef.current = pool;
    dustCursorRef.current = 0;
  }, [dustPoolCount, pathMeta.startX, pathMeta.startZ]);

  const armorTint = useMemo(
    () => blendColor(army.primaryColor, '#cbd5e1', 0.26),
    [army.primaryColor],
  );
  const legColor = useMemo(
    () => blendColor(army.primaryColor, '#0f172a', 0.52),
    [army.primaryColor],
  );
  const shieldColor = useMemo(
    () => blendColor(army.accentColor, army.bannerColor, 0.4),
    [army.accentColor, army.bannerColor],
  );

  const sampleUnitY = (wx: number, wz: number): number => {
    const rawY = getGroundY ? getGroundY(wx, wz) : 2.6;
    return Math.max(waterLevel + 0.45, rawY);
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    const travelSpeed = Math.max(24, army.speed * (army.retreating ? 1.28 : 1));
    const travelDurationSec = Math.max(3.2, pathMeta.travelDist / travelSpeed);
    const phaseKey = `${army.id}_${army.phase}_${army.phaseStartedAt}`;

    if (army.phase === 'marching' || army.phase === 'returning') {
      phaseProgressRef.current = Math.min(
        1,
        phaseProgressRef.current + dt / travelDurationSec,
      );
      if (phaseProgressRef.current >= 1 && reportedPhaseKeyRef.current !== phaseKey) {
        reportedPhaseKeyRef.current = phaseKey;
        onPhaseComplete?.(army.id, army.phase);
      }
    } else {
      phaseProgressRef.current = Math.min(
        1,
        phaseProgressRef.current + dt / MARCHING_ENGAGE_DURATION_SEC,
      );
      if (phaseProgressRef.current >= 1 && reportedPhaseKeyRef.current !== phaseKey) {
        reportedPhaseKeyRef.current = phaseKey;
        onPhaseComplete?.(army.id, army.phase);
      }
    }

    const isReturning = army.phase === 'returning';
    const isEngaging = army.phase === 'engaging';
    const progress = phaseProgressRef.current;

    let headX: number;
    let headZ: number;
    let fwdX: number;
    let fwdZ: number;

    if (isEngaging) {
      headX = pathMeta.endX;
      headZ = pathMeta.endZ;
      fwdX = pathMeta.ux;
      fwdZ = pathMeta.uz;
    } else if (isReturning) {
      headX = THREE.MathUtils.lerp(pathMeta.endX, pathMeta.startX, progress);
      headZ = THREE.MathUtils.lerp(pathMeta.endZ, pathMeta.startZ, progress);
      fwdX = -pathMeta.ux;
      fwdZ = -pathMeta.uz;
    } else {
      headX = THREE.MathUtils.lerp(pathMeta.startX, pathMeta.endX, progress);
      headZ = THREE.MathUtils.lerp(pathMeta.startZ, pathMeta.endZ, progress);
      fwdX = pathMeta.ux;
      fwdZ = pathMeta.uz;
    }

    const rightX = -fwdZ;
    const rightZ = fwdX;
    const headingYaw = Math.atan2(fwdX, fwdZ);
    const headGroundY = sampleUnitY(headX, headZ);

    headPosRef.current.x = headX;
    headPosRef.current.y = headGroundY;
    headPosRef.current.z = headZ;

    // به‌روزرسانی موقعیت نشانگر شناور بالای سر قهرمان جلودار
    if (bannerAnchorRef.current) {
      const leadX = headX + fwdX * 10;
      const leadZ = headZ + fwdZ * 10;
      const leadY = sampleUnitY(leadX, leadZ);
      bannerAnchorRef.current.position.set(leadX, leadY + 24, leadZ);
    }

    // به‌روزرسانی حلقه نبرد و درگیری در مقصد
    if (clashRingRef.current) {
      clashRingRef.current.visible = isEngaging;
      if (isEngaging) {
        const pulse = (t * 2.2) % 1;
        const ringScale = 1 + pulse * 1.45;
        clashRingRef.current.position.set(headX + fwdX * 14, headGroundY + 0.55, headZ + fwdZ * 14);
        clashRingRef.current.scale.set(ringScale, ringScale, 1);
        const mat = clashRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - pulse) * 0.72;
      }
    }

    const strideFreq = isEngaging ? 11.0 : army.retreating ? 10.5 : 7.8;

    // ۱. حرکت و نشستن دقیق قهرمانان جلودار روی سطح زمین (`getTerrainHeight`)
    for (let h = 0; h < heroFormation.length; h += 1) {
      const grp = heroGroupRefs.current[h];
      if (!grp) continue;
      const slot = heroFormation[h];
      const engageSurge = isEngaging ? Math.sin(t * 9.5 + slot.phase) * 2.2 : 0;
      const ux = headX + fwdX * (slot.fwd + engageSurge) + rightX * slot.right;
      const uz = headZ + fwdZ * (slot.fwd + engageSurge) + rightZ * slot.right;
      const uy = sampleUnitY(ux, uz);
      const stepBounce = prefersReducedMotion
        ? 0
        : Math.abs(Math.sin(t * strideFreq + slot.phase)) * (isEngaging ? 0.85 : 0.52);

      grp.position.set(ux, uy + stepBounce, uz);
      grp.rotation.y = headingYaw;
    }

    // ۲. حرکت پرچم‌داران و موج‌زدن زنده پرچم‌های پارچه‌ای در باد
    for (let f = 0; f < flagFormation.length; f += 1) {
      const fGrp = flagGroupRefs.current[f];
      if (!fGrp) continue;
      const slot = flagFormation[f];
      const fx = headX + fwdX * slot.fwd + rightX * slot.right;
      const fz = headZ + fwdZ * slot.fwd + rightZ * slot.right;
      const fy = sampleUnitY(fx, fz);
      const bob = prefersReducedMotion ? 0 : Math.abs(Math.sin(t * strideFreq + slot.phase)) * 0.42;

      fGrp.position.set(fx, fy + bob, fz);
      fGrp.rotation.y = headingYaw;

      if (!prefersReducedMotion) {
        const wave1 = Math.sin(t * 7.2 + slot.phase) * 0.24;
        const wave2 = Math.sin(t * 7.2 + slot.phase - 0.85) * 0.34;
        const wave3 = Math.sin(t * 7.2 + slot.phase - 1.7) * 0.42;
        if (flagClothSeg1Refs.current[f]) flagClothSeg1Refs.current[f]!.rotation.y = wave1;
        if (flagClothSeg2Refs.current[f]) flagClothSeg2Refs.current[f]!.rotation.y = wave2;
        if (flagClothSeg3Refs.current[f]) flagClothSeg3Refs.current[f]!.rotation.y = wave3;
      }
    }

    // ۳. به‌روزرسانی صف سربازان مرکب ۶-جزئی با InstancedMesh دقیقاً روی شیب زمین
    const torsoMesh = torsoInstRef.current;
    const headMesh = headInstRef.current;
    const leftLegMesh = leftLegInstRef.current;
    const rightLegMesh = rightLegInstRef.current;
    const shieldMesh = shieldInstRef.current;
    const spearMesh = spearInstRef.current;

    if (torsoMesh && headMesh && leftLegMesh && rightLegMesh && shieldMesh && spearMesh) {
      for (let i = 0; i < soldierFormation.length; i += 1) {
        const slot = soldierFormation[i];
        const sScale = slot.scale * 4.1;
        const engageThrust = isEngaging ? Math.max(0, Math.sin(t * 10.5 + slot.phase)) * 1.45 : 0;
        const sx = headX + fwdX * (slot.fwd + engageThrust) + rightX * slot.right;
        const sz = headZ + fwdZ * (slot.fwd + engageThrust) + rightZ * slot.right;
        const sy = sampleUnitY(sx, sz);

        const swing = prefersReducedMotion ? 0 : Math.sin(t * strideFreq + slot.phase);
        const bob = Math.abs(swing) * 0.38;

        // تنه زره‌پوش
        _marchInstObj.position.set(sx, sy + 0.92 * sScale + bob, sz);
        _marchInstObj.rotation.set(isEngaging ? 0.16 : 0.08, headingYaw, swing * 0.05);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        torsoMesh.setMatrixAt(i, _marchInstObj.matrix);

        // کلاه‌خود و سر
        _marchInstObj.position.set(sx, sy + 1.48 * sScale + bob, sz);
        _marchInstObj.rotation.set(0, headingYaw, 0);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        headMesh.setMatrixAt(i, _marchInstObj.matrix);

        // پای چپ متحرک
        const lOff = -0.18 * sScale;
        const lStride = swing * 0.22 * sScale;
        _marchInstObj.position.set(
          sx + rightX * lOff + fwdX * lStride,
          sy + 0.34 * sScale,
          sz + rightZ * lOff + fwdZ * lStride,
        );
        _marchInstObj.rotation.set(swing * 0.45, headingYaw, 0);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        leftLegMesh.setMatrixAt(i, _marchInstObj.matrix);

        // پای راست متحرک
        const rOff = 0.18 * sScale;
        const rStride = -swing * 0.22 * sScale;
        _marchInstObj.position.set(
          sx + rightX * rOff + fwdX * rStride,
          sy + 0.34 * sScale,
          sz + rightZ * rOff + fwdZ * rStride,
        );
        _marchInstObj.rotation.set(-swing * 0.45, headingYaw, 0);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        rightLegMesh.setMatrixAt(i, _marchInstObj.matrix);

        // سپر در سمت چپ
        const shRight = -0.44 * sScale;
        const shFwd = 0.24 * sScale;
        _marchInstObj.position.set(
          sx + rightX * shRight + fwdX * shFwd,
          sy + 0.94 * sScale + bob,
          sz + rightZ * shRight + fwdZ * shFwd,
        );
        _marchInstObj.rotation.set(0, headingYaw + 0.22, 0);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        shieldMesh.setMatrixAt(i, _marchInstObj.matrix);

        // نیزه در دست راست (در حالت نبرد به جلو ضربه می‌زند)
        const spRight = 0.42 * sScale;
        const spFwd = (isEngaging ? 0.56 + Math.max(0, swing) * 0.45 : 0.26) * sScale;
        _marchInstObj.position.set(
          sx + rightX * spRight + fwdX * spFwd,
          sy + 1.15 * sScale + bob,
          sz + rightZ * spRight + fwdZ * spFwd,
        );
        _marchInstObj.rotation.set(isEngaging ? 1.25 : 0.32, headingYaw, 0);
        _marchInstObj.scale.set(sScale, sScale, sScale);
        _marchInstObj.updateMatrix();
        spearMesh.setMatrixAt(i, _marchInstObj.matrix);
      }

      torsoMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      leftLegMesh.instanceMatrix.needsUpdate = true;
      rightLegMesh.instanceMatrix.needsUpdate = true;
      shieldMesh.instanceMatrix.needsUpdate = true;
      spearMesh.instanceMatrix.needsUpdate = true;
    }

    // ۴. تولید و حرکت ذرات گردوخاک زیر پای سربازان و قهرمانان
    const dustMesh = dustInstRef.current;
    const pool = dustPoolRef.current;
    if (dustMesh && pool.length > 0) {
      if (!prefersReducedMotion) {
        dustEmitAccumRef.current += dt * (isEngaging ? 24 : 18);
        while (dustEmitAccumRef.current >= 1) {
          dustEmitAccumRef.current -= 1;
          const idx = dustCursorRef.current % pool.length;
          dustCursorRef.current += 1;
          const p = pool[idx];

          // انتخاب یکی از سربازان یا قهرمانان به عنوان مبدأ گردوخاک قدم
          const pickSoldier = soldierFormation[idx % soldierFormation.length];
          const jitterR = ((idx * 17) % 11 - 5) * 0.42;
          const jitterF = ((idx * 13) % 7 - 3) * 0.55;
          const ex = headX + fwdX * (pickSoldier.fwd + jitterF) + rightX * (pickSoldier.right + jitterR);
          const ez = headZ + fwdZ * (pickSoldier.fwd + jitterF) + rightZ * (pickSoldier.right + jitterR);
          const ey = sampleUnitY(ex, ez);

          p.x = ex;
          p.y = ey + 0.7;
          p.z = ez;
          p.vx = -fwdX * (4.5 + (idx % 5) * 0.9) + rightX * (((idx % 3) - 1) * 2.1);
          p.vy = 2.6 + (idx % 4) * 0.95;
          p.vz = -fwdZ * (4.5 + (idx % 5) * 0.9) + rightZ * (((idx % 3) - 1) * 2.1);
          p.age = 0;
          p.maxAge = 0.85 + (idx % 4) * 0.22;
          p.baseScale = isEngaging ? 2.1 + (idx % 3) * 0.65 : 1.55 + (idx % 3) * 0.52;
        }
      }

      for (let i = 0; i < pool.length; i += 1) {
        const p = pool[i];
        p.age += dt;
        const life = p.age / p.maxAge;
        if (life >= 1 || p.y < -500) {
          _marchInstObj.position.set(0, -999, 0);
          _marchInstObj.scale.set(0.001, 0.001, 0.001);
          _marchInstObj.updateMatrix();
          dustMesh.setMatrixAt(i, _marchInstObj.matrix);
          continue;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy = Math.max(0.4, p.vy - dt * 1.8);

        // بزرگ شدن تدریجی ابر گردوخاک و محو شدن در انتهای عمر
        const growFade = life < 0.28 ? life / 0.28 : 1 - (life - 0.28) / 0.72;
        const sc = Math.max(0.05, p.baseScale * (0.65 + life * 1.45) * growFade);

        _marchInstObj.position.set(p.x, p.y, p.z);
        _marchInstObj.rotation.set(t * 0.6 + p.spin, t * 0.8 + p.spin, 0);
        _marchInstObj.scale.set(sc * 1.15, sc * 0.75, sc * 1.15);
        _marchInstObj.updateMatrix();
        dustMesh.setMatrixAt(i, _marchInstObj.matrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const statusText =
    army.phase === 'engaging'
      ? `⚔️ نبرد در ${army.targetName}`
      : army.phase === 'returning'
        ? army.retreating
          ? `🛡️ عقب‌نشینی به ${army.originName}`
          : `🏆 بازگشت پیروزمندانه به ${army.originName}`
        : `🚩 لشکرکشی به ${army.targetName}`;

  const isPlayerFaction = army.faction === 'player';

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        onSelectMarchingArmy?.(army, {
          x: headPosRef.current.x,
          z: headPosRef.current.z,
        });
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* برچسب تاکتیکی شناور روی ستون در حال لشکرکشی */}
      <group
        ref={bannerAnchorRef}
        position={[pathMeta.startX, sampleUnitY(pathMeta.startX, pathMeta.startZ) + 24, pathMeta.startZ]}
      >
        <WorldHtml
          position={[0, 0, 0]}
          center
          distanceFactor={275}
          zIndexRange={[11, 1]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            dir="rtl"
            className={`pointer-events-none select-none whitespace-nowrap rounded-xl px-2.5 py-1 border text-center transition-transform ${
              hovered ? 'scale-105' : ''
            } ${
              isPlayerFaction
                ? 'bg-[#091529]/95 border-amber-400/85 shadow-[0_6px_22px_rgba(251,191,36,0.42)]'
                : 'bg-[#120e24]/95 border-cyan-400/80 shadow-[0_6px_20px_rgba(34,211,238,0.38)]'
            }`}
          >
            <div className="text-[10px] font-black text-white">
              {isPlayerFaction ? '👑' : '🛡️'} سپاه {army.originName}
            </div>
            <div className="text-[9px] font-bold text-amber-200 mt-0.5">{statusText}</div>
          </div>
        </WorldHtml>
      </group>

      {/* حلقه موج برخورد هنگام درگیری در مقصد */}
      <mesh
        ref={clashRingRef}
        visible={army.phase === 'engaging'}
        position={[pathMeta.endX, sampleUnitY(pathMeta.endX, pathMeta.endZ) + 0.55, pathMeta.endZ]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[12, 16.5, 28]} />
        <meshBasicMaterial
          color={isPlayerFaction ? '#fbbf24' : '#38bdf8'}
          transparent
          opacity={0.65}
          depthWrite={false}
        />
      </mesh>

      {/* ۱. قهرمانان جلودار ستون با مدل سه‌بعدی کامل RaceAvatar3D */}
      {heroFormation.map((slot, hIdx) => (
        <group
          key={`march_hero_${army.id}_${hIdx}`}
          ref={(el) => {
            heroGroupRefs.current[hIdx] = el;
          }}
          position={[pathMeta.startX, sampleUnitY(pathMeta.startX, pathMeta.startZ), pathMeta.startZ]}
        >
          {/* حلقه فرماندهی روی زمین زیر پای قهرمان */}
          <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.4, 4.7, 20]} />
            <meshBasicMaterial
              color={isPlayerFaction ? '#fbbf24' : army.bannerColor}
              transparent
              opacity={0.62}
              depthWrite={false}
            />
          </mesh>
          <RaceAvatar3D
            race={army.raceName}
            isHero
            scale={5.2}
            primaryColor={army.primaryColor}
            accentColor={army.accentColor}
            rarityColor={isPlayerFaction ? '#fbbf24' : army.bannerColor}
            heroClassKey={hIdx === 0 ? 'warrior' : hIdx === 1 ? 'guardian' : 'mage'}
            activityMode={army.phase === 'engaging' ? 'sword_training' : 'walk'}
            prefersReducedMotion={prefersReducedMotion}
            phaseOffset={slot.phase}
            bannerColor={army.bannerColor}
          />
        </group>
      ))}

      {/* ۲. پرچم‌داران ستون با پرچم‌های پارچه‌ای سه‌بخشی موج‌زن */}
      {flagFormation.map((_, fIdx) => (
        <group
          key={`march_flag_${army.id}_${fIdx}`}
          ref={(el) => {
            flagGroupRefs.current[fIdx] = el;
          }}
          position={[pathMeta.startX, sampleUnitY(pathMeta.startX, pathMeta.startZ), pathMeta.startZ]}
          scale={4.2}
        >
          {/* سایه تماسی پرچم‌دار */}
          <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.55, 10]} />
            <meshBasicMaterial color="#020617" transparent opacity={0.4} depthWrite={false} />
          </mesh>
          {/* تنه و پاهای پرچم‌دار */}
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.22, 0.84, 7]} />
            <meshStandardMaterial color={legColor} roughness={0.78} metalness={0.2} />
          </mesh>
          <mesh position={[0, 1.0, 0]} castShadow>
            <boxGeometry args={[0.52, 0.62, 0.34]} />
            <meshStandardMaterial color={armorTint} roughness={0.44} metalness={0.55} />
          </mesh>
          <mesh position={[0, 1.5, 0]} castShadow>
            <sphereGeometry args={[0.21, 8, 8]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.32} metalness={0.72} />
          </mesh>
          {/* میله بلند پرچم و نوک زرین */}
          <group position={[0.34, 0.1, 0.12]}>
            <mesh position={[0, 1.78, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.055, 3.56, 6]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.82} />
            </mesh>
            <mesh position={[0, 3.66, 0]}>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f59e0b"
                emissiveIntensity={0.65 + nightIntensity * 0.7}
                roughness={0.22}
                metalness={0.85}
              />
            </mesh>
            {/* پرچم پارچه‌ای سه‌بندی موج‌زن در باد */}
            <group position={[0, 3.05, -0.04]}>
              <mesh
                ref={(el) => {
                  flagClothSeg1Refs.current[fIdx] = el;
                }}
                position={[0, 0, -0.34]}
                castShadow
              >
                <boxGeometry args={[0.05, 0.86, 0.68]} />
                <meshStandardMaterial
                  color={army.bannerColor}
                  emissive={army.bannerColor}
                  emissiveIntensity={0.35 + nightIntensity * 0.45}
                  roughness={0.65}
                  metalness={0.12}
                />
              </mesh>
              <mesh
                ref={(el) => {
                  flagClothSeg2Refs.current[fIdx] = el;
                }}
                position={[0, -0.02, -0.96]}
                castShadow
              >
                <boxGeometry args={[0.045, 0.78, 0.64]} />
                <meshStandardMaterial
                  color={army.accentColor}
                  emissive={army.bannerColor}
                  emissiveIntensity={0.28 + nightIntensity * 0.4}
                  roughness={0.68}
                  metalness={0.14}
                />
              </mesh>
              <mesh
                ref={(el) => {
                  flagClothSeg3Refs.current[fIdx] = el;
                }}
                position={[0, -0.04, -1.52]}
                castShadow
              >
                <boxGeometry args={[0.04, 0.56, 0.52]} />
                <meshStandardMaterial
                  color={army.bannerColor}
                  emissive={army.bannerColor}
                  emissiveIntensity={0.25 + nightIntensity * 0.35}
                  roughness={0.7}
                />
              </mesh>
            </group>
          </group>
        </group>
      ))}

      {/* ۳. صف سربازان مرکب ۶-جزئی با InstancedMesh برای نرخ فریم روان */}
      <instancedMesh
        ref={torsoInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        receiveShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.56, 0.66, 0.36]} />
        <meshStandardMaterial color={armorTint} roughness={0.44} metalness={0.56} />
      </instancedMesh>
      <instancedMesh
        ref={headInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[0.23, 0]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.76} />
      </instancedMesh>
      <instancedMesh
        ref={leftLegInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.1, 0.12, 0.66, 6]} />
        <meshStandardMaterial color={legColor} roughness={0.82} metalness={0.16} />
      </instancedMesh>
      <instancedMesh
        ref={rightLegInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.1, 0.12, 0.66, 6]} />
        <meshStandardMaterial color={legColor} roughness={0.82} metalness={0.16} />
      </instancedMesh>
      <instancedMesh
        ref={shieldInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        frustumCulled={false}
      >
        <boxGeometry args={[0.12, 0.58, 0.44]} />
        <meshStandardMaterial
          color={shieldColor}
          emissive={shieldColor}
          emissiveIntensity={0.18 + nightIntensity * 0.25}
          roughness={0.34}
          metalness={0.68}
        />
      </instancedMesh>
      <instancedMesh
        ref={spearInstRef}
        args={[undefined, undefined, visibleSoldierCount]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.032, 0.045, 1.95, 5]} />
        <meshStandardMaterial
          color={isPlayerFaction ? '#fde047' : '#cbd5e1'}
          emissive={isPlayerFaction ? '#f59e0b' : '#38bdf8'}
          emissiveIntensity={0.35 + nightIntensity * 0.4}
          roughness={0.28}
          metalness={0.8}
        />
      </instancedMesh>

      {/* ۴. ابرهای گردوخاک بلندشده از زیر پای ستون در حال حرکت */}
      <instancedMesh
        ref={dustInstRef}
        args={[undefined, undefined, dustPoolCount]}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#d6c4a3"
          roughness={1.0}
          metalness={0.0}
          transparent
          opacity={0.44}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
};

interface HellGateLandmarkMeshProps {
  position: [number, number, number];
  isHellModeActive: boolean;
  activeHellLayerNumber?: number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  onOpenHellGate?: () => void;
}

const HELL_GATE_PILLAR_COORDS: ReadonlyArray<[number, number]> = [
  [-4.4, 3.6],
  [4.4, 3.6],
  [-4.8, -3.0],
  [4.8, -3.0],
];

const HELL_GATE_CLIFF_SHARDS: ReadonlyArray<{
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rx: number;
  ry: number;
  rz: number;
}> = [
  { x: -4.2, z: -0.4, w: 1.9, h: 4.9, d: 2.3, rx: 0.08, ry: 0.3, rz: 0.18 },
  { x: 4.2, z: -0.4, w: 1.9, h: 5.1, d: 2.3, rx: 0.08, ry: -0.3, rz: -0.18 },
  { x: -3.3, z: -3.8, w: 2.3, h: 5.8, d: 2.0, rx: 0.14, ry: 0.5, rz: 0.12 },
  { x: 3.3, z: -3.8, w: 2.3, h: 5.6, d: 2.0, rx: 0.14, ry: -0.5, rz: -0.12 },
  { x: 0, z: -5.0, w: 3.4, h: 6.4, d: 2.1, rx: 0.12, ry: 0, rz: 0 },
  { x: -5.4, z: 1.8, w: 1.5, h: 3.3, d: 1.7, rx: -0.06, ry: 0.7, rz: 0.24 },
  { x: 5.4, z: 1.8, w: 1.5, h: 3.4, d: 1.7, rx: -0.06, ry: -0.7, rz: -0.24 },
];

const HELL_GATE_AUDIO_INNER_DIST = 115;
const HELL_GATE_AUDIO_MAX_DIST = 680;

type WebAudioContextCtor = typeof AudioContext;

function getWebAudioContextCtor(): WebAudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: WebAudioContextCtor;
    webkitAudioContext?: WebAudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * تولید بافر نویز قهوه‌ای (Brown Noise) یکپارچه و بدون کلیک در حلقه تکرار برای صدای عمیق دروازه جهنم
 */
function createHellBrownNoiseBuffer(ctx: AudioContext, durationSeconds = 4): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let lastOut = 0;
  const fadeSamples = Math.min(2048, Math.floor(length * 0.06));
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.02 * white) / 1.02;
    let sample = lastOut * 3.1;
    if (sample > 1) sample = 1;
    else if (sample < -1) sample = -1;

    let env = 1;
    if (i < fadeSamples) {
      env = i / fadeSamples;
    } else if (i > length - fadeSamples) {
      env = (length - i) / fadeSamples;
    }
    data[i] = sample * env;
  }

  return buffer;
}

/**
 * کنترلر صدای محیطی دروازه ۸ طبقه جهنم با Web Audio API (نویز قهوه‌ای + اسیلاتور بم عمیق)
 * که بر اساس نزدیکی دوربین سه‌بعدی، شدت صدای (gain) آن به‌آرامی افزایش یافته و با دور شدن محو می‌شود.
 */
class HellGateProximityAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private lastGain = -1;
  private lastCutoff = -1;
  private disposed = false;

  public unlock(): void {
    if (this.disposed) return;
    const AudioCtx = getWebAudioContextCtor();
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.buildGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Retry on next user gesture
      });
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0, now);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // 1) لایه نویز قهوه‌ای (Brown Noise) فیلترشده برای غرش گدازه و مغاک عمیق
    const brownSource = ctx.createBufferSource();
    brownSource.buffer = createHellBrownNoiseBuffer(ctx, 4.5);
    brownSource.loop = true;

    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(120, now);
    rumbleFilter.Q.setValueAtTime(1.35, now);
    this.rumbleFilter = rumbleFilter;

    const brownGain = ctx.createGain();
    brownGain.gain.setValueAtTime(0.72, now);

    brownSource.connect(rumbleFilter);
    rumbleFilter.connect(brownGain);
    brownGain.connect(masterGain);

    // 2) اسیلاتورهای فرکانس پایین (بم و عمیق) با نوسان کند LFO برای حس دروازه دوزخی
    const subOscA = ctx.createOscillator();
    subOscA.type = 'triangle';
    subOscA.frequency.setValueAtTime(42, now);

    const subOscB = ctx.createOscillator();
    subOscB.type = 'sine';
    subOscB.frequency.setValueAtTime(56.5, now);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(125, now);
    droneFilter.Q.setValueAtTime(1.1, now);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.32, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(22, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(droneFilter.frequency);

    subOscA.connect(droneFilter);
    subOscB.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);

    brownSource.start(now);
    subOscA.start(now);
    subOscB.start(now);
    lfo.start(now);
    this.sources.push(brownSource, subOscA, subOscB, lfo);
  }

  public updateProximity(proximity: number, isHellModeActive: boolean): void {
    if (this.disposed || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return;
    }

    const muted =
      ambientAudioEngine.isMuted() ||
      (typeof document !== 'undefined' && document.hidden);
    const peakGain = isHellModeActive ? 0.24 : 0.18;
    const targetGain = muted ? 0 : Math.max(0, Math.min(peakGain, proximity * peakGain));
    const targetCutoff = 105 + proximity * 145;
    const now = this.ctx.currentTime;

    if (Math.abs(targetGain - this.lastGain) > 0.0015) {
      this.masterGain.gain.setTargetAtTime(targetGain, now, 0.2);
      this.lastGain = targetGain;
    }
    if (this.rumbleFilter && Math.abs(targetCutoff - this.lastCutoff) > 2.5) {
      this.rumbleFilter.frequency.setTargetAtTime(targetCutoff, now, 0.22);
      this.lastCutoff = targetCutoff;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (let i = 0; i < this.sources.length; i += 1) {
      try {
        this.sources[i].stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.sources = [];
    this.masterGain = null;
    this.rumbleFilter = null;

    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      void toClose.close().catch(() => {
        // Ignore close errors
      });
    }
  }
}

/**
 * شکاف جهنمی عظیم و قابل مشاهده در تمام سیارات و بذرها (x = -650, z = -450)
 * شامل صخره‌های تیره شکافته، دریاچه گدازه نارنجی درخشان emissive، ستون‌های آتش، صدای محیطی نزدیک‌شونده و برچسب شناور واضح
 */
const HellGateLandmarkMesh: React.FC<HellGateLandmarkMeshProps> = ({
  position,
  isHellModeActive,
  activeHellLayerNumber,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
  onOpenHellGate,
}) => {
  const [hovered, setHovered] = useState(false);
  const rootRef = useRef<THREE.Group | null>(null);
  const fineDetailsRef = useRef<THREE.Group | null>(null);
  const lavaPoolRef = useRef<THREE.Mesh | null>(null);
  const portalRingRef = useRef<THREE.Mesh | null>(null);
  const beaconCrystalRef = useRef<THREE.Mesh | null>(null);
  const flameRefs = useRef<Array<THREE.Mesh | null>>([]);
  const hellAudioRef = useRef<HellGateProximityAudio | null>(null);

  useEffect(() => {
    const audio = new HellGateProximityAudio();
    hellAudioRef.current = audio;

    const handleUserGesture = () => {
      audio.unlock();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', handleUserGesture, { passive: true });
      window.addEventListener('keydown', handleUserGesture, { passive: true });
      window.addEventListener('touchstart', handleUserGesture, { passive: true });
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', handleUserGesture);
        window.removeEventListener('keydown', handleUserGesture);
        window.removeEventListener('touchstart', handleUserGesture);
      }
      audio.dispose();
      hellAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state) => {
    // به‌روزرسانی نرم شدت صدای بم محیطی دروازه جهنم بر اساس فاصله دوربین سه‌بعدی
    const camDx = state.camera.position.x - position[0];
    const camDy = state.camera.position.y - (position[1] + 25);
    const camDz = state.camera.position.z - position[2];
    const camDist = Math.sqrt(camDx * camDx + camDy * camDy + camDz * camDz);
    const rawProx = Math.max(
      0,
      Math.min(
        1,
        1 -
          (camDist - HELL_GATE_AUDIO_INNER_DIST) /
            (HELL_GATE_AUDIO_MAX_DIST - HELL_GATE_AUDIO_INNER_DIST),
      ),
    );
    const smoothProx = rawProx * rawProx * (3 - 2 * rawProx);
    hellAudioRef.current?.updateProximity(smoothProx, isHellModeActive);

    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (position[0] - fx) ** 2 + (position[2] - fz) ** 2;
    const maxRootDistSq = graphicsQuality === 'medium' ? 1150 * 1150 : 1650 * 1650;
    const maxDetailDistSq = graphicsQuality === 'medium' ? 650 * 650 : 950 * 950;

    const showRoot = distSq <= maxRootDistSq;
    const showDetails = showRoot && distSq <= maxDetailDistSq;

    if (rootRef.current && rootRef.current.visible !== showRoot) {
      rootRef.current.visible = showRoot;
    }
    if (fineDetailsRef.current && fineDetailsRef.current.visible !== showDetails) {
      fineDetailsRef.current.visible = showDetails;
    }
    if (!showRoot || prefersReducedMotion) return;

    const t = state.clock.elapsedTime;
    if (lavaPoolRef.current) {
      const mat = lavaPoolRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity =
        1.55 + Math.sin(t * 2.6) * 0.25 + nightIntensity * 0.45 + (hovered ? 0.35 : 0);
    }
    if (portalRingRef.current) {
      portalRingRef.current.rotation.z = t * 0.85;
    }
    if (beaconCrystalRef.current) {
      beaconCrystalRef.current.position.y = 4.6 + Math.sin(t * 2.2) * 0.32;
      beaconCrystalRef.current.rotation.y = t * 1.05;
    }
    if (showDetails) {
      for (let i = 0; i < flameRefs.current.length; i += 1) {
        const flame = flameRefs.current[i];
        if (!flame) continue;
        const phase = t * 5.2 + i * 1.3;
        const sy = 1 + Math.sin(phase) * 0.16;
        const sx = 1 + Math.cos(phase * 0.85) * 0.09;
        flame.scale.set(sx, sy, sx);
        flame.rotation.y = t * 1.4 + i;
      }
    }
  });

  const handleOpen = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    hellAudioRef.current?.unlock();
    onOpenHellGate?.();
  };

  return (
    <group
      ref={rootRef}
      position={position}
      scale={WORLD_LANDMARK_SCALE}
      onClick={handleOpen}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
      }}
    >
      {/* نشانگر شناور واضح بالای دروازه ۸ طبقه جهنم */}
      <WorldHtml
        position={[0, 8.6, 0]}
        center
        distanceFactor={320}
        zIndexRange={[12, 1]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          onClick={handleOpen}
          dir="rtl"
          className={`cursor-pointer whitespace-nowrap rounded-2xl border-2 px-3.5 py-2 text-center shadow-[0_10px_28px_rgba(249,115,22,0.5)] transition-transform ${
            hovered ? 'scale-105' : 'hover:scale-105'
          } bg-[#1a0707]/95 border-orange-400/90`}
        >
          <div className="text-xs sm:text-sm font-black text-amber-100">
            🔥 دروازه ۸ طبقه جهنم
          </div>
          <div className="text-[10px] font-bold text-orange-300 mt-0.5">
            {isHellModeActive && activeHellLayerNumber
              ? `طبقه ${activeHellLayerNumber.toLocaleString('fa-IR')} فعال · کلیک برای پنل طبقات`
              : 'کلیک برای باز کردن پنل طبقات دوزخ'}
          </div>
        </button>
      </WorldHtml>

      {/* ناحیه کلیک‌پذیر بزرگ روی زمین و طاق شکاف جهنمی */}
      <mesh position={[0, 3.0, 0]}>
        <cylinderGeometry args={[6.8, 7.4, 6.2, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* سکوی ابسیدین با ریشه عمیق برای چسبیدن به زمین شیب‌دار */}
      <mesh position={[0, -0.65, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[6.3, 8.0, 1.6, 12]} />
        <meshStandardMaterial color="#181214" roughness={0.94} metalness={0.14} flatShading />
      </mesh>

      {/* مدل سه‌بعدی دروازه/تختگاه جهنم با پشتیبان شکل قبلی در صورت نبود فایل */}
      <SafeGLTFModel
        url={HELL_THRONE_MODEL_URL}
        position={[0, 0.15, 0]}
        alignBottomToZero
        targetHorizontalSpan={12.0}
        hiddenNodeNames={['Underworld_Ground']}
        castShadow
        receiveShadow
        fallback={
          <StaticMergedGroup
            batchKey={`hell_gate_${Math.round(nightIntensity * 4)}`}
            castShadow={graphicsQuality === 'high'}
            receiveShadow={graphicsQuality === 'high'}
            pbrQuality={graphicsQuality}
            mattePbrKind="terrain_rock_cliff"
            metalPbrKind="metal_bronze_armor"
          >
            {/* دریاچه گدازه نارنجی درخشان emissive */}
            <mesh ref={lavaPoolRef} position={[0, 0.52, 0.2]} rotation={[-Math.PI / 2, 0, 0]} userData={{ noBatch: true }}>
              <circleGeometry args={[5.15, 24]} />
              <meshStandardMaterial
                color="#7f1d1d"
                emissive="#c2410c"
                emissiveIntensity={1.1 + nightIntensity * 0.3}
                roughness={0.42}
                toneMapped
              />
            </mesh>
            {/* هسته فروزان کهربایی-نارنجی مرکز دریاچه گدازه */}
            <mesh position={[0, 0.54, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[2.35, 20]} />
              <meshStandardMaterial
                color="#c2410c"
                emissive="#f59e0b"
                emissiveIntensity={1.25 + nightIntensity * 0.3}
                roughness={0.35}
                toneMapped
              />
            </mesh>

            {/* ترک‌ها و رگه‌های گدازه در اطراف شکاف */}
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const ang = (idx / 6) * Math.PI * 2 + 0.35;
              return (
                <mesh
                  key={`hell_crack_${idx}`}
                  position={[Math.cos(ang) * 5.6, 0.51, Math.sin(ang) * 5.6]}
                  rotation={[0, -ang, 0]}
                >
                  <boxGeometry args={[2.1, 0.08, 0.42]} />
                  <meshStandardMaterial
                    color="#fb923c"
                    emissive="#f97316"
                    emissiveIntensity={1.6}
                    toneMapped={false}
                  />
                </mesh>
              );
            })}

            {/* صخره‌های عظیم تیره و شکافته پیرامون شکاف جهنمی */}
            {HELL_GATE_CLIFF_SHARDS.map((rock, idx) => (
              <group
                key={`hell_cliff_${idx}`}
                position={[rock.x, rock.h * 0.46, rock.z]}
                rotation={[rock.rx, rock.ry, rock.rz]}
              >
                <mesh castShadow receiveShadow>
                  <boxGeometry args={[rock.w, rock.h, rock.d]} />
                  <meshStandardMaterial
                    color="#1c1917"
                    emissive="#7c2d12"
                    emissiveIntensity={0.22 + nightIntensity * 0.2}
                    roughness={0.9}
                    metalness={0.15}
                    flatShading
                  />
                </mesh>
                {/* رگه مذاب داخل صخره شکافته */}
                <mesh position={[0, -rock.h * 0.1, rock.d * 0.48]}>
                  <boxGeometry args={[0.18, rock.h * 0.62, 0.12]} />
                  <meshStandardMaterial
                    color="#fb923c"
                    emissive="#f97316"
                    emissiveIntensity={1.55}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            ))}

            {/* حلقه جادویی آتشین و بلور شناور بر فراز شکاف جهنمی */}
            <mesh ref={portalRingRef} position={[0, 1.35, 0.1]} rotation={[-Math.PI / 2, 0, 0]} userData={{ noBatch: true }}>
              <torusGeometry args={[3.95, 0.2, 8, 28]} />
              <meshStandardMaterial
                color="#fb923c"
                emissive="#f97316"
                emissiveIntensity={1.5}
                toneMapped={false}
              />
            </mesh>
            <mesh ref={beaconCrystalRef} position={[0, 4.6, 0]} userData={{ noBatch: true }}>
              <octahedronGeometry args={[0.92, 0]} />
              <meshStandardMaterial
                color="#fde047"
                emissive="#f97316"
                emissiveIntensity={1.75}
                roughness={0.2}
                toneMapped={false}
              />
            </mesh>

            {/* ۴ ستون آتش فروزان پیرامون دروازه جهنم (در فاصله دور مخفی می‌شود) */}
            <group ref={fineDetailsRef} userData={{ noBatch: true }}>
              {HELL_GATE_PILLAR_COORDS.map(([px, pz], idx) => (
                <group key={`hell_gate_pillar_${idx}`} position={[px, 0.4, pz]}>
                  <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
                    <cylinderGeometry args={[0.58, 0.82, 1.4, 6]} />
                    <meshStandardMaterial color="#18181b" roughness={0.88} metalness={0.2} flatShading />
                  </mesh>
                  <mesh position={[0, 1.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[0.56, 12]} />
                    <meshStandardMaterial
                      color="#f97316"
                      emissive="#ea580c"
                      emissiveIntensity={1.7}
                      toneMapped={false}
                    />
                  </mesh>
                  <mesh
                    ref={(el) => {
                      flameRefs.current[idx] = el;
                    }}
                    position={[0, 2.75, 0]}
                  >
                    <coneGeometry args={[0.62, 2.55, 6]} />
                    <meshStandardMaterial
                      color="#fb923c"
                      emissive="#f97316"
                      emissiveIntensity={1.8}
                      transparent
                      opacity={0.86}
                      toneMapped={false}
                    />
                  </mesh>
                  {graphicsQuality === 'high' && (
                    <mesh position={[0, 2.4, 0]}>
                      <coneGeometry args={[0.32, 1.75, 5]} />
                      <meshStandardMaterial
                        color="#fef08a"
                        emissive="#fde047"
                        emissiveIntensity={2.1}
                        transparent
                        opacity={0.94}
                        toneMapped={false}
                      />
                    </mesh>
                  )}
                </group>
              ))}
            </group>
          </StaticMergedGroup>
        }
      />

      {graphicsQuality === 'high' && (
        <pointLight
          position={[0, 3.8, 0.4]}
          color="#fb923c"
          intensity={(isHellModeActive ? 4.4 : 3.2) + nightIntensity * 1.4}
          distance={260}
          decay={2}
        />
      )}
    </group>
  );
};

/**
 * تابع پشتیبان برای یافتن نزدیک‌ترین دشت خشک و مرتفع در صورتی که findSafeDryLand از بیرون ارسال نشود
 */
function fallbackDryLandSpot(
  targetX: number,
  targetZ: number,
  waterLevel: number,
  getGroundY?: (x: number, z: number) => number,
): { x: number; y: number; z: number } {
  if (!getGroundY) {
    return { x: targetX, y: Math.max(waterLevel + 4, 2), z: targetZ };
  }
  const initialY = getGroundY(targetX, targetZ);
  if (initialY >= waterLevel + 4.5) {
    return { x: targetX, y: initialY, z: targetZ };
  }
  for (let radius = 35; radius <= 520; radius += 35) {
    for (let s = 0; s < 16; s += 1) {
      const ang = (s / 16) * Math.PI * 2;
      const cx = targetX + Math.cos(ang) * radius;
      const cz = targetZ + Math.sin(ang) * radius;
      if (Math.abs(cx) > 900 || Math.abs(cz) > 900) continue;
      const cy = getGroundY(cx, cz);
      if (cy >= waterLevel + 5.0) {
        return { x: cx, y: cy, z: cz };
      }
    }
  }
  return { x: targetX, y: Math.max(waterLevel + 4.5, initialY), z: targetZ };
}

const _hunterDummy = new THREE.Object3D();
const _hunterIdleColor = new THREE.Color('#22d3ee');
const _hunterAlertColor = new THREE.Color('#f59e0b');
const PATROLLING_HUNTER_COUNT = 4;

interface PatrollingHuntersInstancedProps {
  villagePos: { x: number; z: number };
  gatePos: { x: number; z: number };
  raidMonsters: readonly { x: number; z: number }[];
  worldObstacles?: ReadonlyArray<CollisionCircle>;
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion?: boolean;
}

const PatrollingHuntersInstanced: React.FC<PatrollingHuntersInstancedProps> = ({
  villagePos,
  gatePos,
  raidMonsters,
  worldObstacles,
  getGroundY,
  prefersReducedMotion = false,
}) => {
  const bodyRef = useRef<THREE.InstancedMesh | null>(null);
  const crestRef = useRef<THREE.InstancedMesh | null>(null);
  const monstersRef = useRef(raidMonsters);
  monstersRef.current = raidMonsters;
  const navOptionsRef = useRef<{
    obstacles?: ReadonlyArray<CollisionCircle>;
    unitRadius: number;
    separationRadius: number;
    mapRadius: number;
  }>({
    obstacles: worldObstacles,
    unitRadius: 2.2,
    separationRadius: 9.5,
    mapRadius: 960,
  });
  navOptionsRef.current.obstacles = worldObstacles;

  const anchorRef = useRef({ vx: villagePos.x, vz: villagePos.z, gx: gatePos.x, gz: gatePos.z });
  const poolRef = useRef(
    createHunterPatrolPool(
      PATROLLING_HUNTER_COUNT,
      villagePos.x,
      villagePos.z,
      gatePos.x,
      gatePos.z,
    ),
  );

  useEffect(() => {
    const prev = anchorRef.current;
    const moved =
      Math.hypot(villagePos.x - prev.vx, villagePos.z - prev.vz) > 40 ||
      Math.hypot(gatePos.x - prev.gx, gatePos.z - prev.gz) > 40;
    if (moved) {
      anchorRef.current = { vx: villagePos.x, vz: villagePos.z, gx: gatePos.x, gz: gatePos.z };
      poolRef.current = createHunterPatrolPool(
        PATROLLING_HUNTER_COUNT,
        villagePos.x,
        villagePos.z,
        gatePos.x,
        gatePos.z,
      );
    }
  }, [villagePos.x, villagePos.z, gatePos.x, gatePos.z]);

  const resources = useMemo(() => {
    const bodyGeo = buildArticulatedHumanoidGeometry({
      role: 'hunter',
      targetHeight: 5.4,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.16,
      flatShading: false,
    });
    const crestGeo = new THREE.OctahedronGeometry(0.95, 0);
    const crestMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
    });
    return { bodyGeo, bodyMat, crestGeo, crestMat };
  }, []);

  useEffect(() => {
    return () => {
      resources.bodyGeo.dispose();
      resources.bodyMat.dispose();
      resources.crestGeo.dispose();
      resources.crestMat.dispose();
    };
  }, [resources]);

  useFrame((state, delta) => {
    const bodyMesh = bodyRef.current;
    const crestMesh = crestRef.current;
    if (!bodyMesh || !crestMesh) return;

    const pool = poolRef.current;
    const dt = prefersReducedMotion ? Math.min(delta, 0.016) * 0.25 : delta;
    stepPatrollingHuntersInPlace(
      pool,
      dt,
      state.clock.elapsedTime,
      monstersRef.current,
      210,
      navOptionsRef.current,
    );

    let anyEngaged = false;
    for (let i = 0; i < pool.length; i += 1) {
      const h = pool[i];
      const hx = Number.isFinite(h.x) ? h.x : 0;
      const hz = Number.isFinite(h.z) ? h.z : 0;
      const rawGround = getGroundY ? getGroundY(hx, hz) : 2;
      const gy = Number.isFinite(rawGround) ? rawGround : 2;
      const bob = Number.isFinite(h.bobOffset) ? h.bobOffset : 0;

      _hunterDummy.position.set(hx, gy + 2.7 + bob, hz);
      _hunterDummy.rotation.set(0, Number.isFinite(h.yaw) ? h.yaw : 0, 0);
      _hunterDummy.scale.set(1, 1, 1);
      _hunterDummy.updateMatrix();
      bodyMesh.setMatrixAt(i, _hunterDummy.matrix);

      _hunterDummy.position.set(hx, gy + 6.4 + bob * 1.4, hz);
      _hunterDummy.rotation.set(0, state.clock.elapsedTime * 1.8 + h.phase, 0);
      const pulse = h.engagedIndex >= 0 ? 1.28 : 0.92;
      _hunterDummy.scale.set(pulse, pulse, pulse);
      _hunterDummy.updateMatrix();
      crestMesh.setMatrixAt(i, _hunterDummy.matrix);

      if (h.engagedIndex >= 0) {
        anyEngaged = true;
        crestMesh.setColorAt(i, _hunterAlertColor);
      } else {
        crestMesh.setColorAt(i, _hunterIdleColor);
      }
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    crestMesh.instanceMatrix.needsUpdate = true;
    if (crestMesh.instanceColor) {
      crestMesh.instanceColor.needsUpdate = true;
    }
    void anyEngaged;
  });

  return (
    <group name="patrolling_hunters_group">
      <instancedMesh
        ref={bodyRef}
        args={[resources.bodyGeo, resources.bodyMat, PATROLLING_HUNTER_COUNT]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
      <instancedMesh
        ref={crestRef}
        args={[resources.crestGeo, resources.crestMat, PATROLLING_HUNTER_COUNT]}
        frustumCulled={false}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
};

/**
 * نمایش بنای عظیم مرکزی/شمالی، دروازه ۸ طبقه جهنم، ۴ شهر بومی ۱۰ برابری با مزارع و کارگران، و ۴ ورودی دانجن روی نقشه ۲۴۰۰×۲۴۰۰
 * تمام مختصات پیش از جانمایی از نظر ارتفاع نسبت به سطح آب دریا (WATER_LEVEL) اعتبارسنجی می‌شوند.
 */
export const WorldLandmarks3D: React.FC<WorldLandmarks3DProps> = ({
  seedSkin,
  playerLevel,
  nativeCityStatuses,
  clearedDungeons = [],
  dungeonProgress = {},
  dungeonThreatStates,
  raidMonsters = [],
  marchingArmies = [],
  nearestCityNameByDungeonId,
  onMarchingArmyPhaseComplete,
  onSelectMarchingArmy,
  onSelectRaidMonster,
  onDungeonPlacementsReady,
  onCityPlacementsReady,
  onIranShahrMonumentPlacementsReady,
  onSelectCity,
  onSelectDungeon,
  getGroundY,
  waterLevel = -8.5,
  findSafeDryLand,
  playerVillagePosition = { x: 0, z: 600 },
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  graphicsQuality = 'high',
  thermalPresetId,
  isHellModeActive = false,
  isUnderwater = false,
  activeHellLayerNumber,
  onOpenHellGate,
  onObstaclesReady,
  worldObstacles,
  onOpenBlackHoleMission,
  onSelectSkyCity,
  onSelectSkyIsland,
  onSelectShushtar,
  onSelectQanat,
  onSelectPasargadae,
  onSelectWindcatchers,
  onSelectIcehouse,
  onSelectMaragheh,
  onSelectGundishapur,
  onSelectPersepolis,
  onSelectChoghaZanbil,
  onSelectArgBam,
  onSelectAlamut,
  onSelectBazaar,
  onSelectCaravanserai,
  onSelectKhajuBridge,
  onSelectAdurGushnasp,
  onSelectCtesiphon,
  onSelectBistoon,
  onSelectSoltaniyeh,
  onSelectWatchtowers,
  onSelectMausoleum,
  saveId,
  planetId,
  planetName,
  isIranShahrPlanet,
}) => {
  const isIranShahrActive = useMemo(
    () =>
      typeof isIranShahrPlanet === 'boolean'
        ? isIranShahrPlanet
        : isIranShahrPlanetActive({
            seedId: seedSkin?.id,
            id: planetId,
            name: planetName ?? seedSkin?.title,
          }),
    [isIranShahrPlanet, seedSkin?.id, seedSkin?.title, planetId, planetName],
  );

  const [shushtarSnapshot, setShushtarSnapshot] = useState<ShushtarHydrologySnapshot>(() =>
    computeShushtarHydrologySnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadShushtarOperationalState(saveId),
    ),
  );
  const [qanatSnapshot, setQanatSnapshot] = useState<QanatHydrologySnapshot>(() =>
    computeQanatSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadQanatOperationalState(saveId),
    ),
  );
  const [pasargadaeSnapshot, setPasargadaeSnapshot] = useState<PasargadaeSnapshot>(() =>
    computePasargadaeSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadPasargadaeOperationalState(saveId),
    ),
  );
  const [windcatchersSnapshot, setWindcatchersSnapshot] = useState<WindcatchersSnapshot>(() =>
    computeWindcatchersSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadWindcatchersOperationalState(saveId),
    ),
  );
  const [icehouseSnapshot, setIcehouseSnapshot] = useState<IcehouseSnapshot>(() =>
    computeIcehouseSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadIcehouseOperationalState(saveId),
    ),
  );
  const [maraghehSnapshot, setMaraghehSnapshot] = useState<MaraghehSnapshot>(() =>
    computeMaraghehSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadMaraghehOperationalState(saveId),
    ),
  );
  const [gundishapurSnapshot, setGundishapurSnapshot] = useState<GundishapurSnapshot>(() =>
    computeGundishapurSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadGundishapurOperationalState(saveId),
    ),
  );
  const [persepolisSnapshot, setPersepolisSnapshot] = useState<PersepolisSnapshot>(() =>
    computePersepolisSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadPersepolisOperationalState(saveId),
    ),
  );
  const [choghaZanbilSnapshot, setChoghaZanbilSnapshot] = useState<ChoghaZanbilSnapshot>(() =>
    computeChoghaZanbilSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadChoghaZanbilOperationalState(saveId),
    ),
  );
  const [argBamSnapshot, setArgBamSnapshot] = useState<ArgBamSnapshot>(() =>
    computeArgBamSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadArgBamOperationalState(saveId),
    ),
  );
  const [alamutSnapshot, setAlamutSnapshot] = useState<AlamutSnapshot>(() =>
    computeAlamutSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadAlamutOperationalState(saveId),
    ),
  );
  const [bazaarSnapshot, setBazaarSnapshot] = useState<BazaarTimchehSnapshot>(() =>
    computeBazaarTimchehSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadBazaarTimchehOperationalState(saveId),
    ),
  );
  const [caravanseraiSnapshot, setCaravanseraiSnapshot] = useState<CaravanseraiSnapshot>(() =>
    computeCaravanseraiSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadCaravanseraiOperationalState(saveId),
    ),
  );
  const [khajuBridgeSnapshot, setKhajuBridgeSnapshot] = useState<KhajuBridgeSnapshot>(() =>
    computeKhajuBridgeSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadKhajuBridgeOperationalState(saveId),
    ),
  );
  const [adurGushnaspSnapshot, setAdurGushnaspSnapshot] = useState<AdurGushnaspSnapshot>(() =>
    computeAdurGushnaspSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadAdurGushnaspOperationalState(saveId),
    ),
  );
  const [ctesiphonSnapshot, setCtesiphonSnapshot] = useState<CtesiphonArchSnapshot>(() =>
    computeCtesiphonSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadCtesiphonOperationalState(saveId),
    ),
  );
  const [bistoonSnapshot, setBistoonSnapshot] = useState<BistoonSnapshot>(() =>
    computeBistoonSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadBistoonOperationalState(saveId),
    ),
  );
  const [soltaniyehSnapshot, setSoltaniyehSnapshot] = useState<SoltaniyehSnapshot>(() =>
    computeSoltaniyehSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadSoltaniyehOperationalState(saveId),
    ),
  );
  const [watchtowersSnapshot, setWatchtowersSnapshot] = useState<HistoricWatchtowersSnapshot>(() =>
    computeHistoricWatchtowersSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadHistoricWatchtowersOperationalState(saveId),
    ),
  );
  const [mausoleumSnapshot, setMausoleumSnapshot] = useState<AncestralMausoleumSnapshot>(() =>
    computeAncestralMausoleumSnapshot(
      isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null,
      loadAncestralMausoleumOperationalState(saveId),
    ),
  );
  const [skyIslandSnapshot, setSkyIslandSnapshot] = useState<SkyIslandSnapshot>(() =>
    computeSkyIslandSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      loadSkyIslandCoreState(saveId),
    ),
  );
  const [satelliteIsletsSnapshot, setSatelliteIsletsSnapshot] = useState<SatelliteIsletsSnapshot>(
    () => {
      const core = loadSkyIslandCoreState(saveId);
      const sat = loadSatelliteIsletsState(saveId);
      return computeSatelliteIsletsSnapshot(
        { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
        core,
        sat,
      );
    },
  );

  const [cityDaylightSnapshot, setCityDaylightSnapshot] = useState<CityDaylightSnapshot>(() => {
    const core = loadSkyIslandCoreState(saveId);
    const sat = loadSatelliteIsletsState(saveId);
    const day = loadCityDaylightState(saveId);
    return computeCityDaylightSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      core,
      sat,
      day,
    );
  });

  const [stylizedSkyCloudsSnapshot, setStylizedSkyCloudsSnapshot] =
    useState<StylizedSkyCloudsSnapshot>(() => {
      const core = loadSkyIslandCoreState(saveId);
      const sat = loadSatelliteIsletsState(saveId);
      const day = loadCityDaylightState(saveId);
      const clouds = loadStylizedSkyCloudsState(saveId);
      return computeStylizedSkyCloudsSnapshot(
        { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
        core,
        sat,
        day,
        clouds,
      );
    });

  const [orbitalCameraSnapshot, setOrbitalCameraSnapshot] =
    useState<CityOrbitalCameraSnapshot>(() => {
      const core = loadSkyIslandCoreState(saveId);
      const sat = loadSatelliteIsletsState(saveId);
      const day = loadCityDaylightState(saveId);
      const clouds = loadStylizedSkyCloudsState(saveId);
      const cam = loadCityOrbitalCameraState(saveId);
      return computeCityOrbitalCameraSnapshot(
        { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
        core,
        sat,
        day,
        clouds,
        cam,
      );
    });

  const [centralCanalSnapshot, setCentralCanalSnapshot] = useState<CentralCanalSnapshot>(() => {
    const core = loadSkyIslandCoreState(saveId);
    const sat = loadSatelliteIsletsState(saveId);
    const day = loadCityDaylightState(saveId);
    const clouds = loadStylizedSkyCloudsState(saveId);
    const cam = loadCityOrbitalCameraState(saveId);
    const canal = loadCentralCanalState(saveId);
    return computeCentralCanalSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      core,
      sat,
      day,
      clouds,
      cam,
      canal,
    );
  });

  const [stylizedWaterSnapshot, setStylizedWaterSnapshot] = useState<StylizedWaterSnapshot>(() => {
    const core = loadSkyIslandCoreState(saveId);
    const sat = loadSatelliteIsletsState(saveId);
    const day = loadCityDaylightState(saveId);
    const clouds = loadStylizedSkyCloudsState(saveId);
    const cam = loadCityOrbitalCameraState(saveId);
    const canal = loadCentralCanalState(saveId);
    const water = loadStylizedWaterState(saveId);
    return computeStylizedWaterSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      core,
      sat,
      day,
      clouds,
      cam,
      canal,
      water,
    );
  });

  const [archedBridgesSnapshot, setArchedBridgesSnapshot] = useState<ArchedBridgesSnapshot>(() => {
    const core = loadSkyIslandCoreState(saveId);
    const sat = loadSatelliteIsletsState(saveId);
    const day = loadCityDaylightState(saveId);
    const clouds = loadStylizedSkyCloudsState(saveId);
    const cam = loadCityOrbitalCameraState(saveId);
    const canal = loadCentralCanalState(saveId);
    const water = loadStylizedWaterState(saveId);
    const bridges = loadArchedBridgesState(saveId);
    return computeArchedBridgesSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      core,
      sat,
      day,
      clouds,
      cam,
      canal,
      water,
      bridges,
    );
  });

  const [skyBridgesSnapshot, setSkyBridgesSnapshot] = useState<SkyBridgeConnectorsSnapshot>(() => {
    const core = loadSkyIslandCoreState(saveId);
    const sat = loadSatelliteIsletsState(saveId);
    const day = loadCityDaylightState(saveId);
    const clouds = loadStylizedSkyCloudsState(saveId);
    const cam = loadCityOrbitalCameraState(saveId);
    const canal = loadCentralCanalState(saveId);
    const water = loadStylizedWaterState(saveId);
    const bridges = loadArchedBridgesState(saveId);
    const skyBridges = loadSkyBridgeConnectorsState(saveId);
    return computeSkyBridgeConnectorsSnapshot(
      { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
      core,
      sat,
      day,
      clouds,
      cam,
      canal,
      water,
      bridges,
      skyBridges,
    );
  });

  const [waterParticlesSnapshot, setWaterParticlesSnapshot] =
    useState<WaterFeatureParticlesSnapshot>(() => {
      const core = loadSkyIslandCoreState(saveId);
      const sat = loadSatelliteIsletsState(saveId);
      const day = loadCityDaylightState(saveId);
      const clouds = loadStylizedSkyCloudsState(saveId);
      const cam = loadCityOrbitalCameraState(saveId);
      const canal = loadCentralCanalState(saveId);
      const water = loadStylizedWaterState(saveId);
      const bridges = loadArchedBridgesState(saveId);
      const skyBridges = loadSkyBridgeConnectorsState(saveId);
      const waterParticles = loadWaterFeatureParticlesState(saveId);
      return computeWaterFeatureParticlesSnapshot(
        { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } },
        core,
        sat,
        day,
        clouds,
        cam,
        canal,
        water,
        bridges,
        skyBridges,
        waterParticles,
      );
    });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncSkyIsland = () => {
      const core = loadSkyIslandCoreState(saveId);
      const sat = loadSatelliteIsletsState(saveId);
      const day = loadCityDaylightState(saveId);
      const clouds = loadStylizedSkyCloudsState(saveId);
      const cam = loadCityOrbitalCameraState(saveId);
      const canal = loadCentralCanalState(saveId);
      const water = loadStylizedWaterState(saveId);
      const bridges = loadArchedBridgesState(saveId);
      const skyBridges = loadSkyBridgeConnectorsState(saveId);
      const waterParticles = loadWaterFeatureParticlesState(saveId);
      const saveStub = { houseUpgradeLevel: playerLevel, planet: { level: playerLevel } };
      setSkyIslandSnapshot(computeSkyIslandSnapshot(saveStub, core));
      setSatelliteIsletsSnapshot(computeSatelliteIsletsSnapshot(saveStub, core, sat));
      setCityDaylightSnapshot(computeCityDaylightSnapshot(saveStub, core, sat, day));
      setStylizedSkyCloudsSnapshot(
        computeStylizedSkyCloudsSnapshot(saveStub, core, sat, day, clouds),
      );
      setOrbitalCameraSnapshot(
        computeCityOrbitalCameraSnapshot(saveStub, core, sat, day, clouds, cam),
      );
      setCentralCanalSnapshot(
        computeCentralCanalSnapshot(saveStub, core, sat, day, clouds, cam, canal),
      );
      setStylizedWaterSnapshot(
        computeStylizedWaterSnapshot(saveStub, core, sat, day, clouds, cam, canal, water),
      );
      setArchedBridgesSnapshot(
        computeArchedBridgesSnapshot(
          saveStub,
          core,
          sat,
          day,
          clouds,
          cam,
          canal,
          water,
          bridges,
        ),
      );
      setSkyBridgesSnapshot(
        computeSkyBridgeConnectorsSnapshot(
          saveStub,
          core,
          sat,
          day,
          clouds,
          cam,
          canal,
          water,
          bridges,
          skyBridges,
        ),
      );
      setWaterParticlesSnapshot(
        computeWaterFeatureParticlesSnapshot(
          saveStub,
          core,
          sat,
          day,
          clouds,
          cam,
          canal,
          water,
          bridges,
          skyBridges,
          waterParticles,
        ),
      );
    };
    syncSkyIsland();
    window.addEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, syncSkyIsland);
    window.addEventListener('storage', syncSkyIsland);
    return () => {
      window.removeEventListener(SKY_ISLAND_STATE_CHANGE_EVENT, syncSkyIsland);
      window.removeEventListener('storage', syncSkyIsland);
    };
  }, [playerLevel, saveId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncHydrology = () => {
      const iranSave = isIranShahrActive ? loadIranShahrSaveFromStorage(saveId) : null;
      setShushtarSnapshot(
        computeShushtarHydrologySnapshot(
          iranSave,
          loadShushtarOperationalState(saveId),
        ),
      );
      setQanatSnapshot(
        computeQanatSnapshot(
          iranSave,
          loadQanatOperationalState(saveId),
        ),
      );
      setPasargadaeSnapshot(
        computePasargadaeSnapshot(
          iranSave,
          loadPasargadaeOperationalState(saveId),
        ),
      );
      setWindcatchersSnapshot(
        computeWindcatchersSnapshot(
          iranSave,
          loadWindcatchersOperationalState(saveId),
        ),
      );
      setIcehouseSnapshot(
        computeIcehouseSnapshot(
          iranSave,
          loadIcehouseOperationalState(saveId),
        ),
      );
      setMaraghehSnapshot(
        computeMaraghehSnapshot(
          iranSave,
          loadMaraghehOperationalState(saveId),
        ),
      );
      setGundishapurSnapshot(
        computeGundishapurSnapshot(
          iranSave,
          loadGundishapurOperationalState(saveId),
        ),
      );
      setPersepolisSnapshot(
        computePersepolisSnapshot(
          iranSave,
          loadPersepolisOperationalState(saveId),
        ),
      );
      setChoghaZanbilSnapshot(
        computeChoghaZanbilSnapshot(
          iranSave,
          loadChoghaZanbilOperationalState(saveId),
        ),
      );
      setArgBamSnapshot(
        computeArgBamSnapshot(
          iranSave,
          loadArgBamOperationalState(saveId),
        ),
      );
      setAlamutSnapshot(
        computeAlamutSnapshot(
          iranSave,
          loadAlamutOperationalState(saveId),
        ),
      );
      setBazaarSnapshot(
        computeBazaarTimchehSnapshot(
          iranSave,
          loadBazaarTimchehOperationalState(saveId),
        ),
      );
      setCaravanseraiSnapshot(
        computeCaravanseraiSnapshot(
          iranSave,
          loadCaravanseraiOperationalState(saveId),
        ),
      );
      setKhajuBridgeSnapshot(
        computeKhajuBridgeSnapshot(
          iranSave,
          loadKhajuBridgeOperationalState(saveId),
        ),
      );
      setAdurGushnaspSnapshot(
        computeAdurGushnaspSnapshot(
          iranSave,
          loadAdurGushnaspOperationalState(saveId),
        ),
      );
      setCtesiphonSnapshot(
        computeCtesiphonSnapshot(
          iranSave,
          loadCtesiphonOperationalState(saveId),
        ),
      );
      setBistoonSnapshot(
        computeBistoonSnapshot(
          iranSave,
          loadBistoonOperationalState(saveId),
        ),
      );
      setSoltaniyehSnapshot(
        computeSoltaniyehSnapshot(
          iranSave,
          loadSoltaniyehOperationalState(saveId),
        ),
      );
      setWatchtowersSnapshot(
        computeHistoricWatchtowersSnapshot(
          iranSave,
          loadHistoricWatchtowersOperationalState(saveId),
        ),
      );
      setMausoleumSnapshot(
        computeAncestralMausoleumSnapshot(
          iranSave,
          loadAncestralMausoleumOperationalState(saveId),
        ),
      );
    };
    syncHydrology();
    if (!isIranShahrActive) {
      return;
    }
    window.addEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncHydrology);
    window.addEventListener('storage', syncHydrology);
    return () => {
      window.removeEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncHydrology);
      window.removeEventListener('storage', syncHydrology);
    };
  }, [isIranShahrActive, saveId]);
  const [activeThermalPresetId, setActiveThermalPresetId] = useState<ThermalPresetId>(
    () => resolveInitialThermalProfile(thermalPresetId).presetId,
  );
  const thermalPresetRef = useRef<ThermalPresetId>(activeThermalPresetId);
  thermalPresetRef.current = activeThermalPresetId;

  useEffect(() => {
    if (isThermalPresetId(thermalPresetId)) {
      thermalPresetRef.current = thermalPresetId;
      setActiveThermalPresetId(thermalPresetId);
    }
  }, [thermalPresetId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detail = customEvent?.detail;
      const nextPreset = isThermalPresetId(detail)
        ? detail
        : resolveInitialThermalProfile(thermalPresetId).presetId;
      thermalPresetRef.current = nextPreset;
      setActiveThermalPresetId(nextPreset);
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, [thermalPresetId]);

  const worldChunkControllerRef = useRef<WorldChunkStreamingController | null>(null);
  if (!worldChunkControllerRef.current) {
    worldChunkControllerRef.current = createWorldChunkStreamingController({
      presetId: activeThermalPresetId,
      worldRadiusChunks: 12,
    });
  }
  const hasPendingChunksRef = useRef<boolean>(true);

  useEffect(() => {
    worldChunkControllerRef.current?.setThermalPreset(activeThermalPresetId);
  }, [activeThermalPresetId]);

  useEffect(() => {
    return () => {
      worldChunkControllerRef.current?.disposeAll();
      worldChunkControllerRef.current = null;
    };
  }, []);

  useFrame((state) => {
    const controller = worldChunkControllerRef.current;
    if (!controller) return;
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const delta = controller.updateFocus(fx / WORLD_LANDMARK_SCALE, fz / WORLD_LANDMARK_SCALE, {
      presetId: thermalPresetRef.current,
    });
    hasPendingChunksRef.current = delta.stats.pendingActivationCount > 0;
  });

  const getWorldChunkLod = useMemo(
    () => (wx: number, wz: number) => {
      const controller = worldChunkControllerRef.current;
      if (!controller) {
        return { lod: 'high' as WorldChunkLodTier, hasPendingActivations: false };
      }
      const coord = worldPosToChunkCoord(
        wx / WORLD_LANDMARK_SCALE,
        wz / WORLD_LANDMARK_SCALE,
        32,
      );
      return {
        lod: controller.getChunkLod(coord.cx, coord.cz),
        hasPendingActivations: hasPendingChunksRef.current,
      };
    },
    [],
  );

  const ecosystem = useMemo(() => getPlanetEcosystem(seedSkin.id), [seedSkin.id]);
  const dungeons = useMemo(() => getPlanetDungeons(seedSkin.id), [seedSkin.id]);
  const clearedSet = useMemo(() => new Set(clearedDungeons), [clearedDungeons]);
  const safeLevel = Math.max(1, Math.floor(playerLevel || 1));

  // اعتبارسنجی ارتفاع و جانمایی تمام بناها، شهرهای بومی و دانجن‌ها روی دشت‌های مرتفع و خشک
  const validatedPlacements = useMemo(() => {
    const occupied: Array<{ x: number; z: number; minDistance: number }> = [
      { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 245 },
    ];

    const resolveSafe = (
      rawX: number,
      rawZ: number,
      footprintRadius: number,
      customOccupied: ReadonlyArray<{ x: number; z: number; minDistance: number }> = occupied,
    ) => {
      if (findSafeDryLand) {
        return findSafeDryLand(rawX, rawZ, footprintRadius, customOccupied);
      }
      return fallbackDryLandSpot(rawX, rawZ, waterLevel, getGroundY);
    };

    const landmarkPos = resolveSafe(LANDMARK_WORLD_X, LANDMARK_WORLD_Z, 95);
    occupied.push({ x: landmarkPos.x, z: landmarkPos.z, minDistance: 210 });

    const hellGatePos = resolveSafe(HELL_GATE_WORLD_X, HELL_GATE_WORLD_Z, 75);
    occupied.push({ x: hellGatePos.x, z: hellGatePos.z, minDistance: 190 });

    const cities = ecosystem.nativeCities.map((city) => {
      const targetX = city.position.x * 24;
      const targetZ = city.position.z * 21;
      const safe = resolveSafe(targetX, targetZ, 92);
      occupied.push({ x: safe.x, z: safe.z, minDistance: 240 });
      return { city, x: safe.x, y: safe.y, z: safe.z };
    });

    // حریم ایمن ۳۶۰ واحدی اطراف دهکده بازیکن برای تمام دانجن‌ها تا برچسب دانجن روی ساختمان‌های دهکده نیفتد
    const dungeonOccupied: Array<{ x: number; z: number; minDistance: number }> = [
      { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 360 },
      ...occupied.slice(1),
    ];

    const dungeonList = dungeons.map((dungeon) => {
      const fixedLand = DUNGEON_FIXED_LAND_COORDS[dungeon.id];
      const targetX = fixedLand ? fixedLand.x : dungeon.position.x * 15;
      const targetZ = fixedLand ? fixedLand.z : dungeon.position.z * 14;
      const safe = resolveSafe(targetX, targetZ, 42, dungeonOccupied);
      dungeonOccupied.push({ x: safe.x, z: safe.z, minDistance: 150 });
      occupied.push({ x: safe.x, z: safe.z, minDistance: 150 });
      return { dungeon, x: safe.x, y: safe.y, z: safe.z };
    });

    let shushtarPos: { x: number; y: number; z: number } | null = null;
    let qanatPos: { x: number; y: number; z: number } | null = null;
    let pasargadaePos: { x: number; y: number; z: number } | null = null;
    let windcatchersPos: { x: number; y: number; z: number } | null = null;
    let icehousePos: { x: number; y: number; z: number } | null = null;
    let maraghehPos: { x: number; y: number; z: number } | null = null;
    let gundishapurPos: { x: number; y: number; z: number } | null = null;
    let persepolisPos: { x: number; y: number; z: number } | null = null;
    let choghaZanbilPos: { x: number; y: number; z: number } | null = null;
    let argBamPos: { x: number; y: number; z: number } | null = null;
    let alamutPos: { x: number; y: number; z: number } | null = null;
    let bazaarPos: { x: number; y: number; z: number } | null = null;
    let caravanseraiPos: { x: number; y: number; z: number } | null = null;
    let khajuBridgePos: { x: number; y: number; z: number } | null = null;
    let adurGushnaspPos: { x: number; y: number; z: number } | null = null;
    let ctesiphonPos: { x: number; y: number; z: number } | null = null;
    let bistoonPos: { x: number; y: number; z: number } | null = null;
    let soltaniyehPos: { x: number; y: number; z: number } | null = null;
    let watchtowersPos: { x: number; y: number; z: number } | null = null;
    let mausoleumPos: { x: number; y: number; z: number } | null = null;

    if (isIranShahrActive) {
      const shushtarOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 210 },
        ...occupied.slice(1),
      ];
      shushtarPos = resolveSafe(-210, 140, 52, shushtarOccupied);
      occupied.push({ x: shushtarPos.x, z: shushtarPos.z, minDistance: 135 });

      const qanatOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 200 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 160 },
        ...occupied.slice(1),
      ];
      qanatPos = resolveSafe(235, -135, 50, qanatOccupied);
      occupied.push({ x: qanatPos.x, z: qanatPos.z, minDistance: 130 });

      const pasargadaeOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 200 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        ...occupied.slice(1),
      ];
      pasargadaePos = resolveSafe(-145, -155, 58, pasargadaeOccupied);
      occupied.push({ x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 135 });

      const windcatchersOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 200 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 140 },
        ...occupied.slice(1),
      ];
      windcatchersPos = resolveSafe(175, 165, 52, windcatchersOccupied);
      occupied.push({ x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 130 });

      const icehouseOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 200 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 140 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 140 },
        ...occupied.slice(1),
      ];
      icehousePos = resolveSafe(105, -215, 50, icehouseOccupied);
      occupied.push({ x: icehousePos.x, z: icehousePos.z, minDistance: 130 });

      const maraghehOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 200 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 140 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 140 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 140 },
        ...occupied.slice(1),
      ];
      maraghehPos = resolveSafe(-230, -230, 56, maraghehOccupied);
      occupied.push({ x: maraghehPos.x, z: maraghehPos.z, minDistance: 135 });

      const gundishapurOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 205 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 145 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 145 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 145 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 145 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 145 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 145 },
        ...occupied.slice(1),
      ];
      gundishapurPos = resolveSafe(-195, 235, 56, gundishapurOccupied);
      occupied.push({ x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 135 });

      const persepolisOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 155 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 155 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 155 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 155 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 155 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 155 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 155 },
        ...occupied.slice(1),
      ];
      persepolisPos = resolveSafe(25, -185, 64, persepolisOccupied);
      occupied.push({ x: persepolisPos.x, z: persepolisPos.z, minDistance: 145 });

      const choghaZanbilOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 140 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        ...occupied.slice(1),
      ];
      choghaZanbilPos = resolveSafe(-265, 65, 58, choghaZanbilOccupied);
      occupied.push({ x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 145 });

      const argBamOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        ...occupied.slice(1),
      ];
      argBamPos = resolveSafe(245, 180, 56, argBamOccupied);
      occupied.push({ x: argBamPos.x, z: argBamPos.z, minDistance: 145 });

      const alamutOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        { x: argBamPos.x, z: argBamPos.z, minDistance: 155 },
        ...occupied.slice(1),
      ];
      alamutPos = resolveSafe(-110, -245, 56, alamutOccupied);
      occupied.push({ x: alamutPos.x, z: alamutPos.z, minDistance: 145 });

      const bazaarOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        { x: argBamPos.x, z: argBamPos.z, minDistance: 155 },
        { x: alamutPos.x, z: alamutPos.z, minDistance: 155 },
        ...occupied.slice(1),
      ];
      bazaarPos = resolveSafe(165, 25, 56, bazaarOccupied);
      occupied.push({ x: bazaarPos.x, z: bazaarPos.z, minDistance: 145 });

      const caravanseraiOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        { x: argBamPos.x, z: argBamPos.z, minDistance: 155 },
        { x: alamutPos.x, z: alamutPos.z, minDistance: 155 },
        { x: bazaarPos.x, z: bazaarPos.z, minDistance: 150 },
        ...occupied.slice(1),
      ];
      caravanseraiPos = resolveSafe(95, 240, 56, caravanseraiOccupied);
      occupied.push({ x: caravanseraiPos.x, z: caravanseraiPos.z, minDistance: 145 });

      const khajuBridgeOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        { x: argBamPos.x, z: argBamPos.z, minDistance: 155 },
        { x: alamutPos.x, z: alamutPos.z, minDistance: 155 },
        { x: bazaarPos.x, z: bazaarPos.z, minDistance: 150 },
        { x: caravanseraiPos.x, z: caravanseraiPos.z, minDistance: 150 },
        ...occupied.slice(1),
      ];
      khajuBridgePos = resolveSafe(-115, 235, 58, khajuBridgeOccupied);
      occupied.push({ x: khajuBridgePos.x, z: khajuBridgePos.z, minDistance: 150 });

      const adurGushnaspOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        { x: shushtarPos.x, z: shushtarPos.z, minDistance: 150 },
        { x: qanatPos.x, z: qanatPos.z, minDistance: 150 },
        { x: pasargadaePos.x, z: pasargadaePos.z, minDistance: 150 },
        { x: windcatchersPos.x, z: windcatchersPos.z, minDistance: 150 },
        { x: icehousePos.x, z: icehousePos.z, minDistance: 150 },
        { x: maraghehPos.x, z: maraghehPos.z, minDistance: 150 },
        { x: gundishapurPos.x, z: gundishapurPos.z, minDistance: 145 },
        { x: persepolisPos.x, z: persepolisPos.z, minDistance: 155 },
        { x: choghaZanbilPos.x, z: choghaZanbilPos.z, minDistance: 155 },
        { x: argBamPos.x, z: argBamPos.z, minDistance: 155 },
        { x: alamutPos.x, z: alamutPos.z, minDistance: 155 },
        { x: bazaarPos.x, z: bazaarPos.z, minDistance: 150 },
        { x: caravanseraiPos.x, z: caravanseraiPos.z, minDistance: 150 },
        { x: khajuBridgePos.x, z: khajuBridgePos.z, minDistance: 150 },
        ...occupied.slice(1),
      ];
      adurGushnaspPos = resolveSafe(-285, -145, 56, adurGushnaspOccupied);
      occupied.push({ x: adurGushnaspPos.x, z: adurGushnaspPos.z, minDistance: 145 });

      const ctesiphonOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        ...occupied.slice(1),
      ];
      ctesiphonPos = resolveSafe(165, 295, 58, ctesiphonOccupied);
      occupied.push({ x: ctesiphonPos.x, z: ctesiphonPos.z, minDistance: 150 });

      const bistoonOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        ...occupied.slice(1),
      ];
      bistoonPos = resolveSafe(-330, -290, 58, bistoonOccupied);
      occupied.push({ x: bistoonPos.x, z: bistoonPos.z, minDistance: 150 });

      const soltaniyehOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 225 },
        ...occupied.slice(1),
      ];
      soltaniyehPos = resolveSafe(310, -265, 62, soltaniyehOccupied);
      occupied.push({ x: soltaniyehPos.x, z: soltaniyehPos.z, minDistance: 155 });

      const watchtowersOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 215 },
        ...occupied.slice(1),
      ];
      watchtowersPos = resolveSafe(-245, 315, 60, watchtowersOccupied);
      occupied.push({ x: watchtowersPos.x, z: watchtowersPos.z, minDistance: 150 });

      const mausoleumOccupied: Array<{ x: number; z: number; minDistance: number }> = [
        { x: playerVillagePosition.x, z: playerVillagePosition.z, minDistance: 220 },
        ...occupied.slice(1),
      ];
      mausoleumPos = resolveSafe(265, 295, 62, mausoleumOccupied);
      occupied.push({ x: mausoleumPos.x, z: mausoleumPos.z, minDistance: 155 });
    }

    return {
      landmarkPos,
      hellGatePos,
      cities,
      dungeonList,
      shushtarPos,
      qanatPos,
      pasargadaePos,
      windcatchersPos,
      icehousePos,
      maraghehPos,
      gundishapurPos,
      persepolisPos,
      choghaZanbilPos,
      argBamPos,
      alamutPos,
      bazaarPos,
      caravanseraiPos,
      khajuBridgePos,
      adurGushnaspPos,
      ctesiphonPos,
      bistoonPos,
      soltaniyehPos,
      watchtowersPos,
      mausoleumPos,
    };
  }, [
    isIranShahrActive,
    ecosystem.nativeCities,
    dungeons,
    findSafeDryLand,
    getGroundY,
    waterLevel,
    playerVillagePosition.x,
    playerVillagePosition.z,
  ]);

  // ساخت لیست موانع برخورد جهانی (دیوارها و بناهای شهرهای بومی، انبارها، مزارع، بنای عظیم و دروازه جهنم)
  const computedObstacles = useMemo<CollisionCircle[]>(() => {
    const obs: CollisionCircle[] = [
      {
        id: 'colossal_landmark',
        x: validatedPlacements.landmarkPos.x,
        z: validatedPlacements.landmarkPos.z,
        radius: 95,
      },
      {
        id: 'hell_gate',
        x: validatedPlacements.hellGatePos.x,
        z: validatedPlacements.hellGatePos.z,
        radius: 68,
      },
    ];

    const cityLocalObs = buildNativeCityLocalObstacles();
    validatedPlacements.cities.forEach(({ city, x, z }) => {
      cityLocalObs.forEach((o) => {
        obs.push({
          id: `${city.id}_${o.id}`,
          x: x + o.x * RIVAL_CITY_SCALE,
          z: z + o.z * RIVAL_CITY_SCALE,
          radius: o.radius * RIVAL_CITY_SCALE,
        });
      });
      // Warehouse
      obs.push({
        id: `${city.id}_warehouse`,
        x: x + 38,
        z: z + 38,
        radius: 7.2,
      });
    });

    validatedPlacements.dungeonList.forEach(({ dungeon, x, z }) => {
      obs.push({
        id: `dungeon_core_${dungeon.id}`,
        x,
        z,
        radius: 26,
      });
    });

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, shushtarSnapshot.isConstructed) &&
      validatedPlacements.shushtarPos
    ) {
      obs.push({
        id: 'shushtar_watermills',
        x: validatedPlacements.shushtarPos.x,
        z: validatedPlacements.shushtarPos.z,
        radius: 48,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, qanatSnapshot.isConstructed) &&
      validatedPlacements.qanatPos
    ) {
      obs.push({
        id: 'qanat_system',
        x: validatedPlacements.qanatPos.x,
        z: validatedPlacements.qanatPos.z,
        radius: 46,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, pasargadaeSnapshot.isConstructed) &&
      validatedPlacements.pasargadaePos
    ) {
      obs.push({
        id: 'pasargadae_garden',
        x: validatedPlacements.pasargadaePos.x,
        z: validatedPlacements.pasargadaePos.z,
        radius: 48,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, windcatchersSnapshot.isConstructed) &&
      validatedPlacements.windcatchersPos
    ) {
      obs.push({
        id: 'yazd_windcatchers',
        x: validatedPlacements.windcatchersPos.x,
        z: validatedPlacements.windcatchersPos.z,
        radius: 46,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, icehouseSnapshot.isConstructed) &&
      validatedPlacements.icehousePos
    ) {
      obs.push({
        id: 'traditional_icehouse',
        x: validatedPlacements.icehousePos.x,
        z: validatedPlacements.icehousePos.z,
        radius: 46,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, maraghehSnapshot.isConstructed) &&
      validatedPlacements.maraghehPos
    ) {
      obs.push({
        id: 'maragheh_observatory',
        x: validatedPlacements.maraghehPos.x,
        z: validatedPlacements.maraghehPos.z,
        radius: 50,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, gundishapurSnapshot.isConstructed) &&
      validatedPlacements.gundishapurPos
    ) {
      obs.push({
        id: 'gundishapur_academy',
        x: validatedPlacements.gundishapurPos.x,
        z: validatedPlacements.gundishapurPos.z,
        radius: 50,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, persepolisSnapshot.isConstructed) &&
      validatedPlacements.persepolisPos
    ) {
      obs.push({
        id: 'persepolis',
        x: validatedPlacements.persepolisPos.x,
        z: validatedPlacements.persepolisPos.z,
        radius: 58,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, choghaZanbilSnapshot.isConstructed) &&
      validatedPlacements.choghaZanbilPos
    ) {
      obs.push({
        id: 'chogha_zanbil',
        x: validatedPlacements.choghaZanbilPos.x,
        z: validatedPlacements.choghaZanbilPos.z,
        radius: 56,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, argBamSnapshot.isConstructed) &&
      validatedPlacements.argBamPos
    ) {
      obs.push({
        id: 'arg_bam',
        x: validatedPlacements.argBamPos.x,
        z: validatedPlacements.argBamPos.z,
        radius: 52,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, alamutSnapshot.isConstructed) &&
      validatedPlacements.alamutPos
    ) {
      obs.push({
        id: 'alamut_castle',
        x: validatedPlacements.alamutPos.x,
        z: validatedPlacements.alamutPos.z,
        radius: 52,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, bazaarSnapshot.isConstructed) &&
      validatedPlacements.bazaarPos
    ) {
      obs.push({
        id: 'bazaar_timcheh',
        x: validatedPlacements.bazaarPos.x,
        z: validatedPlacements.bazaarPos.z,
        radius: 50,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, caravanseraiSnapshot.isConstructed) &&
      validatedPlacements.caravanseraiPos
    ) {
      obs.push({
        id: 'shah_abbasi_caravanserai',
        x: validatedPlacements.caravanseraiPos.x,
        z: validatedPlacements.caravanseraiPos.z,
        radius: 50,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, khajuBridgeSnapshot.isConstructed) &&
      validatedPlacements.khajuBridgePos
    ) {
      obs.push({
        id: 'khaju_bridge',
        x: validatedPlacements.khajuBridgePos.x,
        z: validatedPlacements.khajuBridgePos.z,
        radius: 52,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, adurGushnaspSnapshot.isConstructed) &&
      validatedPlacements.adurGushnaspPos
    ) {
      obs.push({
        id: 'adur_gushnasp',
        x: validatedPlacements.adurGushnaspPos.x,
        z: validatedPlacements.adurGushnaspPos.z,
        radius: 52,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, ctesiphonSnapshot.isConstructed) &&
      validatedPlacements.ctesiphonPos
    ) {
      obs.push({
        id: 'ctesiphon_arch',
        x: validatedPlacements.ctesiphonPos.x,
        z: validatedPlacements.ctesiphonPos.z,
        radius: 54,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, bistoonSnapshot.isConstructed) &&
      validatedPlacements.bistoonPos
    ) {
      obs.push({
        id: 'bistoon_inscription',
        x: validatedPlacements.bistoonPos.x,
        z: validatedPlacements.bistoonPos.z,
        radius: 54,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, soltaniyehSnapshot.isConstructed) &&
      validatedPlacements.soltaniyehPos
    ) {
      obs.push({
        id: 'soltaniyeh_dome',
        x: validatedPlacements.soltaniyehPos.x,
        z: validatedPlacements.soltaniyehPos.z,
        radius: 56,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, watchtowersSnapshot.isConstructed) &&
      validatedPlacements.watchtowersPos
    ) {
      obs.push({
        id: 'historic_watchtowers',
        x: validatedPlacements.watchtowersPos.x,
        z: validatedPlacements.watchtowersPos.z,
        radius: 54,
      });
    }

    if (
      shouldRenderIranShahrMonument3D(isIranShahrActive, mausoleumSnapshot.isConstructed) &&
      validatedPlacements.mausoleumPos
    ) {
      obs.push({
        id: 'ancestral_mausoleum',
        x: validatedPlacements.mausoleumPos.x,
        z: validatedPlacements.mausoleumPos.z,
        radius: 56,
      });
    }

    return obs;
  }, [
    isIranShahrActive,
    validatedPlacements,
    shushtarSnapshot.isConstructed,
    qanatSnapshot.isConstructed,
    pasargadaeSnapshot.isConstructed,
    windcatchersSnapshot.isConstructed,
    icehouseSnapshot.isConstructed,
    maraghehSnapshot.isConstructed,
    gundishapurSnapshot.isConstructed,
    persepolisSnapshot.isConstructed,
    choghaZanbilSnapshot.isConstructed,
    argBamSnapshot.isConstructed,
    alamutSnapshot.isConstructed,
    bazaarSnapshot.isConstructed,
    caravanseraiSnapshot.isConstructed,
    khajuBridgeSnapshot.isConstructed,
    adurGushnaspSnapshot.isConstructed,
    ctesiphonSnapshot.isConstructed,
    bistoonSnapshot.isConstructed,
    soltaniyehSnapshot.isConstructed,
    watchtowersSnapshot.isConstructed,
    mausoleumSnapshot.isConstructed,
  ]);

  const onObstaclesReadyRef = useRef(onObstaclesReady);
  onObstaclesReadyRef.current = onObstaclesReady;
  const lastObstaclesSigRef = useRef<string>('');
  useEffect(() => {
    const sig = computedObstacles
      .map((o) => `${o.id ?? ''}:${o.x.toFixed(2)}:${o.z.toFixed(2)}:${o.radius.toFixed(2)}`)
      .join('|');
    if (sig === lastObstaclesSigRef.current) return;
    lastObstaclesSigRef.current = sig;
    onObstaclesReadyRef.current?.(computedObstacles);
  }, [computedObstacles]);

  const onDungeonPlacementsReadyRef = useRef(onDungeonPlacementsReady);
  onDungeonPlacementsReadyRef.current = onDungeonPlacementsReady;
  const lastDungeonSigRef = useRef<string>('');
  useEffect(() => {
    const sig = validatedPlacements.dungeonList
      .map((d) => `${d.dungeon.id}:${d.x.toFixed(2)}:${d.y.toFixed(2)}:${d.z.toFixed(2)}`)
      .join('|');
    if (sig === lastDungeonSigRef.current) return;
    lastDungeonSigRef.current = sig;
    onDungeonPlacementsReadyRef.current?.(validatedPlacements.dungeonList);
  }, [validatedPlacements.dungeonList]);

  const onIranShahrMonumentPlacementsReadyRef = useRef(onIranShahrMonumentPlacementsReady);
  onIranShahrMonumentPlacementsReadyRef.current = onIranShahrMonumentPlacementsReady;
  const lastIranShahrMonumentSigRef = useRef<string>('');
  useEffect(() => {
    if (!isIranShahrActive) return;
    const map: Partial<Record<string, { x: number; y: number; z: number }>> = {};
    if (validatedPlacements.shushtarPos) map.shushtar_watermills = validatedPlacements.shushtarPos;
    if (validatedPlacements.qanatPos) map.qanat_system = validatedPlacements.qanatPos;
    if (validatedPlacements.pasargadaePos) map.pasargadae_garden = validatedPlacements.pasargadaePos;
    if (validatedPlacements.windcatchersPos) map.yazd_windcatchers = validatedPlacements.windcatchersPos;
    if (validatedPlacements.icehousePos) map.traditional_icehouse = validatedPlacements.icehousePos;
    if (validatedPlacements.maraghehPos) map.maragheh_observatory = validatedPlacements.maraghehPos;
    if (validatedPlacements.gundishapurPos) map.gundishapur_academy = validatedPlacements.gundishapurPos;
    if (validatedPlacements.persepolisPos) map.persepolis = validatedPlacements.persepolisPos;
    if (validatedPlacements.choghaZanbilPos) map.chogha_zanbil = validatedPlacements.choghaZanbilPos;
    if (validatedPlacements.argBamPos) map.bam_citadel = validatedPlacements.argBamPos;
    if (validatedPlacements.alamutPos) map.alamut_castle = validatedPlacements.alamutPos;
    if (validatedPlacements.bazaarPos) map.grand_bazaar = validatedPlacements.bazaarPos;
    if (validatedPlacements.caravanseraiPos) map.shah_abbasi_caravanserai = validatedPlacements.caravanseraiPos;
    if (validatedPlacements.khajuBridgePos) map.khaju_bridge = validatedPlacements.khajuBridgePos;
    if (validatedPlacements.adurGushnaspPos) map.adur_gushnasp = validatedPlacements.adurGushnaspPos;
    if (validatedPlacements.ctesiphonPos) map.ctesiphon_arch = validatedPlacements.ctesiphonPos;
    if (validatedPlacements.bistoonPos) map.bistoon_inscription = validatedPlacements.bistoonPos;
    if (validatedPlacements.soltaniyehPos) map.soltaniyeh_dome = validatedPlacements.soltaniyehPos;
    if (validatedPlacements.watchtowersPos) map.historic_watchtowers = validatedPlacements.watchtowersPos;
    if (validatedPlacements.mausoleumPos) map.ancestral_mausoleum = validatedPlacements.mausoleumPos;

    const sig = Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => (v ? `${k}:${v.x.toFixed(1)}:${v.y.toFixed(1)}:${v.z.toFixed(1)}` : k))
      .join('|');
    if (sig === lastIranShahrMonumentSigRef.current) return;
    lastIranShahrMonumentSigRef.current = sig;
    onIranShahrMonumentPlacementsReadyRef.current?.(map);
  }, [isIranShahrActive, validatedPlacements]);

  const onCityPlacementsReadyRef = useRef(onCityPlacementsReady);
  onCityPlacementsReadyRef.current = onCityPlacementsReady;
  const lastCitySigRef = useRef<string>('');
  useEffect(() => {
    const sig = validatedPlacements.cities
      .map((c) => `${c.city.id}:${c.x.toFixed(2)}:${c.y.toFixed(2)}:${c.z.toFixed(2)}`)
      .join('|');
    if (sig === lastCitySigRef.current) return;
    lastCitySigRef.current = sig;
    onCityPlacementsReadyRef.current?.(
      validatedPlacements.cities.map(({ city, x, y, z }) => ({
        id: city.id,
        name: city.name,
        raceName: city.raceName,
        primaryColor: city.accentColor,
        accentColor: city.accentColor,
        guardPower: city.militaryPower,
        x,
        y,
        z,
        isPlayerCity: false,
      })),
    );
  }, [validatedPlacements.cities]);

  const activeObstaclesForMonsters = worldObstacles ?? computedObstacles;

  return (
    <group>
      {/* بنای عظیم نمادین در شمال نقشه (روی خشکی معتبر) */}
      <ColossalLandmarkMesh
        landmark={ecosystem.landmark}
        position={[
          validatedPlacements.landmarkPos.x,
          validatedPlacements.landmarkPos.y,
          validatedPlacements.landmarkPos.z,
        ]}
        prefersReducedMotion={prefersReducedMotion}
        nightIntensity={nightIntensity}
        focusTargetRef={focusTargetRef}
        graphicsQuality={graphicsQuality}
      />

      {/* دروازه بزرگ ۸ طبقه جهنم (روی خشکی معتبر) */}
      <HellGateLandmarkMesh
        position={[
          validatedPlacements.hellGatePos.x,
          validatedPlacements.hellGatePos.y,
          validatedPlacements.hellGatePos.z,
        ]}
        isHellModeActive={isHellModeActive}
        activeHellLayerNumber={activeHellLayerNumber}
        prefersReducedMotion={prefersReducedMotion}
        nightIntensity={nightIntensity}
        focusTargetRef={focusTargetRef}
        graphicsQuality={graphicsQuality}
        onOpenHellGate={onOpenHellGate}
      />

      {/* ۴ شهر/قبیله بومی ۱۰ برابری با دیوارهای دفاعی چندضلعی، ارگ، پل‌ها، مزارع و کارگران */}
      {validatedPlacements.cities.map(({ city, x, y, z }) => (
        <NativeCityCluster
          key={city.id}
          city={city}
          worldX={x}
          worldZ={z}
          seedSkin={seedSkin}
          playerLevel={safeLevel}
          relationStatus={nativeCityStatuses?.[city.id]}
          groundY={y}
          getGroundY={getGroundY}
          waterLevel={waterLevel}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectCity={onSelectCity}
          getWorldChunkLod={getWorldChunkLod}
        />
      ))}

      {/* ۴ ورودی دانجن مرموز روی مختصات مشخص خشکی سیاره */}
      {validatedPlacements.dungeonList.map(({ dungeon, x, y, z }) => (
        <DungeonEntranceMesh
          key={dungeon.id}
          dungeon={dungeon}
          worldX={x}
          worldZ={z}
          groundY={y}
          getGroundY={getGroundY}
          isCleared={clearedSet.has(dungeon.id)}
          clearedFloorsCount={dungeonProgress[dungeon.id] ?? 0}
          threatState={dungeonThreatStates?.[dungeon.id]}
          nearestCityLabel={nearestCityNameByDungeonId?.[dungeon.id]}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectDungeon={onSelectDungeon}
        />
      ))}

      {/* ستون‌های نظامی در حال لشکرکشی زنده روی سطح سه‌بعدی سیاره (`Marching Armies 3D`) */}
      {marchingArmies.map((army) => (
        <MarchingArmyColumn3D
          key={army.id}
          army={army}
          getGroundY={getGroundY}
          waterLevel={waterLevel}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          graphicsQuality={graphicsQuality}
          onPhaseComplete={onMarchingArmyPhaseComplete}
          onSelectMarchingArmy={onSelectMarchingArmy}
        />
      ))}

      {/* هیولاهای خارج‌شده از پورتال دانجن‌های فتح‌نشده که با رعایت شعاع برخورد حرکت می‌کنند */}
      {raidMonsters.map((monster) => (
        <DungeonRaidMonsterMesh
          key={monster.id}
          monster={monster}
          getGroundY={getGroundY}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          obstacles={activeObstaclesForMonsters}
          onSelectRaidMonster={onSelectRaidMonster}
        />
      ))}

      {/* گشت‌زنی سبک شکارچیان اطراف دشت و دروازه (۲ Draw Call با InstancedMesh و Zero-Allocation) */}
      <PatrollingHuntersInstanced
        villagePos={playerVillagePosition}
        gatePos={
          validatedPlacements.dungeonList[0]
            ? {
                x: validatedPlacements.dungeonList[0].x,
                z: validatedPlacements.dungeonList[0].z,
              }
            : { x: 0, z: -220 }
        }
        raidMonsters={raidMonsters}
        worldObstacles={activeObstaclesForMonsters}
        getGroundY={getGroundY}
        prefersReducedMotion={prefersReducedMotion}
      />

      <IranShahrMonumentErrorBoundary>
        <Suspense fallback={null}>
      {/* سازه‌های آبی شوشتر (در صورت احداث در ایران‌شهر، روی خشکی ایمن نزدیک رودخانه) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, shushtarSnapshot.isConstructed) &&
        validatedPlacements.shushtarPos && (
        <ShushtarWatermills3D
          worldX={validatedPlacements.shushtarPos.x}
          worldZ={validatedPlacements.shushtarPos.z}
          groundY={validatedPlacements.shushtarPos.y}
          getGroundY={getGroundY}
          snapshot={shushtarSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectShushtar={() => {
            if (onSelectShushtar) {
              onSelectShushtar();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* قنات و کاریز باستانی (در صورت احداث در ایران‌شهر، روی زمین خشک کویری) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, qanatSnapshot.isConstructed) &&
        validatedPlacements.qanatPos && (
        <QanatSystem3D
          worldX={validatedPlacements.qanatPos.x}
          worldZ={validatedPlacements.qanatPos.z}
          groundY={validatedPlacements.qanatPos.y}
          getGroundY={getGroundY}
          snapshot={qanatSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectQanat={() => {
            if (onSelectQanat) {
              onSelectQanat();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* پاسارگاد و باغ ایرانی (در صورت احداث در ایران‌شهر، در فلات حاصلخیز مرکزی) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, pasargadaeSnapshot.isConstructed) &&
        validatedPlacements.pasargadaePos && (
        <PasargadaeGarden3D
          worldX={validatedPlacements.pasargadaePos.x}
          worldZ={validatedPlacements.pasargadaePos.z}
          groundY={validatedPlacements.pasargadaePos.y}
          getGroundY={getGroundY}
          snapshot={pasargadaeSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectPasargadae={() => {
            if (onSelectPasargadae) {
              onSelectPasargadae();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* بادگیرهای یزد (در صورت احداث در ایران‌شهر، در بخش کویری جنوب‌شرقی) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, windcatchersSnapshot.isConstructed) &&
        validatedPlacements.windcatchersPos && (
        <YazdWindcatchers3D
          worldX={validatedPlacements.windcatchersPos.x}
          worldZ={validatedPlacements.windcatchersPos.z}
          groundY={validatedPlacements.windcatchersPos.y}
          getGroundY={getGroundY}
          snapshot={windcatchersSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectWindcatchers={() => {
            if (onSelectWindcatchers) {
              onSelectWindcatchers();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* یخچال‌های خشتی باستانی (در صورت احداث در ایران‌شهر، در بخش کویری/شمال‌شرقی) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, icehouseSnapshot.isConstructed) &&
        validatedPlacements.icehousePos && (
        <TraditionalIcehouse3D
          worldX={validatedPlacements.icehousePos.x}
          worldZ={validatedPlacements.icehousePos.z}
          groundY={validatedPlacements.icehousePos.y}
          getGroundY={getGroundY}
          snapshot={icehouseSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectIcehouse={() => {
            if (onSelectIcehouse) {
              onSelectIcehouse();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* رصدخانه مراغه (در صورت احداث در ایران‌شهر، در ارتفاعات شمال‌غربی فلات) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, maraghehSnapshot.isConstructed) &&
        validatedPlacements.maraghehPos && (
        <MaraghehObservatory3D
          worldX={validatedPlacements.maraghehPos.x}
          worldZ={validatedPlacements.maraghehPos.z}
          groundY={validatedPlacements.maraghehPos.y}
          getGroundY={getGroundY}
          snapshot={maraghehSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectMaragheh={() => {
            if (onSelectMaragheh) {
              onSelectMaragheh();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* دانشگاه جندی‌شاپور (در صورت احداث در ایران‌شهر، در بخش جنوب‌غربی فلات) */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, gundishapurSnapshot.isConstructed) &&
        validatedPlacements.gundishapurPos && (
        <GundishapurAcademy3D
          worldX={validatedPlacements.gundishapurPos.x}
          worldZ={validatedPlacements.gundishapurPos.z}
          groundY={validatedPlacements.gundishapurPos.y}
          getGroundY={getGroundY}
          snapshot={gundishapurSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectGundishapur={() => {
            if (onSelectGundishapur) {
              onSelectGundishapur();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* تخت جمشید (پارسه) — تراس سنگی مرتفع و تالار آپادانا در ارتفاعات مرکزی/جنوبی فلات ایران‌شهر */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, persepolisSnapshot.isConstructed) &&
        validatedPlacements.persepolisPos && (
        <Persepolis3D
          worldX={validatedPlacements.persepolisPos.x}
          worldZ={validatedPlacements.persepolisPos.z}
          groundY={validatedPlacements.persepolisPos.y}
          getGroundY={getGroundY}
          snapshot={persepolisSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectPersepolis={() => {
            if (onSelectPersepolis) {
              onSelectPersepolis();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}

      {/* زیگورات چغازنبیل — هرم پله‌ای ۵ طبقه ایلامی با آجر لعاب‌دار فیروزه‌ای/لاجوردی در بخش جنوب‌غربی خوزستان */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, choghaZanbilSnapshot.isConstructed) &&
        validatedPlacements.choghaZanbilPos && (
        <ChoghaZanbilZiggurat3D
          worldX={validatedPlacements.choghaZanbilPos.x}
          worldZ={validatedPlacements.choghaZanbilPos.z}
          groundY={validatedPlacements.choghaZanbilPos.y}
          getGroundY={getGroundY}
          snapshot={choghaZanbilSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectChoghaZanbil={() => {
            if (onSelectChoghaZanbil) {
              onSelectChoghaZanbil();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* ارگ بم — حصار خشتی عظیم، ۴ برج دیده‌بانی و ارگ حاکم‌نشین در فلات کویری جنوب‌شرقی ایران‌شهر */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, argBamSnapshot.isConstructed) &&
        validatedPlacements.argBamPos && (
        <ArgBamCitadel3D
          worldX={validatedPlacements.argBamPos.x}
          worldZ={validatedPlacements.argBamPos.z}
          groundY={validatedPlacements.argBamPos.y}
          getGroundY={getGroundY}
          snapshot={argBamSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectArgBam={() => {
            if (onSelectArgBam) {
              onSelectArgBam();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* دژ الموت — قلعه صخره‌ای مستحکم در ارتفاعات البرز با پرچم‌های سرفراز و دیده‌بانی */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, alamutSnapshot.isConstructed) &&
        validatedPlacements.alamutPos && (
        <AlamutCastle3D
          worldX={validatedPlacements.alamutPos.x}
          worldZ={validatedPlacements.alamutPos.z}
          groundY={validatedPlacements.alamutPos.y}
          getGroundY={getGroundY}
          snapshot={alamutSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectAlamut={() => {
            if (onSelectAlamut) {
              onSelectAlamut();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* بازار سرپوشیده و تیمچه — راسته‌های طاق‌دار آجری، گنبدهای نورگیر و حوض فیروزه‌ای مرکزی */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, bazaarSnapshot.isConstructed) &&
        validatedPlacements.bazaarPos && (
        <BazaarTimcheh3D
          worldX={validatedPlacements.bazaarPos.x}
          worldZ={validatedPlacements.bazaarPos.z}
          groundY={validatedPlacements.bazaarPos.y}
          getGroundY={getGroundY}
          snapshot={bazaarSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectBazaar={() => {
            if (onSelectBazaar) {
              onSelectBazaar();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* کاروانسرای شاه‌عباسی — پلان چهارایوانی صفوی با سردر مرتفع، حوض هشت‌ضلعی فیروزه‌ای و مشعل‌های شبانه */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, caravanseraiSnapshot.isConstructed) &&
        validatedPlacements.caravanseraiPos && (
        <ShahAbbasiCaravanserai3D
          worldX={validatedPlacements.caravanseraiPos.x}
          worldZ={validatedPlacements.caravanseraiPos.z}
          groundY={validatedPlacements.caravanseraiPos.y}
          getGroundY={getGroundY}
          snapshot={caravanseraiSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectCaravanserai={() => {
            if (onSelectCaravanserai) {
              onSelectCaravanserai();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* پل خواجو / سی‌وسه‌پل — پل صفوی دوطبقه با آب‌شکن‌های مثلثی، دریچه‌های تنظیم آب، شاه‌نشین فیروزه‌ای و بازتاب فانوس‌های شبانه */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, khajuBridgeSnapshot.isConstructed) &&
        validatedPlacements.khajuBridgePos && (
        <KhajuBridge3D
          worldX={validatedPlacements.khajuBridgePos.x}
          worldZ={validatedPlacements.khajuBridgePos.z}
          groundY={validatedPlacements.khajuBridgePos.y}
          getGroundY={getGroundY}
          snapshot={khajuBridgeSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectKhajuBridge={() => {
            if (onSelectKhajuBridge) {
              onSelectKhajuBridge();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* آتشکده آذرگشسب — چهارطاقی ساسانی در کنار دریاچه مقدس با آتشدان برنزی و شعله جاودان */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, adurGushnaspSnapshot.isConstructed) &&
        validatedPlacements.adurGushnaspPos && (
        <AdurGushnasp3D
          worldX={validatedPlacements.adurGushnaspPos.x}
          worldZ={validatedPlacements.adurGushnaspPos.z}
          groundY={validatedPlacements.adurGushnaspPos.y}
          getGroundY={getGroundY}
          snapshot={adurGushnaspSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectAdurGushnasp={() => {
            if (onSelectAdurGushnasp) {
              onSelectAdurGushnasp();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* طاق کسری (ایوان مدائن) — عظیم‌ترین طاق خشتی با زنجیر عدل طلایی و ایوان‌های تودرتو */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, ctesiphonSnapshot.isConstructed) &&
        validatedPlacements.ctesiphonPos && (
        <CtesiphonArch3D
          worldX={validatedPlacements.ctesiphonPos.x}
          worldZ={validatedPlacements.ctesiphonPos.z}
          groundY={validatedPlacements.ctesiphonPos.y}
          getGroundY={getGroundY}
          snapshot={ctesiphonSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectCtesiphon={() => {
            if (onSelectCtesiphon) {
              onSelectCtesiphon();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* کتیبه بیستون — سنگ‌نبشته سه‌زبانه بر صخره آهکی کوهستان با نقش‌برجسته هخامنشی */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, bistoonSnapshot.isConstructed) &&
        validatedPlacements.bistoonPos && (
        <BistoonInscription3D
          worldX={validatedPlacements.bistoonPos.x}
          worldZ={validatedPlacements.bistoonPos.z}
          groundY={validatedPlacements.bistoonPos.y}
          getGroundY={getGroundY}
          snapshot={bistoonSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onSelectBistoon={() => {
            if (onSelectBistoon) {
              onSelectBistoon();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* گنبد سلطانیه — گنبد عظیم فیروزه‌ای ایلخانی با هشت مناره پیرامونی و سرک طلایی */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, soltaniyehSnapshot.isConstructed) &&
        validatedPlacements.soltaniyehPos && (
        <SoltaniyehDome3D
          worldX={validatedPlacements.soltaniyehPos.x}
          worldZ={validatedPlacements.soltaniyehPos.z}
          groundY={validatedPlacements.soltaniyehPos.y}
          getGroundY={getGroundY}
          snapshot={soltaniyehSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          thermalPresetId={activeThermalPresetId}
          onSelectSoltaniyeh={() => {
            if (onSelectSoltaniyeh) {
              onSelectSoltaniyeh();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* برج‌های دیده‌بانی و مناره — چهار برج آجری مشعل‌دار و مناره مرکزی برای امنیت شهری */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, watchtowersSnapshot.isConstructed) &&
        validatedPlacements.watchtowersPos && (
        <HistoricWatchtowers3D
          worldX={validatedPlacements.watchtowersPos.x}
          worldZ={validatedPlacements.watchtowersPos.z}
          groundY={validatedPlacements.watchtowersPos.y}
          getGroundY={getGroundY}
          snapshot={watchtowersSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          thermalPresetId={activeThermalPresetId}
          onSelectWatchtowers={() => {
            if (onSelectWatchtowers) {
              onSelectWatchtowers();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-iranshahr-geography'));
            }
          }}
        />
      )}
      {/* باغ مزار و آرامگاه نیاکان — طاق‌نماهای آرام، سروهای کهنسال و فانوس‌های جوهر روح */}
      {shouldRenderIranShahrMonument3D(isIranShahrActive, mausoleumSnapshot.isConstructed) &&
        validatedPlacements.mausoleumPos && (
        <AncestralMausoleum3D
          worldX={validatedPlacements.mausoleumPos.x}
          worldZ={validatedPlacements.mausoleumPos.z}
          groundY={validatedPlacements.mausoleumPos.y}
          getGroundY={getGroundY}
          snapshot={mausoleumSnapshot}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          thermalPresetId={activeThermalPresetId}
          onSelectMausoleum={() => {
            if (onSelectMausoleum) {
              onSelectMausoleum();
            } else if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('takvin:open-city-cemetery'));
            }
          }}
        />
      )}
        </Suspense>
      </IranShahrMonumentErrorBoundary>

      {/* شگفتی عظیم آسمان سیاره بر اساس ماهیت بذر: شهرهای معلق و فرشتگان (اساطیری/فانتزی) یا سیاه‌چاله کیهانی (سایر بذرها) */}
      {!isHellModeActive && (
        <PlanetSkyWonder3D
          seedSkin={seedSkin}
          playerVillagePosition={playerVillagePosition}
          getGroundY={getGroundY}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          focusTargetRef={focusTargetRef}
          graphicsQuality={graphicsQuality}
          onOpenBlackHoleMission={onOpenBlackHoleMission}
          onSelectSkyCity={onSelectSkyCity}
        />
      )}

      {/* لایه لندمارک‌های زنده سه‌بعدی (نقشه‌راه ۶ — فازهای ۲۰۱ تا ۲۱۰): لنگرگاه اتر جزیره شناور + لشکرگاه محاصره ۵۰۰ یگانی */}
      <IranShahrMonumentErrorBoundary>
        <Suspense fallback={null}>
          <DiegeticWorldLandmarks3D
            villageOriginX={playerVillagePosition.x}
            villageOriginZ={playerVillagePosition.z}
            getGroundY={getGroundY}
            isSkyIslandConstructed={skyIslandSnapshot.isConstructed}
            isHellModeActive={isHellModeActive}
            isUnderwater={isUnderwater}
            graphicsQuality={graphicsQuality}
            thermalPresetId={activeThermalPresetId}
            prefersReducedMotion={prefersReducedMotion}
            nightIntensity={nightIntensity}
            saveId={saveId}
          />
          <VisualOnboardingBeacon3D
            villageOriginX={playerVillagePosition.x}
            villageOriginZ={playerVillagePosition.z}
            getGroundY={getGroundY}
            thermalPresetId={activeThermalPresetId}
            prefersReducedMotion={prefersReducedMotion}
          />
          <CinematicPlanetLightingRig3D
            villageOriginX={playerVillagePosition.x}
            villageOriginZ={playerVillagePosition.z}
            nightIntensity={nightIntensity}
            graphicsQuality={graphicsQuality}
            thermalPresetId={activeThermalPresetId}
          />
        </Suspense>
      </IranShahrMonumentErrorBoundary>

      {/* جزیره شناور (نقشه راه ۴ — فاز ۱۳۱/۲۰۰): فقط پس از احداث، خارج از Lv.1 و خارج از حالت جهنم/زیرآب */}
      {shouldRenderSkyIsland3D({
        isConstructed: skyIslandSnapshot.isConstructed,
        mainHouseLevel: playerLevel,
        isHellModeActive,
        isUnderwater,
      }) && (
        <IranShahrMonumentErrorBoundary>
          <Suspense fallback={null}>
            <SkyIslandCitadel3D
              worldX={playerVillagePosition.x + 110}
              worldZ={playerVillagePosition.z - 95}
              baseGroundY={getGroundY ? getGroundY(playerVillagePosition.x, playerVillagePosition.z) : 0}
              snapshot={skyIslandSnapshot}
              satelliteSnapshot={satelliteIsletsSnapshot}
              daylightSnapshot={cityDaylightSnapshot}
              cloudsSnapshot={stylizedSkyCloudsSnapshot}
              orbitalCameraSnapshot={orbitalCameraSnapshot}
              centralCanalSnapshot={centralCanalSnapshot}
              stylizedWaterSnapshot={stylizedWaterSnapshot}
              archedBridgesSnapshot={archedBridgesSnapshot}
              skyBridgesSnapshot={skyBridgesSnapshot}
              waterParticlesSnapshot={waterParticlesSnapshot}
              prefersReducedMotion={prefersReducedMotion}
              nightIntensity={nightIntensity}
              graphicsQuality={graphicsQuality}
              thermalPresetId={activeThermalPresetId}
              onSelectSkyIsland={() => {
                if (onSelectSkyIsland) {
                  onSelectSkyIsland();
                } else if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent(SKY_ISLAND_OPEN_EVENT));
                }
              }}
            />
          </Suspense>
        </IranShahrMonumentErrorBoundary>
      )}
    </group>
  );
};

// ============================================================================
// شگفتی‌های عظیم آسمان سیاره (Sky Wonders):
// ۱. بذرهای اساطیری، فانتزی یا فرشته -> جزایر و شهرهای معلق مرمرین با آبشار، کریستال و فرشتگان پرنده
// ۲. بذرهای غیر اساطیری (علمی-تخیلی، کیهانی و سایرین) -> سیاه‌چاله کیهانی با حلقه برافزایشی نارنجی-بنفش و ذرات نور
// ============================================================================

export interface FloatingSkyCitySpec {
  id: string;
  name: string;
  subtitle: string;
  position: [number, number, number];
  scale: number;
  waterfallCount: number;
  crystalCount: number;
  bobPhase: number;
}

export const FLOATING_SKY_CITIES: readonly FloatingSkyCitySpec[] = [
  {
    id: 'sky_citadel_alpha',
    name: 'ارگ سپید ابرها',
    subtitle: 'پایتخت معلق فرشتگان و بال‌داران آسمانی',
    position: [0, 304, 185],
    scale: 1.24,
    waterfallCount: 3,
    crystalCount: 10,
    bobPhase: 0.0,
  },
  {
    id: 'sky_citadel_west',
    name: 'معبد مرمرین غرب',
    subtitle: 'جزیره ستون‌های سپید و آبشارهای جاویدان',
    position: [-335, 326, 250],
    scale: 0.96,
    waterfallCount: 2,
    crystalCount: 8,
    bobPhase: 1.7,
  },
  {
    id: 'sky_citadel_east',
    name: 'دژ بلورین شرق',
    subtitle: 'تختگاه کریستال‌های معلق و نگهبانان بال‌نورانی',
    position: [345, 318, 215],
    scale: 1.0,
    waterfallCount: 2,
    crystalCount: 8,
    bobPhase: 3.1,
  },
  {
    id: 'sky_citadel_north',
    name: 'قله آسمانی شمال',
    subtitle: 'حرم بالای ابرها و سرچشمه نور ابدی',
    position: [20, 342, -250],
    scale: 1.08,
    waterfallCount: 3,
    crystalCount: 9,
    bobPhase: 4.6,
  },
] as const;

export const COSMIC_BLACK_HOLE_OFFSET: readonly [number, number, number] = [-640, 335, -760];

const MYTHIC_ANGELIC_KEYWORDS = [
  'اساطیر',
  'اسطوره',
  'فانتزی',
  'جادو',
  'فرشته',
  'فرشتگان',
  'بهشت',
  'آسمانی',
  'المپ',
  'آزگارد',
  'والهالا',
  'پریان',
  'اژدها',
  'مانا',
  'آرکین',
  'ارواح نور',
  'سراف',
  'اهورایی',
  'کوئتزال',
  'آتلانتیس',
  'angel',
  'mythic',
  'magic',
  'fantasy',
  'celestial',
  'norse',
  'valhalla',
  'olympus',
  'seraph',
  'heaven',
] as const;

/**
 * تشخیص ماهیت اساطیری، فانتزی یا فرشته‌ای بذر سیاره.
 * - true: شهرهای معلق مرمرین و فرشتگان بال‌نورانی در بالای ابرها ساخته می‌شوند.
 * - false: سیاه‌چاله کیهانی با حلقه برافزایشی نارنجی-بنفش در افق آسمان ظاهر می‌شود.
 */
export function isMythicOrAngelicSeed(seedSkin: SeedSkin): boolean {
  const category = (seedSkin.category || '').trim();
  if (category === 'اساطیری' || category === 'فانتزی') {
    return true;
  }

  const rawId = (seedSkin.id || '').toLowerCase().trim();
  if (
    rawId === 'seed_41' || // بهشت جاویدان (فرشتگان و پاکان)
    rawId === 'seed_42' || // شهر ابرهای خیال
    rawId === 'magic' ||
    rawId === 'mythic' ||
    rawId === 'norse' ||
    rawId === 'celestial' ||
    rawId === 'mystic'
  ) {
    return true;
  }

  const archetype = toArchetypeSeedId(seedSkin.id);
  if (archetype === 'magic' || archetype === 'mythic' || archetype === 'norse') {
    return true;
  }

  const combined = `${rawId} ${seedSkin.title || ''} ${seedSkin.subtitle || ''} ${category} ${
    seedSkin.description || ''
  } ${seedSkin.variables?.population?.name || ''}`.toLowerCase();

  return MYTHIC_ANGELIC_KEYWORDS.some((kw) => combined.includes(kw));
}

// متغیرهای کمکی پیش‌تخصیص‌یافته برای صفر کردن تخصیص حافظه (GC) درون useFrame
const _skyInstDummy = new THREE.Object3D();
const _skyInstColor = new THREE.Color();
const _angelPosNow = new THREE.Vector3();
const _angelPosNext = new THREE.Vector3();
const _angelVel = new THREE.Vector3();
const _bhParticleColorInner = new THREE.Color('#ffedd5');
const _bhParticleColorMid = new THREE.Color('#f97316');
const _bhParticleColorOuter = new THREE.Color('#a855f7');

// شیدر آبشار روان از لبه جزیره معلق به سمت ابرها
const SKY_WATERFALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 pos = position;
    // انحنای ملایم و موج‌دار جریان آب هنگام سقوط در هوا
    float drop = 1.0 - uv.y;
    pos.z += sin(drop * 9.0) * 0.45 * drop;
    pos.x += cos(drop * 6.0) * 0.25 * drop;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SKY_WATERFALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uWaterColor;
  uniform vec3 uFoamColor;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float flowHeight(vec2 uv) {
    vec2 uv1 = vec2(uv.x * 7.5, uv.y * 13.0 + uTime * 2.4);
    vec2 uv2 = vec2(uv.x * 13.5 + 2.3, uv.y * 23.0 + uTime * 3.85);
    vec2 uv3 = vec2(uv.x * 22.0 - 4.1, uv.y * 34.0 + uTime * 5.2);
    return vnoise(uv1) * 0.52 + vnoise(uv2) * 0.34 + vnoise(uv3) * 0.14;
  }

  void main() {
    float hC = flowHeight(vUv);
    // تقریب نرمال متحرک با تفاضل متناهی (بدون dFdx برای سازگاری کامل WebGL1/2 موبایل)
    float epsX = 0.022;
    float epsY = 0.016;
    float hX = flowHeight(vUv + vec2(epsX, 0.0));
    float hY = flowHeight(vUv + vec2(0.0, epsY));
    vec3 flowNormal = normalize(vec3((hC - hX) * 5.5, (hC - hY) * 4.2, 1.0));
    vec3 sunDir = normalize(vec3(0.45, 0.55, 0.70));
    float spec = pow(max(dot(flowNormal, sunDir), 0.0), 10.0) * (1.0 - uNight * 0.55);

    float streakFine = vnoise(vec2(vUv.x * 16.0 + 1.1, vUv.y * 26.0 + uTime * 4.2));
    float foam = smoothstep(0.44, 0.84, hC * 0.85 + streakFine * 0.32);

    // کف سفید غلیظ در لبه ریزش بالایی و پاشش پای آبشار
    float lipFoam = smoothstep(0.76, 0.94, vUv.y) * smoothstep(1.0, 0.91, vUv.y) * 0.92;
    float baseSplashFoam = smoothstep(0.02, 0.14, vUv.y) * smoothstep(0.34, 0.12, vUv.y) * (0.58 + streakFine * 0.36);

    float edgeFade = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
    float bottomFade = smoothstep(0.0, 0.30, vUv.y);
    float topFade = smoothstep(1.0, 0.89, vUv.y);

    float foamMix = clamp(foam * 0.72 + lipFoam + baseSplashFoam, 0.0, 1.0);
    // رنگ فیروزه‌ای گرم و هایلایت خورشیدی هماهنگ با AgX/ACES بدون کلیپ نئونی
    vec3 turquoiseBase = mix(uWaterColor * vec3(0.84, 1.02, 0.98), vec3(0.32, 0.82, 0.88), 0.35);
    vec3 warmSunHighlight = vec3(1.0, 0.95, 0.84) * spec * 0.42;
    vec3 col = mix(turquoiseBase, uFoamColor, foamMix) + warmSunHighlight;
    col *= mix(1.0, 0.82, uNight * 0.65) + uNight * 0.22;
    col = clamp(col, vec3(0.0), vec3(1.25));

    float alpha = edgeFade * bottomFade * topFade * (0.44 + foamMix * 0.44 + spec * 0.14);
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
  }
`;

// شیدر حلقه برافزایشی (Accretion Disk) نارنجی-بنفش چرخان سیاه‌چاله کیهانی
const BLACK_HOLE_DISK_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BLACK_HOLE_DISK_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  varying vec2 vUv;
  varying vec3 vLocalPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.08 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float r = length(vLocalPos.xy);
    // نرمال‌سازی شعاع بین لبه داخلی (46) و بیرونی (178)
    float nr = clamp((r - 45.0) / 133.0, 0.0, 1.0);
    if (nr <= 0.001 || nr >= 0.995) discard;

    float angle = atan(vLocalPos.y, vLocalPos.x);
    // چرخش کپلری: لایه‌های نزدیک به افق رویداد سریع‌تر می‌چرخند
    float angularVel = mix(2.35, 0.58, pow(nr, 0.65));
    float swirlAngle = angle + uTime * angularVel + 5.8 * log(nr + 0.16);

    vec2 spiralCoord = vec2(
      cos(swirlAngle) * (2.6 + nr * 4.5),
      sin(swirlAngle) * (2.6 + nr * 4.5)
    );
    float plasma1 = fbm(spiralCoord + vec2(uTime * 0.22, -uTime * 0.18));
    float plasma2 = fbm(vec2(nr * 14.0 - uTime * 0.55, sin(swirlAngle * 3.0) * 1.4));
    float rings = 0.5 + 0.5 * sin(nr * 38.0 - uTime * 2.2 + plasma1 * 5.0);
    float filament = clamp(plasma1 * 0.62 + plasma2 * 0.45 + rings * 0.22, 0.0, 1.35);

    // اثر دوپلر نسبیتی: سمت چپ-جلو داغ‌تر و پرنورتر
    float doppler = 0.78 + 0.38 * cos(angle - 0.55);

    // طیف رنگی داغ سفید-طلایی -> نارنجی آتشین -> ارغوانی/بنفش کیهانی
    vec3 hotCore = vec3(1.0, 0.96, 0.84);
    vec3 fieryOrange = vec3(1.0, 0.46, 0.08);
    vec3 crimsonPlasma = vec3(0.88, 0.18, 0.42);
    vec3 cosmicPurple = vec3(0.56, 0.18, 0.96);
    vec3 deepViolet = vec3(0.24, 0.06, 0.54);

    vec3 col = mix(hotCore, fieryOrange, smoothstep(0.0, 0.24, nr));
    col = mix(col, crimsonPlasma, smoothstep(0.24, 0.54, nr));
    col = mix(col, cosmicPurple, smoothstep(0.46, 0.78, nr));
    col = mix(col, deepViolet, smoothstep(0.75, 1.0, nr));

    // خط فوتونی داغ در نزدیک‌ترین مدار
    float innerPhotonBand = exp(-nr * 15.0) * 1.65;
    col = mix(col, hotCore, clamp(innerPhotonBand * 0.7, 0.0, 0.92));

    float innerFade = smoothstep(0.0, 0.045, nr);
    float outerFade = pow(1.0 - nr, 1.55);
    float intensity = (0.48 + filament * 1.05 + innerPhotonBand) * doppler * (1.0 + uHover * 0.32);

    float alpha = clamp(innerFade * outerFade * (0.42 + filament * 0.75 + innerPhotonBand * 0.45), 0.0, 1.0);
    if (alpha < 0.015) discard;

    gl_FragColor = vec4(col * intensity, alpha);
  }
`;

// شیدر هاله عدسی گرانشی (Gravitational Lensing Photon Ring) پیرامون هسته کاملاً سیاه
const BLACK_HOLE_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BLACK_HOLE_HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.2);
    float razorRing = pow(1.0 - ndv, 7.5);
    float pulse = 0.92 + 0.08 * sin(uTime * 2.6 + vNormal.x * 4.0 + vNormal.y * 4.0);

    vec3 orangeRim = vec3(1.0, 0.58, 0.18);
    vec3 purpleHalo = vec3(0.66, 0.28, 0.98);
    vec3 whitePhoton = vec3(1.0, 0.97, 0.88);

    float mixBand = 0.5 + 0.5 * sin(vNormal.y * 3.14159 + uTime * 0.7);
    vec3 col = mix(purpleHalo, orangeRim, mixBand);
    col = mix(col, whitePhoton, clamp(razorRing * 1.1, 0.0, 0.95));

    float alpha = clamp((fresnel * 0.85 + razorRing * 1.15) * pulse * (1.0 + uHover * 0.35), 0.0, 1.0);
    gl_FragColor = vec4(col * (1.25 + razorRing * 1.4), alpha);
  }
`;

interface SingleFloatingIslandProps {
  spec: FloatingSkyCitySpec;
  accentColor: string;
  waterfallMaterial: THREE.ShaderMaterial;
  softMistTexture: THREE.DataTexture;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  isHighQuality: boolean;
  onSelectSkyCity?: (cityName: string) => void;
}

const ProceduralSkyIslandFallback: React.FC<{
  columnCount: number;
  isHighQuality: boolean;
  nightIntensity: number;
}> = ({ columnCount, isHighQuality, nightIntensity }) => {
  const columnsInstRef = useRef<THREE.InstancedMesh>(null);
  const flutedPillarGeo = useMemo(() => getFlutedPillarGeometry(), []);
  const grandDomeGeo = useMemo(() => getGrandDomeGeometry(), []);

  const hangingSpurs = useMemo(
    () => [
      { pos: [-11.5, -18, 8.5] as [number, number, number], r: 6.5, h: 24, rot: [0.1, 0.4, 0.14] as [number, number, number] },
      { pos: [12.8, -16, 6.2] as [number, number, number], r: 5.8, h: 21, rot: [-0.08, 1.2, -0.12] as [number, number, number] },
      { pos: [2.4, -22, -13.2] as [number, number, number], r: 7.2, h: 27, rot: [0.12, 2.3, 0.05] as [number, number, number] },
      { pos: [-9.2, -15, -10.4] as [number, number, number], r: 5.4, h: 19, rot: [-0.1, 3.1, 0.1] as [number, number, number] },
    ],
    [],
  );

  useEffect(() => {
    const mesh = columnsInstRef.current;
    if (!mesh) return;
    const ringRadius = 15.8;
    for (let i = 0; i < columnCount; i += 1) {
      const ang = (i / columnCount) * Math.PI * 2;
      _skyInstDummy.position.set(Math.cos(ang) * ringRadius, 6.2, Math.sin(ang) * ringRadius);
      _skyInstDummy.rotation.set(0, -ang, 0);
      _skyInstDummy.scale.set(1.25, 11.4, 1.25);
      _skyInstDummy.updateMatrix();
      mesh.setMatrixAt(i, _skyInstDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [columnCount]);

  const marbleEmissiveIntensity = 0.12 + nightIntensity * 0.34;
  const goldEmissiveIntensity = 0.28 + nightIntensity * 0.55;

  return (
    <group>
      {/* توده سنگی مخروطی و صخره‌های معلق زیر جزیره */}
      <mesh position={[0, -21, 0]} rotation={[Math.PI, 0, 0]} castShadow={isHighQuality}>
        <coneGeometry args={[26.5, 42, 9]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.86} metalness={0.08} flatShading />
      </mesh>
      <mesh position={[0, -5.2, 0]} rotation={[Math.PI, 0.35, 0]}>
        <coneGeometry args={[28.4, 12, 11]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.78} metalness={0.06} flatShading />
      </mesh>
      {hangingSpurs.map((spur, idx) => (
        <mesh
          key={`spur_${idx}`}
          position={spur.pos}
          rotation={[Math.PI + spur.rot[0], spur.rot[1], spur.rot[2]]}
        >
          <coneGeometry args={[spur.r, spur.h, 7]} />
          <meshStandardMaterial color="#78869a" roughness={0.88} metalness={0.08} flatShading />
        </mesh>
      ))}

      {/* سنگ‌های معلق کوچک‌تر پیرامون زیر جزیره */}
      <mesh position={[-22, -19, 14]} rotation={[0.3, 0.8, 0.2]}>
        <dodecahedronGeometry args={[3.4, 0]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} flatShading />
      </mesh>
      <mesh position={[23, -15, -13]} rotation={[0.5, 1.4, -0.2]}>
        <dodecahedronGeometry args={[2.9, 0]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.85} flatShading />
      </mesh>

      {/* فلات سرسبز و سکوهای پلکانی مرمر سپید */}
      <mesh position={[0, 0.8, 0]} receiveShadow={isHighQuality}>
        <cylinderGeometry args={[26.5, 27.6, 2.4, 14]} />
        <meshStandardMaterial color="#4ade80" roughness={0.82} metalness={0.04} />
      </mesh>
      <mesh position={[0, 2.35, 0]}>
        <cylinderGeometry args={[21.5, 23.0, 1.35, 24]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#e0f2fe"
          emissiveIntensity={marbleEmissiveIntensity}
          roughness={0.28}
          metalness={0.1}
        />
      </mesh>
      <mesh position={[0, 3.3, 0]}>
        <cylinderGeometry args={[18.2, 19.6, 1.1, 24]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#f0f9ff"
          emissiveIntensity={marbleEmissiveIntensity}
          roughness={0.24}
          metalness={0.12}
        />
      </mesh>

      {/* ردیف ستون‌های مرمرین سفید (InstancedMesh) */}
      <instancedMesh
        key={columnCount}
        ref={columnsInstRef}
        args={[flutedPillarGeo, undefined, columnCount]}
        castShadow={isHighQuality}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e0f2fe"
          emissiveIntensity={marbleEmissiveIntensity}
          roughness={0.24}
          metalness={0.12}
        />
      </instancedMesh>

      {/* سرستون حلقوی مرمرین و کمربند طلایی */}
      <mesh position={[0, 12.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[15.8, 1.15, 10, 32]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#e0f2fe"
          emissiveIntensity={marbleEmissiveIntensity}
          roughness={0.26}
          metalness={0.15}
        />
      </mesh>
      <mesh position={[0, 13.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[15.8, 0.42, 8, 32]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={goldEmissiveIntensity}
          roughness={0.22}
          metalness={0.85}
        />
      </mesh>

      {/* معبد مرکزی مرمرین و گنبد باشکوه نورانی */}
      <mesh position={[0, 8.2, 0]}>
        <cylinderGeometry args={[9.4, 10.6, 9.2, 18]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#e0f2fe"
          emissiveIntensity={marbleEmissiveIntensity}
          roughness={0.26}
          metalness={0.1}
        />
      </mesh>
      <mesh position={[0, 12.8, 0]} geometry={grandDomeGeo} scale={[9.6, 8.5, 9.6]}>
        <meshStandardMaterial
          color="#fef9c3"
          emissive="#fbbf24"
          emissiveIntensity={0.24 + nightIntensity * 0.55}
          roughness={0.2}
          metalness={0.72}
        />
      </mesh>
      {/* مناره طلایی و گوی نورانی بر فراز گنبد */}
      <mesh position={[0, 23.5, 0]}>
        <coneGeometry args={[0.9, 6.2, 8]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.6 + nightIntensity * 0.7}
          roughness={0.18}
          metalness={0.88}
        />
      </mesh>
      <mesh position={[0, 27.6, 0]}>
        <octahedronGeometry args={[1.9, 0]} />
        <meshStandardMaterial
          color="#e0f2fe"
          emissive="#7dd3fc"
          emissiveIntensity={1.6 + nightIntensity * 0.9}
          roughness={0.1}
          metalness={0.2}
        />
      </mesh>

      {/* برج‌های جانبی کوچک مرمرین برای سیلوئت شهر معلق */}
      {[0, 2.094, 4.188].map((ang, idx) => (
        <group
          key={`pavilion_${idx}`}
          position={[Math.cos(ang) * 19.6, 2.8, Math.sin(ang) * 19.6]}
        >
          <mesh position={[0, 3.6, 0]}>
            <cylinderGeometry args={[2.3, 2.6, 7.2, 10]} />
            <meshStandardMaterial
              color="#f8fafc"
              emissive="#e0f2fe"
              emissiveIntensity={marbleEmissiveIntensity}
              roughness={0.28}
            />
          </mesh>
          <mesh position={[0, 8.4, 0]}>
            <coneGeometry args={[2.9, 4.6, 10]} />
            <meshStandardMaterial
              color="#fcd34d"
              emissive="#f59e0b"
              emissiveIntensity={goldEmissiveIntensity}
              roughness={0.22}
              metalness={0.78}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const SingleFloatingSkyIsland: React.FC<SingleFloatingIslandProps> = ({
  spec,
  accentColor,
  waterfallMaterial,
  softMistTexture,
  prefersReducedMotion,
  nightIntensity,
  isHighQuality,
  onSelectSkyCity,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const crystalsInstRef = useRef<THREE.InstancedMesh>(null);
  const mistRingRef = useRef<THREE.Group>(null);

  const columnCount = isHighQuality ? 12 : 8;
  const crystalCount = isHighQuality ? spec.crystalCount : Math.max(5, Math.floor(spec.crystalCount * 0.6));

  // داده‌های مداری کریستال‌های معلق اطراف جزیره
  const crystalOrbits = useMemo(
    () =>
      Array.from({ length: crystalCount }, (_, i) => {
        const ang = (i / crystalCount) * Math.PI * 2 + spec.bobPhase * 0.4;
        return {
          baseAngle: ang,
          radius: 26 + (i % 3) * 6.5,
          yOffset: 4 + (i % 4) * 5.2,
          speed: (0.18 + (i % 3) * 0.07) * (i % 2 === 0 ? 1 : -1),
          bobFreq: 1.1 + (i % 5) * 0.24,
          scaleY: 3.4 + (i % 3) * 1.45,
          scaleXZ: 1.45 + (i % 2) * 0.55,
          phase: i * 1.37 + spec.bobPhase,
        };
      }),
    [crystalCount, spec.bobPhase],
  );

  // رنگ کریستال‌های معلق
  useEffect(() => {
    const mesh = crystalsInstRef.current;
    if (!mesh) return;
    const palette = ['#7dd3fc', '#fde68a', '#e9d5ff', accentColor];
    for (let i = 0; i < crystalCount; i += 1) {
      _skyInstColor.set(palette[i % palette.length]);
      mesh.setColorAt(i, _skyInstColor);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, [crystalCount, accentColor]);

  // زاویه آبشارهایی که از لبه جزیره به پایین می‌ریزند
  const waterfallSpecs = useMemo(
    () =>
      Array.from({ length: spec.waterfallCount }, (_, i) => {
        const angle = (i / spec.waterfallCount) * Math.PI * 2 + 0.65 + spec.bobPhase * 0.3;
        return {
          angle,
          x: Math.cos(angle) * 23.8,
          z: Math.sin(angle) * 23.8,
          width: 4.8 + (i % 2) * 1.8,
          dropHeight: 168 + (i % 2) * 32,
        };
      }),
    [spec.waterfallCount, spec.bobPhase],
  );

  useFrame((state) => {
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    if (rootRef.current) {
      rootRef.current.position.y = spec.position[1] + Math.sin(t * 0.48 + spec.bobPhase) * 3.8;
    }
    if (crystalsInstRef.current) {
      for (let i = 0; i < crystalOrbits.length; i += 1) {
        const c = crystalOrbits[i];
        const ang = c.baseAngle + t * c.speed;
        const bob = Math.sin(t * c.bobFreq + c.phase) * 2.2;
        _skyInstDummy.position.set(
          Math.cos(ang) * c.radius,
          c.yOffset + bob,
          Math.sin(ang) * c.radius,
        );
        _skyInstDummy.rotation.set(
          Math.sin(t * 0.6 + c.phase) * 0.18,
          t * 0.9 + c.phase,
          Math.cos(t * 0.5 + c.phase) * 0.14,
        );
        _skyInstDummy.scale.set(c.scaleXZ, c.scaleY, c.scaleXZ);
        _skyInstDummy.updateMatrix();
        crystalsInstRef.current.setMatrixAt(i, _skyInstDummy.matrix);
      }
      crystalsInstRef.current.instanceMatrix.needsUpdate = true;
    }
    if (mistRingRef.current && !prefersReducedMotion) {
      mistRingRef.current.rotation.y = t * 0.18;
    }
  });

  return (
    <group
      ref={rootRef}
      position={[spec.position[0], spec.position[1], spec.position[2]]}
      scale={spec.scale}
      onClick={(e) => {
        e.stopPropagation();
        onSelectSkyCity?.(spec.name);
      }}
    >
      {/* مدل سه‌بعدی جزیره معلق آسمان با پشتیبان شکل قبلی در صورت نبود فایل */}
      <SafeGLTFModel
        url={SKY_ISLAND_MODEL_URL}
        centerXZ
        targetHorizontalSpan={54}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        fallback={
          <ProceduralSkyIslandFallback
            columnCount={columnCount}
            isHighQuality={isHighQuality}
            nightIntensity={nightIntensity}
          />
        }
      />

      {/* آبشارهای روان از لبه جزیره به سمت ابرها و زمین */}
      {waterfallSpecs.map((wf, idx) => (
        <group key={`waterfall_${idx}`} position={[wf.x, 0.8, wf.z]} rotation={[0, -wf.angle + Math.PI / 2, 0]}>
          {/* حوضچه نرم لبه آبشار (بافت گرادیان شعاعی بدون لبه تیز دایره‌ای) */}
          <mesh position={[0, 0.6, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[wf.width * 2.1, wf.width * 2.1]} />
            <meshBasicMaterial
              map={softMistTexture}
              color="#7dd3fc"
              transparent
              opacity={0.72}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* پرده آبشار با شیدر GLSL روان */}
          <mesh position={[0, -wf.dropHeight * 0.5 + 0.5, 0.8]} material={waterfallMaterial}>
            <planeGeometry args={[wf.width, wf.dropHeight, 4, 20]} />
          </mesh>
          {/* لایه دوم متقاطع برای حجم سه‌بعدی از همه زوایا */}
          <mesh
            position={[0, -wf.dropHeight * 0.5 + 0.5, 0.8]}
            rotation={[0, Math.PI * 0.32, 0]}
            material={waterfallMaterial}
          >
            <planeGeometry args={[wf.width * 0.82, wf.dropHeight, 4, 16]} />
          </mesh>
          {/* ابرک بخار و پاشش آب نرم در پای آبشار (بدون لبه تیز دایره‌ای) */}
          <mesh position={[0, -wf.dropHeight * 0.72, 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[wf.width * 3.8, wf.width * 3.8]} />
            <meshBasicMaterial
              map={softMistTexture}
              color="#e0f2fe"
              transparent
              opacity={0.44}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* هاله مه نرم زیر جزیره معلق (بدون حلقه تیز) */}
      <group ref={mistRingRef} position={[0, -24, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[76, 76]} />
          <meshBasicMaterial
            map={softMistTexture}
            color="#e0f2fe"
            transparent
            opacity={0.22 + nightIntensity * 0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* کریستال‌های معلق نورانی در مدار پیرامون جزیره */}
      <instancedMesh
        key={crystalCount}
        ref={crystalsInstRef}
        args={[undefined, undefined, crystalCount]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#bae6fd"
          emissiveIntensity={1.15 + nightIntensity * 0.75}
          roughness={0.12}
          metalness={0.28}
        />
      </instancedMesh>

      {/* برچسب شناور شهر معلق */}
      <WorldHtml
        position={[0, 30, 0]}
        center
        distanceFactor={320}
        zIndexRange={[10, 1]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            onSelectSkyCity?.(spec.name);
          }}
          className="whitespace-nowrap px-2.5 py-1 rounded-xl bg-slate-950/85 hover:bg-sky-950/95 border border-sky-200/55 text-sky-100 text-[11px] font-extrabold shadow-[0_6px_20px_rgba(0,0,0,0.65)] transition-colors cursor-pointer"
        >
          🏛️ {spec.name}
        </button>
      </WorldHtml>
    </group>
  );
};

interface AngelFlightSeed {
  id: string;
  homeCity: FloatingSkyCitySpec;
  groundTargetX: number;
  groundTargetZ: number;
  orbitRadiusX: number;
  orbitRadiusZ: number;
  speed: number;
  phase: number;
  scale: number;
  wingTint: string;
  robeTint: string;
  flapSpeed: number;
}

const SingleFlyingAngelMesh: React.FC<{
  flight: AngelFlightSeed;
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
}> = ({ flight, getGroundY, prefersReducedMotion, nightIntensity }) => {
  const rootRef = useRef<THREE.Group>(null);
  const leftWingRef = useRef<THREE.Group>(null);
  const rightWingRef = useRef<THREE.Group>(null);

  const sampleAngelPoint = (u: number, out: THREE.Vector3) => {
    // مسیر پیوسته سه‌بعدی بین شهر معلق (ارتفاع ~305) و نزدیکی زمین/دهکده (ارتفاع ~45)
    const city = flight.homeCity.position;
    const cycle = 0.5 - 0.5 * Math.cos(u); // 0 روی شهر معلق، 1 نزدیک زمین
    const x =
      THREE.MathUtils.lerp(city[0], flight.groundTargetX, cycle) +
      Math.sin(u * 2.0 + flight.phase) * flight.orbitRadiusX;
    const z =
      THREE.MathUtils.lerp(city[2], flight.groundTargetZ, cycle) +
      Math.cos(u * 1.5 + flight.phase) * flight.orbitRadiusZ;
    const groundY = getGroundY ? Math.max(8, getGroundY(x, z)) : 12;
    const lowY = groundY + 34 + (flight.phase % 3) * 10;
    const highY = city[1] + 18 + Math.sin(u * 3.0) * 14;
    const y = THREE.MathUtils.lerp(highY, lowY, Math.pow(cycle, 1.15));
    out.set(x, y, z);
  };

  useFrame((state) => {
    const t = prefersReducedMotion ? flight.phase : state.clock.elapsedTime * flight.speed + flight.phase;
    sampleAngelPoint(t, _angelPosNow);
    sampleAngelPoint(t + 0.04, _angelPosNext);
    _angelVel.subVectors(_angelPosNext, _angelPosNow);

    if (rootRef.current) {
      rootRef.current.position.copy(_angelPosNow);
      if (_angelVel.lengthSq() > 0.0001) {
        const yaw = Math.atan2(_angelVel.x, _angelVel.z);
        const horiz = Math.hypot(_angelVel.x, _angelVel.z);
        const pitch = -Math.atan2(_angelVel.y, Math.max(0.001, horiz)) * 0.45;
        const bank = Math.sin(t * 2.0) * 0.24;
        rootRef.current.rotation.set(pitch, yaw, bank);
      }
    }

    // بال‌زدن قدرتمند و نورانی (هنگام صعود به سمت شهر معلق تندتر، هنگام فرود آرام‌تر)
    const climbingBoost = _angelVel.y > 0 ? 1.25 : 0.82;
    const flapAngle = prefersReducedMotion
      ? 0.22
      : Math.sin(state.clock.elapsedTime * flight.flapSpeed * climbingBoost + flight.phase * 3.0) *
          0.62 +
        0.16;

    if (leftWingRef.current) {
      leftWingRef.current.rotation.z = flapAngle;
      leftWingRef.current.rotation.y = -0.22 - flapAngle * 0.18;
    }
    if (rightWingRef.current) {
      rightWingRef.current.rotation.z = -flapAngle;
      rightWingRef.current.rotation.y = 0.22 + flapAngle * 0.18;
    }
  });

  const glowIntensity = 1.15 + nightIntensity * 0.85;

  return (
    <group ref={rootRef} scale={flight.scale}>
      {/* تنه و ردای نورانی فرشته / نژاد پرنده */}
      <mesh position={[0, -0.35, 0]} rotation={[0.28, 0, 0]}>
        <coneGeometry args={[0.72, 2.35, 8]} />
        <meshStandardMaterial
          color={flight.robeTint}
          emissive={flight.wingTint}
          emissiveIntensity={0.35 + nightIntensity * 0.45}
          roughness={0.3}
          metalness={0.18}
        />
      </mesh>
      {/* سر و هاله طلایی بالای سر */}
      <mesh position={[0, 1.05, 0.28]}>
        <sphereGeometry args={[0.42, 10, 10]} />
        <meshStandardMaterial
          color="#fffbeb"
          emissive="#fef3c7"
          emissiveIntensity={0.45 + nightIntensity * 0.4}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0, 1.62, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.56, 0.08, 8, 20]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#fbbf24"
          emissiveIntensity={1.6 + nightIntensity * 0.9}
          roughness={0.15}
          metalness={0.9}
        />
      </mesh>

      {/* بال بزرگ و نورانی چپ (چند پره لایه‌ای) */}
      <group ref={leftWingRef} position={[0.42, 0.42, -0.1]}>
        <mesh position={[1.55, 0.18, -0.22]} rotation={[0.12, -0.18, 0.14]}>
          <boxGeometry args={[3.1, 0.12, 1.25]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[2.65, 0.34, -0.58]} rotation={[0.15, -0.34, 0.24]}>
          <boxGeometry args={[2.35, 0.1, 0.85]} />
          <meshStandardMaterial
            color="#fefce8"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity * 1.15}
            roughness={0.15}
          />
        </mesh>
        <mesh position={[1.35, -0.02, -0.82]} rotation={[0.08, -0.42, 0.05]}>
          <boxGeometry args={[2.1, 0.09, 0.65]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity * 0.9}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* بال بزرگ و نورانی راست */}
      <group ref={rightWingRef} position={[-0.42, 0.42, -0.1]}>
        <mesh position={[-1.55, 0.18, -0.22]} rotation={[0.12, 0.18, -0.14]}>
          <boxGeometry args={[3.1, 0.12, 1.25]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity}
            roughness={0.18}
          />
        </mesh>
        <mesh position={[-2.65, 0.34, -0.58]} rotation={[0.15, 0.34, -0.24]}>
          <boxGeometry args={[2.35, 0.1, 0.85]} />
          <meshStandardMaterial
            color="#fefce8"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity * 1.15}
            roughness={0.15}
          />
        </mesh>
        <mesh position={[-1.35, -0.02, -0.82]} rotation={[0.08, 0.42, -0.05]}>
          <boxGeometry args={[2.1, 0.09, 0.65]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive={flight.wingTint}
            emissiveIntensity={glowIntensity * 0.9}
            roughness={0.2}
          />
        </mesh>
      </group>

      {/* هاله نوری ظریف هنگام پرواز */}
      <mesh position={[0, 0.25, -0.45]}>
        <sphereGeometry args={[0.95, 8, 8]} />
        <meshBasicMaterial
          color={flight.wingTint}
          transparent
          opacity={0.22 + nightIntensity * 0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
};

interface FloatingSkyCities3DProps {
  seedSkin: SeedSkin;
  playerVillagePosition: { x: number; z: number };
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  graphicsQuality: GraphicsQualityMode;
  onSelectSkyCity?: (cityName: string) => void;
}

export const FloatingSkyCities3D: React.FC<FloatingSkyCities3DProps> = ({
  seedSkin,
  playerVillagePosition,
  getGroundY,
  prefersReducedMotion,
  nightIntensity,
  graphicsQuality,
  onSelectSkyCity,
}) => {
  const isHighQuality = graphicsQuality === 'high';

  const waterfallMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uWaterColor: { value: new THREE.Color('#38bdf8') },
          uFoamColor: { value: new THREE.Color('#f0f9ff') },
        },
        vertexShader: SKY_WATERFALL_VERTEX_SHADER,
        fragmentShader: SKY_WATERFALL_FRAGMENT_SHADER,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );

  const softMistTexture = useMemo(() => {
    const size = 64;
    const data = generateSoftRadialMistTextureData(size);
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      waterfallMaterial.dispose();
      softMistTexture.dispose();
    };
  }, [waterfallMaterial, softMistTexture]);

  useFrame((state) => {
    waterfallMaterial.uniforms.uTime.value = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    waterfallMaterial.uniforms.uNight.value = nightIntensity;
  });

  const visibleCities = useMemo(
    () => (isHighQuality ? FLOATING_SKY_CITIES : FLOATING_SKY_CITIES.slice(0, 3)),
    [isHighQuality],
  );

  const angelFlights = useMemo<AngelFlightSeed[]>(() => {
    const count = isHighQuality ? 14 : 7;
    const wingTints = ['#fef08a', '#bae6fd', '#fde68a', '#e9d5ff', '#a5f3fc'];
    const robeTints = ['#ffffff', '#f8fafc', '#fef9c3', '#f0f9ff'];
    return Array.from({ length: count }, (_, idx) => {
      const homeCity = visibleCities[idx % visibleCities.length];
      const towardVillage = idx % 2 === 0;
      const spreadAng = (idx / count) * Math.PI * 2;
      const groundTargetX = towardVillage
        ? playerVillagePosition.x + Math.cos(spreadAng) * (95 + (idx % 3) * 45)
        : homeCity.position[0] + Math.cos(spreadAng) * 145;
      const groundTargetZ = towardVillage
        ? playerVillagePosition.z + Math.sin(spreadAng) * (95 + (idx % 3) * 45)
        : homeCity.position[2] + Math.sin(spreadAng) * 145;
      return {
        id: `sky_angel_${idx}`,
        homeCity,
        groundTargetX,
        groundTargetZ,
        orbitRadiusX: 48 + (idx % 4) * 22,
        orbitRadiusZ: 44 + (idx % 3) * 26,
        speed: 0.14 + (idx % 5) * 0.032,
        phase: idx * 0.85,
        scale: 3.1 + (idx % 3) * 0.52,
        wingTint: wingTints[idx % wingTints.length],
        robeTint: robeTints[idx % robeTints.length],
        flapSpeed: 4.8 + (idx % 4) * 0.65,
      };
    });
  }, [isHighQuality, visibleCities, playerVillagePosition.x, playerVillagePosition.z]);

  return (
    <group name="floating_sky_cities_wonder">
      {visibleCities.map((spec) => (
        <SingleFloatingSkyIsland
          key={spec.id}
          spec={spec}
          accentColor={seedSkin.accentColor}
          waterfallMaterial={waterfallMaterial}
          softMistTexture={softMistTexture}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          isHighQuality={isHighQuality}
          onSelectSkyCity={onSelectSkyCity}
        />
      ))}

      {/* ساکنان پرنده و فرشتگان با بال‌های بزرگ نورانی در حال پرواز بین شهرهای معلق و زمین */}
      {angelFlights.map((flight) => (
        <SingleFlyingAngelMesh
          key={flight.id}
          flight={flight}
          getGroundY={getGroundY}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
        />
      ))}
    </group>
  );
};

interface CosmicBlackHole3DProps {
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  onOpenBlackHoleMission?: () => void;
}

interface InfallParticleSeed {
  angle: number;
  radius: number;
  ySpread: number;
  speed: number;
  radialSpeed: number;
  size: number;
}

export const CosmicBlackHole3D: React.FC<CosmicBlackHole3DProps> = ({
  prefersReducedMotion,
  focusTargetRef,
  graphicsQuality,
  onOpenBlackHoleMission,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.InstancedMesh>(null);
  const verticalArchRef = useRef<THREE.Mesh>(null);
  const bhAiSnapRef = useRef(createBlackHoleAiSnapshot());
  const [hovered, setHovered] = useState(false);

  const isHighQuality = graphicsQuality === 'high';
  const particleCount = isHighQuality ? 210 : 110;

  // شیدر دیسک برافزایشی نارنجی-بنفش چرخان
  const accretionDiskMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uHover: { value: 0 },
        },
        vertexShader: BLACK_HOLE_DISK_VERTEX_SHADER,
        fragmentShader: BLACK_HOLE_DISK_FRAGMENT_SHADER,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  // شیدر حلقه فوتونی و عدسی گرانشی پیرامون افق رویداد
  const lensingHaloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uHover: { value: 0 },
        },
        vertexShader: BLACK_HOLE_HALO_VERTEX_SHADER,
        fragmentShader: BLACK_HOLE_HALO_FRAGMENT_SHADER,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      accretionDiskMaterial.dispose();
      lensingHaloMaterial.dispose();
    };
  }, [accretionDiskMaterial, lensingHaloMaterial]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (hovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      document.body.style.cursor = '';
    };
  }, [hovered]);

  // ذرات نور در حال کشیده شدن به درون سیاه‌چاله
  const particleSeeds = useMemo<InfallParticleSeed[]>(() => {
    const seeds: InfallParticleSeed[] = [];
    for (let i = 0; i < particleCount; i += 1) {
      const f1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const r1 = f1 - Math.floor(f1);
      const f2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
      const r2 = f2 - Math.floor(f2);
      const f3 = Math.sin(i * 39.346 + 7.89) * 43758.5453;
      const r3 = f3 - Math.floor(f3);
      seeds.push({
        angle: r1 * Math.PI * 2,
        radius: 56 + r2 * 205,
        ySpread: (r3 - 0.5) * 44,
        speed: 0.42 + r1 * 0.72,
        radialSpeed: 18 + r2 * 26,
        size: 1.15 + r3 * 1.9,
      });
    }
    return seeds;
  }, [particleCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;

    // همراهی افقی سیاه‌چاله با افق آسمان بازیکن تا از تمام نقاط سیاره با شکوه دیده شود
    if (rootRef.current) {
      const fx = focusTargetRef?.current.x ?? 0;
      const fz = focusTargetRef?.current.z ?? 600;
      rootRef.current.position.set(
        fx + COSMIC_BLACK_HOLE_OFFSET[0],
        COSMIC_BLACK_HOLE_OFFSET[1],
        fz + COSMIC_BLACK_HOLE_OFFSET[2],
      );
    }

    const bhSnap = evaluateBlackHoleAiSnapshotInPlace(
      { planetSeedId: 'cosmic_wonder', gameYear: 12, playerLevel: 5, timeSec: t },
      bhAiSnapRef.current,
    );
    if (verticalArchRef.current && rootRef.current) {
      const dx = state.camera.position.x - rootRef.current.position.x;
      const dz = state.camera.position.z - rootRef.current.position.z;
      verticalArchRef.current.rotation.y = Math.atan2(dx, dz);
    }
    const hoverTarget = hovered ? 1 : 0;
    accretionDiskMaterial.uniforms.uTime.value = t * bhSnap.diskSpeedMul;
    accretionDiskMaterial.uniforms.uHover.value = THREE.MathUtils.lerp(
      accretionDiskMaterial.uniforms.uHover.value,
      hoverTarget,
      dt * 6,
    );
    lensingHaloMaterial.uniforms.uTime.value = t;
    lensingHaloMaterial.uniforms.uHover.value = accretionDiskMaterial.uniforms.uHover.value;

    // به‌روزرسانی ذرات نوری که با شتاب گرانشی به سمت تکینگی کشیده می‌شوند
    const mesh = particlesRef.current;
    const seeds = particleSeeds;
    if (mesh && seeds.length > 0) {
      for (let i = 0; i < seeds.length; i += 1) {
        const p = seeds[i];
        if (!prefersReducedMotion) {
          const proximity = 1 - Math.min(1, (p.radius - 46) / 215);
          const pullBoost = 1 + proximity * proximity * 3.8;
          p.radius -= p.radialSpeed * pullBoost * dt;
          p.angle += p.speed * (1 + proximity * 3.1) * dt;
          if (p.radius < 47) {
            p.radius = 235 + (i % 7) * 9;
            p.angle = (p.angle + 2.1) % (Math.PI * 2);
          }
        }

        const nr = Math.max(0, Math.min(1, (p.radius - 46) / 215));
        const px = Math.cos(p.angle) * p.radius;
        const pz = Math.sin(p.angle) * p.radius;
        const py = p.ySpread * Math.pow(nr, 1.35);

        // کشیدگی ذرات نور در جهت مکش گرانشی (Spaghettification)
        const stretch = 1.6 + (1 - nr) * 6.2;
        _skyInstDummy.position.set(px, py, pz);
        _skyInstDummy.rotation.set(0, -p.angle + Math.PI * 0.18, 0);
        _skyInstDummy.scale.set(p.size * 0.55, p.size * 0.55, p.size * stretch);
        _skyInstDummy.updateMatrix();
        mesh.setMatrixAt(i, _skyInstDummy.matrix);

        if (nr < 0.35) {
          _skyInstColor.copy(_bhParticleColorInner).lerp(_bhParticleColorMid, nr / 0.35);
        } else {
          _skyInstColor
            .copy(_bhParticleColorMid)
            .lerp(_bhParticleColorOuter, (nr - 0.35) / 0.65);
        }
        mesh.setColorAt(i, _skyInstColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }
  });

  return (
    <group
      ref={rootRef}
      name="cosmic_black_hole_wonder"
      position={[
        COSMIC_BLACK_HOLE_OFFSET[0],
        COSMIC_BLACK_HOLE_OFFSET[1] + 0,
        COSMIC_BLACK_HOLE_OFFSET[2] + 600,
      ]}
    >
      {/* گروه کج‌شده برای نمایش باشکوه دیسک برافزایشی به سمت دوربین بازیکن */}
      <group rotation={[0.42, 0.44, -0.24]}>
        {/* هسته کاملاً سیاه افق رویداد (Event Horizon) با کلیک مستقیم */}
        <mesh
          renderOrder={4}
          onClick={(e) => {
            e.stopPropagation();
            onOpenBlackHoleMission?.();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <sphereGeometry args={[44, 36, 36]} />
          <meshBasicMaterial color="#000000" fog={false} toneMapped={false} />
        </mesh>

        {/* هاله عدسی گرانشی و حلقه فوتونی پیرامون هسته */}
        <mesh material={lensingHaloMaterial} renderOrder={5}>
          <sphereGeometry args={[50.5, 36, 36]} />
        </mesh>

        {/* حلقه برافزایشی اصلی (نارنجی-بنفش چرخان با شیدر GLSL و کلیک مستقیم) */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          material={accretionDiskMaterial}
          renderOrder={6}
          onClick={(e) => {
            e.stopPropagation();
            onOpenBlackHoleMission?.();
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <ringGeometry args={[45, 178, 96, 6]} />
        </mesh>

        {/* قوس عدسی گرانشی عمودی هم‌جهت با دوربین (نمای Gargantua بدون برش زاویه‌ای) */}
        <mesh
          ref={verticalArchRef}
          rotation={[0.08, 0.0, 0.0]}
          scale={[0.82, 0.72, 0.82]}
          material={accretionDiskMaterial}
          renderOrder={5}
        >
          <ringGeometry args={[46, 152, 72, 4]} />
        </mesh>

        {/* هاله نرم بیرونی بنفش-نارنجی در فضای اطراف */}
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[125, 225, 48]} />
          <meshBasicMaterial
            color="#7c3aed"
            transparent
            opacity={hovered ? 0.24 : 0.14}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>

        {/* ذرات نور در حال کشیده شدن به سمت سیاه‌چاله (InstancedMesh) */}
        <instancedMesh
          key={particleCount}
          ref={particlesRef}
          args={[undefined, undefined, particleCount]}
          frustumCulled={false}
          renderOrder={7}
        >
          <octahedronGeometry args={[1, 0]} />
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.92}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
            toneMapped={false}
          />
        </instancedMesh>

        {/* کلیک مستقیم روی هسته و دیسک فعال شد — حذف کره نامرئی اضافه برای کاهش Draw Call */}
      </group>

      {/* برچسب تعاملی سیاه‌چاله کیهانی برای آغاز مأموریت‌های اکتشاف کیهانی (با حاشیه امن زیر نوار HUD بالا) */}
      <WorldHtml
        position={[0, -148, 0]}
        center
        distanceFactor={600}
        zIndexRange={[10, 1]}
        minScreenY={68}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          dir="rtl"
          onClick={(e) => {
            e.stopPropagation();
            onOpenBlackHoleMission?.();
          }}
          className={`whitespace-nowrap px-2.5 py-1 rounded-xl border text-[11px] font-black shadow-[0_8px_26px_rgba(0,0,0,0.85)] transition-transform active:scale-95 cursor-pointer ${
            hovered
              ? 'bg-purple-950/95 border-orange-400 text-amber-100 scale-105'
              : 'bg-[#12071f]/90 hover:bg-purple-950/95 border-purple-400/65 text-orange-100'
          }`}
        >
          🕳️ سیاه‌چاله کیهانی · کلیک برای مأموریت اکتشاف
        </button>
      </WorldHtml>
    </group>
  );
};

interface PlanetSkyWonder3DProps {
  seedSkin: SeedSkin;
  playerVillagePosition: { x: number; z: number };
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQualityMode;
  onOpenBlackHoleMission?: () => void;
  onSelectSkyCity?: (cityName: string) => void;
}

export const PlanetSkyWonder3D: React.FC<PlanetSkyWonder3DProps> = ({
  seedSkin,
  playerVillagePosition,
  getGroundY,
  prefersReducedMotion,
  nightIntensity,
  focusTargetRef,
  graphicsQuality,
  onOpenBlackHoleMission,
  onSelectSkyCity,
}) => {
  const isMythic = useMemo(() => isMythicOrAngelicSeed(seedSkin), [seedSkin]);

  if (isMythic) {
    return (
      <FloatingSkyCities3D
        seedSkin={seedSkin}
        playerVillagePosition={playerVillagePosition}
        getGroundY={getGroundY}
        prefersReducedMotion={prefersReducedMotion}
        nightIntensity={nightIntensity}
        graphicsQuality={graphicsQuality}
        onSelectSkyCity={onSelectSkyCity}
      />
    );
  }

  return (
    <CosmicBlackHole3D
      prefersReducedMotion={prefersReducedMotion}
      focusTargetRef={focusTargetRef}
      graphicsQuality={graphicsQuality}
      onOpenBlackHoleMission={onOpenBlackHoleMission}
    />
  );
};

preloadSafeGLTF(SKY_ISLAND_MODEL_URL);
preloadSafeGLTF(DUNGEON_GATE_MODEL_URL);
preloadSafeGLTF(HELL_THRONE_MODEL_URL);



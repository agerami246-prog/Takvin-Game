/**
 * @file SkyIslandHubModal.tsx
 * @description Lazy-loaded RTL mobile-first management hub for
 * «جزیره شناور — لنگرگاه اتر و سیتادل معلق» (Roadmap 4, Phase 1/50 — Global Phase 131/200).
 *
 * Guarantees:
 * - Zero technical jargon in player-facing Persian text.
 * - Mobile ergonomics: 360px-430px safe, no overflow-x, >= 44px touch targets,
 *   stopPropagation isolation, and Android Back / Escape via ResponsiveModalShell.
 * - Atomic construction card before build; 4 live KPI cards, 3-state altitude selector,
 *   crystal stabilizer action, and 50-phase roadmap preview after build.
 */

import React, { useMemo } from 'react';
import {
  Cloud,
  Coins,
  Compass,
  Lock,
  Orbit,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Zap,
  BookOpen,
  CheckCircle2,
  Hammer,
  Landmark,
  Pickaxe,
  SunMedium,
  Sunrise,
  Wind,
} from 'lucide-react';
import { ResponsiveModalShell } from './ResponsiveModalShell';
import { SkyIslandWaves3To4Panel } from './SkyIslandWaves3To4Panel';
import { SkyIslandWaves5To6Panel } from './SkyIslandWaves5To6Panel';
import { SkyIslandWaves7To8Panel } from './SkyIslandWaves7To8Panel';
import { SkyIslandWaves9To10Panel } from './SkyIslandWaves9To10Panel';
import {
  SKY_ISLAND_ALTITUDE_MODE_ORDER,
  SKY_ISLAND_ALTITUDE_PRESETS,
  SKY_ISLAND_CORE_COST,
  SKY_ISLAND_DISTRICT_REGISTRY,
  SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
  SKY_ISLAND_ROADMAP_CURRENT_PHASE,
  SKY_ISLAND_ROADMAP_TOTAL_PHASES,
  type SkyIslandAltitudeMode,
  type SkyIslandCoreState,
  type SkyIslandSnapshot,
} from '../utils/skyIsland/skyIslandCoreEngine';
import {
  SATELLITE_ISLETS_MODE_ORDER,
  SATELLITE_ISLETS_MODE_PRESETS,
  SKY_ISLAND_SATELLITE_COST,
  type SatelliteIsletsMode,
  type SatelliteIsletsSnapshot,
  type SatelliteIsletsState,
} from '../utils/skyIsland/satelliteIsletsInstancer';
import {
  CITY_DAYLIGHT_MODE_ORDER,
  CITY_DAYLIGHT_MODE_PRESETS,
  SKY_ISLAND_DAYLIGHT_COST,
  type CityDaylightMode,
  type CityDaylightSnapshot,
  type CityDaylightState,
} from '../utils/skyIsland/cityDaylightEngine';

import {
  SKY_ISLAND_CLOUDS_COST,
  STYLIZED_SKY_CLOUDS_MODE_ORDER,
  STYLIZED_SKY_CLOUDS_MODE_PRESETS,
  type StylizedSkyCloudsMode,
  type StylizedSkyCloudsSnapshot,
  type StylizedSkyCloudsState,
} from '../utils/skyIsland/stylizedSkyClouds';
import {
  CITY_ORBITAL_CAMERA_MODE_ORDER,
  CITY_ORBITAL_CAMERA_MODE_PRESETS,
  SKY_ISLAND_ORBITAL_CAMERA_COST,
  type CityOrbitalCameraMode,
  type CityOrbitalCameraSnapshot,
  type CityOrbitalCameraState,
} from '../utils/skyIsland/cityOrbitalCamera';
import {
  CENTRAL_CANAL_MODE_ORDER,
  CENTRAL_CANAL_MODE_PRESETS,
  SKY_ISLAND_CENTRAL_CANAL_COST,
  type CentralCanalMode,
  type CentralCanalSnapshot,
  type CentralCanalState,
} from '../utils/skyIsland/centralCanalMesh';
import {
  SKY_ISLAND_WATER_SHADER_COST,
  STYLIZED_WATER_MODE_ORDER,
  STYLIZED_WATER_MODE_PRESETS,
  type StylizedWaterMode,
  type StylizedWaterSnapshot,
  type StylizedWaterState,
} from '../utils/skyIsland/stylizedWaterShader';
import {
  ARCHED_BRIDGES_MODE_ORDER,
  ARCHED_BRIDGES_MODE_PRESETS,
  SKY_ISLAND_ARCHED_BRIDGES_COST,
  type ArchedBridgesMode,
  type ArchedBridgesSnapshot,
  type ArchedBridgesState,
} from '../utils/skyIsland/archedCanalBridges';
import {
  SKY_BRIDGE_CONNECTORS_MODE_ORDER,
  SKY_BRIDGE_CONNECTORS_MODE_PRESETS,
  SKY_ISLAND_SKY_BRIDGES_COST,
  type SkyBridgeConnectorsMode,
  type SkyBridgeConnectorsSnapshot,
  type SkyBridgeConnectorsState,
} from '../utils/skyIsland/skyBridgeConnectors';
import {
  SKY_ISLAND_WATER_PARTICLES_COST,
  WATER_FEATURE_PARTICLES_MODE_ORDER,
  WATER_FEATURE_PARTICLES_MODE_PRESETS,
  type WaterFeatureParticlesMode,
  type WaterFeatureParticlesSnapshot,
  type WaterFeatureParticlesState,
} from '../utils/skyIsland/waterFeatureParticles';

export interface SkyIslandHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  saveId?: string | null;
  mainHouseLevel: number;
  gold: number;
  energy: number;
  manaStones: number;
  coreState: SkyIslandCoreState;
  snapshot: SkyIslandSnapshot;
  satelliteState?: SatelliteIsletsState;
  satelliteSnapshot?: SatelliteIsletsSnapshot;
  daylightState?: CityDaylightState;
  daylightSnapshot?: CityDaylightSnapshot;
  cloudsState?: StylizedSkyCloudsState;
  cloudsSnapshot?: StylizedSkyCloudsSnapshot;
  orbitalCameraState?: CityOrbitalCameraState;
  orbitalCameraSnapshot?: CityOrbitalCameraSnapshot;
  centralCanalState?: CentralCanalState;
  centralCanalSnapshot?: CentralCanalSnapshot;
  stylizedWaterState?: StylizedWaterState;
  stylizedWaterSnapshot?: StylizedWaterSnapshot;
  archedBridgesState?: ArchedBridgesState;
  archedBridgesSnapshot?: ArchedBridgesSnapshot;
  skyBridgesState?: SkyBridgeConnectorsState;
  skyBridgesSnapshot?: SkyBridgeConnectorsSnapshot;
  waterParticlesState?: WaterFeatureParticlesState;
  waterParticlesSnapshot?: WaterFeatureParticlesSnapshot;
  statusMessageFa?: string | null;
  onConstructCore: () => void;
  onChangeAltitudeMode: (mode: SkyIslandAltitudeMode) => void;
  onStabilizeAether: () => void;
  onConstructSatellites?: () => void;
  onChangeSatelliteMode?: (mode: SatelliteIsletsMode) => void;
  onStabilizeSatelliteTethers?: () => void;
  onConstructDaylight?: () => void;
  onChangeDaylightMode?: (mode: CityDaylightMode) => void;
  onCleanDaylightMirrors?: () => void;
  onConstructClouds?: () => void;
  onChangeCloudsMode?: (mode: StylizedSkyCloudsMode) => void;
  onHarmonizeSkyClouds?: () => void;
  onConstructOrbitalCamera?: () => void;
  onChangeOrbitalCameraMode?: (mode: CityOrbitalCameraMode) => void;
  onCalibrateOrbitalCamera?: () => void;
  onConstructCentralCanal?: () => void;
  onChangeCentralCanalMode?: (mode: CentralCanalMode) => void;
  onRepairCentralCanalSeal?: () => void;
  onConstructStylizedWater?: () => void;
  onChangeStylizedWaterMode?: (mode: StylizedWaterMode) => void;
  onClarifyStylizedWaterSurface?: () => void;
  onConstructArchedBridges?: () => void;
  onChangeArchedBridgesMode?: (mode: ArchedBridgesMode) => void;
  onRepairArchedBridgesMasonry?: () => void;
  onConstructSkyBridges?: () => void;
  onChangeSkyBridgesMode?: (mode: SkyBridgeConnectorsMode) => void;
  onRepairSkyBridges?: () => void;
  onConstructWaterParticles?: () => void;
  onChangeWaterParticlesMode?: (mode: WaterFeatureParticlesMode) => void;
  onServiceWaterParticles?: () => void;
}

const MODE_ICONS: Readonly<Record<SkyIslandAltitudeMode, React.FC<{ className?: string }>>> = {
  cloud_trade_lane: Cloud,
  high_aether_harvest: Sparkles,
  low_canopy_shelter: ShieldCheck,
};

const SATELLITE_MODE_ICONS: Readonly<Record<SatelliteIsletsMode, React.FC<{ className?: string }>>> = {
  solar_relay_array: Sun,
  statue_sanctuary_ring: Landmark,
  anchor_quarry_drift: Pickaxe,
};

const DAYLIGHT_MODE_ICONS: Readonly<Record<CityDaylightMode, React.FC<{ className?: string }>>> = {
  golden_meridian: SunMedium,
  radiant_zenith: Sun,
  amber_dawn_calm: Sunrise,
};

const CLOUDS_MODE_ICONS: Readonly<Record<StylizedSkyCloudsMode, React.FC<{ className?: string }>>> = {
  cirrus_trade_veil: Wind,
  prism_mist_canopy: Sparkles,
  velvet_horizon_calm: Cloud,
};

const ORBITAL_MODE_ICONS: Readonly<Record<CityOrbitalCameraMode, React.FC<{ className?: string }>>> = {
  panoramic_trade_orbit: Orbit,
  survey_zenith_focus: Compass,
  serene_glide_overview: ShieldCheck,
};

const CANAL_MODE_ICONS: Readonly<Record<CentralCanalMode, React.FC<{ className?: string }>>> = {
  azure_ring_circulation: Wind,
  deep_basin_turbine: Zap,
  tranquil_mirror_moat: ShieldCheck,
};

const WATER_MODE_ICONS: Readonly<Record<StylizedWaterMode, React.FC<{ className?: string }>>> = {
  turquoise_foam_flow: Wind,
  deep_cobalt_tide: Zap,
  crystal_shore_calm: ShieldCheck,
};

const BRIDGES_MODE_ICONS: Readonly<Record<ArchedBridgesMode, React.FC<{ className?: string }>>> = {
  grand_trade_span: Landmark,
  scholar_arch_passage: BookOpen,
  ceremonial_stone_haven: ShieldCheck,
};

const SKY_BRIDGES_MODE_ICONS: Readonly<
  Record<SkyBridgeConnectorsMode, React.FC<{ className?: string }>>
> = {
  luminous_trade_causeway: Compass,
  aether_conduit_span: Zap,
  turquoise_pilgrim_walkway: ShieldCheck,
};

const WATER_PARTICLES_MODE_ICONS: Readonly<
  Record<WaterFeatureParticlesMode, React.FC<{ className?: string }>>
> = {
  central_plaza_fountains: Sparkles,
  cascade_aether_falls: Wind,
  mist_garden_veil: ShieldCheck,
};

function fmtFa(num: number): string {
  return Number.isFinite(num) ? Math.floor(num).toLocaleString('fa-IR') : '۰';
}

const SkyIslandCostGrid: React.FC<{
  goldCost: number;
  energyCost: number;
  manaCost: number;
  hasGold: boolean;
  hasEnergy: boolean;
  hasMana: boolean;
}> = ({ goldCost, energyCost, manaCost, hasGold, hasEnergy, hasMana }) => (
  <div className="grid grid-cols-3 gap-2 text-center">
    <div
      className={`rounded-xl border p-2 ${
        hasGold ? 'border-emerald-500/35 bg-emerald-950/25' : 'border-rose-500/40 bg-rose-950/25'
      }`}
    >
      <Coins className="mx-auto mb-0.5 h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
      <div className="text-[10px] text-slate-300">طلا</div>
      <div className="text-xs font-black tabular-nums text-white">{fmtFa(goldCost)}</div>
    </div>
    <div
      className={`rounded-xl border p-2 ${
        hasEnergy ? 'border-emerald-500/35 bg-emerald-950/25' : 'border-rose-500/40 bg-rose-950/25'
      }`}
    >
      <Zap className="mx-auto mb-0.5 h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
      <div className="text-[10px] text-slate-300">انرژی</div>
      <div className="text-xs font-black tabular-nums text-white">{fmtFa(energyCost)}</div>
    </div>
    <div
      className={`rounded-xl border p-2 ${
        hasMana ? 'border-emerald-500/35 bg-emerald-950/25' : 'border-rose-500/40 bg-rose-950/25'
      }`}
    >
      <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
      <div className="text-[10px] text-slate-300">سنگ مانا</div>
      <div className="text-xs font-black tabular-nums text-white">{fmtFa(manaCost)}</div>
    </div>
  </div>
);

const SkyIslandIntegrityCard: React.FC<{
  labelFa: string;
  percent: number;
  isCritical: boolean;
  needsAction: boolean;
  actionLabelFa: string;
  onAction?: () => void;
  barClassName: string;
  borderClassName: string;
  buttonClassName: string;
}> = ({
  labelFa,
  percent,
  isCritical,
  needsAction,
  actionLabelFa,
  onAction,
  barClassName,
  borderClassName,
  buttonClassName,
}) => (
  <div
    className={`rounded-xl border p-2.5 ${
      isCritical ? 'border-amber-400/60 bg-amber-950/35' : `${borderClassName} bg-slate-950/70`
    }`}
  >
    <div className="text-[10px] font-bold text-slate-300">{labelFa}</div>
    <div className="mt-0.5 text-base font-black tabular-nums text-white">{fmtFa(percent)}٪</div>
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
      <div
        className={`h-full rounded-full ${isCritical ? 'bg-rose-400' : barClassName}`}
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
      />
    </div>
    {needsAction && onAction && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAction();
        }}
        className={`mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold transition active:scale-[0.98] ${buttonClassName}`}
      >
        <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{actionLabelFa}</span>
      </button>
    )}
  </div>
);

const SkyIslandModeOptionButton: React.FC<{
  titleFa: string;
  descriptionFa: string;
  deltaLabelFa: string;
  isPositiveDelta: boolean;
  isSelected: boolean;
  badgeFa?: string | null;
  badgeClassName?: string;
  selectedClassName: string;
  selectedIconClassName: string;
  hoverClassName: string;
  Icon: React.FC<{ className?: string }>;
  onSelect: () => void;
}> = ({
  titleFa,
  descriptionFa,
  deltaLabelFa,
  isPositiveDelta,
  isSelected,
  badgeFa,
  badgeClassName = 'bg-amber-500/20 text-amber-200',
  selectedClassName,
  selectedIconClassName,
  hoverClassName,
  Icon,
  onSelect,
}) => (
  <button
    type="button"
    aria-pressed={isSelected}
    onClick={(e) => {
      e.stopPropagation();
      onSelect();
    }}
    className={`min-h-[52px] w-full cursor-pointer rounded-xl border p-2.5 text-start transition active:scale-[0.99] ${
      isSelected ? selectedClassName : `border-slate-800 bg-slate-950/60 ${hoverClassName}`
    }`}
  >
    <div className="flex items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
            isSelected ? selectedIconClassName : 'border-slate-700 bg-slate-800/80 text-slate-300'
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate text-xs font-black text-white">{titleFa}</span>
            {badgeFa && (
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${badgeClassName}`}>
                {badgeFa}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] leading-4 text-slate-300">{descriptionFa}</div>
        </div>
      </div>
      <span
        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
          isPositiveDelta ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/15 text-amber-200'
        }`}
      >
        {deltaLabelFa}
      </span>
    </div>
  </button>
);

export const SkyIslandHubModal: React.FC<SkyIslandHubModalProps> = ({
  isOpen,
  onClose,
  saveId,
  mainHouseLevel,
  gold,
  energy,
  manaStones,
  coreState,
  snapshot,
  satelliteState,
  satelliteSnapshot,
  daylightState,
  daylightSnapshot,
  cloudsState,
  cloudsSnapshot,
  orbitalCameraState,
  orbitalCameraSnapshot,
  centralCanalState,
  centralCanalSnapshot,
  stylizedWaterState,
  stylizedWaterSnapshot,
  archedBridgesState,
  archedBridgesSnapshot,
  skyBridgesState,
  skyBridgesSnapshot,
  waterParticlesState,
  waterParticlesSnapshot,
  statusMessageFa,
  onConstructCore,
  onChangeAltitudeMode,
  onStabilizeAether,
  onConstructSatellites,
  onChangeSatelliteMode,
  onStabilizeSatelliteTethers,
  onConstructDaylight,
  onChangeDaylightMode,
  onCleanDaylightMirrors,
  onConstructClouds,
  onChangeCloudsMode,
  onHarmonizeSkyClouds,
  onConstructOrbitalCamera,
  onChangeOrbitalCameraMode,
  onCalibrateOrbitalCamera,
  onConstructCentralCanal,
  onChangeCentralCanalMode,
  onRepairCentralCanalSeal,
  onConstructStylizedWater,
  onChangeStylizedWaterMode,
  onClarifyStylizedWaterSurface,
  onConstructArchedBridges,
  onChangeArchedBridgesMode,
  onRepairArchedBridgesMasonry,
  onConstructSkyBridges,
  onChangeSkyBridgesMode,
  onRepairSkyBridges,
  onConstructWaterParticles,
  onChangeWaterParticlesMode,
  onServiceWaterParticles,
}) => {
  const safeGold = Number.isFinite(gold) ? Math.max(0, Math.floor(gold)) : 0;
  const safeEnergy = Number.isFinite(energy) ? Math.max(0, Math.floor(energy)) : 0;
  const safeMana = Number.isFinite(manaStones) ? Math.max(0, Math.floor(manaStones)) : 0;
  const safeLevel = Number.isFinite(mainHouseLevel) ? Math.max(1, Math.floor(mainHouseLevel)) : 1;

  const isLevelLocked = safeLevel < SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
  const hasEnoughGold = safeGold >= SKY_ISLAND_CORE_COST.gold;
  const hasEnoughEnergy = safeEnergy >= SKY_ISLAND_CORE_COST.energy;
  const hasEnoughMana = safeMana >= SKY_ISLAND_CORE_COST.manaStones;
  const canConstruct = !coreState.isConstructed && !isLevelLocked && hasEnoughGold && hasEnoughEnergy && hasEnoughMana;

  const hasEnoughSatGold = safeGold >= SKY_ISLAND_SATELLITE_COST.gold;
  const hasEnoughSatEnergy = safeEnergy >= SKY_ISLAND_SATELLITE_COST.energy;
  const hasEnoughSatMana = safeMana >= SKY_ISLAND_SATELLITE_COST.manaStones;
  const isSatConstructed = Boolean(satelliteState?.isConstructed || satelliteSnapshot?.isConstructed);
  const canConstructSat =
    coreState.isConstructed &&
    !isSatConstructed &&
    !isLevelLocked &&
    hasEnoughSatGold &&
    hasEnoughSatEnergy &&
    hasEnoughSatMana &&
    typeof onConstructSatellites === 'function';

  const hasEnoughDaylightGold = safeGold >= SKY_ISLAND_DAYLIGHT_COST.gold;
  const hasEnoughDaylightEnergy = safeEnergy >= SKY_ISLAND_DAYLIGHT_COST.energy;
  const hasEnoughDaylightMana = safeMana >= SKY_ISLAND_DAYLIGHT_COST.manaStones;
  const isDaylightConstructed = Boolean(
    daylightState?.isConstructed || daylightSnapshot?.isConstructed,
  );
  const canConstructDaylight =
    coreState.isConstructed &&
    isSatConstructed &&
    !isDaylightConstructed &&
    !isLevelLocked &&
    hasEnoughDaylightGold &&
    hasEnoughDaylightEnergy &&
    hasEnoughDaylightMana &&
    typeof onConstructDaylight === 'function';

  const hasEnoughCloudsGold = safeGold >= SKY_ISLAND_CLOUDS_COST.gold;
  const hasEnoughCloudsEnergy = safeEnergy >= SKY_ISLAND_CLOUDS_COST.energy;
  const hasEnoughCloudsMana = safeMana >= SKY_ISLAND_CLOUDS_COST.manaStones;
  const isCloudsConstructed = Boolean(
    cloudsState?.isConstructed || cloudsSnapshot?.isConstructed,
  );
  const canConstructClouds =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    !isCloudsConstructed &&
    !isLevelLocked &&
    hasEnoughCloudsGold &&
    hasEnoughCloudsEnergy &&
    hasEnoughCloudsMana &&
    typeof onConstructClouds === 'function';

  const hasEnoughCamGold = safeGold >= SKY_ISLAND_ORBITAL_CAMERA_COST.gold;
  const hasEnoughCamEnergy = safeEnergy >= SKY_ISLAND_ORBITAL_CAMERA_COST.energy;
  const hasEnoughCamMana = safeMana >= SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones;
  const isCameraConstructed = Boolean(
    orbitalCameraState?.isConstructed || orbitalCameraSnapshot?.isConstructed,
  );
  const canConstructCamera =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    !isCameraConstructed &&
    !isLevelLocked &&
    hasEnoughCamGold &&
    hasEnoughCamEnergy &&
    hasEnoughCamMana &&
    typeof onConstructOrbitalCamera === 'function';

  const hasEnoughCanalGold = safeGold >= SKY_ISLAND_CENTRAL_CANAL_COST.gold;
  const hasEnoughCanalEnergy = safeEnergy >= SKY_ISLAND_CENTRAL_CANAL_COST.energy;
  const hasEnoughCanalMana = safeMana >= SKY_ISLAND_CENTRAL_CANAL_COST.manaStones;
  const isCanalConstructed = Boolean(
    centralCanalState?.isConstructed || centralCanalSnapshot?.isConstructed,
  );
  const canConstructCanal =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    isCameraConstructed &&
    !isCanalConstructed &&
    !isLevelLocked &&
    hasEnoughCanalGold &&
    hasEnoughCanalEnergy &&
    hasEnoughCanalMana &&
    typeof onConstructCentralCanal === 'function';

  const hasEnoughWaterGold = safeGold >= SKY_ISLAND_WATER_SHADER_COST.gold;
  const hasEnoughWaterEnergy = safeEnergy >= SKY_ISLAND_WATER_SHADER_COST.energy;
  const hasEnoughWaterMana = safeMana >= SKY_ISLAND_WATER_SHADER_COST.manaStones;
  const isWaterConstructed = Boolean(
    stylizedWaterState?.isConstructed || stylizedWaterSnapshot?.isConstructed,
  );
  const canConstructWater =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    isCameraConstructed &&
    isCanalConstructed &&
    !isWaterConstructed &&
    !isLevelLocked &&
    hasEnoughWaterGold &&
    hasEnoughWaterEnergy &&
    hasEnoughWaterMana &&
    typeof onConstructStylizedWater === 'function';

  const hasEnoughBridgesGold = safeGold >= SKY_ISLAND_ARCHED_BRIDGES_COST.gold;
  const hasEnoughBridgesEnergy = safeEnergy >= SKY_ISLAND_ARCHED_BRIDGES_COST.energy;
  const hasEnoughBridgesMana = safeMana >= SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones;
  const isBridgesConstructed = Boolean(
    archedBridgesState?.isConstructed || archedBridgesSnapshot?.isConstructed,
  );
  const canConstructBridges =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    isCameraConstructed &&
    isCanalConstructed &&
    isWaterConstructed &&
    !isBridgesConstructed &&
    !isLevelLocked &&
    hasEnoughBridgesGold &&
    hasEnoughBridgesEnergy &&
    hasEnoughBridgesMana &&
    typeof onConstructArchedBridges === 'function';

  const hasEnoughSkyBridgesGold = safeGold >= SKY_ISLAND_SKY_BRIDGES_COST.gold;
  const hasEnoughSkyBridgesEnergy = safeEnergy >= SKY_ISLAND_SKY_BRIDGES_COST.energy;
  const hasEnoughSkyBridgesMana = safeMana >= SKY_ISLAND_SKY_BRIDGES_COST.manaStones;
  const isSkyBridgesConstructed = Boolean(
    skyBridgesState?.isConstructed || skyBridgesSnapshot?.isConstructed,
  );
  const canConstructSkyBridges =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    isCameraConstructed &&
    isCanalConstructed &&
    isWaterConstructed &&
    isBridgesConstructed &&
    !isSkyBridgesConstructed &&
    !isLevelLocked &&
    hasEnoughSkyBridgesGold &&
    hasEnoughSkyBridgesEnergy &&
    hasEnoughSkyBridgesMana &&
    typeof onConstructSkyBridges === 'function';

  const hasEnoughParticlesGold = safeGold >= SKY_ISLAND_WATER_PARTICLES_COST.gold;
  const hasEnoughParticlesEnergy = safeEnergy >= SKY_ISLAND_WATER_PARTICLES_COST.energy;
  const hasEnoughParticlesMana = safeMana >= SKY_ISLAND_WATER_PARTICLES_COST.manaStones;
  const isParticlesConstructed = Boolean(
    waterParticlesState?.isConstructed || waterParticlesSnapshot?.isConstructed,
  );
  const canConstructParticles =
    coreState.isConstructed &&
    isSatConstructed &&
    isDaylightConstructed &&
    isCloudsConstructed &&
    isCameraConstructed &&
    isCanalConstructed &&
    isWaterConstructed &&
    isBridgesConstructed &&
    isSkyBridgesConstructed &&
    !isParticlesConstructed &&
    !isLevelLocked &&
    hasEnoughParticlesGold &&
    hasEnoughParticlesEnergy &&
    hasEnoughParticlesMana &&
    typeof onConstructWaterParticles === 'function';

  const roadmapProgressPercent = useMemo(
    () => Math.round((SKY_ISLAND_ROADMAP_CURRENT_PHASE / SKY_ISLAND_ROADMAP_TOTAL_PHASES) * 100),
    [],
  );

  return (
    <ResponsiveModalShell
      isOpen={isOpen}
      onClose={onClose}
      dir="rtl"
      size="md"
      zIndex={60}
      backStackId="sky-island-hub-modal"
      titleFa="شهر جزیره شناور"
      subtitleFa="لنگرگاه اتر و سیتادل معلق بر فراز ابرها"
      closeLabelFa="بستن"
      className="overflow-x-hidden border-cyan-400/45 bg-gradient-to-b from-[#061224] via-slate-950 to-[#030712] text-slate-50 shadow-[0_0_40px_rgba(34,211,238,0.18)]"
      headerClassName="border-cyan-500/25 bg-cyan-950/35"
      bodyClassName="space-y-4 p-3.5 sm:p-5 overflow-x-hidden"
      footerClassName="border-cyan-500/20 bg-slate-950/95"
      headerIcon={
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
          <Compass className="h-5 w-5" aria-hidden="true" />
        </span>
      }
      footer={
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="min-h-[44px] w-full cursor-pointer rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-2.5 text-sm font-bold text-cyan-100 transition hover:bg-cyan-500/25 active:scale-[0.99]"
        >
          بستن پنجره
        </button>
      }
    >
      {/* Feedback banner */}
      {statusMessageFa && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-cyan-400/40 bg-cyan-950/50 px-3 py-2.5 text-xs font-bold text-cyan-100"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
          <span className="leading-5">{statusMessageFa}</span>
        </div>
      )}

      {/* BEFORE CONSTRUCTION: Atomic Build Card */}
      {!coreState.isConstructed ? (
        <section
          aria-label="احداث هسته جزیره شناور"
          className="space-y-3.5 rounded-2xl border border-cyan-400/35 bg-slate-900/80 p-3.5 sm:p-4"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-cyan-200 sm:text-base">
                احداث لنگرگاه اتر و سیتادل معلق
              </h3>
              <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                فاز ۱ از {fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}
              </span>
            </div>
            <p className="text-xs leading-5 text-slate-300">
              با برپایی نخستین سکوی معلق در آسمان، کاروان‌های ابر، برداشت انرژی اتر و سپر آرامش
              ارتفاعات به شهر شما افزوده می‌شود.
            </p>
          </div>

          {isLevelLocked && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2.5 text-xs font-bold text-amber-200">
              <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>
                نیازمند رساندن خانه اصلی به سطح {fmtFa(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)} (سطح فعلی:{' '}
                {fmtFa(safeLevel)})
              </span>
            </div>
          )}

          {/* Resource Cost Breakdown */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className={`rounded-xl border p-2.5 ${
                hasEnoughGold
                  ? 'border-emerald-500/35 bg-emerald-950/25'
                  : 'border-rose-500/40 bg-rose-950/25'
              }`}
            >
              <Coins className="mx-auto mb-1 h-4 w-4 text-amber-300" aria-hidden="true" />
              <div className="text-[11px] text-slate-300">طلا</div>
              <div className="mt-0.5 text-xs font-black tabular-nums text-white">
                {fmtFa(SKY_ISLAND_CORE_COST.gold)}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold tabular-nums text-slate-300">
                موجودی: {fmtFa(safeGold)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-2.5 ${
                hasEnoughEnergy
                  ? 'border-emerald-500/35 bg-emerald-950/25'
                  : 'border-rose-500/40 bg-rose-950/25'
              }`}
            >
              <Zap className="mx-auto mb-1 h-4 w-4 text-cyan-300" aria-hidden="true" />
              <div className="text-[11px] text-slate-300">انرژی</div>
              <div className="mt-0.5 text-xs font-black tabular-nums text-white">
                {fmtFa(SKY_ISLAND_CORE_COST.energy)}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold tabular-nums text-slate-300">
                موجودی: {fmtFa(safeEnergy)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-2.5 ${
                hasEnoughMana
                  ? 'border-emerald-500/35 bg-emerald-950/25'
                  : 'border-rose-500/40 bg-rose-950/25'
              }`}
            >
              <Sparkles className="mx-auto mb-1 h-4 w-4 text-violet-300" aria-hidden="true" />
              <div className="text-[11px] text-slate-300">سنگ مانا</div>
              <div className="mt-0.5 text-xs font-black tabular-nums text-white">
                {fmtFa(SKY_ISLAND_CORE_COST.manaStones)}
              </div>
              <div className="mt-0.5 text-[10px] font-semibold tabular-nums text-slate-300">
                موجودی: {fmtFa(safeMana)}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!canConstruct}
            onClick={(e) => {
              e.stopPropagation();
              onConstructCore();
            }}
            className={`min-h-[48px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black transition ${
              canConstruct
                ? 'cursor-pointer bg-gradient-to-l from-cyan-400 to-teal-400 text-slate-950 shadow-lg hover:from-cyan-300 hover:to-teal-300 active:scale-[0.99]'
                : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
            }`}
          >
            <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>احداث لنگرگاه اتر و سیتادل معلق</span>
          </button>
        </section>
      ) : (
        /* AFTER CONSTRUCTION: Live Management Dashboard */
        <div className="space-y-4">
          {/* 4 Live KPI Cards */}
          <section aria-label="شاخص‌های زنده جزیره شناور" className="grid grid-cols-2 gap-2.5">
            <div
              className={`rounded-2xl border p-3 ${
                snapshot.isCriticalStability
                  ? 'border-amber-400/60 bg-amber-950/35'
                  : 'border-emerald-400/35 bg-slate-900/85'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-300">پایداری بلورهای اتر</span>
                <ShieldCheck
                  className={`h-4 w-4 shrink-0 ${
                    snapshot.isCriticalStability ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-1 text-lg font-black tabular-nums text-white">
                {fmtFa(snapshot.aetherStabilityPercent)}٪
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    snapshot.isCriticalStability ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, snapshot.aetherStabilityPercent))}%` }}
                />
              </div>
              {snapshot.needsStabilization && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStabilizeAether();
                  }}
                  className="mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-2 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/30 active:scale-[0.98]"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>تنظیم بلورهای اتر</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-cyan-400/35 bg-slate-900/85 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-300">بونوس انرژی اتر</span>
                <Zap className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
              </div>
              <div className="mt-1 text-lg font-black tabular-nums text-cyan-200">
                +{fmtFa(snapshot.energyBonusPercent)}٪
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                بازدهی بلور: {Math.round(snapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
              </div>
            </div>

            <div className="rounded-2xl border border-amber-400/35 bg-slate-900/85 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-300">تجارت آسمانی</span>
                <Coins className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              </div>
              <div className="mt-1 text-lg font-black tabular-nums text-amber-200">
                +{fmtFa(snapshot.tradeBonusPercent)}٪
              </div>
              <div className="mt-1 text-[11px] text-slate-400">درآمد کاروان‌ها و مسیرها</div>
            </div>

            <div className="rounded-2xl border border-violet-400/35 bg-slate-900/85 p-3">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-300">خرد آسمانی</span>
                <BookOpen className="h-4 w-4 shrink-0 text-violet-300" aria-hidden="true" />
              </div>
              <div className="mt-1 text-lg font-black tabular-nums text-violet-200">
                +{fmtFa(snapshot.wisdomBonusPercent)}٪
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {snapshot.stormImmune
                  ? `مصون از طوفان · +${fmtFa(snapshot.resilienceBonusPercent)}٪ آرامش`
                  : `ارتفاع: ${fmtFa(snapshot.hoverHeightMeters)} متر`}
              </div>
            </div>
          </section>

          {/* 3-State Tactical Altitude Mode Selector */}
          <section aria-label="مدیریت ارتفاع جزیره شناور" className="space-y-2.5">
            <h3 className="text-xs font-black text-cyan-200 sm:text-sm">
              حالت پرواز و ارتفاع لنگرگاه
            </h3>
            <div className="grid grid-cols-1 gap-2">
              {SKY_ISLAND_ALTITUDE_MODE_ORDER.map((modeId) => {
                const preset = SKY_ISLAND_ALTITUDE_PRESETS[modeId];
                const isSelected = coreState.altitudeMode === modeId;
                const Icon = MODE_ICONS[modeId];
                const deltaFa =
                  preset.stabilityDeltaPerTick > 0
                    ? `بازیابی +${fmtFa(preset.stabilityDeltaPerTick)}٪`
                    : `فرسایش ${fmtFa(Math.abs(preset.stabilityDeltaPerTick))}٪`;

                return (
                  <button
                    key={modeId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={(e) => {
                      e.stopPropagation();
                      onChangeAltitudeMode(modeId);
                    }}
                    className={`min-h-[56px] w-full cursor-pointer rounded-2xl border p-3 text-start transition active:scale-[0.99] ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_20px_rgba(34,211,238,0.16)]'
                        : 'border-slate-800 bg-slate-900/75 hover:border-cyan-500/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            isSelected
                              ? 'border-cyan-300/60 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-700 bg-slate-800/80 text-slate-300'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-black text-white sm:text-sm">
                            {preset.titleFa}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-4 text-slate-300">
                            {preset.descriptionFa}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold tabular-nums ${
                          preset.stabilityDeltaPerTick > 0
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        {deltaFa}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* PHASE 132: Satellite Islets & Floating Rocks */}
          <section
            aria-label="جزایر اقماری و صخره‌های معلق"
            className="space-y-3 rounded-2xl border border-teal-400/35 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-400/40 bg-teal-500/15 text-teal-300">
                  <Orbit className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-teal-200 sm:text-sm">
                  جزایر اقماری و صخره‌های معلق
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isSatConstructed
                    ? satelliteSnapshot?.synergyActive
                      ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-teal-400/40 bg-teal-500/15 text-teal-200'
                }`}
              >
                {isSatConstructed
                  ? satelliteSnapshot?.synergyActive
                    ? 'هم‌افزایی فعال'
                    : 'مستقر شده'
                  : `فاز ۲ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isSatConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  استقرار جزایر کوچک خورشیدی، تندیس‌های آرامش و صخره‌های بارکش در مدار لنگرگاه اتر؛
                  با هماهنگ کردن حالت آن با ارتفاع سیتادل، بونوس هم‌افزایی فعال می‌شود.
                </p>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughSatGold
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Coins className="mx-auto mb-0.5 h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">طلا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_SATELLITE_COST.gold)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughSatEnergy
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Zap className="mx-auto mb-0.5 h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">انرژی</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_SATELLITE_COST.energy)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughSatMana
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">سنگ مانا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_SATELLITE_COST.manaStones)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canConstructSat}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructSatellites?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructSat
                      ? 'cursor-pointer bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 shadow-lg hover:from-teal-300 hover:to-cyan-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>استقرار جزایر اقماری و صخره‌های معلق</span>
                </button>
              </div>
            ) : (
              satelliteSnapshot && (
                <div className="space-y-3">
                  {/* Tether Integrity + Synergy KPI row */}
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className={`rounded-xl border p-2.5 ${
                        satelliteSnapshot.isCriticalTether
                          ? 'border-amber-400/60 bg-amber-950/35'
                          : 'border-teal-400/35 bg-slate-950/70'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-300">استحکام مهار صخره‌ها</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-white">
                        {fmtFa(satelliteSnapshot.tetherIntegrityPercent)}٪
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            satelliteSnapshot.isCriticalTether ? 'bg-amber-400' : 'bg-teal-400'
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, satelliteSnapshot.tetherIntegrityPercent))}%`,
                          }}
                        />
                      </div>
                      {satelliteSnapshot.needsTetherMaintenance && onStabilizeSatelliteTethers && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStabilizeSatelliteTethers();
                          }}
                          className="mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-teal-400/45 bg-teal-500/20 px-2 py-1.5 text-[11px] font-extrabold text-teal-100 transition hover:bg-teal-500/30 active:scale-[0.98]"
                        >
                          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>ترمیم مهارها</span>
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-amber-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده اقماری و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-amber-200">
                        {Math.round(satelliteSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {satelliteSnapshot.synergyActive ? ' (×۱٫۳)' : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {satelliteSnapshot.synergyActive
                          ? satelliteSnapshot.synergyLabelFa
                          : `برای هم‌افزایی: ${
                              SKY_ISLAND_ALTITUDE_PRESETS[
                                SATELLITE_ISLETS_MODE_PRESETS[satelliteSnapshot.clusterMode]
                                  .synergyAltitudeMode
                              ].shortLabelFa
                            }`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {satelliteSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(satelliteSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {satelliteSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(satelliteSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {satelliteSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(satelliteSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {satelliteSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(satelliteSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3-State Satellite Tactical Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {SATELLITE_ISLETS_MODE_ORDER.map((modeId) => {
                      const preset = SATELLITE_ISLETS_MODE_PRESETS[modeId];
                      const isSelected = satelliteSnapshot.clusterMode === modeId;
                      const SatIcon = SATELLITE_MODE_ICONS[modeId];
                      const deltaLabelFa =
                        preset.tetherDeltaPerTick > 0
                          ? `بازیابی +${fmtFa(preset.tetherDeltaPerTick)}٪`
                          : `فرسایش ${fmtFa(Math.abs(preset.tetherDeltaPerTick))}٪`;
                      const matchesAlt = coreState.altitudeMode === preset.synergyAltitudeMode;

                      return (
                        <button
                          key={modeId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeSatelliteMode?.(modeId);
                          }}
                          className={`min-h-[52px] w-full cursor-pointer rounded-xl border p-2.5 text-start transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-teal-400 bg-teal-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-teal-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  isSelected
                                    ? 'border-teal-300/60 bg-teal-500/20 text-teal-200'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <SatIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-black text-white">
                                    {preset.titleFa}
                                  </span>
                                  {matchesAlt && (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                      هم‌افزا
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 text-[10px] leading-4 text-slate-300">
                                  {preset.descriptionFa}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                preset.tetherDeltaPerTick > 0
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {deltaLabelFa}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 133: Warm Daylight Lighting & Heliostat Prisms */}
          <section
            aria-label="نورپردازی روز روشن و گرم"
            className="space-y-3 rounded-2xl border border-amber-400/35 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                  <SunMedium className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-amber-200 sm:text-sm">
                  نورپردازی روز روشن و گرم
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isDaylightConstructed
                    ? daylightSnapshot?.synergyTier === 'full'
                      ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                      : daylightSnapshot?.synergyTier === 'partial'
                        ? 'border border-sky-400/50 bg-sky-500/20 text-sky-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                }`}
              >
                {isDaylightConstructed
                  ? daylightSnapshot?.synergyTier === 'full'
                    ? 'هم‌افزایی سه‌گانه'
                    : daylightSnapshot?.synergyTier === 'partial'
                      ? 'هم‌افزایی دوگانه'
                      : 'روشن و فعال'
                  : `فاز ۳ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isDaylightConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  ترکیب نور مایل خورشید، نور محیطی دوقطبی آسمان و بازتاب گرم زمین با سایه‌های نرم
                  بر فراز سیتادل. با هماهنگی هم‌زمان با ارتفاع لنگرگاه و آرایش جزایر اقماری،
                  هم‌افزایی سه‌گانه فعال می‌شود.
                </p>

                {!isSatConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-bold text-amber-200">
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا جزایر اقماری و صخره‌های معلق (فاز ۲) را مستقر کنید.</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughDaylightGold
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Coins className="mx-auto mb-0.5 h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">طلا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_DAYLIGHT_COST.gold)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughDaylightEnergy
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Zap className="mx-auto mb-0.5 h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">انرژی</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_DAYLIGHT_COST.energy)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughDaylightMana
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">سنگ مانا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_DAYLIGHT_COST.manaStones)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canConstructDaylight}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructDaylight?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructDaylight
                      ? 'cursor-pointer bg-gradient-to-l from-amber-300 to-yellow-400 text-slate-950 shadow-lg hover:from-amber-200 hover:to-yellow-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>برپایی نورپردازی روز روشن و گرم</span>
                </button>
              </div>
            ) : (
              daylightSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className={`rounded-xl border p-2.5 ${
                        daylightSnapshot.isCriticalClarity
                          ? 'border-amber-400/60 bg-amber-950/35'
                          : 'border-amber-400/35 bg-slate-950/70'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-300">شفافیت منشورهای نوری</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-white">
                        {fmtFa(daylightSnapshot.mirrorClarityPercent)}٪
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            daylightSnapshot.isCriticalClarity ? 'bg-rose-400' : 'bg-amber-400'
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, daylightSnapshot.mirrorClarityPercent))}%`,
                          }}
                        />
                      </div>
                      {daylightSnapshot.needsMirrorCleaning && onCleanDaylightMirrors && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCleanDaylightMirrors();
                          }}
                          className="mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2 py-1.5 text-[11px] font-extrabold text-amber-100 transition hover:bg-amber-500/30 active:scale-[0.98]"
                        >
                          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>پاک‌سازی منشورها</span>
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-sky-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده نور و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-amber-200">
                        {Math.round(daylightSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {daylightSnapshot.synergyTier === 'full'
                          ? ' (×۱٫۳۵)'
                          : daylightSnapshot.synergyTier === 'partial'
                            ? ' (×۱٫۱۵)'
                            : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {daylightSnapshot.synergyTier === 'full'
                          ? daylightSnapshot.synergyLabelFa
                          : daylightSnapshot.synergyTier === 'partial'
                            ? daylightSnapshot.synergyLabelFa
                            : `هم‌ترازی با: ${
                                SKY_ISLAND_ALTITUDE_PRESETS[
                                  CITY_DAYLIGHT_MODE_PRESETS[daylightSnapshot.daylightMode]
                                    .synergyAltitudeMode
                                ].shortLabelFa
                              } + ${
                                SATELLITE_ISLETS_MODE_PRESETS[
                                  CITY_DAYLIGHT_MODE_PRESETS[daylightSnapshot.daylightMode]
                                    .synergySatelliteMode
                                ].shortLabelFa
                              }`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {daylightSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(daylightSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {daylightSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(daylightSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {daylightSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(daylightSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {daylightSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(daylightSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3-State Daylight Tactical Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {CITY_DAYLIGHT_MODE_ORDER.map((modeId) => {
                      const preset = CITY_DAYLIGHT_MODE_PRESETS[modeId];
                      const isSelected = daylightSnapshot.daylightMode === modeId;
                      const DayIcon = DAYLIGHT_MODE_ICONS[modeId];
                      const deltaLabelFa =
                        preset.mirrorClarityDeltaPerTick > 0
                          ? `بازیابی +${fmtFa(preset.mirrorClarityDeltaPerTick)}٪`
                          : `غبارگیری ${fmtFa(Math.abs(preset.mirrorClarityDeltaPerTick))}٪`;
                      const matchesAlt = coreState.altitudeMode === preset.synergyAltitudeMode;
                      const matchesSat =
                        satelliteSnapshot?.clusterMode === preset.synergySatelliteMode;

                      return (
                        <button
                          key={modeId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeDaylightMode?.(modeId);
                          }}
                          className={`min-h-[52px] w-full cursor-pointer rounded-xl border p-2.5 text-start transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-amber-400 bg-amber-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-amber-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  isSelected
                                    ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <DayIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-black text-white">
                                    {preset.titleFa}
                                  </span>
                                  {matchesAlt && matchesSat ? (
                                    <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                      سه‌گانه
                                    </span>
                                  ) : matchesAlt || matchesSat ? (
                                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                                      هم‌افزا
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 text-[10px] leading-4 text-slate-300">
                                  {preset.descriptionFa}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                preset.mirrorClarityDeltaPerTick > 0
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {deltaLabelFa}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 134: Stylized Sky Clouds & Horizon */}
          <section
            aria-label="ابرهای استایلیزه و پس‌زمینه افق"
            className="space-y-3 rounded-2xl border border-sky-400/35 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-sky-200 sm:text-sm">
                  ابرهای استایلیزه و پس‌زمینه افق
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isCloudsConstructed
                    ? cloudsSnapshot?.synergyTier === 'quadruple'
                      ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                      : cloudsSnapshot?.synergyTier === 'triple'
                        ? 'border border-sky-400/50 bg-sky-500/20 text-sky-100'
                        : cloudsSnapshot?.synergyTier === 'double'
                          ? 'border border-cyan-400/45 bg-cyan-500/15 text-cyan-100'
                          : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                }`}
              >
                {isCloudsConstructed
                  ? cloudsSnapshot?.synergyTier === 'quadruple'
                    ? 'هم‌افزایی چهارگانه'
                    : cloudsSnapshot?.synergyTier === 'triple'
                      ? 'هم‌افزایی سه‌گانه'
                      : cloudsSnapshot?.synergyTier === 'double'
                        ? 'هم‌افزایی دوگانه'
                        : 'گسترده و فعال'
                  : `فاز ۴ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isCloudsConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  گسترش حلقه ابرهای نرم و طیف آسمان اطراف جزیره با حرکت آرام؛ هم‌ترازی با ارتفاع
                  لنگرگاه، جزایر اقماری و نورپردازی روز، هم‌افزایی چهارگانه را بیدار می‌کند.
                </p>

                {!isDaylightConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-950/40 px-3 py-2 text-[11px] font-bold text-sky-200">
                    <Lock className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا نورپردازی روز روشن و گرم (فاز ۳) را برپا کنید.</span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughCloudsGold
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Coins className="mx-auto mb-0.5 h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">طلا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_CLOUDS_COST.gold)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughCloudsEnergy
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Zap className="mx-auto mb-0.5 h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">انرژی</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_CLOUDS_COST.energy)}
                    </div>
                  </div>

                  <div
                    className={`rounded-xl border p-2 ${
                      hasEnoughCloudsMana
                        ? 'border-emerald-500/35 bg-emerald-950/25'
                        : 'border-rose-500/40 bg-rose-950/25'
                    }`}
                  >
                    <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                    <div className="text-[10px] text-slate-300">سنگ مانا</div>
                    <div className="text-xs font-black tabular-nums text-white">
                      {fmtFa(SKY_ISLAND_CLOUDS_COST.manaStones)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canConstructClouds}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructClouds?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructClouds
                      ? 'cursor-pointer bg-gradient-to-l from-sky-400 to-cyan-300 text-slate-950 shadow-lg hover:from-sky-300 hover:to-cyan-200 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>گسترش ابرهای استایلیزه و پس‌زمینه افق</span>
                </button>
              </div>
            ) : (
              cloudsSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className={`rounded-xl border p-2.5 ${
                        cloudsSnapshot.isCriticalHarmony
                          ? 'border-amber-400/60 bg-amber-950/35'
                          : 'border-sky-400/35 bg-slate-950/70'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-300">هم‌آهنگی ابرهای افق</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-white">
                        {fmtFa(cloudsSnapshot.cloudHarmonyPercent)}٪
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            cloudsSnapshot.isCriticalHarmony ? 'bg-rose-400' : 'bg-sky-400'
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, cloudsSnapshot.cloudHarmonyPercent))}%`,
                          }}
                        />
                      </div>
                      {cloudsSnapshot.needsHarmonization && onHarmonizeSkyClouds && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHarmonizeSkyClouds();
                          }}
                          className="mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-sky-400/45 bg-sky-500/20 px-2 py-1.5 text-[11px] font-extrabold text-sky-100 transition hover:bg-sky-500/30 active:scale-[0.98]"
                        >
                          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>هم‌آهنگ‌سازی افق</span>
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-cyan-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده افق و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-sky-200">
                        {Math.round(cloudsSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {cloudsSnapshot.synergyTier === 'quadruple'
                          ? ' (×۱٫۴)'
                          : cloudsSnapshot.synergyTier === 'triple'
                            ? ' (×۱٫۲۵)'
                            : cloudsSnapshot.synergyTier === 'double'
                              ? ' (×۱٫۱۲)'
                              : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {cloudsSnapshot.synergyActive
                          ? cloudsSnapshot.synergyLabelFa
                          : `هم‌ترازی با: ${
                              SKY_ISLAND_ALTITUDE_PRESETS[
                                STYLIZED_SKY_CLOUDS_MODE_PRESETS[cloudsSnapshot.cloudsMode]
                                  .synergyAltitudeMode
                              ].shortLabelFa
                            } + ${
                              SATELLITE_ISLETS_MODE_PRESETS[
                                STYLIZED_SKY_CLOUDS_MODE_PRESETS[cloudsSnapshot.cloudsMode]
                                  .synergySatelliteMode
                              ].shortLabelFa
                            } + ${
                              CITY_DAYLIGHT_MODE_PRESETS[
                                STYLIZED_SKY_CLOUDS_MODE_PRESETS[cloudsSnapshot.cloudsMode]
                                  .synergyDaylightMode
                              ].shortLabelFa
                            }`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {cloudsSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(cloudsSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {cloudsSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(cloudsSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {cloudsSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(cloudsSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {cloudsSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(cloudsSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3-State Clouds Tactical Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {STYLIZED_SKY_CLOUDS_MODE_ORDER.map((modeId) => {
                      const preset = STYLIZED_SKY_CLOUDS_MODE_PRESETS[modeId];
                      const isSelected = cloudsSnapshot.cloudsMode === modeId;
                      const CloudIcon = CLOUDS_MODE_ICONS[modeId];
                      const deltaLabelFa =
                        preset.cloudHarmonyDeltaPerTick > 0
                          ? `بازیابی +${fmtFa(preset.cloudHarmonyDeltaPerTick)}٪`
                          : `پراکندگی ${fmtFa(Math.abs(preset.cloudHarmonyDeltaPerTick))}٪`;
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0);

                      return (
                        <button
                          key={modeId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeCloudsMode?.(modeId);
                          }}
                          className={`min-h-[52px] w-full cursor-pointer rounded-xl border p-2.5 text-start transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-sky-400 bg-sky-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-sky-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  isSelected
                                    ? 'border-sky-300/60 bg-sky-500/20 text-sky-200'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <CloudIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-black text-white">
                                    {preset.titleFa}
                                  </span>
                                  {matchesCount === 3 ? (
                                    <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                      چهارگانه
                                    </span>
                                  ) : matchesCount === 2 ? (
                                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                                      سه‌گانه
                                    </span>
                                  ) : matchesCount === 1 ? (
                                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                                      هم‌افزا
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 text-[10px] leading-4 text-slate-300">
                                  {preset.descriptionFa}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                preset.cloudHarmonyDeltaPerTick > 0
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {deltaLabelFa}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 135: Smart Orbital City Camera (Wave 1 Finale) */}
          <section
            aria-label="دوربین مداری هوشمند شهر"
            className="space-y-3 rounded-2xl border border-teal-400/40 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-400/40 bg-teal-500/15 text-teal-300">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-teal-200 sm:text-sm">
                  دوربین مداری هوشمند شهر
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isCameraConstructed
                    ? orbitalCameraSnapshot?.synergyTier === 'quintuple'
                      ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                      : orbitalCameraSnapshot?.synergyActive
                        ? 'border border-teal-400/50 bg-teal-500/20 text-teal-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-teal-400/40 bg-teal-500/15 text-teal-200'
                }`}
              >
                {isCameraConstructed
                  ? orbitalCameraSnapshot?.synergyTier === 'quintuple'
                    ? 'هم‌افزایی پنج‌گانه'
                    : orbitalCameraSnapshot?.synergyTier === 'quadruple'
                      ? 'هم‌افزایی چهارگانه'
                      : orbitalCameraSnapshot?.synergyTier === 'triple'
                        ? 'هم‌افزایی سه‌گانه'
                        : orbitalCameraSnapshot?.synergyTier === 'double'
                          ? 'هم‌افزایی دوگانه'
                          : 'مدار ۳۶۰° فعال'
                  : `فاز ۵ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isCameraConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  پایش روان ۳۶۰ درجه، زوم کنترل‌شده و فوکوس نرم روی سازه‌های جزیره شناور؛ با
                  هم‌ترازی با هر ۴ لایه قبلی موج نخست، هم‌افزایی پنج‌گانه ×۱٫۴۵ فعال می‌شود.
                </p>

                {!isCloudsConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-teal-500/40 bg-teal-950/40 px-3 py-2 text-[11px] font-bold text-teal-200">
                    <Lock className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا ابرهای استایلیزه و پس‌زمینه افق (فاز ۴) را بگسترانید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_ORBITAL_CAMERA_COST.gold}
                  energyCost={SKY_ISLAND_ORBITAL_CAMERA_COST.energy}
                  manaCost={SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones}
                  hasGold={hasEnoughCamGold}
                  hasEnergy={hasEnoughCamEnergy}
                  hasMana={hasEnoughCamMana}
                />

                <button
                  type="button"
                  disabled={!canConstructCamera}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructOrbitalCamera?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructCamera
                      ? 'cursor-pointer bg-gradient-to-l from-teal-300 to-cyan-400 text-slate-950 shadow-lg hover:from-teal-200 hover:to-cyan-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>فعال‌سازی دوربین مداری هوشمند شهر</span>
                </button>
              </div>
            ) : (
              orbitalCameraSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div
                      className={`rounded-xl border p-2.5 ${
                        orbitalCameraSnapshot.isCriticalCalibration
                          ? 'border-amber-400/60 bg-amber-950/35'
                          : 'border-teal-400/35 bg-slate-950/70'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-slate-300">دقت کالیبراسیون لنز</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-white">
                        {fmtFa(orbitalCameraSnapshot.lensCalibrationPercent)}٪
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            orbitalCameraSnapshot.isCriticalCalibration ? 'bg-rose-400' : 'bg-teal-400'
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, orbitalCameraSnapshot.lensCalibrationPercent))}%`,
                          }}
                        />
                      </div>
                      {orbitalCameraSnapshot.needsCalibration && onCalibrateOrbitalCamera && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCalibrateOrbitalCamera();
                          }}
                          className="mt-2 min-h-[44px] w-full flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-teal-400/45 bg-teal-500/20 px-2 py-1.5 text-[11px] font-extrabold text-teal-100 transition hover:bg-teal-500/30 active:scale-[0.98]"
                        >
                          <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>کالیبره لنز مداری</span>
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-cyan-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده مدار و فوکوس</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-teal-200">
                        {Math.round(orbitalCameraSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {orbitalCameraSnapshot.synergyTier === 'quintuple'
                          ? ' (×۱٫۴۵)'
                          : orbitalCameraSnapshot.synergyTier === 'quadruple'
                            ? ' (×۱٫۳۲)'
                            : orbitalCameraSnapshot.synergyTier === 'triple'
                              ? ' (×۱٫۲)'
                              : orbitalCameraSnapshot.synergyTier === 'double'
                                ? ' (×۱٫۱)'
                                : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {orbitalCameraSnapshot.synergyActive
                          ? orbitalCameraSnapshot.synergyLabelFa
                          : `هدف: ${orbitalCameraSnapshot.focusTargetLabelFa} · زوم ${fmtFa(orbitalCameraSnapshot.zoomMinMeters)}–${fmtFa(orbitalCameraSnapshot.zoomMaxMeters)}م`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {orbitalCameraSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(orbitalCameraSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {orbitalCameraSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(orbitalCameraSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {orbitalCameraSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(orbitalCameraSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {orbitalCameraSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(orbitalCameraSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3-State Orbital Camera Tactical Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {CITY_ORBITAL_CAMERA_MODE_ORDER.map((modeId) => {
                      const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[modeId];
                      const isSelected = orbitalCameraSnapshot.cameraMode === modeId;
                      const CamIcon = ORBITAL_MODE_ICONS[modeId];
                      const deltaLabelFa =
                        preset.calibrationDeltaPerTick > 0
                          ? `بازیابی +${fmtFa(preset.calibrationDeltaPerTick)}٪`
                          : `فرسایش ${fmtFa(Math.abs(preset.calibrationDeltaPerTick))}٪`;
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0);

                      return (
                        <button
                          key={modeId}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            onChangeOrbitalCameraMode?.(modeId);
                          }}
                          className={`min-h-[52px] w-full cursor-pointer rounded-xl border p-2.5 text-start transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-teal-400 bg-teal-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-teal-500/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  isSelected
                                    ? 'border-teal-300/60 bg-teal-500/20 text-teal-200'
                                    : 'border-slate-700 bg-slate-800/80 text-slate-300'
                                }`}
                              >
                                <CamIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-black text-white">
                                    {preset.titleFa}
                                  </span>
                                  {matchesCount === 4 ? (
                                    <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                                      پنج‌گانه
                                    </span>
                                  ) : matchesCount === 3 ? (
                                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                                      چهارگانه
                                    </span>
                                  ) : matchesCount >= 1 ? (
                                    <span className="rounded bg-teal-500/15 px-1.5 py-0.5 text-[9px] font-bold text-teal-200">
                                      هم‌افزا
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 text-[10px] leading-4 text-slate-300">
                                  {preset.descriptionFa}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                                preset.calibrationDeltaPerTick > 0
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {deltaLabelFa}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 136: Central Ring Canal Geometry (Wave 2 Launch) */}
          <section
            aria-label="هندسه کانال حلقوی مرکزی"
            className="space-y-3 rounded-2xl border border-cyan-400/45 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-cyan-200 sm:text-sm">
                  هندسه کانال حلقوی مرکزی
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isCanalConstructed
                    ? centralCanalSnapshot?.synergyTier === 'sextuple'
                      ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                      : centralCanalSnapshot?.synergyActive
                        ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                }`}
              >
                {isCanalConstructed
                  ? centralCanalSnapshot?.synergyTier === 'sextuple'
                    ? 'هم‌افزایی شش‌گانه'
                    : centralCanalSnapshot?.synergyTier === 'quintuple'
                      ? 'هم‌افزایی پنج‌گانه'
                      : centralCanalSnapshot?.synergyTier === 'quadruple'
                        ? 'هم‌افزایی چهارگانه'
                        : centralCanalSnapshot?.synergyTier === 'triple'
                          ? 'هم‌افزایی سه‌گانه'
                          : centralCanalSnapshot?.synergyTier === 'double'
                            ? 'هم‌افزایی دوگانه'
                            : 'موج دوم فعال'
                  : `موج دوم — مرحله ۶ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isCanalConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  حفر و شکل‌دهی کانال آب فیروزه‌ای دور میدان مرکزی با لبه‌های سنگی تراش‌خورده؛ با
                  هم‌ترازی با هر ۵ لایه موج نخست، هم‌افزایی شش‌گانه ×۱٫۵۲ فعال می‌شود.
                </p>

                {!isCameraConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-3 py-2 text-[11px] font-bold text-cyan-200">
                    <Lock className="h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا موج نخست (دوربین مداری هوشمند شهر — فاز ۵) را تکمیل کنید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_CENTRAL_CANAL_COST.gold}
                  energyCost={SKY_ISLAND_CENTRAL_CANAL_COST.energy}
                  manaCost={SKY_ISLAND_CENTRAL_CANAL_COST.manaStones}
                  hasGold={hasEnoughCanalGold}
                  hasEnergy={hasEnoughCanalEnergy}
                  hasMana={hasEnoughCanalMana}
                />

                <button
                  type="button"
                  disabled={!canConstructCanal}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructCentralCanal?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructCanal
                      ? 'cursor-pointer bg-gradient-to-l from-cyan-300 to-teal-400 text-slate-950 shadow-lg hover:from-cyan-200 hover:to-teal-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>حفر کانال حلقوی مرکزی</span>
                </button>
              </div>
            ) : (
              centralCanalSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <SkyIslandIntegrityCard
                      labelFa="بندکشی سنگی کانال"
                      percent={centralCanalSnapshot.stoneSealPercent}
                      isCritical={centralCanalSnapshot.isCriticalSeal}
                      needsAction={centralCanalSnapshot.needsSealRepair}
                      actionLabelFa="ترمیم بندکشی"
                      onAction={onRepairCentralCanalSeal}
                      barClassName="bg-cyan-400"
                      borderClassName="border-cyan-400/35"
                      buttonClassName="border-cyan-400/45 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30"
                    />

                    <div className="rounded-xl border border-teal-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده کانال و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-cyan-200">
                        {Math.round(centralCanalSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {centralCanalSnapshot.synergyTier === 'sextuple'
                          ? ' (×۱٫۵۲)'
                          : centralCanalSnapshot.synergyTier === 'quintuple'
                            ? ' (×۱٫۴)'
                            : centralCanalSnapshot.synergyTier === 'quadruple'
                              ? ' (×۱٫۳)'
                              : centralCanalSnapshot.synergyTier === 'triple'
                                ? ' (×۱٫۲)'
                                : centralCanalSnapshot.synergyTier === 'double'
                                  ? ' (×۱٫۱)'
                                  : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {centralCanalSnapshot.synergyActive
                          ? centralCanalSnapshot.synergyLabelFa
                          : `عرض ${centralCanalSnapshot.canalWidthMeters.toLocaleString('fa-IR')}م · عمق ${centralCanalSnapshot.basinDepthMeters.toLocaleString('fa-IR')}م`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {centralCanalSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(centralCanalSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {centralCanalSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(centralCanalSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {centralCanalSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(centralCanalSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {centralCanalSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(centralCanalSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 3-State Central Canal Tactical Selector */}
                  <div className="grid grid-cols-1 gap-2">
                    {CENTRAL_CANAL_MODE_ORDER.map((modeId) => {
                      const preset = CENTRAL_CANAL_MODE_PRESETS[modeId];
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0) +
                        (orbitalCameraSnapshot?.cameraMode === preset.synergyCameraMode ? 1 : 0);

                      return (
                        <SkyIslandModeOptionButton
                          key={modeId}
                          titleFa={preset.titleFa}
                          descriptionFa={preset.descriptionFa}
                          deltaLabelFa={
                            preset.stoneSealDeltaPerTick > 0
                              ? `بازیابی +${fmtFa(preset.stoneSealDeltaPerTick)}٪`
                              : `فرسایش ${fmtFa(Math.abs(preset.stoneSealDeltaPerTick))}٪`
                          }
                          isPositiveDelta={preset.stoneSealDeltaPerTick > 0}
                          isSelected={centralCanalSnapshot.canalMode === modeId}
                          badgeFa={
                            matchesCount === 5
                              ? 'شش‌گانه'
                              : matchesCount === 4
                                ? 'پنج‌گانه'
                                : matchesCount >= 1
                                  ? 'هم‌افزا'
                                  : null
                          }
                          badgeClassName={
                            matchesCount === 5
                              ? 'bg-amber-500/25 text-amber-200'
                              : matchesCount === 4
                                ? 'bg-sky-500/20 text-sky-200'
                                : 'bg-cyan-500/15 text-cyan-200'
                          }
                          selectedClassName="border-cyan-400 bg-cyan-500/15"
                          selectedIconClassName="border-cyan-300/60 bg-cyan-500/20 text-cyan-200"
                          hoverClassName="hover:border-cyan-500/40"
                          Icon={CANAL_MODE_ICONS[modeId]}
                          onSelect={() => onChangeCentralCanalMode?.(modeId)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 137: Stylized Water Shader (Wave 2) */}
          <section
            aria-label="شیدر آب استایلیزه سبک"
            className="space-y-3 rounded-2xl border border-sky-400/45 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-sky-200 sm:text-sm">
                  شیدر آب استایلیزه سبک
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isWaterConstructed
                    ? stylizedWaterSnapshot?.synergyTier === 'septuple'
                      ? 'border border-amber-400/60 bg-amber-500/25 text-amber-100'
                      : stylizedWaterSnapshot?.synergyActive
                        ? 'border border-sky-400/50 bg-sky-500/20 text-sky-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-sky-400/40 bg-sky-500/15 text-sky-200'
                }`}
              >
                {isWaterConstructed
                  ? stylizedWaterSnapshot?.synergyTier === 'septuple'
                    ? 'هم‌افزایی هفت‌گانه'
                    : stylizedWaterSnapshot?.synergyTier === 'sextuple'
                      ? 'هم‌افزایی شش‌گانه'
                      : stylizedWaterSnapshot?.synergyTier === 'quintuple'
                        ? 'هم‌افزایی پنج‌گانه'
                        : stylizedWaterSnapshot?.synergyTier === 'quadruple'
                          ? 'هم‌افزایی چهارگانه'
                          : stylizedWaterSnapshot?.synergyTier === 'triple'
                            ? 'هم‌افزایی سه‌گانه'
                            : stylizedWaterSnapshot?.synergyTier === 'double'
                              ? 'هم‌افزایی دوگانه'
                              : 'امواج فعال'
                  : `موج دوم — مرحله ۷ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isWaterConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  امواج نرم فیروزه‌ای، گرادیان عمق آبی و خط کف سفید در لبه‌های ساحل کانال بدون فشار
                  بر سخت‌افزار؛ با هم‌ترازی با هر ۶ لایه پیشین، هم‌افزایی هفت‌گانه ×۱٫۶ فعال می‌شود.
                </p>

                {!isCanalConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-950/40 px-3 py-2 text-[11px] font-bold text-sky-200">
                    <Lock className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا هندسه کانال حلقوی مرکزی (فاز ۶) را حفر و پرآب کنید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_WATER_SHADER_COST.gold}
                  energyCost={SKY_ISLAND_WATER_SHADER_COST.energy}
                  manaCost={SKY_ISLAND_WATER_SHADER_COST.manaStones}
                  hasGold={hasEnoughWaterGold}
                  hasEnergy={hasEnoughWaterEnergy}
                  hasMana={hasEnoughWaterMana}
                />

                <button
                  type="button"
                  disabled={!canConstructWater}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructStylizedWater?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructWater
                      ? 'cursor-pointer bg-gradient-to-l from-sky-300 to-cyan-400 text-slate-950 shadow-lg hover:from-sky-200 hover:to-cyan-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>فعال‌سازی امواج و کف ساحل</span>
                </button>
              </div>
            ) : (
              stylizedWaterSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <SkyIslandIntegrityCard
                      labelFa="شفافیت سطح و کف ساحل"
                      percent={stylizedWaterSnapshot.surfaceClarityPercent}
                      isCritical={stylizedWaterSnapshot.isCriticalClarity}
                      needsAction={stylizedWaterSnapshot.needsClarification}
                      actionLabelFa="پالایش سطح آب"
                      onAction={onClarifyStylizedWaterSurface}
                      barClassName="bg-sky-400"
                      borderClassName="border-sky-400/35"
                      buttonClassName="border-sky-400/45 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30"
                    />

                    <div className="rounded-xl border border-sky-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده امواج و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-sky-200">
                        {Math.round(stylizedWaterSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {stylizedWaterSnapshot.synergyTier === 'septuple'
                          ? ' (×۱٫۶)'
                          : stylizedWaterSnapshot.synergyTier === 'sextuple'
                            ? ' (×۱٫۴۸)'
                            : stylizedWaterSnapshot.synergyTier === 'quintuple'
                              ? ' (×۱٫۳۸)'
                              : stylizedWaterSnapshot.synergyTier === 'quadruple'
                                ? ' (×۱٫۲۸)'
                                : stylizedWaterSnapshot.synergyTier === 'triple'
                                  ? ' (×۱٫۱۸)'
                                  : stylizedWaterSnapshot.synergyTier === 'double'
                                    ? ' (×۱٫۰۸)'
                                    : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {stylizedWaterSnapshot.synergyActive
                          ? stylizedWaterSnapshot.synergyLabelFa
                          : `ارتفاع موج ${stylizedWaterSnapshot.waveAmplitude.toLocaleString('fa-IR')} · کف ${Math.round(stylizedWaterSnapshot.foamWidth * 100).toLocaleString('fa-IR')}٪`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {stylizedWaterSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(stylizedWaterSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {stylizedWaterSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(stylizedWaterSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {stylizedWaterSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(stylizedWaterSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {stylizedWaterSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(stylizedWaterSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {STYLIZED_WATER_MODE_ORDER.map((modeId) => {
                      const preset = STYLIZED_WATER_MODE_PRESETS[modeId];
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0) +
                        (orbitalCameraSnapshot?.cameraMode === preset.synergyCameraMode ? 1 : 0) +
                        (centralCanalSnapshot?.canalMode === preset.synergyCanalMode ? 1 : 0);

                      return (
                        <SkyIslandModeOptionButton
                          key={modeId}
                          titleFa={preset.titleFa}
                          descriptionFa={preset.descriptionFa}
                          deltaLabelFa={
                            preset.surfaceClarityDeltaPerTick > 0
                              ? `پالایش +${fmtFa(preset.surfaceClarityDeltaPerTick)}٪`
                              : `فرسایش ${fmtFa(Math.abs(preset.surfaceClarityDeltaPerTick))}٪`
                          }
                          isPositiveDelta={preset.surfaceClarityDeltaPerTick > 0}
                          isSelected={stylizedWaterSnapshot.waterMode === modeId}
                          badgeFa={
                            matchesCount === 6
                              ? 'هفت‌گانه'
                              : matchesCount === 5
                                ? 'شش‌گانه'
                                : matchesCount >= 1
                                  ? 'هم‌افزا'
                                  : null
                          }
                          badgeClassName={
                            matchesCount === 6
                              ? 'bg-amber-500/25 text-amber-200'
                              : matchesCount === 5
                                ? 'bg-sky-500/20 text-sky-200'
                                : 'bg-cyan-500/15 text-cyan-200'
                          }
                          selectedClassName="border-sky-400 bg-sky-500/15"
                          selectedIconClassName="border-sky-300/60 bg-sky-500/20 text-sky-200"
                          hoverClassName="hover:border-sky-500/40"
                          Icon={WATER_MODE_ICONS[modeId]}
                          onSelect={() => onChangeStylizedWaterMode?.(modeId)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* PHASE 138: Arched Canal Bridges (Wave 2) */}
          <section
            aria-label="پل‌های قوسی روی کانال"
            className="space-y-3 rounded-2xl border border-amber-400/45 bg-slate-900/80 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                  <Landmark className="h-4 w-4" aria-hidden="true" />
                </span>
                <h3 className="text-xs font-black text-amber-200 sm:text-sm">
                  پل‌های قوسی روی کانال
                </h3>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isBridgesConstructed
                    ? archedBridgesSnapshot?.synergyTier === 'octuple'
                      ? 'border border-amber-300/70 bg-amber-500/25 text-amber-100'
                      : archedBridgesSnapshot?.synergyActive
                        ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-amber-400/40 bg-amber-500/15 text-amber-200'
                }`}
              >
                {isBridgesConstructed
                  ? archedBridgesSnapshot?.synergyActive
                    ? archedBridgesSnapshot.synergyTier === 'octuple'
                      ? 'هم‌افزایی هشت‌گانه'
                      : `هم‌افزایی ${fmtFa(archedBridgesSnapshot.synergyMatchCount + 1)}گانه`
                    : 'پل‌ها فعال'
                  : `موج دوم — مرحله ۸ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isBridgesConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  ساخت ۴ پل قوسی اصلی و ۴ پل فرعی با نرده‌های سنگی و پله‌های ورودی برای اتصال میدان
                  مرکزی به رینگ بیرونی؛ با هم‌ترازی با ۷ لایه پیشین، هم‌افزایی هشت‌گانه ×۱٫۶۸ فعال می‌شود.
                </p>

                {!isWaterConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-bold text-amber-200">
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا شیدر آب استایلیزه سبک (فاز ۷) را فعال کنید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_ARCHED_BRIDGES_COST.gold}
                  energyCost={SKY_ISLAND_ARCHED_BRIDGES_COST.energy}
                  manaCost={SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones}
                  hasGold={hasEnoughBridgesGold}
                  hasEnergy={hasEnoughBridgesEnergy}
                  hasMana={hasEnoughBridgesMana}
                />

                <button
                  type="button"
                  disabled={!canConstructBridges}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructArchedBridges?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructBridges
                      ? 'cursor-pointer bg-gradient-to-l from-amber-300 to-yellow-400 text-slate-950 shadow-lg hover:from-amber-200 hover:to-yellow-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>احداث پل‌های قوسی روی کانال</span>
                </button>
              </div>
            ) : (
              archedBridgesSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <SkyIslandIntegrityCard
                      labelFa="سلامت مصالح و نرده‌های سنگی"
                      percent={archedBridgesSnapshot.masonryIntegrityPercent}
                      isCritical={archedBridgesSnapshot.isCriticalMasonry}
                      needsAction={archedBridgesSnapshot.needsRepair}
                      actionLabelFa="مرمت مصالح پل‌ها"
                      onAction={onRepairArchedBridgesMasonry}
                      barClassName="bg-amber-400"
                      borderClassName="border-amber-400/35"
                      buttonClassName="border-amber-400/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30"
                    />

                    <div className="rounded-xl border border-amber-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده پل‌ها و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-amber-200">
                        {Math.round(archedBridgesSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {archedBridgesSnapshot.synergyActive
                          ? ` (×${archedBridgesSnapshot.synergyMultiplier.toLocaleString('fa-IR')})`
                          : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {archedBridgesSnapshot.synergyActive
                          ? archedBridgesSnapshot.synergyLabelFa
                          : `${fmtFa(archedBridgesSnapshot.mainBridgeCount)} پل اصلی · ${fmtFa(archedBridgesSnapshot.secondaryBridgeCount)} پل فرعی`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {archedBridgesSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(archedBridgesSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {archedBridgesSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(archedBridgesSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {archedBridgesSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(archedBridgesSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {archedBridgesSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(archedBridgesSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {ARCHED_BRIDGES_MODE_ORDER.map((modeId) => {
                      const preset = ARCHED_BRIDGES_MODE_PRESETS[modeId];
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0) +
                        (orbitalCameraSnapshot?.cameraMode === preset.synergyCameraMode ? 1 : 0) +
                        (centralCanalSnapshot?.canalMode === preset.synergyCanalMode ? 1 : 0) +
                        (stylizedWaterSnapshot?.waterMode === preset.synergyWaterMode ? 1 : 0);

                      return (
                        <SkyIslandModeOptionButton
                          key={modeId}
                          titleFa={preset.titleFa}
                          descriptionFa={preset.descriptionFa}
                          deltaLabelFa={
                            preset.masonryDeltaPerTick > 0
                              ? `مرمت +${fmtFa(preset.masonryDeltaPerTick)}٪`
                              : `فرسایش ${fmtFa(Math.abs(preset.masonryDeltaPerTick))}٪`
                          }
                          isPositiveDelta={preset.masonryDeltaPerTick > 0}
                          isSelected={archedBridgesSnapshot.bridgesMode === modeId}
                          badgeFa={
                            matchesCount === 7
                              ? 'هشت‌گانه'
                              : matchesCount === 6
                                ? 'هفت‌گانه'
                                : matchesCount >= 1
                                  ? 'هم‌افزا'
                                  : null
                          }
                          badgeClassName={
                            matchesCount === 7
                              ? 'bg-amber-500/25 text-amber-200'
                              : matchesCount === 6
                                ? 'bg-sky-500/20 text-sky-200'
                                : 'bg-cyan-500/15 text-cyan-200'
                          }
                          selectedClassName="border-amber-400 bg-amber-500/15"
                          selectedIconClassName="border-amber-300/60 bg-amber-500/20 text-amber-200"
                          hoverClassName="hover:border-amber-500/40"
                          Icon={BRIDGES_MODE_ICONS[modeId]}
                          onSelect={() => onChangeArchedBridgesMode?.(modeId)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* Phase 139 (Roadmap 4 — Phase 9/50, Wave 2): Sky Bridge Connectors */}
          <section
            aria-label="پل‌های معلق جزایر اقماری"
            className="space-y-3 rounded-2xl border border-teal-400/35 bg-gradient-to-b from-teal-950/40 via-slate-900/80 to-slate-950/90 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-400/45 bg-teal-500/15 text-teal-200">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-black text-teal-100 sm:text-sm">
                    پل‌های معلق جزایر اقماری
                  </h3>
                  <p className="text-[10px] text-teal-200/80">
                    پل‌های نورانی و سنگی با نرده فیروزه‌ای متصل‌کننده سیتادل به جزایر اطراف
                  </p>
                </div>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isSkyBridgesConstructed
                    ? skyBridgesSnapshot?.synergyTier === 'nonuple'
                      ? 'border border-teal-300/70 bg-teal-500/25 text-teal-100'
                      : skyBridgesSnapshot?.synergyActive
                        ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-teal-400/40 bg-teal-500/15 text-teal-200'
                }`}
              >
                {isSkyBridgesConstructed
                  ? skyBridgesSnapshot?.synergyActive
                    ? skyBridgesSnapshot.synergyTier === 'nonuple'
                      ? 'هم‌افزایی نه‌گانه'
                      : `هم‌افزایی ${fmtFa(skyBridgesSnapshot.synergyMatchCount + 1)}گانه`
                    : 'پل‌های معلق فعال'
                  : `موج دوم — مرحله ۹ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isSkyBridgesConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  احداث ۶ پل معلق سنگی و نورانی با نرده‌های فیروزه‌ای برای پیوند جزیره اصلی به
                  جزیره‌های اقماری اطراف؛ با هم‌ترازی با ۸ لایه پیشین، هم‌افزایی نه‌گانه ×۱٫۷۸ فعال
                  می‌شود.
                </p>

                {!isBridgesConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-bold text-amber-200">
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا پل‌های قوسی روی کانال (فاز ۸) را احداث کنید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_SKY_BRIDGES_COST.gold}
                  energyCost={SKY_ISLAND_SKY_BRIDGES_COST.energy}
                  manaCost={SKY_ISLAND_SKY_BRIDGES_COST.manaStones}
                  hasGold={hasEnoughSkyBridgesGold}
                  hasEnergy={hasEnoughSkyBridgesEnergy}
                  hasMana={hasEnoughSkyBridgesMana}
                />

                <button
                  type="button"
                  disabled={!canConstructSkyBridges}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructSkyBridges?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructSkyBridges
                      ? 'cursor-pointer bg-gradient-to-l from-teal-300 to-cyan-400 text-slate-950 shadow-lg hover:from-teal-200 hover:to-cyan-300 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>احداث پل‌های معلق جزایر اقماری</span>
                </button>
              </div>
            ) : (
              skyBridgesSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <SkyIslandIntegrityCard
                      labelFa="کشش مهارها و پایه‌های فیروزه‌ای"
                      percent={skyBridgesSnapshot.cableTensionPercent}
                      isCritical={skyBridgesSnapshot.isCriticalTension}
                      needsAction={skyBridgesSnapshot.needsRetension}
                      actionLabelFa="تنظیم کشش پل‌های معلق"
                      onAction={onRepairSkyBridges}
                      barClassName="bg-teal-400"
                      borderClassName="border-teal-400/35"
                      buttonClassName="border-teal-400/45 bg-teal-500/20 text-teal-100 hover:bg-teal-500/30"
                    />

                    <div className="rounded-xl border border-teal-400/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده پل‌های معلق و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-teal-200">
                        {Math.round(skyBridgesSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {skyBridgesSnapshot.synergyActive
                          ? ` (×${skyBridgesSnapshot.synergyMultiplier.toLocaleString('fa-IR')})`
                          : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {skyBridgesSnapshot.synergyActive
                          ? skyBridgesSnapshot.synergyLabelFa
                          : `${fmtFa(skyBridgesSnapshot.connectedIsletCount)} جزیره اقماری متصل`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {skyBridgesSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(skyBridgesSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {skyBridgesSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(skyBridgesSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {skyBridgesSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(skyBridgesSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {skyBridgesSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(skyBridgesSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {SKY_BRIDGE_CONNECTORS_MODE_ORDER.map((modeId) => {
                      const preset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS[modeId];
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0) +
                        (orbitalCameraSnapshot?.cameraMode === preset.synergyCameraMode ? 1 : 0) +
                        (centralCanalSnapshot?.canalMode === preset.synergyCanalMode ? 1 : 0) +
                        (stylizedWaterSnapshot?.waterMode === preset.synergyWaterMode ? 1 : 0) +
                        (archedBridgesSnapshot?.bridgesMode === preset.synergyArchedBridgesMode
                          ? 1
                          : 0);

                      return (
                        <SkyIslandModeOptionButton
                          key={modeId}
                          titleFa={preset.titleFa}
                          descriptionFa={preset.descriptionFa}
                          deltaLabelFa={
                            preset.tensionDeltaPerTick > 0
                              ? `تنظیم +${fmtFa(preset.tensionDeltaPerTick)}٪`
                              : `فرسایش ${fmtFa(Math.abs(preset.tensionDeltaPerTick))}٪`
                          }
                          isPositiveDelta={preset.tensionDeltaPerTick > 0}
                          isSelected={skyBridgesSnapshot.skyBridgesMode === modeId}
                          badgeFa={
                            matchesCount === 8
                              ? 'نه‌گانه'
                              : matchesCount === 7
                                ? 'هشت‌گانه'
                                : matchesCount >= 1
                                  ? 'هم‌افزا'
                                  : null
                          }
                          badgeClassName={
                            matchesCount === 8
                              ? 'bg-teal-500/25 text-teal-100'
                              : matchesCount === 7
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-cyan-500/15 text-cyan-200'
                          }
                          selectedClassName="border-teal-400 bg-teal-500/15"
                          selectedIconClassName="border-teal-300/60 bg-teal-500/20 text-teal-200"
                          hoverClassName="hover:border-teal-500/40"
                          Icon={SKY_BRIDGES_MODE_ICONS[modeId]}
                          onSelect={() => onChangeSkyBridgesMode?.(modeId)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>

          {/* Phase 140 (Roadmap 4 — Phase 10/50, Wave 2 Finale): Water Feature Particles */}
          <section
            aria-label="فواره‌ها و آبشارهای تزئینی"
            className="space-y-3 rounded-2xl border border-cyan-300/40 bg-gradient-to-b from-cyan-950/45 via-slate-900/80 to-slate-950/90 p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-300/45 bg-cyan-500/15 text-cyan-200">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-xs font-black text-cyan-100 sm:text-sm">
                    فواره‌ها و آبشارهای تزئینی
                  </h3>
                  <p className="text-[10px] text-cyan-200/80">
                    چهار فواره قوسی میدان مرکزی و چهار آبشار لبه جزیره با ذرات سبک
                  </p>
                </div>
              </div>
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isParticlesConstructed
                    ? waterParticlesSnapshot?.synergyTier === 'decuple'
                      ? 'border border-cyan-300/75 bg-cyan-500/25 text-cyan-100'
                      : waterParticlesSnapshot?.synergyActive
                        ? 'border border-teal-400/50 bg-teal-500/20 text-teal-100'
                        : 'bg-emerald-500/20 text-emerald-200'
                    : 'border border-cyan-300/40 bg-cyan-500/15 text-cyan-100'
                }`}
              >
                {isParticlesConstructed
                  ? waterParticlesSnapshot?.synergyActive
                    ? waterParticlesSnapshot.synergyTier === 'decuple'
                      ? 'هم‌افزایی ده‌گانه'
                      : `هم‌افزایی ${fmtFa(waterParticlesSnapshot.synergyMatchCount + 1)}گانه`
                    : 'پایان موج دوم فعال'
                  : `پایان موج دوم — مرحله ۱۰ از ${fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)}`}
              </span>
            </div>

            {!isParticlesConstructed ? (
              <div className="space-y-3">
                <p className="text-xs leading-5 text-slate-300">
                  فعال‌سازی ۴ فواره میدان مرکزی و ۴ آبشار پیرامونی لبه جزیره برای پایان موج دوم؛ با
                  هم‌ترازی با ۹ لایه پیشین، هم‌افزایی ده‌گانه ×۱٫۸۸ آزاد می‌شود.
                </p>

                {!isSkyBridgesConstructed && (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-[11px] font-bold text-amber-200">
                    <Lock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span>پیش‌نیاز: ابتدا پل‌های معلق جزایر اقماری (فاز ۹) را احداث کنید.</span>
                  </div>
                )}

                <SkyIslandCostGrid
                  goldCost={SKY_ISLAND_WATER_PARTICLES_COST.gold}
                  energyCost={SKY_ISLAND_WATER_PARTICLES_COST.energy}
                  manaCost={SKY_ISLAND_WATER_PARTICLES_COST.manaStones}
                  hasGold={hasEnoughParticlesGold}
                  hasEnergy={hasEnoughParticlesEnergy}
                  hasMana={hasEnoughParticlesMana}
                />

                <button
                  type="button"
                  disabled={!canConstructParticles}
                  onClick={(e) => {
                    e.stopPropagation();
                    onConstructWaterParticles?.();
                  }}
                  className={`min-h-[46px] w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition sm:text-sm ${
                    canConstructParticles
                      ? 'cursor-pointer bg-gradient-to-l from-cyan-300 to-teal-300 text-slate-950 shadow-lg hover:from-cyan-200 hover:to-teal-200 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-700 bg-slate-800/80 text-slate-400'
                  }`}
                >
                  <Hammer className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>احداث فواره‌ها و آبشارهای تزئینی</span>
                </button>
              </div>
            ) : (
              waterParticlesSnapshot && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <SkyIslandIntegrityCard
                      labelFa="شفافیت نازل‌ها و آبشارها"
                      percent={waterParticlesSnapshot.nozzleClarityPercent}
                      isCritical={waterParticlesSnapshot.isCriticalNozzle}
                      needsAction={waterParticlesSnapshot.needsService}
                      actionLabelFa="پاک‌سازی نازل‌ها"
                      onAction={onServiceWaterParticles}
                      barClassName="bg-cyan-400"
                      borderClassName="border-cyan-300/35"
                      buttonClassName="border-cyan-300/45 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30"
                    />

                    <div className="rounded-xl border border-cyan-300/30 bg-slate-950/70 p-2.5">
                      <div className="text-[10px] font-bold text-slate-300">بازده فواره‌ها و هم‌افزایی</div>
                      <div className="mt-0.5 text-base font-black tabular-nums text-cyan-200">
                        {Math.round(waterParticlesSnapshot.efficiencyFactor * 100).toLocaleString('fa-IR')}٪
                        {waterParticlesSnapshot.synergyActive
                          ? ` (×${waterParticlesSnapshot.synergyMultiplier.toLocaleString('fa-IR')})`
                          : ''}
                      </div>
                      <div className="mt-1 text-[10px] leading-4 text-slate-300">
                        {waterParticlesSnapshot.synergyActive
                          ? waterParticlesSnapshot.synergyLabelFa
                          : `${fmtFa(waterParticlesSnapshot.fountainJetCount)} فواره · ${fmtFa(waterParticlesSnapshot.waterfallStreamCount)} آبشار`}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] font-bold">
                        {waterParticlesSnapshot.energyBonusPercent > 0 && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-cyan-200">
                            +{fmtFa(waterParticlesSnapshot.energyBonusPercent)}٪ انرژی
                          </span>
                        )}
                        {waterParticlesSnapshot.tradeBonusPercent > 0 && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                            +{fmtFa(waterParticlesSnapshot.tradeBonusPercent)}٪ تجارت
                          </span>
                        )}
                        {waterParticlesSnapshot.wisdomBonusPercent > 0 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-200">
                            +{fmtFa(waterParticlesSnapshot.wisdomBonusPercent)}٪ خرد
                          </span>
                        )}
                        {waterParticlesSnapshot.resilienceBonusPercent > 0 && (
                          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-200">
                            +{fmtFa(waterParticlesSnapshot.resilienceBonusPercent)}٪ آرامش
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {WATER_FEATURE_PARTICLES_MODE_ORDER.map((modeId) => {
                      const preset = WATER_FEATURE_PARTICLES_MODE_PRESETS[modeId];
                      const matchesCount =
                        (coreState.altitudeMode === preset.synergyAltitudeMode ? 1 : 0) +
                        (satelliteSnapshot?.clusterMode === preset.synergySatelliteMode ? 1 : 0) +
                        (daylightSnapshot?.daylightMode === preset.synergyDaylightMode ? 1 : 0) +
                        (cloudsSnapshot?.cloudsMode === preset.synergyCloudsMode ? 1 : 0) +
                        (orbitalCameraSnapshot?.cameraMode === preset.synergyCameraMode ? 1 : 0) +
                        (centralCanalSnapshot?.canalMode === preset.synergyCanalMode ? 1 : 0) +
                        (stylizedWaterSnapshot?.waterMode === preset.synergyWaterMode ? 1 : 0) +
                        (archedBridgesSnapshot?.bridgesMode === preset.synergyArchedBridgesMode
                          ? 1
                          : 0) +
                        (skyBridgesSnapshot?.skyBridgesMode === preset.synergySkyBridgesMode
                          ? 1
                          : 0);

                      return (
                        <SkyIslandModeOptionButton
                          key={modeId}
                          titleFa={preset.titleFa}
                          descriptionFa={preset.descriptionFa}
                          deltaLabelFa={
                            preset.nozzleDeltaPerTick > 0
                              ? `پاک‌سازی +${fmtFa(preset.nozzleDeltaPerTick)}٪`
                              : `رسوب ${fmtFa(Math.abs(preset.nozzleDeltaPerTick))}٪`
                          }
                          isPositiveDelta={preset.nozzleDeltaPerTick > 0}
                          isSelected={waterParticlesSnapshot.particlesMode === modeId}
                          badgeFa={
                            matchesCount === 9
                              ? 'ده‌گانه'
                              : matchesCount === 8
                                ? 'نه‌گانه'
                                : matchesCount >= 1
                                  ? 'هم‌افزا'
                                  : null
                          }
                          badgeClassName={
                            matchesCount === 9
                              ? 'bg-cyan-500/25 text-cyan-100'
                              : matchesCount === 8
                                ? 'bg-amber-500/20 text-amber-200'
                                : 'bg-teal-500/15 text-teal-200'
                          }
                          selectedClassName="border-cyan-300 bg-cyan-500/15"
                          selectedIconClassName="border-cyan-300/60 bg-cyan-500/20 text-cyan-200"
                          hoverClassName="hover:border-cyan-400/40"
                          Icon={WATER_PARTICLES_MODE_ICONS[modeId]}
                          onSelect={() => onChangeWaterParticlesMode?.(modeId)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </section>
        </div>
      )}

      {coreState.isConstructed && (
        <div className="space-y-4">
          <SkyIslandWaves3To4Panel
            saveId={saveId}
            saveLike={{ houseUpgradeLevel: mainHouseLevel, gold, manaStones, planet: { level: mainHouseLevel, resources: { energy } } }}
            wave2CompletedCount={waterParticlesState?.isConstructed ? 10 : skyBridgesState?.isConstructed ? 9 : archedBridgesState?.isConstructed ? 8 : stylizedWaterState?.isConstructed ? 7 : centralCanalState?.isConstructed ? 6 : orbitalCameraState?.isConstructed ? 5 : cloudsState?.isConstructed ? 4 : daylightState?.isConstructed ? 3 : satelliteState?.isConstructed ? 2 : 1}
          />
          <SkyIslandWaves5To6Panel
            saveId={saveId}
            saveLike={{ houseUpgradeLevel: mainHouseLevel, gold, manaStones, planet: { level: mainHouseLevel, resources: { energy } } }}
            priorWavesCompletedCount={waterParticlesState?.isConstructed ? 10 : skyBridgesState?.isConstructed ? 9 : archedBridgesState?.isConstructed ? 8 : stylizedWaterState?.isConstructed ? 7 : centralCanalState?.isConstructed ? 6 : orbitalCameraState?.isConstructed ? 5 : cloudsState?.isConstructed ? 4 : daylightState?.isConstructed ? 3 : satelliteState?.isConstructed ? 2 : 1}
          />
          <SkyIslandWaves7To8Panel
            saveId={saveId}
            saveLike={{ houseUpgradeLevel: mainHouseLevel, gold, manaStones, planet: { level: mainHouseLevel, resources: { energy } } }}
            priorWavesCompletedCount={waterParticlesState?.isConstructed ? 10 : skyBridgesState?.isConstructed ? 9 : archedBridgesState?.isConstructed ? 8 : stylizedWaterState?.isConstructed ? 7 : centralCanalState?.isConstructed ? 6 : orbitalCameraState?.isConstructed ? 5 : cloudsState?.isConstructed ? 4 : daylightState?.isConstructed ? 3 : satelliteState?.isConstructed ? 2 : 1}
          />
          <SkyIslandWaves9To10Panel
            saveId={saveId}
            saveLike={{ houseUpgradeLevel: mainHouseLevel, gold, manaStones, planet: { level: mainHouseLevel, resources: { energy } } }}
            priorWavesCompletedCount={waterParticlesState?.isConstructed ? 10 : skyBridgesState?.isConstructed ? 9 : archedBridgesState?.isConstructed ? 8 : stylizedWaterState?.isConstructed ? 7 : centralCanalState?.isConstructed ? 6 : orbitalCameraState?.isConstructed ? 5 : cloudsState?.isConstructed ? 4 : daylightState?.isConstructed ? 3 : satelliteState?.isConstructed ? 2 : 1}
          />
        </div>
      )}

      {/* 50-Phase Sky Island Roadmap Preview */}
      <section
        aria-label="مسیر توسعه شهر جزیره شناور"
        className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-900/65 p-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black text-slate-100 sm:text-sm">
            مسیر تکامل جزیره شناور
          </h3>
          <span className="rounded-lg bg-cyan-500/20 px-2 py-0.5 text-[11px] font-bold tabular-nums text-cyan-200">
            مرحله {fmtFa(SKY_ISLAND_ROADMAP_CURRENT_PHASE)} از {fmtFa(SKY_ISLAND_ROADMAP_TOTAL_PHASES)} فعال (تکمیل کامل نقشه راه ۴)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-l from-cyan-400 to-amber-300"
            style={{ width: `${Math.max(4, roadmapProgressPercent)}%` }}
          />
        </div>
        <div className="max-h-44 space-y-1.5 overflow-y-auto overscroll-contain pe-1">
          {SKY_ISLAND_DISTRICT_REGISTRY.map((district) => (
            <div
              key={district.id}
              className={`flex items-start justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                district.isActiveInCurrentBuild
                  ? 'border-cyan-400/50 bg-cyan-950/35'
                  : 'border-slate-800/80 bg-slate-950/50'
              }`}
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-extrabold text-slate-100">
                  {district.titleFa}
                </div>
                <div className="mt-0.5 text-[10px] leading-4 text-slate-400">
                  {district.subtitleFa}
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  district.isActiveInCurrentBuild
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {district.isActiveInCurrentBuild
                  ? 'فعال'
                  : `فاز ${fmtFa(district.phaseStart)}–${fmtFa(district.phaseEnd)}`}
              </span>
            </div>
          ))}
        </div>
      </section>
    </ResponsiveModalShell>
  );
};

/**
 * TakvinGenesisAI (Pack 6-B) — Workshop Interior Micro-Simulation Engine
 *
 * - 100% pure, deterministic TypeScript; zero DOM/WebGL/eval dependencies.
 * - Strict Macro-to-Micro lazy zoom: when `focusedWorkshopId === null`,
 *   `step(dtSec)` performs literally ZERO calculations and returns `undefined`.
 * - Isolated Sub-Seed PRNG: `(baseSeed ^ 0x3b9aca07) >>> 0` (plus deterministic
 *   workshop hash on entry) so the core TakvinGenesisAI PRNG sequence and all
 *   prior deterministic tests remain 100% untouched.
 * - Zero `schemaVersion: 2` save bloat: worker state reconstructs deterministically
 *   from `(baseSeed, workshopId, buildingKind, workshopLevel, blueprints)`.
 * - Connects directly to `RaceWeaponDoctrineEngine.getBlueprintsForWorkshop(workshopType)`
 *   and executes each `craftingStages` entry across 5 normalized workstations.
 */

import { DeterministicPrng, clampFinite, sanitizeNonNegativeInt } from './prngAndSecurity';
import {
  WORKSHOP_FATIGUE_REST_THRESHOLD,
  WORKSHOP_FATIGUE_RESUME_THRESHOLD,
  WORKSHOP_INTERIOR_SUB_SEED_MASK,
  WORKSHOP_TYPES,
  type CraftingStageKey,
  type RaceWeaponBlueprint,
  type WorkshopExitSummary,
  type WorkshopInteriorSnapshot,
  type WorkshopStationKey,
  type WorkshopStationPoint,
  type WorkshopToolKey,
  type WorkshopType,
  type WorkshopWorkerStateKey,
} from './types';

export interface WorkshopInteriorInitOptions {
  readonly seed: number;
  readonly realmId: string;
}

/**
 * Normalized 2D workstation layout (`x: 0..1`, `y: 0..1`).
 * Kept cleanly separated for responsive mobile `aspect-[4/3]` display without overlap.
 */
export const DEFAULT_WORKSHOP_STATIONS: readonly WorkshopStationPoint[] = Object.freeze([
  Object.freeze({ stationKey: 'raw_storage', x: 0.17, y: 0.28 }),
  Object.freeze({ stationKey: 'primary_hearth', x: 0.5, y: 0.22 }),
  Object.freeze({ stationKey: 'craft_bench', x: 0.52, y: 0.6 }),
  Object.freeze({ stationKey: 'finishing_basin', x: 0.83, y: 0.36 }),
  Object.freeze({ stationKey: 'rest_stool', x: 0.18, y: 0.78 }),
]);

const STATION_INDEX_BY_KEY: Readonly<Record<WorkshopStationKey, number>> = Object.freeze({
  raw_storage: 0,
  primary_hearth: 1,
  craft_bench: 2,
  finishing_basin: 3,
  rest_stool: 4,
});

/**
 * Exact mapping of ALL real building and guild-workshop keys discovered in the
 * Takvin repository (`CityInspectableBuildingKind`, `ProfessionBuildingKey`,
 * `BUILDABLE_PROFESSION_WORKPLACE_KEYS`, `WorkshopDeviceId`, and aliases) to the
 * 4 canonical Pack 6-A workshop types.
 */
const BUILDING_TO_WORKSHOP_MAP: Readonly<Record<string, WorkshopType>> = Object.freeze({
  // Canonical identity keys
  smithy: 'smithy',
  alchemy_lab: 'alchemy_lab',
  dao_atelier: 'dao_atelier',
  arcane_loom: 'arcane_loom',

  // Smithy / Forge / Industry / Defense / Mining / Foundry
  blacksmith: 'smithy',
  forge: 'smithy',
  smith: 'smithy',
  foundry: 'smithy',
  smelter: 'smithy',
  workshop: 'smithy',
  craftsman_workshop: 'smithy',
  barracks: 'smithy',
  mine_shaft: 'smithy',
  hunter_guild: 'smithy',
  orbital_foundry: 'smithy',
  wall: 'smithy',

  // Alchemy Lab / Science / Fluids / Provisions / Bio
  lab: 'alchemy_lab',
  laboratory: 'alchemy_lab',
  healing_house: 'alchemy_lab',
  bakery: 'alchemy_lab',
  farm: 'alchemy_lab',
  water_mill: 'alchemy_lab',
  watermill: 'alchemy_lab',
  energy_reactor: 'alchemy_lab',
  bio_dome: 'alchemy_lab',

  // Dao Atelier / Academy / Governance / Origin Knowledge
  school: 'dao_atelier',
  academy: 'dao_atelier',
  university: 'dao_atelier',
  research_nexus: 'dao_atelier',
  town_hall: 'dao_atelier',
  house: 'dao_atelier',
  residential: 'dao_atelier',

  // Arcane Loom / Arts / Trade / Maritime
  arts_pavilion: 'arcane_loom',
  market: 'arcane_loom',
  fishing_dock: 'arcane_loom',
});

const STAGE_STATION_MAP: Readonly<Record<CraftingStageKey, WorkshopStationKey>> = Object.freeze({
  fetch_ore: 'raw_storage',
  smelt_furnace: 'primary_hearth',
  hammer_anvil: 'craft_bench',
  quench_blade: 'finishing_basin',
  inspect_finish: 'finishing_basin',

  gather_reagent: 'raw_storage',
  distill_essence: 'primary_hearth',
  infuse_crucible: 'craft_bench',
  stabilize_vial: 'finishing_basin',
  seal_finish: 'finishing_basin',

  align_node: 'raw_storage',
  carve_sigil: 'craft_bench',
  channel_origin: 'primary_hearth',
  harmonize_core: 'finishing_basin',

  spin_filament: 'raw_storage',
  weave_matrix: 'craft_bench',
  imbue_catalyst: 'primary_hearth',
  temper_frame: 'finishing_basin',
});

const STAGE_TOOL_MAP: Readonly<Record<CraftingStageKey, WorkshopToolKey>> = Object.freeze({
  fetch_ore: 'tool_ore_tongs',
  smelt_furnace: 'tool_ore_tongs',
  hammer_anvil: 'tool_forging_hammer',
  quench_blade: 'tool_quench_ladle',
  inspect_finish: 'tool_inspection_loupe',

  gather_reagent: 'tool_reagent_satchel',
  distill_essence: 'tool_distill_alembic',
  infuse_crucible: 'tool_crucible_stirrer',
  stabilize_vial: 'tool_seal_stamp',
  seal_finish: 'tool_seal_stamp',

  align_node: 'tool_node_compass',
  carve_sigil: 'tool_sigil_chisel',
  channel_origin: 'tool_origin_rod',
  harmonize_core: 'tool_tuning_fork',

  spin_filament: 'tool_filament_spindle',
  weave_matrix: 'tool_loom_shuttle',
  imbue_catalyst: 'tool_catalyst_brush',
  temper_frame: 'tool_frame_clamp',
});

const FALLBACK_STAGES_BY_TYPE: Readonly<Record<WorkshopType, readonly CraftingStageKey[]>> =
  Object.freeze({
    smithy: Object.freeze([
      'fetch_ore',
      'smelt_furnace',
      'hammer_anvil',
      'quench_blade',
      'inspect_finish',
    ] as const),
    alchemy_lab: Object.freeze([
      'gather_reagent',
      'distill_essence',
      'infuse_crucible',
      'stabilize_vial',
      'seal_finish',
    ] as const),
    dao_atelier: Object.freeze([
      'align_node',
      'carve_sigil',
      'channel_origin',
      'harmonize_core',
      'inspect_finish',
    ] as const),
    arcane_loom: Object.freeze([
      'spin_filament',
      'weave_matrix',
      'imbue_catalyst',
      'temper_frame',
      'inspect_finish',
    ] as const),
  });

function hashString32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Deterministically maps any real building/workshop key to one of the 4 canonical
 * Pack 6-A workshop types (`smithy | alchemy_lab | dao_atelier | arcane_loom`).
 * Unknown/future keys resolve via deterministic hash fallback (or `'smithy'` if blank).
 */
export function mapBuildingToWorkshopType(buildingKind: string | null | undefined): WorkshopType {
  if (typeof buildingKind !== 'string') return 'smithy';
  const normalized = buildingKind.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized.length === 0) return 'smithy';

  const exact = BUILDING_TO_WORKSHOP_MAP[normalized];
  if (exact) return exact;

  // Handle prefixed/suffixed plot IDs such as `hub_blacksmith`, `workplace_mine_shaft`
  const stripped = normalized
    .replace(/^(hub_|workplace_|building_|plot_)/, '')
    .replace(/(_\d+)$/, '');
  const strippedMatch = BUILDING_TO_WORKSHOP_MAP[stripped];
  if (strippedMatch) return strippedMatch;

  // Substring checks for known repository workshop identifiers
  if (
    normalized.includes('blacksmith') ||
    normalized.includes('forge') ||
    normalized.includes('smithy') ||
    normalized.includes('mine') ||
    normalized.includes('foundry')
  ) {
    return 'smithy';
  }
  if (
    normalized.includes('alchem') ||
    normalized.includes('lab') ||
    normalized.includes('healing') ||
    normalized.includes('mill')
  ) {
    return 'alchemy_lab';
  }
  if (
    normalized.includes('dao') ||
    normalized.includes('school') ||
    normalized.includes('academy') ||
    normalized.includes('univ')
  ) {
    return 'dao_atelier';
  }
  if (
    normalized.includes('loom') ||
    normalized.includes('arts') ||
    normalized.includes('market') ||
    normalized.includes('fish')
  ) {
    return 'arcane_loom';
  }

  // Deterministic hash fallback guarantees every future/unknown building enters safely
  return WORKSHOP_TYPES[hashString32(normalized) % WORKSHOP_TYPES.length] ?? 'smithy';
}

function makeFallbackBlueprint(workshopType: WorkshopType, realmId: string): RaceWeaponBlueprint {
  const stages = FALLBACK_STAGES_BY_TYPE[workshopType];
  return {
    doctrineId: `wpn_doc_${realmId}_fallback_${workshopType}`,
    factionId: `faction_${realmId}_0`,
    raceIndex: 0,
    weaponKey:
      workshopType === 'dao_atelier'
        ? 'wpn_origin_staff'
        : workshopType === 'alchemy_lab'
          ? 'wpn_dune_repeater'
          : workshopType === 'arcane_loom'
            ? 'wpn_zephyr_arbalest'
            : 'wpn_iran_shamshir',
    archetypeKey:
      workshopType === 'dao_atelier'
        ? 'dao_resonance'
        : workshopType === 'alchemy_lab'
          ? 'mechanical_light'
          : workshopType === 'arcane_loom'
            ? 'precision_ranged'
            : 'balanced_martial',
    materialKey: workshopType === 'dao_atelier' ? 'mat_origin_crystal' : 'mat_tempered_bronze',
    preferredSchool: workshopType === 'dao_atelier' ? 2 : workshopType === 'alchemy_lab' ? 0 : 1,
    culturalAffinity: 'maritime_trade',
    tier: 'standard',
    mythicForged: false,
    catalystKey: null,
    workshopType,
    craftingStages: stages,
    powerBudget: 100,
    damageRating: 28,
    rangeRating: 20,
    precisionRating: 24,
    resonanceRating: 18,
    totalPowerCost: 90,
    upkeepCost: 6,
    weaknessKey: 'weak_balanced_upkeep',
  };
}

function stationCoords(stationKey: WorkshopStationKey): WorkshopStationPoint {
  const idx = STATION_INDEX_BY_KEY[stationKey] ?? 0;
  return DEFAULT_WORKSHOP_STATIONS[idx];
}

function round4(value: number): number {
  return Math.round(clampFinite(value, 0, 1, 0) * 10000) / 10000;
}

export class WorkshopInteriorAiEngine {
  public readonly baseSeed: number;
  public readonly subSeed: number;
  public readonly realmId: string;

  private readonly prng: DeterministicPrng;

  private focusedWorkshopId: string | null = null;
  private buildingKind = '';
  private workshopType: WorkshopType = 'smithy';
  private workshopLevel = 1;
  private activeBlueprint: RaceWeaponBlueprint | null = null;
  private craftingStages: readonly CraftingStageKey[] = FALLBACK_STAGES_BY_TYPE.smithy;

  private skillLevel = 1;
  private fatigue = 0;
  private morale = 0.85;
  private posX = DEFAULT_WORKSHOP_STATIONS[0].x;
  private posY = DEFAULT_WORKSHOP_STATIONS[0].y;
  private currentStation: WorkshopStationKey = 'raw_storage';
  private targetStation: WorkshopStationKey = 'raw_storage';
  private currentStageIndex = 0;
  private currentStageKey: CraftingStageKey = 'fetch_ore';
  private stageProgress = 0;
  private overallProgress = 0;
  private toolInHandKey: WorkshopToolKey = 'tool_ore_tongs';
  private workerStateKey: WorkshopWorkerStateKey = 'working';
  private isResting = false;
  private completedItemsCount = 0;

  // Pre-allocated blueprint list slot for deterministic item cycling inside active workshop
  private activeBlueprints: readonly RaceWeaponBlueprint[] = [];
  private activeBlueprintIndex = 0;

  constructor(options: WorkshopInteriorInitOptions) {
    this.baseSeed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.subSeed = (this.baseSeed ^ WORKSHOP_INTERIOR_SUB_SEED_MASK) >>> 0;
    this.realmId =
      typeof options.realmId === 'string' && options.realmId.trim().length > 0
        ? options.realmId.trim()
        : 'home';
    this.prng = new DeterministicPrng(this.subSeed);
  }

  public getFocusedWorkshopId(): string | null {
    return this.focusedWorkshopId;
  }

  public isActive(): boolean {
    return this.focusedWorkshopId !== null;
  }

  /**
   * Enters a specific workshop deterministically. Rebuilds worker & blueprint state
   * from `(subSeed, workshopId, buildingKind, workshopLevel, blueprints)` with zero save bloat.
   */
  public enterWorkshop(
    workshopId: string,
    buildingKind: string,
    workshopLevel: number,
    blueprints?: readonly RaceWeaponBlueprint[],
  ): WorkshopInteriorSnapshot {
    const cleanId =
      typeof workshopId === 'string' && workshopId.trim().length > 0
        ? workshopId.trim()
        : 'workshop_default';
    const cleanKind =
      typeof buildingKind === 'string' && buildingKind.trim().length > 0
        ? buildingKind.trim()
        : 'blacksmith';
    const safeLevel = Math.max(1, Math.min(10, sanitizeNonNegativeInt(workshopLevel, 10, 1)));
    const wsType = mapBuildingToWorkshopType(cleanKind);

    this.focusedWorkshopId = cleanId;
    this.buildingKind = cleanKind;
    this.workshopType = wsType;
    this.workshopLevel = safeLevel;

    // Seed local PRNG deterministically for this workshop visit (zero touch to core PRNG)
    const visitSeed = (this.subSeed ^ hashString32(`${this.realmId}:${cleanId}:${safeLevel}`)) >>> 0;
    this.prng.setState(visitSeed === 0 ? this.subSeed : visitSeed);

    // Filter matching blueprints or adopt real faction blueprints into this workshop type
    const validCandidates: RaceWeaponBlueprint[] = [];
    if (Array.isArray(blueprints) && blueprints.length > 0) {
      for (let i = 0; i < blueprints.length; i += 1) {
        const bp = blueprints[i];
        if (bp && bp.workshopType === wsType && Array.isArray(bp.craftingStages) && bp.craftingStages.length > 0) {
          validCandidates.push(bp);
        }
      }
      if (validCandidates.length === 0) {
        // Fallback: adapt a valid supplied blueprint to the workshop's stage sequence
        const first = blueprints[0];
        if (first) {
          validCandidates.push({
            ...first,
            workshopType: wsType,
            craftingStages: FALLBACK_STAGES_BY_TYPE[wsType],
          });
        }
      }
    }

    if (validCandidates.length === 0) {
      validCandidates.push(makeFallbackBlueprint(wsType, this.realmId));
    }

    this.activeBlueprints = validCandidates;
    this.activeBlueprintIndex = this.prng.nextInt(0, validCandidates.length);
    this.activeBlueprint = validCandidates[this.activeBlueprintIndex];
    this.craftingStages =
      this.activeBlueprint.craftingStages.length > 0
        ? [...this.activeBlueprint.craftingStages]
        : [...FALLBACK_STAGES_BY_TYPE[wsType]];

    // Worker stats driven strictly by workshop level and isolated sub-seed
    this.skillLevel = Math.round(clampFinite(1 + (safeLevel - 1) * 0.45, 1, 10, 1) * 100) / 100;
    this.fatigue = round4(clampFinite(this.prng.nextRange(0.05, 0.2), 0, 0.5, 0.1));
    this.morale = round4(clampFinite(0.76 + safeLevel * 0.03 + this.prng.nextRange(0, 0.08), 0.5, 1, 0.82));

    this.currentStageIndex = 0;
    this.currentStageKey = this.craftingStages[0];
    this.stageProgress = 0;
    this.overallProgress = 0;
    this.completedItemsCount = 0;
    this.isResting = false;

    const firstStation = STAGE_STATION_MAP[this.currentStageKey] ?? 'raw_storage';
    const startPt = stationCoords(firstStation);
    this.currentStation = firstStation;
    this.targetStation = firstStation;
    this.posX = startPt.x;
    this.posY = startPt.y;
    this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
    this.workerStateKey = 'working';

    return this.buildSnapshot();
  }

  /**
   * Advances micro-simulation ONLY while focused inside a workshop.
   * When `focusedWorkshopId === null`, returns `undefined` immediately (ZERO math).
   */
  public step(dtSec: number): WorkshopInteriorSnapshot | undefined {
    if (this.focusedWorkshopId === null || this.activeBlueprint === null) {
      return undefined;
    }

    const safeDt = clampFinite(dtSec, 0.01, 10, 1);
    const stageCount = Math.max(1, this.craftingStages.length);

    // 1. Fatigue & Rest Cycle (preserves `stageProgress` and `currentStageIndex`)
    if (!this.isResting && this.fatigue >= WORKSHOP_FATIGUE_REST_THRESHOLD) {
      this.isResting = true;
      this.targetStation = 'rest_stool';
      this.toolInHandKey = 'tool_hands_empty';
      this.workerStateKey = this.currentStation === 'rest_stool' ? 'resting' : 'walking';
      return this.buildSnapshot();
    }

    if (this.isResting) {
      const restPt = stationCoords('rest_stool');
      const arrivedAtRest = this.moveWorkerToward(restPt.x, restPt.y, safeDt, 0.55);
      if (arrivedAtRest) {
        this.currentStation = 'rest_stool';
        this.workerStateKey = 'resting';
        this.fatigue = clampFinite(this.fatigue - safeDt * 0.12, 0, 1, 0);
        this.morale = clampFinite(this.morale + safeDt * 0.025, 0.25, 1, 0.8);
      } else {
        this.workerStateKey = 'walking';
        this.fatigue = clampFinite(this.fatigue - safeDt * 0.03, 0, 1, 0);
      }

      if (this.fatigue <= WORKSHOP_FATIGUE_RESUME_THRESHOLD) {
        this.isResting = false;
        const resumeStation = STAGE_STATION_MAP[this.currentStageKey] ?? 'craft_bench';
        this.targetStation = resumeStation;
        this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
        this.workerStateKey = this.currentStation === resumeStation ? 'working' : 'walking';
      }

      return this.buildSnapshot();
    }

    // 2. Active crafting: walk smoothly to target station for the current stage
    const desiredStation = STAGE_STATION_MAP[this.currentStageKey] ?? 'craft_bench';
    this.targetStation = desiredStation;
    const destPt = stationCoords(desiredStation);
    const moveSpeed = clampFinite(0.45 + (this.workshopLevel - 1) * 0.06, 0.45, 0.95, 0.5);
    const arrived = this.moveWorkerToward(destPt.x, destPt.y, safeDt, moveSpeed);

    if (!arrived) {
      this.workerStateKey = 'walking';
      this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
      this.fatigue = clampFinite(this.fatigue + safeDt * 0.008, 0, 1, 0);
      return this.buildSnapshot();
    }

    this.currentStation = desiredStation;
    this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
    this.workerStateKey =
      this.currentStageKey === 'inspect_finish' || this.currentStageKey === 'seal_finish'
        ? 'inspecting'
        : 'working';

    // 3. Stage progress rate scales with workshopLevel, skillLevel & morale
    const levelSpeedBoost = 1 + (this.workshopLevel - 1) * 0.28;
    const moraleBoost = 0.8 + this.morale * 0.4;
    const stageRatePerSec = clampFinite(0.14 * levelSpeedBoost * moraleBoost, 0.05, 1.5, 0.16);

    this.stageProgress = clampFinite(this.stageProgress + stageRatePerSec * safeDt, 0, 1, 0);
    // Fatigue rises steadily during work (slightly eased by higher morale/skill)
    const fatigueDrainScale = clampFinite(1.05 - (this.workshopLevel - 1) * 0.04, 0.72, 1.05, 1);
    this.fatigue = clampFinite(this.fatigue + safeDt * 0.036 * fatigueDrainScale, 0, 1, 0);
    this.morale = clampFinite(this.morale - safeDt * 0.004, 0.35, 1, 0.8);

    // 4. Advance stage or complete crafted weapon item
    if (this.stageProgress >= 1) {
      this.stageProgress = 0;
      if (this.currentStageIndex + 1 < stageCount) {
        this.currentStageIndex += 1;
        this.currentStageKey = this.craftingStages[this.currentStageIndex];
        const nextStation = STAGE_STATION_MAP[this.currentStageKey] ?? 'craft_bench';
        this.targetStation = nextStation;
        this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
        this.workerStateKey = this.currentStation === nextStation ? 'working' : 'walking';
      } else {
        // Finished one full weapon/item cycle!
        this.completedItemsCount += 1;
        this.morale = clampFinite(this.morale + 0.08, 0.35, 1, 0.9);
        if (this.activeBlueprints.length > 1) {
          this.activeBlueprintIndex = (this.activeBlueprintIndex + 1) % this.activeBlueprints.length;
          this.activeBlueprint = this.activeBlueprints[this.activeBlueprintIndex];
          this.craftingStages =
            this.activeBlueprint.craftingStages.length > 0
              ? [...this.activeBlueprint.craftingStages]
              : [...FALLBACK_STAGES_BY_TYPE[this.workshopType]];
        }
        this.currentStageIndex = 0;
        this.currentStageKey = this.craftingStages[0];
        const nextStation = STAGE_STATION_MAP[this.currentStageKey] ?? 'raw_storage';
        this.targetStation = nextStation;
        this.toolInHandKey = STAGE_TOOL_MAP[this.currentStageKey] ?? 'tool_ore_tongs';
        this.workerStateKey = 'walking';
      }
    }

    this.overallProgress = clampFinite(
      (this.currentStageIndex + this.stageProgress) / stageCount,
      0,
      1,
      0,
    );

    return this.buildSnapshot();
  }

  /**
   * Returns current snapshot if focused, otherwise `undefined` (zero allocation).
   */
  public getSnapshot(): WorkshopInteriorSnapshot | undefined {
    if (this.focusedWorkshopId === null || this.activeBlueprint === null) {
      return undefined;
    }
    return this.buildSnapshot();
  }

  /**
   * Deterministically exits the focused workshop and zeroes active tracking.
   */
  public exitWorkshop(): WorkshopExitSummary {
    const summary: WorkshopExitSummary = {
      workshopId: this.focusedWorkshopId,
      completedItemsCount: this.completedItemsCount,
      finalStageIndex: this.currentStageIndex,
      finalOverallProgress: round4(this.overallProgress),
    };

    this.focusedWorkshopId = null;
    this.buildingKind = '';
    this.activeBlueprint = null;
    this.activeBlueprints = [];
    this.activeBlueprintIndex = 0;
    this.stageProgress = 0;
    this.overallProgress = 0;
    this.currentStageIndex = 0;
    this.isResting = false;
    this.workerStateKey = 'working';
    this.toolInHandKey = 'tool_hands_empty';

    return summary;
  }

  private moveWorkerToward(
    targetX: number,
    targetY: number,
    dtSec: number,
    speedPerSec: number,
  ): boolean {
    const dx = targetX - this.posX;
    const dy = targetY - this.posY;
    const dist = Math.hypot(dx, dy);
    if (!Number.isFinite(dist) || dist <= 0.015) {
      this.posX = clampFinite(targetX, 0, 1, 0.5);
      this.posY = clampFinite(targetY, 0, 1, 0.5);
      return true;
    }

    const maxStep = Math.max(0.01, speedPerSec * dtSec);
    if (maxStep >= dist) {
      this.posX = clampFinite(targetX, 0, 1, 0.5);
      this.posY = clampFinite(targetY, 0, 1, 0.5);
      return true;
    }

    const ratio = maxStep / dist;
    this.posX = clampFinite(this.posX + dx * ratio, 0, 1, 0.5);
    this.posY = clampFinite(this.posY + dy * ratio, 0, 1, 0.5);
    return false;
  }

  private buildSnapshot(): WorkshopInteriorSnapshot {
    const bp = this.activeBlueprint!;
    return {
      workshopId: this.focusedWorkshopId!,
      buildingKind: this.buildingKind,
      workshopType: this.workshopType,
      workshopLevel: this.workshopLevel,
      doctrineId: bp.doctrineId,
      factionId: bp.factionId,
      raceIndex: bp.raceIndex,
      weaponKey: bp.weaponKey,
      archetypeKey: bp.archetypeKey,
      materialKey: bp.materialKey,
      tier: bp.tier,
      mythicForged: bp.mythicForged,
      craftingStages: [...this.craftingStages],
      skillLevel: this.skillLevel,
      fatigue: round4(this.fatigue),
      morale: round4(this.morale),
      posX: round4(this.posX),
      posY: round4(this.posY),
      currentStation: this.currentStation,
      targetStation: this.targetStation,
      currentStageIndex: this.currentStageIndex,
      currentStageKey: this.currentStageKey,
      stageProgress: round4(this.stageProgress),
      overallProgress: round4(this.overallProgress),
      toolInHandKey: this.toolInHandKey,
      workerStateKey: this.workerStateKey,
      isResting: this.isResting,
      completedItemsCount: this.completedItemsCount,
      stations: DEFAULT_WORKSHOP_STATIONS,
    };
  }
}

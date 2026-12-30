/**
 * @file unifiedSubsystemBackupEngine.ts
 * @description Unified, pure, deterministic saveId-scoped localStorage backup,
 * cross-slot remapping, sanitization, and orphan-free cleanup engine for Takvin v1.0.
 *
 * Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Zero cross-chunk imports (safe for bundle splitting and zero circular chunks).
 * - Strict `saveId` isolation and explicit exclusion of global user preferences & caches.
 * - 100% backward-compatible with `schemaVersion: 2` saves (optional `subsystemLocalState`).
 */

export const UNIFIED_SUBSYSTEM_CACHE_PREFIXES: readonly string[] = Object.freeze([
  'takvin_save_cache_',
  'takvin_save_cache_backup_',
  'takvin_planets_cache_',
  'takvin_planets_cache_backup_',
]);

export const UNIFIED_TERRAFORMING_PREFIX = 'takvin_terraforming_v2_' as const;

export const UNIFIED_IRANSHAHR_BASE_KEYS: readonly string[] = Object.freeze([
  'takvin_iran_shahr_save_v2',
  'takvin_iranshahr_shushtar_sluice_v1',
  'takvin_iranshahr_qanat_op_v1',
  'takvin_iranshahr_pasargadae_op_v1',
  'takvin_iranshahr_windcatchers_op_v1',
  'takvin_iranshahr_icehouse_op_v1',
  'takvin_iranshahr_maragheh_op_v1',
  'takvin_iranshahr_gundishapur_op_v1',
  'takvin_iranshahr_persepolis_op_v1',
  'takvin_iranshahr_chogha_zanbil_op_v1',
  'takvin_iranshahr_arg_bam_op_v1',
  'takvin_iranshahr_alamut_op_v1',
  'takvin_iranshahr_bazaar_timcheh_op_v1',
  'takvin_iranshahr_caravanserai_op_v1',
  'takvin_iranshahr_khaju_bridge_op_v1',
  'takvin_iranshahr_adur_gushnasp_op_v1',
  'takvin_iranshahr_ctesiphon_arch_op_v1',
  'takvin_iranshahr_bistoon_inscription_op_v1',
  'takvin_iranshahr_soltaniyeh_dome_op_v1',
  'takvin_iranshahr_historic_watchtowers_op_v1',
  'takvin_iranshahr_ancestral_mausoleum_op_v1',
  'takvin_iranshahr_literary_op_v1',
  'takvin_iranshahr_prologue_v1',
  'takvin_iranshahr_mythic_heroes_v1',
]);

export const UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES: readonly string[] = Object.freeze([
  // Workshops & City Progression
  'takvin_profession_workplaces_',
  'takvin_profession_workplace_levels_',
  'takvin_city_building_levels_v1_',
  'takvin_city_shop_inv_',
  'takvin_city_hotel_',
  'takvin_city_policy_',
  'takvin_hunter_guild_',
  'takvin_diplomacy_overrides_',
  'takvin_cleared_gangs_',
  'takvin_mana_safe_exchange_',
  'takvin_cemetery_ceremony_v1_',
  'takvin_dungeon_squad_prep_v1_',
  // Guidance, Tutorials & Tours
  'takvin_guidance_tips_v1_',
  'takvin_oracle_capsule_v1_',
  'takvin_tutorial_done_',
  'takvin_ftue_step_',
  'takvin_prog_unlock_tier_',
  'takvin_starter_steps_',
  'takvin_spotlight_tutorial_',
  'takvin_panel_tour_',
  'takvin_lv1_quest_dismissed_',
  'takvin_level_guidance_claimed_v1_',
  // Quests, Laws & Crisis Pacing
  'takvin_daily_quests_v2_',
  'takvin_mastered_laws_v2_',
  'takvin_real_time_crisis_pacing_v2_',
  // TakvinGenesisAI Persistent Subsystems
  'takvin_ai_brain_v1_',
  'takvin_ai_city_hitl_v1_',
  'takvin_ai_hunter_v1_',
  'takvin_ai_hitl_decisions_v1_',
  // Planet History & Governance
  'takvin_card_history_',
  'takvin_evolution_history_',
  'takvin_workforce_preset_',
  'takvin_government_type_',
  'takvin_tax_policy_',
  'takvin_planet_stage_',
  'takvin_unlocked_techs_',
  // Empire & Track A–E Module States
  'takvin_colonies_state_',
  'takvin_ships_state_',
  'takvin_fleets_state_',
  'takvin_exploration_state_',
  'takvin_diplomacy_state_',
  'takvin_trade_state_',
  'takvin_space_combat_state_',
  'takvin_megastructures_state_',
  'takvin_tech_evolution_state_',
  'takvin_ascension_state_',
  'takvin_sects_state_',
  'takvin_chronicle_lineage_state_',
  'takvin_apocalypse_crisis_state_',
  'takvin_multiverse_state_',
  'takvin_dynamic_world_state_',
  'takvin_calendar_clock_state_',
  'takvin_creature_lifecycle_state_',
  'takvin_audio_vfx_state_',
  'takvin_mobile_optimization_state_',
  'takvin_game_modes_hub_state_',
  'takvin_android_release_state_',
  'takvin_macro_economy_state_',
  'takvin_justice_security_state_',
  'takvin_genetic_engineering_state_',
  'takvin_terraforming_climate_state_',
  'takvin_culture_tourism_state_',
  'takvin_trial_tower_state_',
  'takvin_alchemy_runes_state_',
  'takvin_beast_taming_state_',
  'takvin_orbital_teleport_state_',
  'takvin_archaeology_relics_state_',
  'takvin_cloud_sync_state_',
  'takvin_black_market_state_',
  'takvin_clan_federation_state_',
  'takvin_async_pvp_state_',
  'takvin_world_boss_state_',
  'takvin_photo_timelapse_state_',
  'takvin_scenario_editor_state_',
  'takvin_global_localization_state_',
  'takvin_cosmetic_battle_pass_state_',
  'takvin_gold_master_state_',
  'takvin_studio_monetization_state_',
  'takvin_three_thousand_daos_state_',
  // Track 4 — Sky Island Civilization (Phase 131+)
  'takvin_sky_island_core_v1_',
  'takvin_sky_island_satellites_v1_',
  'takvin_sky_island_daylight_v1_',
  'takvin_sky_island_clouds_v1_',
  'takvin_sky_island_orbital_camera_v1_',
  'takvin_sky_island_central_canal_v1_',
  'takvin_sky_island_water_shader_v1_',
  'takvin_sky_island_arched_bridges_v1_',
  'takvin_sky_island_sky_bridges_v1_',
  'takvin_sky_island_water_particles_v1_',
  'takvin_sky_island_radial_roads_v1_',
  'takvin_sky_island_central_plaza_v1_',
  'takvin_sky_island_road_curbs_v1_',
  'takvin_sky_island_smart_plots_v1_',
  'takvin_sky_island_city_citizens_v1_',
  'takvin_sky_island_town_hall_v1_',
  'takvin_sky_island_residential_pack_v1_',
  'takvin_sky_island_house_visuals_v1_',
  'takvin_sky_island_golden_domes_v1_',
  'takvin_sky_island_neighborhood_props_v1_',
  'takvin_sky_island_observatory_v1_',
  'takvin_sky_island_quantum_reactor_v1_',
  'takvin_sky_island_planetary_defense_v1_',
  'takvin_sky_island_solar_islets_v1_',
  'takvin_sky_island_workshop_visuals_v1_',
  'takvin_sky_island_biodome_shell_v1_',
  'takvin_sky_island_biodome_interior_v1_',
  'takvin_sky_island_spaceport_pad_v1_',
  'takvin_sky_island_galactic_rocket_v1_',
  'takvin_sky_island_rocket_launch_v1_',
  'takvin_sky_island_city_foliage_v1_',
  'takvin_sky_island_hedges_flowers_v1_',
  'takvin_sky_island_decor_props_v1_',
  'takvin_sky_island_cosmetic_guard_v1_',
  'takvin_sky_island_decor_snap_v1_',
  'takvin_sky_island_season_palette_v1_',
  'takvin_sky_island_dusk_glow_v1_',
  'takvin_sky_island_ambient_life_v1_',
  'takvin_sky_island_upgrade_vfx_v1_',
  'takvin_sky_island_beauty_sync_v1_',
  'takvin_sky_island_top_glass_hud_v1_',
  'takvin_sky_island_toast_banner_v1_',
  'takvin_sky_island_bottom_dock_v1_',
  'takvin_sky_island_side_widgets_v1_',
  'takvin_sky_island_hud_responsive_v1_',
  'takvin_sky_island_draw_call_batcher_v1_',
  'takvin_sky_island_thermal_lod_bridge_v1_',
  'takvin_sky_island_hybrid_glb_loader_v1_',
  'takvin_sky_island_persistence_audit_v1_',
  'takvin_sky_island_final_stress_v1_',
  // Track 5 — Tactical Siege & City Command (Phase 181+)
  'takvin_tactical_siege_map_v1_',
  'takvin_tactical_siege_formation_v1_',
  'takvin_tactical_siege_flow_v1_',
  'takvin_tactical_siege_combat_v1_',
  'takvin_tactical_siege_fortification_v1_',
  'takvin_tactical_siege_orders_v1_',
  'takvin_tactical_siege_input_v1_',
  'takvin_tactical_siege_defender_ai_v1_',
  'takvin_tactical_siege_hero_abilities_v1_',
  'takvin_tactical_siege_weapons_beasts_v1_',
  'takvin_tactical_siege_renderer_v1_',
  'takvin_tactical_siege_vfx_v1_',
  'takvin_tactical_siege_camera_v1_',
  'takvin_tactical_siege_deployment_v1_',
  'takvin_tactical_siege_autoresolve_v1_',
  'takvin_tactical_siege_campaign_v1_',
  'takvin_tactical_siege_aar_v1_',
  'takvin_tactical_siege_stress_v1_',
  'takvin_diegetic_world_v1_',
  'takvin_visual_onboarding_v2_',
]);

/**
 * All known saveId-scoped prefixes (used for backup allowlist and exact cleanup).
 */
export const UNIFIED_SUBSYSTEM_ALL_PREFIXES: readonly string[] = Object.freeze([
  ...UNIFIED_IRANSHAHR_BASE_KEYS.map((k) => `${k}_`),
  ...UNIFIED_GAMEPLAY_SUBSYSTEM_PREFIXES,
]);

/**
 * Exact-suffix prefixes (keys shaped strictly as `${prefix}${saveId}`)
 * used for deterministic source `saveId` inference on cross-slot import.
 */
const EXACT_SAVE_ID_PREFIXES: readonly string[] = Object.freeze([
  'takvin_iran_shahr_save_v2_',
  'takvin_guidance_tips_v1_',
  'takvin_oracle_capsule_v1_',
  'takvin_dungeon_squad_prep_v1_',
  'takvin_mana_safe_exchange_',
  'takvin_cemetery_ceremony_v1_',
  'takvin_tutorial_done_',
  'takvin_ftue_step_',
  'takvin_prog_unlock_tier_',
  'takvin_starter_steps_',
  'takvin_spotlight_tutorial_',
  'takvin_panel_tour_',
  'takvin_lv1_quest_dismissed_',
  'takvin_level_guidance_claimed_v1_',
  'takvin_mastered_laws_v2_',
  'takvin_real_time_crisis_pacing_v2_',
  'takvin_city_shop_inv_',
  'takvin_hunter_guild_',
  'takvin_city_hotel_',
  'takvin_city_policy_',
  'takvin_diplomacy_overrides_',
  'takvin_cleared_gangs_',
  'takvin_colonies_state_',
  'takvin_ships_state_',
  'takvin_fleets_state_',
  'takvin_cloud_sync_state_',
  'takvin_sky_island_core_v1_',
  'takvin_sky_island_satellites_v1_',
  'takvin_sky_island_daylight_v1_',
  'takvin_sky_island_clouds_v1_',
  'takvin_sky_island_orbital_camera_v1_',
  'takvin_sky_island_central_canal_v1_',
  'takvin_sky_island_water_shader_v1_',
  'takvin_sky_island_arched_bridges_v1_',
  'takvin_sky_island_sky_bridges_v1_',
  'takvin_sky_island_water_particles_v1_',
  'takvin_sky_island_radial_roads_v1_',
  'takvin_sky_island_central_plaza_v1_',
  'takvin_sky_island_road_curbs_v1_',
  'takvin_sky_island_smart_plots_v1_',
  'takvin_sky_island_city_citizens_v1_',
  'takvin_sky_island_town_hall_v1_',
  'takvin_sky_island_residential_pack_v1_',
  'takvin_sky_island_house_visuals_v1_',
  'takvin_sky_island_golden_domes_v1_',
  'takvin_sky_island_neighborhood_props_v1_',
  'takvin_sky_island_observatory_v1_',
  'takvin_sky_island_quantum_reactor_v1_',
  'takvin_sky_island_planetary_defense_v1_',
  'takvin_sky_island_solar_islets_v1_',
  'takvin_sky_island_workshop_visuals_v1_',
  'takvin_sky_island_biodome_shell_v1_',
  'takvin_sky_island_biodome_interior_v1_',
  'takvin_sky_island_spaceport_pad_v1_',
  'takvin_sky_island_galactic_rocket_v1_',
  'takvin_sky_island_rocket_launch_v1_',
  'takvin_sky_island_city_foliage_v1_',
  'takvin_sky_island_hedges_flowers_v1_',
  'takvin_sky_island_decor_props_v1_',
  'takvin_sky_island_cosmetic_guard_v1_',
  'takvin_sky_island_decor_snap_v1_',
  'takvin_sky_island_season_palette_v1_',
  'takvin_sky_island_dusk_glow_v1_',
  'takvin_sky_island_ambient_life_v1_',
  'takvin_sky_island_upgrade_vfx_v1_',
  'takvin_sky_island_beauty_sync_v1_',
  'takvin_sky_island_top_glass_hud_v1_',
  'takvin_sky_island_toast_banner_v1_',
  'takvin_sky_island_bottom_dock_v1_',
  'takvin_sky_island_side_widgets_v1_',
  'takvin_sky_island_hud_responsive_v1_',
  'takvin_sky_island_draw_call_batcher_v1_',
  'takvin_sky_island_thermal_lod_bridge_v1_',
  'takvin_sky_island_hybrid_glb_loader_v1_',
  'takvin_sky_island_persistence_audit_v1_',
  'takvin_sky_island_final_stress_v1_',
  // Track 5 — Tactical Siege & City Command (Phase 181+)
  'takvin_tactical_siege_map_v1_',
  'takvin_tactical_siege_formation_v1_',
  'takvin_tactical_siege_flow_v1_',
  'takvin_tactical_siege_combat_v1_',
  'takvin_tactical_siege_fortification_v1_',
  'takvin_tactical_siege_orders_v1_',
  'takvin_tactical_siege_input_v1_',
  'takvin_tactical_siege_defender_ai_v1_',
  'takvin_tactical_siege_hero_abilities_v1_',
  'takvin_tactical_siege_weapons_beasts_v1_',
  'takvin_tactical_siege_renderer_v1_',
  'takvin_tactical_siege_vfx_v1_',
  'takvin_tactical_siege_camera_v1_',
  'takvin_tactical_siege_deployment_v1_',
  'takvin_tactical_siege_autoresolve_v1_',
  'takvin_tactical_siege_campaign_v1_',
  'takvin_tactical_siege_aar_v1_',
  'takvin_tactical_siege_stress_v1_',
  'takvin_diegetic_world_v1_',
  'takvin_visual_onboarding_v2_',
]);

/**
 * Global device preferences, dirty queue, monetization ledgers, and integrity seals.
 * Never included in single-save backups and never deleted on single-save reset.
 */
export const UNIFIED_GLOBAL_EXCLUDED_KEYS: ReadonlySet<string> = new Set([
  'takvin_dirty_saves_v1',
  'takvin_app_language',
  'takvin_graphics_quality',
  'takvin_reduced_motion',
  'takvin_guide_completed',
  'takvin_battle_guide_seen',
  'takvin_bgm_muted',
  'takvin_ambient_audio_muted',
  'takvin_dynamic_audio_muted',
  'takvin_audio_feel_v1',
  'takvin_economy_tooltip_seen',
  'takvin_local_guest_uid_v1',
  'takvin_local_guest_active_v1',
  'takvin_save_integrity_v1',
  'takvin_fair_cosmetic_store_v2',
  'takvin_cosmetics_v1',
  'takvin_shop_entitlements_v1',
  'takvin_iap_gateway_ledger_v2',
  'takvin_payment_store_v1',
  'takvin_season_pass_subscription_v2',
  'takvin_season_pass_sub_v1',
  'takvin_rewarded_ad_usage_v2',
  'takvin_rewarded_ads_v1',
  'takvin_growth_telemetry_aso_v2',
  'takvin_growth_analytics_v1',
  'takvin_adaptive_mobile_quality_v2',
  'takvin_thermal_profile_v1',
  'takvin_time_pacing_v1',
  'takvin_cosmic_advisor_overlay_v1',
  'takvin_advisor_guide_v1',
  'takvin_jit_system_tutorials_seen_v1',
  'takvin_field_test_v1',
  'takvin_perf_diagnostics_v1',
  'takvin_phase20_mobile_release_diagnostics_v1',
  'takvin_local_genesis_directive_integrity_v1',
  'takvin_level_guidance_claimed_v1',
  'takvin_city_building_levels_v1',
]);

const MAX_KEYS = 160;
const MAX_KEY_LENGTH = 256;
const MAX_VALUE_CHARS = 180_000;
const MAX_TOTAL_CHARS = 450_000;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeSaveId(saveId: unknown): string {
  if (typeof saveId !== 'string') return '';
  const cleaned = saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return SAFE_ID_REGEX.test(cleaned) ? cleaned : '';
}

function getSafeStorage(storageOverride?: Storage | null): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage / SSR environment
  }
  return null;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidSerializedValue(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_VALUE_CHARS) {
    return false;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
    } catch {
      return false;
    }
  }
  return true;
}

export function isCacheKey(key: string): boolean {
  for (let i = 0; i < UNIFIED_SUBSYSTEM_CACHE_PREFIXES.length; i += 1) {
    if (key.startsWith(UNIFIED_SUBSYSTEM_CACHE_PREFIXES[i])) {
      return true;
    }
  }
  return false;
}

export function isGlobalOrVolatileKey(key: string): boolean {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH) {
    return true;
  }
  return UNIFIED_GLOBAL_EXCLUDED_KEYS.has(key) || isCacheKey(key);
}

function matchesPrefixForSaveId(key: string, prefix: string, cleanSaveId: string): boolean {
  const scoped = `${prefix}${cleanSaveId}`;
  return key === scoped || key.startsWith(`${scoped}_`);
}

export function isSubsystemKeyForSave(key: string, saveId: string): boolean {
  const cleanSaveId = sanitizeSaveId(saveId);
  if (!cleanSaveId || isGlobalOrVolatileKey(key)) {
    return false;
  }
  if (key === `${UNIFIED_TERRAFORMING_PREFIX}planet_${cleanSaveId}`) {
    return true;
  }
  for (let i = 0; i < UNIFIED_SUBSYSTEM_ALL_PREFIXES.length; i += 1) {
    if (matchesPrefixForSaveId(key, UNIFIED_SUBSYSTEM_ALL_PREFIXES[i], cleanSaveId)) {
      return true;
    }
  }
  return false;
}

export function inferSourceSaveIdFromSnapshot(
  snapshot: Readonly<Record<string, unknown>>,
): string | undefined {
  const keys = Object.keys(snapshot);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (key.startsWith(`${UNIFIED_TERRAFORMING_PREFIX}planet_`)) {
      const candidate = sanitizeSaveId(key.slice(`${UNIFIED_TERRAFORMING_PREFIX}planet_`.length));
      if (candidate) return candidate;
    }
    for (let p = 0; p < EXACT_SAVE_ID_PREFIXES.length; p += 1) {
      const prefix = EXACT_SAVE_ID_PREFIXES[p];
      if (key.startsWith(prefix)) {
        const candidate = sanitizeSaveId(key.slice(prefix.length));
        if (candidate) return candidate;
      }
    }
  }
  return undefined;
}

export function remapSubsystemKeyForSaveId(
  key: string,
  sourceSaveId: string | undefined,
  targetSaveId: string,
): string {
  const cleanSource = sanitizeSaveId(sourceSaveId);
  const cleanTarget = sanitizeSaveId(targetSaveId);
  if (!cleanSource || !cleanTarget || cleanSource === cleanTarget) {
    return key;
  }
  const sourceTerraformKey = `${UNIFIED_TERRAFORMING_PREFIX}planet_${cleanSource}`;
  if (key === sourceTerraformKey) {
    return `${UNIFIED_TERRAFORMING_PREFIX}planet_${cleanTarget}`;
  }
  for (let i = 0; i < UNIFIED_SUBSYSTEM_ALL_PREFIXES.length; i += 1) {
    const prefix = UNIFIED_SUBSYSTEM_ALL_PREFIXES[i];
    const scoped = `${prefix}${cleanSource}`;
    if (key === scoped || key.startsWith(`${scoped}_`)) {
      return `${prefix}${cleanTarget}${key.slice(scoped.length)}`;
    }
  }
  return key;
}

export function sanitizeSubsystemLocalState(
  raw: unknown,
  expectedSaveId?: string,
): Record<string, string> | undefined {
  if (!isPlainRecord(raw)) {
    return undefined;
  }
  const filterSaveId = sanitizeSaveId(expectedSaveId) || inferSourceSaveIdFromSnapshot(raw);
  const out: Record<string, string> = {};
  let count = 0;
  let totalChars = 0;

  const keys = Object.keys(raw).sort();
  for (let i = 0; i < keys.length; i += 1) {
    if (count >= MAX_KEYS) break;
    const key = keys[i];
    if (isGlobalOrVolatileKey(key)) continue;
    if (filterSaveId) {
      if (!isSubsystemKeyForSave(key, filterSaveId)) continue;
    } else {
      let allowed = key.startsWith(`${UNIFIED_TERRAFORMING_PREFIX}planet_`);
      if (!allowed) {
        for (let p = 0; p < UNIFIED_SUBSYSTEM_ALL_PREFIXES.length; p += 1) {
          if (key.startsWith(UNIFIED_SUBSYSTEM_ALL_PREFIXES[p])) {
            allowed = true;
            break;
          }
        }
      }
      if (!allowed) continue;
    }
    const val = raw[key];
    if (!isValidSerializedValue(val)) continue;
    if (totalChars + val.length > MAX_TOTAL_CHARS) continue;
    out[key] = val;
    count += 1;
    totalChars += val.length;
  }

  return count > 0 ? out : undefined;
}

/**
 * Collects all saveId-scoped subsystem localStorage keys into a compact,
 * sanitized, deterministic `Record<string, string>` (excluding caches & globals).
 */
export function collectSubsystemLocalStateForSave(
  saveId: string,
  storageOverride?: Storage | null,
): Record<string, string> {
  const cleanSaveId = sanitizeSaveId(saveId);
  const storage = getSafeStorage(storageOverride);
  if (!cleanSaveId || !storage) {
    return {};
  }

  try {
    const rawEntries: Record<string, string> = {};
    const len = Number.isFinite(storage.length) && storage.length > 0 ? Math.floor(storage.length) : 0;
    for (let i = 0; i < len; i += 1) {
      const key = storage.key(i);
      if (!key || !isSubsystemKeyForSave(key, cleanSaveId)) continue;
      const val = storage.getItem(key);
      if (typeof val === 'string') {
        rawEntries[key] = val;
      }
    }
    return sanitizeSubsystemLocalState(rawEntries, cleanSaveId) ?? {};
  } catch {
    return {};
  }
}

export interface RestoreSubsystemResult {
  readonly restoredKeys: string[];
  readonly skippedKeys: string[];
  readonly remappedFromSaveId?: string;
}

/**
 * Atomically and safely restores a subsystem snapshot into `localStorage` for `saveId`.
 * Automatically remaps keys from `sourceSaveId` (explicit or inferred) onto `saveId`,
 * and rolls back written entries if storage throws mid-restore.
 */
export function restoreSubsystemLocalStateForSave(
  saveId: string,
  snapshot: unknown,
  options?: {
    readonly sourceSaveId?: string;
    readonly overwrite?: boolean;
    readonly storageOverride?: Storage | null;
  },
): RestoreSubsystemResult {
  const cleanTargetId = sanitizeSaveId(saveId);
  const storage = getSafeStorage(options?.storageOverride);
  if (!cleanTargetId || !storage || !isPlainRecord(snapshot)) {
    return { restoredKeys: [], skippedKeys: [] };
  }

  const effectiveSourceId =
    sanitizeSaveId(options?.sourceSaveId) || inferSourceSaveIdFromSnapshot(snapshot) || cleanTargetId;
  const sanitized = sanitizeSubsystemLocalState(snapshot, effectiveSourceId);
  if (!sanitized) {
    return { restoredKeys: [], skippedKeys: [] };
  }

  const overwrite = options?.overwrite !== false;
  const plan: Array<{ targetKey: string; value: string; previousValue: string | null }> = [];
  const skippedKeys: string[] = [];

  const keys = Object.keys(sanitized).sort();
  for (let i = 0; i < keys.length; i += 1) {
    const rawKey = keys[i];
    const targetKey = remapSubsystemKeyForSaveId(rawKey, effectiveSourceId, cleanTargetId);
    if (!isSubsystemKeyForSave(targetKey, cleanTargetId)) {
      skippedKeys.push(rawKey);
      continue;
    }
    let previousValue: string | null = null;
    try {
      previousValue = storage.getItem(targetKey);
    } catch {
      previousValue = null;
    }
    if (!overwrite && previousValue !== null) {
      skippedKeys.push(targetKey);
      continue;
    }
    plan.push({ targetKey, value: sanitized[rawKey], previousValue });
  }

  const written: Array<{ targetKey: string; previousValue: string | null }> = [];
  try {
    for (let i = 0; i < plan.length; i += 1) {
      const entry = plan[i];
      storage.setItem(entry.targetKey, entry.value);
      written.push({ targetKey: entry.targetKey, previousValue: entry.previousValue });
    }
    return {
      restoredKeys: written.map((w) => w.targetKey),
      skippedKeys,
      ...(effectiveSourceId !== cleanTargetId ? { remappedFromSaveId: effectiveSourceId } : {}),
    };
  } catch {
    // Atomic rollback of already-written keys
    for (let i = written.length - 1; i >= 0; i -= 1) {
      const entry = written[i];
      try {
        if (entry.previousValue === null) {
          storage.removeItem(entry.targetKey);
        } else {
          storage.setItem(entry.targetKey, entry.previousValue);
        }
      } catch {
        // Ignore rollback failure under severe storage restriction
      }
    }
    return {
      restoredKeys: [],
      skippedKeys: [...skippedKeys, ...plan.map((p) => p.targetKey)],
      ...(effectiveSourceId !== cleanTargetId ? { remappedFromSaveId: effectiveSourceId } : {}),
    };
  }
}

/**
 * Returns the complete sorted, deduplicated list of ALL saveId-scoped localStorage keys
 * (caches + known subsystems + terraforming + dynamic matching `takvin_*` keys)
 * for guaranteed orphan-free cleanup in `clearSaveLocalCaches`.
 */
export function listAllSubsystemKeysForSave(
  saveId: string,
  storageOverride?: Storage | null,
  extraPlanetIds?: Iterable<string>,
): string[] {
  const cleanSaveId = sanitizeSaveId(saveId);
  if (!cleanSaveId) return [];

  const keys = new Set<string>();

  for (let i = 0; i < UNIFIED_SUBSYSTEM_CACHE_PREFIXES.length; i += 1) {
    keys.add(`${UNIFIED_SUBSYSTEM_CACHE_PREFIXES[i]}${cleanSaveId}`);
  }
  for (let i = 0; i < UNIFIED_SUBSYSTEM_ALL_PREFIXES.length; i += 1) {
    keys.add(`${UNIFIED_SUBSYSTEM_ALL_PREFIXES[i]}${cleanSaveId}`);
  }
  keys.add(`${UNIFIED_TERRAFORMING_PREFIX}planet_${cleanSaveId}`);

  if (extraPlanetIds) {
    for (const rawPid of extraPlanetIds) {
      const pid = sanitizeSaveId(rawPid);
      if (pid) {
        keys.add(`${UNIFIED_TERRAFORMING_PREFIX}${pid}`);
      }
    }
  }

  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      const suffixExact = `_${cleanSaveId}`;
      const middleMarker = `_${cleanSaveId}_`;
      const len = Number.isFinite(storage.length) && storage.length > 0 ? Math.floor(storage.length) : 0;
      for (let i = 0; i < len; i += 1) {
        const k = storage.key(i);
        if (!k || UNIFIED_GLOBAL_EXCLUDED_KEYS.has(k)) continue;
        let matchesKnownPrefix = false;
        for (let p = 0; p < UNIFIED_SUBSYSTEM_ALL_PREFIXES.length; p += 1) {
          if (k.startsWith(UNIFIED_SUBSYSTEM_ALL_PREFIXES[p])) {
            matchesKnownPrefix = true;
            break;
          }
        }
        if (matchesKnownPrefix) {
          if (isSubsystemKeyForSave(k, cleanSaveId)) {
            keys.add(k);
          }
          continue;
        }
        if (
          k.startsWith('takvin_') &&
          (k.endsWith(suffixExact) || k.includes(middleMarker))
        ) {
          keys.add(k);
        }
      }
    } catch {
      // Ignore restricted storage iteration errors
    }
  }

  return Array.from(keys).sort();
}
